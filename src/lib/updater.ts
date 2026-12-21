import type { UpdateState } from '../types';
import { APP_VERSION } from './appVersion';
import { getApiBase } from './cloud';

/**
 * 三端应用内更新的公共逻辑：
 * - 桌面端：主进程 electron-updater 驱动，渲染层通过 window.shiguang.update* 获取状态；
 * - 安卓端：读取服务器 /updates/android/version.json 比较 versionCode，应用内下载 APK 并调起系统安装器；
 * - 网页版 / PWA：检测到新的 Service Worker 后提示刷新（见 pwaUpdate.ts）。
 */

export function emptyUpdateState(platform: UpdateState['platform'], supported = false): UpdateState {
  return {
    platform,
    phase: 'idle',
    currentVersion: APP_VERSION,
    latestVersion: null,
    notes: null,
    progress: null,
    error: null,
    checkedAt: null,
    supported,
    message: null,
  };
}

/** 比较两个语义化版本号（忽略前缀 v，非数字部分按 0 处理）：a > b 返回正数 */
export function compareVersions(a: string, b: string): number {
  const pa = String(a || '')
    .replace(/^v/i, '')
    .split(/[.\-+]/)
    .map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '')
    .replace(/^v/i, '')
    .split(/[.\-+]/)
    .map((x) => parseInt(x, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

export interface AndroidUpdateFeed {
  versionName: string;
  versionCode: number;
  url: string;
  sha256: string | null;
  size: number | null;
  notes: string | null;
  publishedAt: string | null;
}

/** 更新源地址：localStorage 覆盖（测试 / 自建）> VITE_UPDATE_BASE > 同步服务器同域 /updates/android/version.json */
export function resolveAndroidFeedUrl(): string {
  try {
    const override = localStorage.getItem('shiguang-update-base');
    if (override && override.trim()) {
      const raw = override.trim();
      if (/version\.json(\?|$)/.test(raw)) return raw;
      return `${raw.replace(/\/+$/, '')}/updates/android/version.json`;
    }
  } catch {
    /* ignore */
  }
  const envBase = (import.meta.env.VITE_UPDATE_BASE as string | undefined) || '';
  if (envBase) {
    const raw = envBase.trim();
    if (/version\.json(\?|$)/.test(raw)) return raw;
    return `${raw.replace(/\/+$/, '')}/updates/android/version.json`;
  }
  const apiBase = getApiBase();
  if (apiBase) {
    try {
      return `${new URL(apiBase).origin}/updates/android/version.json`;
    } catch {
      /* ignore */
    }
  }
  return './updates/android/version.json';
}

/** 解析并校验安卓更新清单，相对地址按清单所在地址解析为绝对地址 */
export function parseAndroidFeed(raw: unknown, feedUrl: string): AndroidUpdateFeed | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const versionCode = Number(r.versionCode);
  const versionName = typeof r.versionName === 'string' ? r.versionName.trim() : '';
  const urlRaw = typeof r.url === 'string' ? r.url.trim() : '';
  if (!Number.isFinite(versionCode) || versionCode <= 0 || !versionName || !urlRaw) return null;
  let url = urlRaw;
  try {
    url = new URL(urlRaw, feedUrl).toString();
  } catch {
    return null;
  }
  return {
    versionName,
    versionCode,
    url,
    sha256: typeof r.sha256 === 'string' && r.sha256.trim() ? r.sha256.trim().toLowerCase() : null,
    size: Number.isFinite(Number(r.size)) ? Number(r.size) : null,
    notes: typeof r.notes === 'string' && r.notes.trim() ? r.notes.trim().slice(0, 1000) : null,
    publishedAt: typeof r.publishedAt === 'string' ? r.publishedAt : null,
  };
}

function describeUpdateError(err: unknown): string {
  const raw = String((err as Error)?.message || err || '未知错误');
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(raw)) return '无法连接到更新服务器，请检查网络后重试';
  if (/HTTP 404|404/.test(raw)) return '更新源尚未发布新版本（404）';
  if (/HTTP 5\d\d/.test(raw)) return '更新服务器暂时不可用，请稍后重试';
  return raw.length > 160 ? `${raw.slice(0, 160)}…` : raw;
}

