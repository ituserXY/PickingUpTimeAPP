/**
 * 拾光账号与同步服务（零依赖，仅使用 Node 内置模块）
 *
 * 提供：
 *   GET    /api/health              健康检查
 *   POST   /api/auth/register       注册（邮箱 + 密码 + 昵称）
 *   POST   /api/auth/login          登录
 *   POST   /api/auth/logout         退出登录（吊销当前令牌）
 *   GET    /api/auth/me             当前账号信息
 *   PATCH  /api/auth/profile        修改昵称 / 密码（改密码需提供当前密码）
 *   GET    /api/data                读取「当前登录用户」的数据快照
 *   PUT    /api/data                保存数据（带 baseVersion 乐观锁，版本不一致返回 409 + 云端快照）
 *
 * 安全要点：
 *   - 密码使用 scrypt（随机盐）保存，永不落盘明文；校验使用 timingSafeEqual
 *   - 会话令牌为 32 字节随机数，服务端只保存其 SHA-256 哈希；默认 30 天有效并滑动续期
 *   - 所有数据接口都从令牌解析 userId，不接受客户端传入的 userId —— 不同账号的数据天然隔离
 *   - 登录 / 注册按 IP 限流，同一账号连续失败过多会被暂时锁定
 */
import http from 'node:http';
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { JsonStore } from './store.mjs';

const scrypt = promisify(scryptCb);

const MAX_BODY_BYTES = 6 * 1024 * 1024;
const SCRYPT_KEYLEN = 64;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const DEFAULT_RATE_LIMIT = {
  windowMs: 10 * 60 * 1000,
  max: 60,
  failureWindowMs: 15 * 60 * 1000,
  maxFailures: 8,
};

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function json(res, status, body, extraHeaders = {}) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(text);
}

function fail(res, status, code, message, extra = {}) {
  json(res, status, { error: { code, message }, ...extra });
}

class ApiError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}

function validateEmail(email) {
  if (!email) throw new ApiError(400, 'invalid_email', '请输入邮箱地址');
  if (email.length > 120 || !EMAIL_RE.test(email)) throw new ApiError(400, 'invalid_email', '邮箱格式不正确，请检查后重试');
}

function validatePassword(password) {
  const pwd = String(password ?? '');
  if (pwd.length < 8) throw new ApiError(400, 'weak_password', '密码至少需要 8 位');
  if (pwd.length > 72) throw new ApiError(400, 'weak_password', '密码不能超过 72 位');
  if (!/[A-Za-z]/.test(pwd) || !/\d/.test(pwd)) throw new ApiError(400, 'weak_password', '密码需要同时包含字母和数字');
}

function validateNickname(nickname, fallback) {
  const name = String(nickname ?? '').trim();
  if (!name) return fallback;
  if (name.length > 24) throw new ApiError(400, 'invalid_nickname', '昵称不能超过 24 个字符');
  return name;
}

async function hashPassword(password, saltHex) {
  const salt = Buffer.from(saltHex, 'hex');
  const derived = await scrypt(password.normalize('NFKC'), salt, SCRYPT_KEYLEN);
  return derived.toString('hex');
}

