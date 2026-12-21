/**
 * 拾光服务端存储层：JSON 文件 + 内存索引 + 串行原子写入。
 *
 * 目录结构（DATA_DIR）：
 *   users.json            账号列表（密码只保存 scrypt 哈希与盐）
 *   sessions.json         登录会话（只保存令牌的 SHA-256 哈希）
 *   data/<userId>.json    每个用户独立的数据文件 { version, updatedAt, data }
 *
 * 说明：面向单机小规模部署（4H4G 足够），无需数据库；写入采用「临时文件 + 重命名」保证原子性，
 * 所有写操作进入同一个 Promise 队列，避免并发写坏文件。
 */
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export class JsonStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.userDataDir = path.join(dataDir, 'data');
    this.usersFile = path.join(dataDir, 'users.json');
    this.sessionsFile = path.join(dataDir, 'sessions.json');
    /** @type {Map<string, any>} */
    this.users = new Map();
    /** @type {Map<string, any>} */
    this.sessions = new Map();
    /** @type {Map<string, {version:number, updatedAt:string|null, data:any}>} */
    this.userData = new Map();
    this._queue = Promise.resolve();
  }

  async init() {
    await mkdir(this.userDataDir, { recursive: true });
    const users = await readJson(this.usersFile, { users: [] });
    for (const u of users.users || []) if (u && u.id) this.users.set(u.id, u);
    const sessions = await readJson(this.sessionsFile, { sessions: [] });
    const now = Date.now();
    for (const s of sessions.sessions || []) {
      if (s && s.tokenHash && s.expiresAt > now) this.sessions.set(s.tokenHash, s);
    }
  }

  /** 把写操作排进串行队列；单个写失败不会阻塞后续写入 */
  _enqueue(task) {
    const run = this._queue.then(task, task);
    this._queue = run.catch(() => undefined);
    return run;
  }

  async _writeAtomic(file, value) {
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmp, JSON.stringify(value), 'utf8');
    try {
      await rename(tmp, file);
    } catch (err) {
      // Windows 上目标文件被短暂占用时重命名可能失败，退化为覆盖写
      await writeFile(file, JSON.stringify(value), 'utf8');
      await unlink(tmp).catch(() => undefined);
      if (!err) throw err;
    }
  }

  // ---------------- users ----------------
  getUserById(id) {
    return this.users.get(id) || null;
  }

  getUserByEmail(email) {
    const target = String(email || '').toLowerCase();
    for (const u of this.users.values()) if (u.email === target) return u;
    return null;
  }

  async addUser(user) {
    this.users.set(user.id, user);
    await this._persistUsers();
    return user;
  }

  async updateUser(user) {
    this.users.set(user.id, user);
    await this._persistUsers();
    return user;
  }

  _persistUsers() {
    const snapshot = { users: [...this.users.values()] };
    return this._enqueue(() => this._writeAtomic(this.usersFile, snapshot));
  }

  // ---------------- sessions ----------------
  async addSession(session) {
    this.sessions.set(session.tokenHash, session);
    await this._persistSessions();
    return session;
  }

  async removeSession(tokenHash) {
    if (!this.sessions.delete(tokenHash)) return false;
    await this._persistSessions();
    return true;
  }

  async removeSessionsForUser(userId, exceptTokenHash = null) {
    let changed = false;
    for (const [hash, s] of this.sessions) {
      if (s.userId === userId && hash !== exceptTokenHash) {
        this.sessions.delete(hash);
        changed = true;
      }
    }
    if (changed) await this._persistSessions();
    return changed;
  }

  purgeExpiredSessions(now = Date.now()) {
    let changed = false;
    for (const [hash, s] of this.sessions) {
      if (s.expiresAt <= now) {
        this.sessions.delete(hash);
        changed = true;
      }
    }
    if (changed) void this._persistSessions();
    return changed;
  }

  _persistSessions() {
    const snapshot = { sessions: [...this.sessions.values()] };
    return this._enqueue(() => this._writeAtomic(this.sessionsFile, snapshot));
  }

  // ---------------- user data ----------------
  _dataFile(userId) {
    if (!/^u_[a-z0-9]+$/.test(userId)) throw new Error('invalid userId');
    return path.join(this.userDataDir, `${userId}.json`);
  }

  async getData(userId) {
    if (this.userData.has(userId)) return this.userData.get(userId);
    const record = await readJson(this._dataFile(userId), null);
    const normalized =
      record && typeof record.version === 'number' && record.data && typeof record.data === 'object'
        ? { version: record.version, updatedAt: record.updatedAt || null, data: record.data }
        : { version: 0, updatedAt: null, data: null };
    this.userData.set(userId, normalized);
    return normalized;
  }

  async saveData(userId, record) {
    const file = this._dataFile(userId);
    const snapshot = { version: record.version, updatedAt: record.updatedAt, data: record.data };
    await this._enqueue(() => this._writeAtomic(file, snapshot));
    this.userData.set(userId, snapshot);
    return snapshot;
  }
}

async function readJson(file, fallback) {
  try {
    const raw = await readFile(file, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
