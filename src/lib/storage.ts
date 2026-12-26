import type { AppData, DesktopApi, UpdateState } from '../types';
import { APP_VERSION } from './appVersion';
import { isNativeApp, nativeExport, nativeMinimize, nativeNotify, nativeOnBack, nativePlatform } from './native';

const STORAGE_KEY = 'shiguang-data-v1';
const USER_ID_RE = /^u_[a-z0-9]+$/;

/** 数据命名空间：游客使用原 key，登录用户按 userId 使用独立 key，互不串读 */
export function storageKey(userId?: string | null): string {
  if (userId && USER_ID_RE.test(userId)) return `${STORAGE_KEY}:${userId}`;
  return STORAGE_KEY;
}

function validateBackup(data: unknown): data is AppData {
  if (!data || typeof data !== 'object') return false;
  const d = data as Partial<AppData>;
  return Array.isArray(d.tasks) && Array.isArray(d.events) && Array.isArray(d.goals) && !!d.settings;
}

/** 非桌面端（网页 / 安卓）的默认更新状态；实际检查逻辑由 store 中的 updater 模块完成 */
function defaultUpdateState(platform: UpdateState['platform']): UpdateState {
  return {
    platform,
    phase: 'idle',
    currentVersion: APP_VERSION,
    latestVersion: null,
    notes: null,
    progress: null,
    error: null,
    checkedAt: null,
    supported: false,
    message: null,
  };
}

// Mirror the last accepted local snapshot so a stale background tab cannot
// overwrite more recent edits when it flushes on hide or unload.
const seen = new Map<string,string|null>();
export function acceptSnapshot(key:string,raw:string) { seen.set(key,raw); }
export function tabBase(key:string) { return seen.get(key); }

const webAdapter: DesktopApi = {
  isDesktop: false,
  platform: 'web',
  async loadData(userId) {
    try {
      const raw = localStorage.getItem(storageKey(userId));
      seen.set(storageKey(userId),raw);
      if (!raw) return null;
      return JSON.parse(raw) as AppData;
    } catch {
      return null;
    }
  },
  async saveData(data, userId) {
    try {
      const key=storageKey(userId);
      const encoded=JSON.stringify(data);
      const raw=localStorage.getItem(key);
      if(!isNativeApp() && seen.has(key) && raw && raw!==seen.get(key) && raw!==encoded) {
        window.dispatchEvent(new CustomEvent('shiguang-tab-change',{detail:key}));
        return {ok:true};
      }
      if(encoded!==raw) localStorage.setItem(key,encoded);
      seen.set(key,encoded);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  },
  async exportData(data) {
    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `拾光备份-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { ok: true, path: a.download };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  },
  async importData() {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json,.json';
      input.style.display = 'none';
      document.body.appendChild(input);
      let settled = false;
      const cleanup = () => {
        if (input.parentNode) input.parentNode.removeChild(input);
      };
      input.addEventListener('change', async () => {
        settled = true;
        const file = input.files?.[0];
        if (!file) {
          cleanup();
          resolve({ ok: false, canceled: true });
          return;
        }
        try {
          const text = await file.text();
          const data = JSON.parse(text);
          if (!validateBackup(data)) {
            cleanup();
            resolve({ ok: false, error: '文件格式不正确，不是有效的拾光备份。' });
            return;
          }
          cleanup();
          resolve({ ok: true, data, path: file.name });
        } catch (err) {
          cleanup();
          resolve({ ok: false, error: `读取失败：${String(err)}` });
        }
      });
      input.addEventListener('cancel', () => {
        if (!settled) {
          cleanup();
          resolve({ ok: false, canceled: true });
        }
      });
      input.click();
    });
  },
  async notify(payload) {
    try {
      if (typeof Notification === 'undefined') return { ok: false };
      if (Notification.permission === 'granted') {
        const n = new Notification(payload.title, { body: payload.body });
        n.onclick = () => window.focus();
        return { ok: true };
      }
      return { ok: false };
    } catch {
      return { ok: false };
    }
  },
  async minimize() {},
  async toggleMaximize() {
    return false;
  },
  async close() {},
  async isMaximized() {
    return false;
  },
  async resetBounds() {
    return false;
  },
  async getAppInfo(userId) {
    return {
      version: APP_VERSION,
      platform: 'web',
      dataPath: userId ? `浏览器本地存储（账号 ${userId} 的独立命名空间）` : '浏览器本地存储（localStorage）',
      isPackaged: false,
    };
  },
  async openDataFolder() {
    return false;
  },
  setCloseToTray() {},
  onMaximizedChange() {
    return () => {};
  },
  onQuickAdd() {
    return () => {};
  },
  onNotificationClick() {
    return () => {};
  },
  async getUpdateState() {
    return defaultUpdateState('web');
  },
  async checkUpdate() {
    return defaultUpdateState('web');
  },
  async installUpdate() {
    return { ok: false, error: '当前环境不支持应用内更新' };
  },
  onUpdateState() {
    return () => {};
  },
};

/** Android / iOS 原生端适配器：本地存储 + 原生分享导出 + 系统本地通知 + 返回键 */
const nativeAdapter: DesktopApi = {
  ...webAdapter,
  isDesktop: false,
  platform: nativePlatform(),
  async exportData(data) {
    return nativeExport(data);
  },
  async notify(payload) {
    return nativeNotify(payload);
  },
  async minimize() {
    await nativeMinimize();
  },
  async getAppInfo(userId) {
    return {
      version: APP_VERSION,
      platform: nativePlatform(),
      dataPath: userId ? `应用本地存储（账号 ${userId} 的独立命名空间）` : '应用本地存储（WebView localStorage）',
      isPackaged: true,
    };
  },
  async getUpdateState() {
    return defaultUpdateState('android');
  },
  onBackButton(cb) {
    return nativeOnBack(cb);
  },
};

export function getDesktop(): DesktopApi {
  if (window.shiguang) return window.shiguang;
  if (isNativeApp()) return nativeAdapter;
  return webAdapter;
}

export function isDesktopApp(): boolean {
  return !!window.shiguang?.isDesktop;
}

export function isNativeMobile(): boolean {
  return isNativeApp();
}
