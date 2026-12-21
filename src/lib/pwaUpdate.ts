/**
 * 网页版 / PWA 更新检测：
 * 每次构建都会给 sw.js 注入新的缓存版本号，浏览器发现 sw.js 内容变化后会安装新的 Service Worker；
 * 检测到新版本已就绪时通过回调通知界面显示「发现新版本，立即刷新」，用户点击后重新加载页面。
 */

let registration: ServiceWorkerRegistration | null = null;
let hadController = false;
let notifyReady: (() => void) | null = null;
let initialized = false;
let readyCount = 0;

function canUseServiceWorker(): boolean {
  if (!import.meta.env.PROD) return false;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  if (window.shiguang) return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
}

function markReady(): void {
  if (!hadController) return;
  readyCount += 1;
  notifyReady?.();
}

export async function initPwaUpdates(onReady: () => void): Promise<void> {
  notifyReady = onReady;
  if (initialized || !canUseServiceWorker()) return;
  initialized = true;
  hadController = !!navigator.serviceWorker.controller;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    registration = reg;

    const watch = (worker: ServiceWorker | null) => {
      if (!worker) return;
      if (worker.state === 'installed') {
        markReady();
        return;
      }
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed') markReady();
      });
    };
    if (reg.waiting) watch(reg.waiting);
    reg.addEventListener('updatefound', () => watch(reg.installing));

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) markReady();
    });

    // 每 30 分钟以及回到前台时主动检查一次 sw.js 是否有变化
    window.setInterval(() => {
      if (document.visibilityState === 'visible') void reg.update().catch(() => undefined);
    }, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void reg.update().catch(() => undefined);
    });
  } catch {
    /* Service Worker 注册失败不影响正常使用 */
  }
}

export type WebUpdateCheckResult = 'update' | 'latest' | 'unsupported';

/** 手动检查网页版更新：触发 registration.update()，等待新版本就绪 */
export async function checkWebUpdate(): Promise<WebUpdateCheckResult> {
  if (!registration) return 'unsupported';
  const before = readyCount;
  try {
    await registration.update();
    for (let i = 0; i < 20; i += 1) {
      const installing = registration.installing;
      // 新 Worker 采用 skipWaiting 时可能很快就激活完毕，installing / waiting 都会变回 null，
      // 因此同时用 readyCount 判断本次检查期间是否已收到「新版本就绪」信号
      if (readyCount > before || registration.waiting || (installing && installing.state === 'installed')) {
        if (readyCount === before) markReady();
        return 'update';
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    return 'latest';
  } catch {
    return 'latest';
  }
}