async function verifyPassword(password, saltHex, expectedHex) {
  const actual = Buffer.from(await hashPassword(password, saltHex), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

// 用于「账号不存在」时也执行一次等价耗时的哈希，降低枚举账号的时间差
const DUMMY_SALT = '0'.repeat(32);
const DUMMY_HASH = '0'.repeat(SCRYPT_KEYLEN * 2);

function publicUser(user) {
  return { id: user.id, email: user.email, nickname: user.nickname, createdAt: user.createdAt };
}

function validateAppData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const d = data;
  if (!Array.isArray(d.tasks) || !Array.isArray(d.events) || !Array.isArray(d.goals)) return false;
  if (!Array.isArray(d.lists) || !Array.isArray(d.tags) || !Array.isArray(d.focusSessions)) return false;
  if (!d.settings || typeof d.settings !== 'object') return false;
  return true;
}

export function createApiServer(options = {}) {
  const dataDir = options.dataDir;
  if (!dataDir) throw new Error('createApiServer: dataDir is required');
  const tokenTtlMs = options.tokenTtlMs ?? 30 * 24 * 60 * 60 * 1000;
  const now = options.now ?? (() => Date.now());
  const apiName = options.name ?? 'shiguang-api';
  const version = options.version ?? '2.0.0';
  const rateLimit = { ...DEFAULT_RATE_LIMIT, ...(options.rateLimit || {}) };
  const store = new JsonStore(dataDir);
  const ready = store.init();

  /** @type {Map<string, {count:number, resetAt:number}>} */
  const ipHits = new Map();
  /** @type {Map<string, {count:number, resetAt:number}>} */
  const loginFailures = new Map();

  function clientIp(req) {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
    return req.socket.remoteAddress || 'unknown';
  }

  function checkIpRate(req) {
    const ip = clientIp(req);
    const t = now();
    let hit = ipHits.get(ip);
    if (!hit || hit.resetAt <= t) {
      hit = { count: 0, resetAt: t + rateLimit.windowMs };
      ipHits.set(ip, hit);
    }
    hit.count += 1;
    if (hit.count > rateLimit.max) {
      const retry = Math.max(1, Math.ceil((hit.resetAt - t) / 1000));
      throw new ApiError(429, 'rate_limited', '操作过于频繁，请稍后再试', { headers: { 'Retry-After': String(retry) } });
    }
  }

  function checkLoginLock(key) {
    const t = now();
    const rec = loginFailures.get(key);
    if (!rec) return;
    if (rec.resetAt <= t) {
      loginFailures.delete(key);
      return;
    }
    if (rec.count >= rateLimit.maxFailures) {
      const minutes = Math.max(1, Math.ceil((rec.resetAt - t) / 60000));
      throw new ApiError(429, 'too_many_attempts', `登录尝试次数过多，请 ${minutes} 分钟后再试`);
    }
  }

  function noteLoginFailure(key) {
    const t = now();
    const rec = loginFailures.get(key);
    if (!rec || rec.resetAt <= t) loginFailures.set(key, { count: 1, resetAt: t + rateLimit.failureWindowMs });
    else rec.count += 1;
  }

  async function readBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) throw new ApiError(413, 'payload_too_large', '提交的数据过大（上限 6 MB）');
      chunks.push(chunk);
    }
    if (chunks.length === 0) return {};
    const text = Buffer.concat(chunks).toString('utf8');
    if (!text.trim()) return {};
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
      return parsed;
    } catch {
      throw new ApiError(400, 'invalid_json', '请求内容不是有效的 JSON');
    }
  }

  async function createSession(user) {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = sha256(token);
    const t = now();
    await store.addSession({ tokenHash, userId: user.id, createdAt: new Date(t).toISOString(), expiresAt: t + tokenTtlMs });
    return token;
  }

  const assistantRequests = new Map();
  async function authenticate(req) {
    const header = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) throw new ApiError(401, 'unauthorized', '请先登录');
    const token = match[1].trim();
    if (token.length < 20 || token.length > 200) throw new ApiError(401, 'unauthorized', '登录状态无效，请重新登录');
    const tokenHash = sha256(token);
    const session = store.sessions.get(tokenHash);
    const t = now();
    if (!session || session.expiresAt <= t) {
      if (session) await store.removeSession(tokenHash);
      throw new ApiError(401, 'session_expired', '登录已过期，请重新登录');
    }
    const user = store.getUserById(session.userId);
    if (!user) {
      await store.removeSession(tokenHash);
      throw new ApiError(401, 'session_expired', '登录已过期，请重新登录');
    }
    // 滑动续期：剩余不足一半时自动延长
    if (session.expiresAt - t < tokenTtlMs / 2) {
      session.expiresAt = t + tokenTtlMs;
      await store.addSession(session);
    }
    return { user, session, tokenHash };
  }

  async function handle(req, res) {
    // CORS：桌面端（file://）与安卓端（https://localhost）跨域访问，使用 Bearer 令牌而非 Cookie
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { ...corsHeaders, 'Content-Length': '0' });
      res.end();
      return;
    }

    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const method = req.method || 'GET';

    try {
      if (!pathname.startsWith('/api/')) throw new ApiError(404, 'not_found', '接口不存在');
      await ready;

      if (pathname === '/api/health' && method === 'GET') {
        json(res, 200, { ok: true, name: apiName, version, time: new Date(now()).toISOString() }, corsHeaders);
        return;
      }

      // ---------------- 认证 ----------------
      if (pathname === '/api/auth/register' && method === 'POST') {
        checkIpRate(req);
        const body = await readBody(req);
        const email = normalizeEmail(body.email);
        validateEmail(email);
        validatePassword(body.password);
        if (store.getUserByEmail(email)) throw new ApiError(409, 'email_taken', '该邮箱已注册，请直接登录');
        const nickname = validateNickname(body.nickname, email.split('@')[0].slice(0, 24) || '拾光用户');
        const salt = randomBytes(16).toString('hex');
        const passwordHash = await hashPassword(String(body.password), salt);
        const user = {
          id: `u_${randomBytes(8).toString('hex')}`,
          email,
          nickname,
          salt,
          passwordHash,
          createdAt: new Date(now()).toISOString(),
          updatedAt: new Date(now()).toISOString(),
        };
        await store.addUser(user);
        const token = await createSession(user);
        json(res, 201, { token, user: publicUser(user) }, corsHeaders);
        return;
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        checkIpRate(req);
        const body = await readBody(req);
        const email = normalizeEmail(body.email);
        const password = String(body.password ?? '');
        const lockKey = `${clientIp(req)}|${email}`;
        checkLoginLock(lockKey);
        const user = store.getUserByEmail(email);
        if (!user) {
          await verifyPassword(password, DUMMY_SALT, DUMMY_HASH).catch(() => false);
          noteLoginFailure(lockKey);
          throw new ApiError(401, 'invalid_credentials', '邮箱或密码不正确');
        }
        const ok = await verifyPassword(password, user.salt, user.passwordHash);
        if (!ok) {
          noteLoginFailure(lockKey);
          throw new ApiError(401, 'invalid_credentials', '邮箱或密码不正确');
        }
        loginFailures.delete(lockKey);
        const token = await createSession(user);
        json(res, 200, { token, user: publicUser(user) }, corsHeaders);
        return;
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        const { tokenHash } = await authenticate(req);
        await store.removeSession(tokenHash);
        json(res, 200, { ok: true }, corsHeaders);
        return;
      }

      if (pathname === '/api/auth/me' && method === 'GET') {
        const { user } = await authenticate(req);
        json(res, 200, { user: publicUser(user) }, corsHeaders);
        return;
      }

      if (pathname === '/api/auth/profile' && method === 'PATCH') {
        checkIpRate(req);
        const { user, tokenHash } = await authenticate(req);
        const body = await readBody(req);
        const next = { ...user };

        if (body.nickname !== undefined) {
          const nickname = String(body.nickname ?? '').trim();
          if (!nickname) throw new ApiError(400, 'invalid_nickname', '昵称不能为空');
          next.nickname = validateNickname(nickname, user.nickname);
        }

        if (body.newPassword !== undefined) {
          const current = String(body.currentPassword ?? '');
          if (!current) throw new ApiError(400, 'invalid_password', '请输入当前密码');
          validatePassword(body.newPassword);
          const ok = await verifyPassword(current, user.salt, user.passwordHash);
          if (!ok) throw new ApiError(400, 'invalid_password', '当前密码不正确');
          const salt = randomBytes(16).toString('hex');
          next.salt = salt;
          next.passwordHash = await hashPassword(String(body.newPassword), salt);
          // 修改密码后吊销其他设备上的会话，仅保留当前设备
          await store.removeSessionsForUser(user.id, tokenHash);
        }

        next.updatedAt = new Date(now()).toISOString();
        await store.updateUser(next);
        json(res, 200, { user: publicUser(next) }, corsHeaders);
        return;
      }

      // ---------------- 用户数据（严格按令牌归属隔离） ----------------
      if (pathname === '/api/assistant' && method === 'POST') {
        const {user} = await authenticate(req);
        const {kind,text} = await readBody(req);
        if (!['steps','review'].includes(kind) || typeof text !== 'string' || !text.trim() || text.length > 1500)
          throw new ApiError(400,'invalid_prompt','内容为空或过长');
        const {SHIGUANG_AI_URL:url, SHIGUANG_AI_MODEL:model, SHIGUANG_AI_KEY:key}=process.env;
        if (!url || !model) throw new ApiError(503,'ai_unavailable','管理员尚未配置 AI 服务，可使用本地建议');
        if (!/^https:\/\//.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(url))
          throw new ApiError(503,'invalid_provider','模型地址配置无效');
        const recent=(assistantRequests.get(user.id)||[]).filter(t=>now()-t<3600000);
        if(recent.length>=20) throw new ApiError(429,'quota','每个账号每小时最多生成 20 次');
        assistantRequests.set(user.id,[...recent,now()]);
        try {
          const prompt=kind==='steps'?'把任务标题拆为 3 至 6 项可执行的中文子任务，每行一项，不编号，不要解释。':
            '用中文依据统计写一份不超过 180 字的复盘，说明一个观察和两条具体建议，不推测未提供的事实。';
          const response=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(40000),
            headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},
            body:JSON.stringify({model,max_tokens:512,messages:[{role:'system',content:prompt},{role:'user',content:text}]})});
          if(!response.ok) throw Error();
          const answer=(await response.json()).choices?.[0]?.message?.content;
          if(typeof answer!=='string'||!answer.trim()) throw Error();
          json(res,200,{answer:answer.trim().slice(0,1500)},corsHeaders);
        } catch {throw new ApiError(502,'ai_failed','模型暂时不可用，请稍后重试或使用本地建议');}
        return;
      }

      if (pathname === '/api/data' && method === 'GET') {
        const { user } = await authenticate(req);
        const record = await store.getData(user.id);
        json(res, 200, { version: record.version, updatedAt: record.updatedAt, data: record.data }, corsHeaders);
        return;
      }

      if (pathname === '/api/data' && method === 'PUT') {
        const { user } = await authenticate(req);
        const body = await readBody(req);
        const baseVersion = Number.isInteger(body.baseVersion) ? body.baseVersion : -1;
        if (baseVersion < 0) throw new ApiError(400, 'invalid_base_version', '缺少 baseVersion');
        if (!validateAppData(body.data)) throw new ApiError(400, 'invalid_data', '数据格式不正确');

        // 同一用户的保存操作串行化，避免并发写导致版本号错乱
        const result = await withUserLock(user.id, async () => {
          const current = await store.getData(user.id);
          if (baseVersion !== current.version) {
            return { conflict: true, current };
          }
          // Preserve collections that pre-1.3 clients do not understand.
          for (const key of ['habits','trash','dailyPicks']) {
            if (!(key in body.data) && Array.isArray(current.data?.[key])) body.data[key]=current.data[key];
          }
          const next = { version: current.version + 1, updatedAt: new Date(now()).toISOString(), data: body.data };
          await store.saveData(user.id, next);
          return { conflict: false, saved: next };
        });

        if (result.conflict) {
          json(
            res,
            409,
            {
              error: { code: 'conflict', message: '云端已有更新的版本，请先处理冲突' },
              server: { version: result.current.version, updatedAt: result.current.updatedAt, data: result.current.data },
            },
            corsHeaders,
          );
          return;
        }
        json(res, 200, { version: result.saved.version, updatedAt: result.saved.updatedAt }, corsHeaders);
        return;
      }

      throw new ApiError(404, 'not_found', '接口不存在');
    } catch (err) {
      if (err instanceof ApiError) {
        const { headers = {}, ...extra } = err.extra || {};
        json(res, err.status, { error: { code: err.code, message: err.message }, ...extra }, { ...corsHeaders, ...headers });
        return;
      }
      console.error('[shiguang-api] unhandled error:', err);
      json(res, 500, { error: { code: 'internal_error', message: '服务器内部错误，请稍后重试' } }, corsHeaders);
    }
  }

  /** 每个用户一把锁：同一用户的写请求排队执行 */
  const userLocks = new Map();
  function withUserLock(userId, task) {
    const prev = userLocks.get(userId) || Promise.resolve();
    const run = prev.then(task, task);
    const cleanup = run.catch(() => undefined).then(() => {
      if (userLocks.get(userId) === cleanup) userLocks.delete(userId);
    });
    userLocks.set(userId, cleanup);
    return run;
  }

  const server = http.createServer((req, res) => {
    void handle(req, res);
  });
  server.store = store;

  // 定期清理过期会话（不阻止进程退出）
  const sweep = setInterval(() => store.purgeExpiredSessions(now()), 60 * 60 * 1000);
  sweep.unref?.();
  server.on('close', () => clearInterval(sweep));

  return server;
}
