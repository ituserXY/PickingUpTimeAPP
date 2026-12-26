import type { AppData } from '../types';

export type Backup = { time: number; data: AppData; reason: string };
type Base = { version: number; data: AppData };
let db: Promise<IDBDatabase> | undefined;
async function connect() {
  return db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('shiguang-history', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('snapshots');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function read<T>(key: string): Promise<T | undefined> {
  const database = await connect();
  return new Promise((resolve, reject) => {
    const req = database.transaction('snapshots').objectStore('snapshots').get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function historyFor(id: string) { return read<Backup[]>('history:' + id); }
export function getBase(id: string) { return read<Base>('base:' + id); }
export async function rememberBase(id: string, version: number, data: AppData) {
  try {
    const database = await connect();
    database.transaction('snapshots','readwrite').objectStore('snapshots').put({version, data}, 'base:' + id);
  } catch { /* Missing baseline falls back to manual selection. */ }
}

export async function backup(id: string, data: AppData, reason = '自动备份') {
  const database = await connect();
  return new Promise<void>((resolve, reject) => {
    const tx = database.transaction('snapshots','readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    const store = tx.objectStore('snapshots');
    const key = 'history:' + id;
    const req = store.get(key);
    req.onsuccess = () => {
      const rows: Backup[] = req.result || [];
      const time = Date.now();
      if (reason === '自动备份' && rows[0] && time - rows[0].time < 3600000) return;
      store.put([{time, data, reason}, ...rows.slice(0, 9)], key);
    };
  });
}
