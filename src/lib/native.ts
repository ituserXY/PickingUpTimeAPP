import type { AppData } from '../types';

/**
 * Android / iOS 原生能力封装（基于 Capacitor）。
 * 所有插件都通过动态 import 加载，浏览器与 Electron 端不会引入原生代码。
 */

function cap(): { isNativePlatform?: () => boolean; getPlatform?: () => string } | undefined {
  return (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } }).Capacitor;
}

export function isNativeApp(): boolean {
  const c = cap();
  try {
    return !!c && typeof c.isNativePlatform === 'function' && c.isNativePlatform();
  } catch {
    return false;
  }
}

export function nativePlatform(): 'android' | 'ios' {
  const c = cap();
  try {
    return c?.getPlatform?.() === 'ios' ? 'ios' : 'android';
  } catch {
    return 'android';
  }
}

function hashId(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i += 1) h = (Math.imul(31, h) + key.charCodeAt(i)) | 0;
  return (Math.abs(h) % 2147483000) + 1;
}

export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const current = await LocalNotifications.checkPermissions();
    if (current.display === 'granted') return true;
    const requested = await LocalNotifications.requestPermissions();
    return requested.display === 'granted';
  } catch {
    return false;
  }
}

export async function nativeInit(theme: 'light' | 'dark'): Promise<void> {
  await nativeSetStatusBarStyle(theme);
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  } catch {
    /* ignore */
  }
}

export async function nativeSetStatusBarStyle(theme: 'light' | 'dark'): Promise<void> {
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light });
  } catch {
    /* ignore */
  }
}

export async function nativeExport(data: AppData): Promise<{ ok: boolean; canceled?: boolean; path?: string; error?: string }> {
  try {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const stamp = new Date().toISOString().slice(0, 10);
    const fileName = `拾光备份-${stamp}.json`;
    await Filesystem.writeFile({
      path: fileName,
      data: JSON.stringify(data, null, 2),
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    const { uri } = await Filesystem.getUri({ path: fileName, directory: Directory.Cache });
    await Share.share({
      title: '导出拾光备份',
      text: '拾光数据备份文件',
      files: [uri],
      dialogTitle: '保存或分享备份文件',
    });
    return { ok: true, path: fileName };
  } catch (err) {
    const msg = String(err);
    if (/cancel/i.test(msg)) return { ok: false, canceled: true };
    return { ok: false, error: msg };
  }
}

export async function nativeNotify(payload: { title: string; body: string; id?: string }): Promise<{ ok: boolean }> {
  try {
    const ok = await ensureNotificationPermission();
    if (!ok) return { ok: false };
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.schedule({
      notifications: [
        {
          id: hashId(`now:${payload.id || ''}:${Date.now()}`),
          title: payload.title || '拾光',
          body: payload.body || '',
          schedule: { at: new Date(Date.now() + 600) },
        },
      ],
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/**
 * 把待办 / 日程的提醒预先调度为系统本地通知：
 * 即使 App 被切到后台或关闭，也能在到点时收到提醒（按时间保留最近 128 条，回到前台时补充）。
 */
let queue = Promise.resolve();
let scheduled = new Set<number>();
export function alreadyScheduled(key: string) { return scheduled.has(hashId(key)); }
export function syncScheduledReminders(data: AppData): Promise<void> {
  queue = queue.then(() => reconcile(data));
  return queue;
}
async function reconcile(data: AppData): Promise<void> {
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted' && (!data.settings.notifications || perm.display === 'denied' || !(await ensureNotificationPermission()))) return;

    const now = Date.now();

    const items: { id: number; title: string; body: string; at: Date }[] = [];

    for (const t of data.tasks) {
      if (t.completed || !t.dueDate || !t.dueTime || t.reminder === null) continue;
      const due = new Date(`${t.dueDate}T${t.dueTime}:00`).getTime();
      const at = due - t.reminder * 60000;
      if (!Number.isFinite(at) || at <= now) continue;
      items.push({
        id: hashId(`task:${t.id}:${t.dueDate}:${t.dueTime}:${t.reminder}`),
        title: '待办提醒',
        body: t.title,
        at: new Date(at),
      });
    }

    for (const e of data.events) {
      if (e.reminder === null) continue;
      const baseTime = e.allDay || !e.startTime ? '09:00' : e.startTime;
      const base = new Date(`${e.date}T${baseTime}:00`).getTime();
      const at = base - e.reminder * 60000;
      if (!Number.isFinite(at) || at <= now) continue;
      items.push({
        id: hashId(`event:${e.id}:${e.date}:${e.startTime || 'allday'}:${e.reminder}`),
        title: '日程提醒',
        body: `${e.title}${e.location ? ` · ${e.location}` : ''}`,
        at: new Date(at),
      });
    }

    const pending = await LocalNotifications.getPending();
    const wanted = data.settings.notifications
      ? items.sort((a,b) => a.at.getTime() - b.at.getTime()).slice(0, 128) : [];
    const ids = new Set(wanted.map(it => it.id));
    const obsolete = pending.notifications.filter(n => !ids.has(n.id) && (!n.schedule?.at || new Date(n.schedule.at).getTime() > now + 1000));
    const keep = wanted.filter(it => !pending.notifications.some(n =>
      n.id === it.id && n.body === it.body && n.title === it.title &&
      n.schedule?.at && new Date(n.schedule.at).getTime() === it.at.getTime()));
    if (obsolete.length) await LocalNotifications.cancel({ notifications: obsolete.map(({id}) => ({id})) });
    if (keep.length > 0) {
      await LocalNotifications.schedule({
        notifications: keep.map((it) => ({
          id: it.id,
          title: it.title,
          body: it.body,
          extra: { source: "planner" },
          schedule: { at: it.at },
        })),
      });
    }
    scheduled = ids;
  } catch {
    /* 原生提醒调度失败不影响应用内提醒 */
  }
}

export async function nativeMinimize(): Promise<void> {
  try {
    const { App } = await import('@capacitor/app');
    await App.minimizeApp();
  } catch {
    /* ignore */
  }
}

export function nativeOnBack(cb: () => void): () => void {
  let handle: { remove: () => Promise<void> } | null = null;
  let disposed = false;
  void import('@capacitor/app').then(async ({ App }) => {
    if (disposed) return;
    try {
      handle = await App.addListener('backButton', () => cb());
    } catch {
      /* ignore */
    }
  });
  return () => {
    disposed = true;
    if (handle) void handle.remove();
  };
}