let androidFeed: AndroidUpdateFeed | null = null;

interface UpdaterPlugin {
  downloadAndInstall(options: { url: string; fileName: string; sha256?: string | null }): Promise<{ started: boolean }>;
  addListener(event: string, cb: (data: { percent?: number }) => void): Promise<{ remove: () => Promise<void> }>;
}

async function getUpdaterPlugin(): Promise<UpdaterPlugin> {
  const { registerPlugin } = await import('@capacitor/core');
  return registerPlugin<UpdaterPlugin>('ShiguangUpdater');
}

/** 安卓端：读取 version.json，与当前 versionCode 比较 */
export async function checkAndroidUpdate(): Promise<UpdateState> {
  const base = emptyUpdateState('android', true);
  base.currentVersion = APP_VERSION;
  const checkedAt = new Date().toISOString();
  try {
    const { App } = await import('@capacitor/app');
    const info = await App.getInfo();
    base.currentVersion = info.version || APP_VERSION;
    const currentCode = parseInt(info.build, 10) || 0;
    const feedUrl = resolveAndroidFeedUrl();
    const res = await fetch(feedUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    // 优先用响应最终地址解析相对 APK 地址（fetch 的相对地址会解析为绝对地址）
    const feed = parseAndroidFeed(await res.json(), res.url || feedUrl);
    if (!feed) throw new Error('更新信息格式不正确');
    if (feed.versionCode > currentCode) {
      androidFeed = feed;
      return { ...base, phase: 'available', latestVersion: feed.versionName, notes: feed.notes, checkedAt };
    }
    androidFeed = null;
    return { ...base, phase: 'up-to-date', latestVersion: feed.versionName, checkedAt };
  } catch (err) {
    return { ...base, phase: 'error', error: describeUpdateError(err), checkedAt };
  }
}

/** 安卓端：应用内下载 APK 并调起系统安装器（同签名覆盖安装，数据保留） */
export async function installAndroidUpdate(
  onProgress?: (percent: number) => void,
): Promise<{ ok: boolean; error?: string }> {
  if (!androidFeed) return { ok: false, error: '请先检查更新' };
  try {
    const plugin = await getUpdaterPlugin();
    let listener: { remove: () => Promise<void> } | null = null;
    try {
      listener = await plugin.addListener('downloadProgress', (data) => {
        const percent = Math.max(0, Math.min(100, Math.round(Number(data?.percent) || 0)));
        onProgress?.(percent);
      });
    } catch {
      /* 进度监听失败不影响下载 */
    }
    try {
      await plugin.downloadAndInstall({
        url: androidFeed.url,
        fileName: `shiguang-android-${androidFeed.versionName}.apk`,
        sha256: androidFeed.sha256,
      });
      return { ok: true };
    } finally {
      if (listener) void listener.remove();
    }
  } catch (err) {
    const msg = String((err as Error)?.message || err || '');
    if (/NEED_INSTALL_PERMISSION|REQUEST_INSTALL_PACKAGES|canRequestPackageInstalls|未知应用/i.test(msg)) {
      return {
        ok: false,
        error: '已打开系统设置：请允许「拾光」安装未知应用，返回后再次点击「安装更新」即可',
      };
    }
    if (/HASH_MISMATCH|校验失败/i.test(msg)) return { ok: false, error: '安装包校验失败，请重试' };
    if (/DOWNLOAD_FAILED|下载失败/i.test(msg)) return { ok: false, error: '下载失败，请检查网络后重试' };
    return { ok: false, error: describeUpdateError(err) };
  }
}

/** 是否具备原生更新插件能力（安卓端） */
export async function hasNativeUpdater(): Promise<boolean> {
  try {
    const plugin = await getUpdaterPlugin();
    return !!plugin;
  } catch {
    return false;
  }
}
