import {acceptSnapshot,storageKey,tabBase} from '../lib/storage';
import { mergeData } from '../lib/merge';
import { getBase, rememberBase, backup } from '../lib/history';
import { create } from 'zustand';
import type {
  AccentKey,
  AppData,
  CalendarEvent,
  CalendarMode,
  CloudSnapshot,
  CloudUser,
  ConfirmState,
  EventModalState,
  FocusSession,
  Goal,
  GoalModalState,
  Milestone,
  Settings,
  SyncStatus,
  Tag,
  Task,
  TaskFilters,
  TaskList,
  TaskModalState,
  ThemeMode,
  Toast,
  UpdateState,
  ViewId,
} from '../types';
import { COLOR_PALETTE } from '../lib/constants';
import { addMonthsStr, todayStr } from '../lib/date';
import { nextOccurrenceDate } from '../lib/recurrence';
import { createEmptyData, createGoalDefaults, createSeedData, DEFAULT_SETTINGS, normalizeData } from '../lib/seed';
import { getDesktop, isNativeMobile } from '../lib/storage';
import { checkAndroidUpdate, emptyUpdateState, installAndroidUpdate } from '../lib/updater';
import { checkWebUpdate } from '../lib/pwaUpdate';
import { APP_VERSION } from '../lib/appVersion';
import {
  CloudError,
  apiFetchData,
  apiLogin,
  apiLogout,
  apiPushData,
  apiRegister,
  apiUpdateProfile,
  describeCloudError,
  getApiBase,
  loadStoredAuth,
  saveStoredAuth,
  setApiBase,
  snapshotFromConflict,
} from '../lib/cloud';

export function uid(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export type FocusMode = 'focus' | 'shortBreak' | 'longBreak';

export interface FocusState {
  mode: FocusMode;
  running: boolean;
  remaining: number;
  endAt: number | null;
  taskId: string | null;
  cycle: number;
}

export type AuthMode = 'login' | 'register';

export interface ConflictState {
  server: CloudSnapshot;
}

interface AppStore {
  data: AppData;
  hydrated: boolean;
  activeView: ViewId;
  calendarDate: string;
  calendarMode: CalendarMode;
  sidebarCollapsed: boolean;
  searchOpen: boolean;
  quickAddOpen: boolean;
  taskModal: TaskModalState;
  taskDetailId: string | null;
  eventModal: EventModalState;
  goalModal: GoalModalState;
  goalDetailId: string | null;
  toasts: Toast[];
  filters: TaskFilters;
  focus: FocusState;
  confirm: ConfirmState;

  // ---------- 账号与同步 ----------
  /** 当前登录账号；null 表示游客模式（数据只在本机） */
  user: CloudUser | null;
  /** 登录令牌；会话过期后会清空但保留 user，便于提示重新登录 */
  token: string | null;
  /** 当前生效的服务器地址（空字符串 = 网页版同源 /api） */
  apiBase: string;
  authOpen: boolean;
  authMode: AuthMode;
  authNotice: string | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  /** 本机有尚未推送到云端的改动 */
  syncPending: boolean;
  /** 云端与本机同时有改动，等待用户选择保留哪一份 */
  conflict: ConflictState | null;
  /** 登录 / 注册成功后，云端为空且本机有游客数据，等待用户决定是否导入 */
  pendingImport: boolean;

  // ---------- 应用内更新 ----------
  update: UpdateState;
  setUpdateState: (patch: Partial<UpdateState>) => void;
  checkUpdate: () => Promise<void>;
  installUpdate: () => Promise<void>;

  hydrate: () => Promise<void>;
  setActiveView: (view: ViewId) => void;
  setCalendarDate: (date: string) => void;
  setCalendarMode: (mode: CalendarMode) => void;
  toggleSidebar: () => void;
  setSearchOpen: (open: boolean) => void;
  setQuickAddOpen: (open: boolean) => void;

  // ---------- 账号动作 ----------
  openAuth: (mode?: AuthMode, notice?: string | null) => void;
  closeAuth: () => void;
  setApiBaseUrl: (raw: string) => void;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (input: { email: string; password: string; nickname?: string }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  syncNow: () => Promise<void>;
  pushSync: () => Promise<void>;
  pullSync: () => Promise<void>;
  resolveConflict: (choice: 'cloud' | 'local') => Promise<void>;
  resolvePendingImport: (useLocal: boolean) => Promise<void>;
  updateProfile: (patch: { nickname?: string; currentPassword?: string; newPassword?: string }) => Promise<{ ok: boolean; error?: string }>;

  openTaskModal: (taskId?: string | null, defaults?: (Partial<Task> & { tagNames?: string[] }) | null) => void;
  closeTaskModal: () => void;
  openTaskDetail: (taskId: string | null) => void;
  openEventModal: (eventId?: string | null, defaults?: Partial<CalendarEvent> | null) => void;
  closeEventModal: () => void;
  openGoalModal: (goalId?: string | null, defaults?: Partial<Goal> | null) => void;
  closeGoalModal: () => void;
  openGoalDetail: (goalId: string | null) => void;

  setFilters: (patch: Partial<TaskFilters>) => void;
  resetFilters: () => void;

  addToast: (toast: Omit<Toast, 'id'>) => string;
  removeToast: (id: string) => void;
  askConfirm: (options: Omit<ConfirmState, 'open'>) => void;
  closeConfirm: () => void;

  addTask: (input: Partial<Task> & { title: string; tagNames?: string[] }) => string;
  updateTask: (id: string, patch: Partial<Task> & { tagNames?: string[] }) => void;
  deleteTask: (id: string) => void;
  toggleTask: (id: string) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  addSubtask: (taskId: string, title: string) => void;
  deleteSubtask: (taskId: string, subtaskId: string) => void;
  clearCompletedTasks: () => void;
  rescheduleTask: (taskId: string, dateStr: string | null) => void;
  reorderTasks: (activeId: string, overId: string) => void;

  addList: (name: string, color: string) => string;
  updateList: (id: string, patch: Partial<TaskList>) => void;
  deleteList: (id: string) => void;

  deleteTag: (id: string) => void;

  addEvent: (input: Partial<CalendarEvent> & { title: string; date: string }) => string;
  updateEvent: (id: string, patch: Partial<CalendarEvent>) => void;
  deleteEvent: (id: string) => void;

  addGoal: (input: Partial<Goal> & { title: string }) => string;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  deleteGoal: (id: string) => void;
  toggleGoalStatus: (id: string) => void;
  toggleMilestone: (goalId: string, milestoneId: string) => void;
  addMilestone: (goalId: string, title: string, dueDate?: string | null) => void;
  updateMilestone: (goalId: string, milestoneId: string, patch: Partial<Milestone>) => void;
  deleteMilestone: (goalId: string, milestoneId: string) => void;

  updateSettings: (patch: Partial<Settings>) => void;
  setTheme: (theme: ThemeMode) => void;
  setAccent: (accent: AccentKey) => void;

  setFocusMode: (mode: FocusMode) => void;
  setFocusTask: (taskId: string | null) => void;
  startFocus: () => void;
  pauseFocus: () => void;
  resetFocus: () => void;
  tickFocus: () => void;
  completeFocusInternal: () => void;
  skipFocus: () => void;
  focusOnTask: (taskId: string) => void;

  exportData: () => Promise<void>;
  importData: () => Promise<void>;
  resetToSeed: () => void;
  clearAllData: () => void;
}

const defaultFilters: TaskFilters = {
  status: 'all',
  listId: null,
  tag: null,
  priority: 'all',
  goalId: null,
  search: '',
};

export function focusDuration(mode: FocusMode, settings: Settings): number {
  if (mode === 'focus') return Math.max(1, settings.focusMinutes) * 60;
  if (mode === 'shortBreak') return Math.max(1, settings.shortBreakMinutes) * 60;
  return Math.max(1, settings.longBreakMinutes) * 60;
}

function initialFocus(settings: Settings): FocusState {
  return {
    mode: 'focus',
    running: false,
    remaining: focusDuration('focus', settings),
    endAt: null,
    taskId: null,
    cycle: 0,
  };
}

function resolveTags(existing: Tag[], names: string[]): { tags: Tag[]; ids: string[] } {
  const tags = [...existing];
  const ids: string[] = [];
  for (const rawName of names) {
    const name = rawName.replace(/^[#@]/, '').trim();
    if (!name) continue;
    let found = tags.find((t) => t.name === name);
    if (!found) {
      found = {
        id: uid('tag'),
        name,
        color: COLOR_PALETTE[(tags.length + 2) % COLOR_PALETTE.length].value,
      };
      tags.push(found);
    }
    if (!ids.includes(found.id)) ids.push(found.id);
  }
  return { tags, ids };
}

function calcGoalStatus(goal: Goal, milestones: Milestone[]): Goal['status'] {
  if (milestones.length > 0 && milestones.every((m) => m.done)) return 'completed';
  if (goal.status === 'completed') return 'active';
  return goal.status;
}

// ============================================================
// 账号同步辅助（模块级状态，单实例运行）
// ============================================================
interface SyncMeta {
  version: number;
  lastSyncedAt: string | null;
  dirty: boolean;
}
const SYNC_META_PREFIX = 'shiguang-sync-v1:';

let syncMeta: SyncMeta = { version: 0, lastSyncedAt: null, dirty: false };
/** 应用远端数据 / 切换命名空间时暂时屏蔽「本地已修改」标记，避免把远端数据又当成新改动推回去 */
let suppressDirty = false;
let pushTimer: number | null = null;
let retryTimer: number | null = null;
let syncInFlight = false;
let syncQueued = false;

function loadMeta(userId: string): SyncMeta {
  try {
    const raw = localStorage.getItem(SYNC_META_PREFIX + userId);
    if (!raw) return { version: 0, lastSyncedAt: null, dirty: false };
    const m = JSON.parse(raw) as Partial<SyncMeta>;
    return {
      version: typeof m.version === 'number' && m.version >= 0 ? m.version : 0,
      lastSyncedAt: typeof m.lastSyncedAt === 'string' ? m.lastSyncedAt : null,
      dirty: !!m.dirty,
    };
  } catch {
    return { version: 0, lastSyncedAt: null, dirty: false };
  }
}

function saveMeta(userId: string, meta: SyncMeta): void {
  try {
    localStorage.setItem(SYNC_META_PREFIX + userId, JSON.stringify(meta));
  } catch {
    /* ignore */
  }
}

function clearSyncTimers(): void {
  if (pushTimer !== null) {
    window.clearTimeout(pushTimer);
    pushTimer = null;
  }
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
}

/** 游客数据是否包含用户内容（用于决定登录后是否询问「导入本机数据」） */
function hasMeaningfulData(raw: AppData | null): boolean {
  if (!raw) return false;
  return (
    (raw.habits?.length ?? 0) + (raw.tasks?.length ?? 0) + (raw.events?.length ?? 0) + (raw.goals?.length ?? 0) + (raw.focusSessions?.length ?? 0) > 0
  );
}

/** 新账号的初始设置：沿用当前外观偏好，昵称使用账号昵称 */
function accountSettings(user: CloudUser, base: Settings, nickname?: string): Settings {
  const name = (nickname || user.nickname || base.userName || '拾光用户').trim().slice(0, 24);
  return {
    ...DEFAULT_SETTINGS,
    theme: base.theme,
    accent: base.accent,
    weekStart: base.weekStart,
    showLunar: base.showLunar,
    notifications: base.notifications,
    minimizeToTray: base.minimizeToTray,
    userName: name || '拾光用户',
  };
}

/** 应用一份数据到界面（不触发同步脏标记） */
function applyUserData(data: AppData): void {
  suppressDirty = true;
  try {
    const cur = useAppStore.getState();
    useAppStore.setState({
      data,
      focus: cur.focus.running ? cur.focus : initialFocus(data.settings),
      calendarDate: todayStr(),
      filters: { ...defaultFilters },
      taskDetailId: null,
      goalDetailId: null,
    });
  } finally {
    suppressDirty = false;
  }
}

/** 本地数据变化后：标记待同步并防抖推送 */
async function reconcileCloud(server: CloudSnapshot) {
  const current = useAppStore.getState();
  const id = current.user?.id;
  if (!id || !current.token) return;
  const base = await getBase(id).catch(() => undefined);
  const latest = useAppStore.getState();
  if (latest.token !== current.token || latest.user?.id !== id) return;
  if (server.data && base && base.version === syncMeta.version && server.version > base.version) {
    const remote = normalizeData(server.data);
    const merged = mergeData(normalizeData(base.data), normalizeData(latest.data), remote);
    if (merged) {
      syncMeta = { version: server.version, lastSyncedAt: server.updatedAt, dirty: true };
      void rememberBase(id, server.version, remote);
      useAppStore.setState({ data: merged, syncPending: true });
      schedulePush(200);
      latest.addToast({type:'success', title:'已合并其他设备上的改动'});
      return;
    }
  }
  useAppStore.setState({ conflict: { server }, syncStatus: 'conflict', syncError: null, syncPending: true });
}

function schedulePush(delay = 1200): void {
  const s = useAppStore.getState();
  if (!s.token || !s.user || s.pendingImport || s.conflict) return;
  syncMeta = { ...syncMeta, dirty: true };
  saveMeta(s.user.id, syncMeta);
  if (!s.syncPending) useAppStore.setState({ syncPending: true });
  if (pushTimer !== null) window.clearTimeout(pushTimer);
  pushTimer = window.setTimeout(() => {
    pushTimer = null;
    void useAppStore.getState().pushSync();
  }, delay);
}

function scheduleRetry(): void {
  if (retryTimer !== null) return;
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    const s = useAppStore.getState();
    if (s.token && s.user && !s.conflict && !s.pendingImport) void s.syncNow();
  }, 15000);
}

/** 令牌失效：保留本机数据与账号显示，引导重新登录 */
function expireSession(): void {
  saveStoredAuth(null);
  clearSyncTimers();
  syncQueued = false;
  useAppStore.setState({
    token: null,
    syncStatus: 'error',
    syncError: '登录已过期，请重新登录',
    syncPending: syncMeta.dirty,
    authOpen: true,
    authMode: 'login',
    authNotice: '登录已过期，请重新登录后继续同步（本机数据不会丢失）',
  });
}

function handleSyncError(err: unknown): void {
  if (err instanceof CloudError && err.status === 401) {
    expireSession();
    return;
  }
  useAppStore.setState({ syncStatus: 'error', syncError: describeCloudError(err), syncPending: syncMeta.dirty });
  scheduleRetry();
}

export const useAppStore = create<AppStore>((set, get) => {
  /** 登录 / 注册成功后：切换数据命名空间 → 拉取云端 → 决定采用云端 / 推送本机 / 询问导入 */
  async function completeAuth(auth: { token: string; user: CloudUser }, opts: { isRegister: boolean; nickname?: string }) {
    const prev = get();
    // 1) 先把切换前的数据（游客或上一账号）落盘，保证不丢
    await getDesktop().saveData(prev.data, prev.user?.id ?? null);
    clearSyncTimers();
    syncInFlight = false;
    syncQueued = false;

    // 2) 保存登录态
    saveStoredAuth(auth);
    set({
      token: auth.token,
      user: auth.user,
      apiBase: getApiBase(),
      authOpen: false,
      authNotice: null,
      conflict: null,
      pendingImport: false,
      syncError: null,
      syncStatus: 'syncing',
      syncPending: false,
      lastSyncedAt: null,
    });

    // 3) 该账号在本机的独立缓存与同步元数据
    const persistAccount = async () => {
      await getDesktop().saveData(get().data, auth.user.id);
    };
    const localRaw = await getDesktop().loadData(auth.user.id);
    const local = localRaw ? normalizeData(localRaw) : null;
    let meta = loadMeta(auth.user.id);

    // 4) 拉取云端快照
    let snap: CloudSnapshot;
    try {
      snap = await apiFetchData(auth.token);
    } catch (err) {
      if (err instanceof CloudError && err.status === 401) {
        expireSession();
        return;
      }
      // 网络不可用：先用本地缓存（没有则空白账号）离线工作，稍后重试
      if (local) {
        applyUserData(local);
        syncMeta = { ...meta, dirty: true };
      } else {
        applyUserData(createEmptyData(accountSettings(auth.user, get().data.settings, opts.nickname)));
        syncMeta = { version: 0, lastSyncedAt: null, dirty: true };
      }
      saveMeta(auth.user.id, syncMeta);
      await persistAccount();
      set({ syncStatus: 'error', syncError: describeCloudError(err), syncPending: true, lastSyncedAt: syncMeta.lastSyncedAt });
      scheduleRetry();
      return;
    }

    if (snap.data) {
      if (!local || !meta.dirty) void rememberBase(auth.user.id, snap.version, snap.data);
      // 账号云端已有数据
      if (!local) {
        // 本机没有缓存（新设备）：采用云端
        applyUserData(normalizeData(snap.data));
        syncMeta = { version: snap.version, lastSyncedAt: snap.updatedAt, dirty: false };
        saveMeta(auth.user.id, syncMeta);
        await persistAccount();
        set({ syncStatus: 'synced', syncError: null, lastSyncedAt: snap.updatedAt, syncPending: false });
        return;
      }
      syncMeta = meta;
      applyUserData(local);
      if (meta.dirty) {
        if (meta.version === snap.version) {
          await get().pushSync();
          await persistAccount();
        } else {
          await persistAccount();
          await reconcileCloud(snap);
        }
      } else if (meta.version !== snap.version) {
        applyUserData(normalizeData(snap.data));
        syncMeta = { version: snap.version, lastSyncedAt: snap.updatedAt, dirty: false };
        saveMeta(auth.user.id, syncMeta);
        await persistAccount();
        set({ syncStatus: 'synced', syncError: null, lastSyncedAt: snap.updatedAt, syncPending: false });
      } else {
        meta = { ...meta, lastSyncedAt: snap.updatedAt };
        saveMeta(auth.user.id, meta);
        set({ syncStatus: 'synced', syncError: null, lastSyncedAt: snap.updatedAt, syncPending: false });
      }
      return;
    }

    // 云端还没有该账号的数据（首次同步）
    if (local) {
      applyUserData(local);
      syncMeta = { ...meta, dirty: true };
      saveMeta(auth.user.id, syncMeta);
      await get().pushSync();
      await persistAccount();
      return;
    }
    const guestRaw = await getDesktop().loadData(null);
    if (hasMeaningfulData(guestRaw)) {
      // 保持当前界面（游客数据）不变，等待用户选择是否导入
      syncMeta = { version: 0, lastSyncedAt: null, dirty: false };
      set({ pendingImport: true, syncStatus: 'idle', syncPending: false });
      if (opts.isRegister && opts.nickname) {
        suppressDirty = true;
        set({ data: { ...get().data, settings: { ...get().data.settings, userName: opts.nickname.trim().slice(0, 24) } } });
        suppressDirty = false;
      }
      return;
    }
    // 全新账号且本机没有游客数据：从空白开始
    applyUserData(createEmptyData(accountSettings(auth.user, get().data.settings, opts.nickname)));
    syncMeta = { version: 0, lastSyncedAt: null, dirty: true };
    saveMeta(auth.user.id, syncMeta);
    await get().pushSync();
    await persistAccount();
  }

  return {
    data: createEmptyData(),
    hydrated: false,
    activeView: 'today',
    calendarDate: todayStr(),
    calendarMode: 'month',
    sidebarCollapsed: false,
    searchOpen: false,
    quickAddOpen: false,
    taskModal: { open: false, taskId: null, defaults: null },
    taskDetailId: null,
    eventModal: { open: false, eventId: null, defaults: null },
    goalModal: { open: false, goalId: null, defaults: null },
    goalDetailId: null,
    toasts: [],
    filters: { ...defaultFilters },
    focus: initialFocus(DEFAULT_SETTINGS),
    confirm: { open: false, title: '', message: '', onConfirm: () => {} },

    // ---------- 账号初始状态 ----------
    user: null,
    token: null,
    apiBase: getApiBase(),
    authOpen: false,
    authMode: 'login',
    authNotice: null,
    syncStatus: 'idle',
    syncError: null,
    lastSyncedAt: null,
    syncPending: false,
    conflict: null,
    pendingImport: false,

    // ---------- 应用内更新初始状态 ----------
    update: { ...emptyUpdateState('web'), currentVersion: APP_VERSION },

    hydrate: async () => {
      const stored = loadStoredAuth();
      const apiBase = getApiBase();
      if (stored) {
        syncMeta = loadMeta(stored.user.id);
        const raw = await getDesktop().loadData(stored.user.id);
        if (!raw) syncMeta = { version: 0, dirty: false, lastSyncedAt: null };
        const data = raw ? normalizeData(raw) : createEmptyData(accountSettings(stored.user, DEFAULT_SETTINGS, stored.user.nickname));
        suppressDirty = true;
        set({
          data,
          hydrated: true,
          calendarDate: todayStr(),
          focus: initialFocus(data.settings),
          user: stored.user,
          token: stored.token,
          apiBase,
          syncPending: syncMeta.dirty,
          lastSyncedAt: syncMeta.lastSyncedAt,
        });
        suppressDirty = false;
        // 后台与云端对齐（不阻塞首屏）
        window.setTimeout(() => {
          void get().syncNow();
        }, 400);
        return;
      }
      const raw = await getDesktop().loadData(null);
      const data = raw ? normalizeData(raw) : createSeedData();
      syncMeta = { version: 0, lastSyncedAt: null, dirty: false };
      suppressDirty = true;
      set({
        data,
        hydrated: true,
        calendarDate: todayStr(),
        focus: initialFocus(data.settings),
        apiBase,
        user: null,
        token: null,
        syncStatus: 'idle',
        syncPending: false,
      });
      suppressDirty = false;
    },

    // ---------- 应用内更新动作 ----------
    setUpdateState: (patch) => set((s) => ({ update: { ...s.update, ...patch } })),

    checkUpdate: async () => {
      const desktop = getDesktop();
      if (desktop.isDesktop && desktop.checkUpdate) {
        set({ update: { ...get().update, platform: 'desktop', phase: 'checking', error: null } });
        try {
          const next = await desktop.checkUpdate();
          set({ update: next });
        } catch (err) {
          set({ update: { ...get().update, phase: 'error', error: String(err), checkedAt: new Date().toISOString() } });
        }
        return;
      }
      if (isNativeMobile()) {
        set({ update: { ...emptyUpdateState('android', true), phase: 'checking', currentVersion: APP_VERSION } });
        const res = await checkAndroidUpdate();
        set({ update: res });
        return;
      }
      // 网页版 / PWA
      set({ update: { ...emptyUpdateState('web', true), phase: 'checking', currentVersion: APP_VERSION } });
      const res = await checkWebUpdate();
      const checkedAt = new Date().toISOString();
      if (res === 'update') {
        set({ update: { ...get().update, phase: 'web-ready', checkedAt } });
      } else if (res === 'latest') {
        set({ update: { ...get().update, phase: 'up-to-date', checkedAt, latestVersion: APP_VERSION } });
      } else {
        set({
          update: {
            ...get().update,
            phase: 'unsupported',
            supported: false,
            message: '当前环境不支持检测网页版更新（开发模式或未启用 Service Worker）',
            checkedAt,
          },
        });
      }
    },

    installUpdate: async () => {
      const st = get();
      const desktop = getDesktop();
      if (desktop.isDesktop && desktop.installUpdate) {
        if (st.update.phase !== 'downloaded') return;
        const res = await desktop.installUpdate();
        if (!res.ok) set({ update: { ...get().update, error: res.error || '安装更新失败' } });
        return;
      }
      if (isNativeMobile()) {
        if (!['available', 'error', 'downloaded'].includes(st.update.phase)) return;
        set({ update: { ...st.update, phase: 'downloading', progress: 0, error: null } });
        const res = await installAndroidUpdate((percent) => {
          set((s) => ({ update: { ...s.update, phase: 'downloading', progress: percent } }));
        });
        if (res.ok) {
          set({ update: { ...get().update, phase: 'downloaded', progress: 100, error: null } });
        } else {
          set({ update: { ...get().update, phase: 'available', progress: null, error: res.error || '更新失败' } });
        }
        return;
      }
      if (st.update.phase === 'web-ready') {
        window.location.reload();
      }
    },

  setActiveView: (view) => set({ activeView: view }),
  setCalendarDate: (date) => set({ calendarDate: date }),
  setCalendarMode: (mode) => set({ calendarMode: mode }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSearchOpen: (open) => set({ searchOpen: open }),
  setQuickAddOpen: (open) => set({ quickAddOpen: open }),

  openTaskModal: (taskId = null, defaults = null) => set({ taskModal: { open: true, taskId, defaults } }),
  closeTaskModal: () => set({ taskModal: { open: false, taskId: null, defaults: null } }),
  openTaskDetail: (taskId) => set({ taskDetailId: taskId }),
  openEventModal: (eventId = null, defaults = null) => set({ eventModal: { open: true, eventId, defaults } }),
  closeEventModal: () => set({ eventModal: { open: false, eventId: null, defaults: null } }),
  openGoalModal: (goalId = null, defaults = null) => set({ goalModal: { open: true, goalId, defaults } }),
  closeGoalModal: () => set({ goalModal: { open: false, goalId: null, defaults: null } }),
  openGoalDetail: (goalId) => set({ goalDetailId: goalId }),

  setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
  resetFilters: () => set({ filters: { ...defaultFilters } }),

  addToast: (toast) => {
    const id = uid('toast');
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }].slice(-4) }));
    const duration = toast.type === 'reminder' ? 8000 : 3800;
    window.setTimeout(() => {
      get().removeToast(id);
    }, duration);
    return id;
  },
  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  askConfirm: (options) => set({ confirm: { ...options, open: true } }),
  closeConfirm: () => set((s) => ({ confirm: { ...s.confirm, open: false } })),

  addTask: (input) => {
    const state = get();
    const id = uid('task');
    const now = new Date().toISOString();
    const { tagNames, ...rest } = input;
    const resolved = tagNames ? resolveTags(state.data.tags, tagNames) : { tags: state.data.tags, ids: [] };
    const listExists = state.data.lists.some((l) => l.id === rest.listId);
    const minOrder = state.data.tasks.reduce((min, t) => Math.min(min, t.order), 0);
    const task: Task = {
      id,
      title: rest.title.trim() || '未命名待办',
      notes: rest.notes ?? '',
      listId: listExists && rest.listId ? rest.listId : 'list-inbox',
      tags: rest.tags ?? resolved.ids,
      priority: rest.priority ?? 'none',
      dueDate: rest.dueDate ?? null,
      dueTime: rest.dueTime ?? null,
      reminder: rest.reminder ?? null,
      completed: rest.completed ?? false,
      completedAt: rest.completed ? now : null,
      createdAt: now,
      updatedAt: now,
      subtasks: rest.subtasks ?? [],
      recurrence: rest.recurrence ?? { type: 'none' },
      goalId: rest.goalId ?? null,
      order: rest.order ?? minOrder - 1,
    };
    set({
      data: {
        ...state.data,
        tags: resolved.tags,
        tasks: [task, ...state.data.tasks],
      },
    });
    return id;
  },

  updateTask: (id, patch) => {
    const state = get();
    const { tagNames, ...rest } = patch;
    let tags = state.data.tags;
    let nextTags = rest.tags;
    if (tagNames) {
      const resolved = resolveTags(state.data.tags, tagNames);
      tags = resolved.tags;
      nextTags = resolved.ids;
    }
    const now = new Date().toISOString();
    set({
      data: {
        ...state.data,
        tags,
        tasks: state.data.tasks.map((t) =>
          t.id === id ? { ...t, ...rest, ...(nextTags ? { tags: nextTags } : {}), updatedAt: now } : t,
        ),
      },
    });
  },

  deleteTask: (id) => {
    const state = get();
    const task = state.data.tasks.find(t => t.id === id);
    if (!task) return;
    const trash = [{ ...task, deletedAt: new Date().toISOString() }, ...(state.data.trash || [])].slice(0,100);
    set({
      data: { ...state.data, trash, tasks: state.data.tasks.filter((t) => t.id !== id) },
      taskDetailId: state.taskDetailId === id ? null : state.taskDetailId,
    });
  },

  toggleTask: (id) => {
    const state = get();
    const task = state.data.tasks.find((t) => t.id === id);
    if (!task) return;
    const now = new Date().toISOString();
    let tasks = state.data.tasks.map((t) => {
      if (t.id !== id) return t;
      return {
        ...t,
        completed: !t.completed,
        completedAt: !t.completed ? now : null,
        updatedAt: now,
      };
    });

    if (!task.completed && task.recurrence.type !== 'none') {
      const minOrder = tasks.reduce((min, t) => Math.min(min, t.order), 0);
      const nextDate = nextOccurrenceDate(task.dueDate, task.recurrence);
      const clone: Task = {
        ...task,
        id: uid('task'),
        dueDate: nextDate,
        completed: false,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
        subtasks: task.subtasks.map((s) => ({ ...s, id: uid('sub'), done: false })),
        order: minOrder - 1,
      };
      tasks = [clone, ...tasks];
    }

    set({ data: { ...state.data, tasks } });
    if (!task.completed) {
      get().addToast({
        type: 'success',
        title: task.recurrence.type !== 'none' ? '已完成，并生成下一次待办' : '又完成了一件，真不错',
        message: task.title,
      });
    }
  },

  toggleSubtask: (taskId, subtaskId) => {
    const state = get();
    const now = new Date().toISOString();
    set({
      data: {
        ...state.data,
        tasks: state.data.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s)),
                updatedAt: now,
              }
            : t,
        ),
      },
    });
  },

  addSubtask: (taskId, title) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const state = get();
    const now = new Date().toISOString();
    set({
      data: {
        ...state.data,
        tasks: state.data.tasks.map((t) =>
          t.id === taskId
            ? { ...t, subtasks: [...t.subtasks, { id: uid('sub'), title: trimmed, done: false }], updatedAt: now }
            : t,
        ),
      },
    });
  },

  deleteSubtask: (taskId, subtaskId) => {
    const state = get();
    const now = new Date().toISOString();
    set({
      data: {
        ...state.data,
        tasks: state.data.tasks.map((t) =>
          t.id === taskId
            ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId), updatedAt: now }
            : t,
        ),
      },
    });
  },

  clearCompletedTasks: () => {
    const state = get();
    const removed = state.data.tasks.filter((t) => t.completed).length;
    const deletedAt = new Date().toISOString();
    const trash = [...state.data.tasks.filter(t => t.completed).map(t => ({...t, deletedAt})), ...(state.data.trash || [])].slice(0,100);
    set({ data: { ...state.data, trash, tasks: state.data.tasks.filter((t) => !t.completed) } });
    if (removed > 0) {
      get().addToast({ type: 'success', title: `已清理 ${removed} 项已完成待办` });
    }
  },

  rescheduleTask: (taskId, dateStr) => {
    const state = get();
    const now = new Date().toISOString();
    set({
      data: {
        ...state.data,
        tasks: state.data.tasks.map((t) =>
          t.id === taskId ? { ...t, dueDate: dateStr, updatedAt: now } : t,
        ),
      },
    });
  },

  reorderTasks: (activeId, overId) => {
    if (activeId === overId) return;
    const state = get();
    const incomplete = state.data.tasks.filter((t) => !t.completed).sort((a, b) => a.order - b.order);
    const from = incomplete.findIndex((t) => t.id === activeId);
    const to = incomplete.findIndex((t) => t.id === overId);
    if (from < 0 || to < 0) return;
    const reordered = [...incomplete];
    const [moved] = reordered.splice(from, 1);
    reordered.splice(to, 0, moved);
    const orderMap = new Map(reordered.map((t, i) => [t.id, i]));
    set({
      data: {
        ...state.data,
        tasks: state.data.tasks.map((t) => (orderMap.has(t.id) ? { ...t, order: orderMap.get(t.id)! } : t)),
      },
    });
  },

  addList: (name, color) => {
    const state = get();
    const id = uid('list');
    const order = state.data.lists.reduce((max, l) => Math.max(max, l.order), 0) + 1;
    set({
      data: { ...state.data, lists: [...state.data.lists, { id, name: name.trim(), color, order }] },
    });
    return id;
  },

  updateList: (id, patch) => {
    const state = get();
    set({
      data: { ...state.data, lists: state.data.lists.map((l) => (l.id === id ? { ...l, ...patch } : l)) },
    });
  },

  deleteList: (id) => {
    if (id === 'list-inbox') return;
    const state = get();
    set({
      data: {
        ...state.data,
        lists: state.data.lists.filter((l) => l.id !== id),
        tasks: state.data.tasks.map((t) => (t.listId === id ? { ...t, listId: 'list-inbox' } : t)),
      },
      filters: state.filters.listId === id ? { ...state.filters, listId: null } : state.filters,
    });
    get().addToast({ type: 'info', title: '清单已删除，其中的待办已移至收件箱' });
  },

  deleteTag: (id) => {
    const state = get();
    set({
      data: {
        ...state.data,
        tags: state.data.tags.filter((t) => t.id !== id),
        tasks: state.data.tasks.map((t) => ({ ...t, tags: t.tags.filter((tagId) => tagId !== id) })),
      },
      filters: state.filters.tag === id ? { ...state.filters, tag: null } : state.filters,
    });
  },

  addEvent: (input) => {
    const state = get();
    const id = uid('ev');
    const now = new Date().toISOString();
    const allDay = input.allDay ?? false;
    const event: CalendarEvent = {
      id,
      title: input.title.trim() || '未命名日程',
      notes: input.notes ?? '',
      date: input.date,
      startTime: allDay ? null : input.startTime ?? '09:00',
      endTime: allDay ? null : input.endTime ?? '10:00',
      allDay,
      color: input.color ?? '#E26345',
      location: input.location ?? '',
      reminder: input.reminder === undefined ? 15 : input.reminder,
      goalId: input.goalId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    set({ data: { ...state.data, events: [...state.data.events, event] } });
    return id;
  },

  updateEvent: (id, patch) => {
    const state = get();
    const now = new Date().toISOString();
    set({
      data: {
        ...state.data,
        events: state.data.events.map((e) => (e.id === id ? { ...e, ...patch, updatedAt: now } : e)),
      },
    });
  },

  deleteEvent: (id) => {
    const state = get();
    set({ data: { ...state.data, events: state.data.events.filter((e) => e.id !== id) } });
  },

  addGoal: (input) => {
    const state = get();
    const id = uid('goal');
    const now = new Date().toISOString();
    const defaults = createGoalDefaults(input.type ?? 'short');
    const goal: Goal = {
      id,
      title: input.title.trim() || '未命名目标',
      description: input.description ?? '',
      type: input.type ?? defaults.type ?? 'short',
      parentId: input.parentId ?? null,
      category: input.category ?? defaults.category ?? '其他',
      color: input.color ?? defaults.color ?? '#E26345',
      startDate: input.startDate ?? defaults.startDate ?? todayStr(),
      targetDate: input.targetDate ?? defaults.targetDate ?? addMonthsStr(todayStr(), 1),
      status: input.status ?? 'active',
      milestones: input.milestones ?? [],
      createdAt: now,
      updatedAt: now,
    };
    set({ data: { ...state.data, goals: [goal, ...state.data.goals] } });
    return id;
  },

  updateGoal: (id, patch) => {
    const state = get();
    const now = new Date().toISOString();
    set({
      data: {
        ...state.data,
        goals: state.data.goals.map((g) => (g.id === id ? { ...g, ...patch, updatedAt: now } : g)),
      },
    });
  },

  deleteGoal: (id) => {
    const state = get();
    set({
      data: {
        ...state.data,
        goals: state.data.goals
          .filter((g) => g.id !== id)
          .map((g) => (g.parentId === id ? { ...g, parentId: null } : g)),
        tasks: state.data.tasks.map((t) => (t.goalId === id ? { ...t, goalId: null } : t)),
      },
      goalDetailId: state.goalDetailId === id ? null : state.goalDetailId,
    });
  },

  toggleGoalStatus: (id) => {
    const state = get();
    const goal = state.data.goals.find((g) => g.id === id);
    if (!goal) return;
    const nextStatus: Goal['status'] = goal.status === 'completed' ? 'active' : 'completed';
    const now = new Date().toISOString();
    set({
      data: {
        ...state.data,
        goals: state.data.goals.map((g) => (g.id === id ? { ...g, status: nextStatus, updatedAt: now } : g)),
      },
    });
    get().addToast({
      type: 'success',
      title: nextStatus === 'completed' ? `目标「${goal.title}」已达成` : '目标已重新激活',
    });
  },

  toggleMilestone: (goalId, milestoneId) => {
    const state = get();
    const goal = state.data.goals.find((g) => g.id === goalId);
    if (!goal) return;
    const now = new Date().toISOString();
    const nextMilestones = goal.milestones.map((m) => (m.id === milestoneId ? { ...m, done: !m.done } : m));
    const nextStatus = calcGoalStatus(goal, nextMilestones);
    set({
      data: {
        ...state.data,
        goals: state.data.goals.map((g) =>
          g.id === goalId ? { ...g, milestones: nextMilestones, status: nextStatus, updatedAt: now } : g,
        ),
      },
    });
    if (nextStatus === 'completed' && goal.status !== 'completed') {
      get().addToast({ type: 'success', title: `太棒了，目标「${goal.title}」全部里程碑达成！` });
    }
  },

  addMilestone: (goalId, title, dueDate = null) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const state = get();
    const now = new Date().toISOString();
    set({
      data: {
        ...state.data,
        goals: state.data.goals.map((g) =>
          g.id === goalId
            ? {
                ...g,
                status: g.status === 'completed' ? 'active' : g.status,
                milestones: [...g.milestones, { id: uid('ms'), title: trimmed, done: false, dueDate }],
                updatedAt: now,
              }
            : g,
        ),
      },
    });
  },

  updateMilestone: (goalId, milestoneId, patch) => {
    const state = get();
    const now = new Date().toISOString();
    set({
      data: {
        ...state.data,
        goals: state.data.goals.map((g) =>
          g.id === goalId
            ? {
                ...g,
                milestones: g.milestones.map((m) => (m.id === milestoneId ? { ...m, ...patch } : m)),
                updatedAt: now,
              }
            : g,
        ),
      },
    });
  },

  deleteMilestone: (goalId, milestoneId) => {
    const state = get();
    const goal = state.data.goals.find((g) => g.id === goalId);
    if (!goal) return;
    const now = new Date().toISOString();
    const nextMilestones = goal.milestones.filter((m) => m.id !== milestoneId);
    const nextStatus = calcGoalStatus(goal, nextMilestones);
    set({
      data: {
        ...state.data,
        goals: state.data.goals.map((g) =>
          g.id === goalId ? { ...g, milestones: nextMilestones, status: nextStatus, updatedAt: now } : g,
        ),
      },
    });
  },

  updateSettings: (patch) => {
    const state = get();
    const nextSettings = { ...state.data.settings, ...patch };
    let nextFocus = state.focus;
    const oldDuration = focusDuration(state.focus.mode, state.data.settings);
    const newDuration = focusDuration(state.focus.mode, nextSettings);
    if (!state.focus.running && state.focus.remaining === oldDuration && oldDuration !== newDuration) {
      nextFocus = { ...state.focus, remaining: newDuration };
    }
    set({ data: { ...state.data, settings: nextSettings }, focus: nextFocus });
  },

  setTheme: (theme) => get().updateSettings({ theme }),
  setAccent: (accent) => get().updateSettings({ accent }),

  setFocusMode: (mode) => {
    const state = get();
    if (state.focus.running) {
      get().addToast({ type: 'info', title: '请先暂停当前计时，再切换模式' });
      return;
    }
    set({
      focus: {
        ...state.focus,
        mode,
        remaining: focusDuration(mode, state.data.settings),
        endAt: null,
        running: false,
      },
    });
  },

  setFocusTask: (taskId) => set((s) => ({ focus: { ...s.focus, taskId } })),

  startFocus: () => {
    const state = get();
    if (state.focus.running) return;
    const remaining = state.focus.remaining > 0 ? state.focus.remaining : focusDuration(state.focus.mode, state.data.settings);
    set({
      focus: {
        ...state.focus,
        running: true,
        remaining,
        endAt: Date.now() + remaining * 1000,
      },
    });
  },

  pauseFocus: () => {
    const state = get();
    if (!state.focus.running) return;
    const remaining = state.focus.endAt ? Math.max(0, Math.ceil((state.focus.endAt - Date.now()) / 1000)) : state.focus.remaining;
    set({ focus: { ...state.focus, running: false, remaining, endAt: null } });
  },

  resetFocus: () => {
    const state = get();
    set({
      focus: {
        ...state.focus,
        running: false,
        endAt: null,
        remaining: focusDuration(state.focus.mode, state.data.settings),
      },
    });
  },

  tickFocus: () => {
    const state = get();
    if (!state.focus.running || !state.focus.endAt) return;
    const remaining = Math.max(0, Math.ceil((state.focus.endAt - Date.now()) / 1000));
    if (remaining <= 0) {
      get().completeFocusInternal();
    } else if (remaining !== state.focus.remaining) {
      set({ focus: { ...state.focus, remaining } });
    }
  },

  completeFocusInternal: () => {
    const state = get();
    const { focus, data } = state;
    const mode = focus.mode;
    const duration = focusDuration(mode, data.settings);
    const now = new Date();
    let sessions = data.focusSessions;
    let cycle = focus.cycle;
    let title = '';
    let message = '';

    if (mode === 'focus') {
      const task = focus.taskId ? data.tasks.find((t) => t.id === focus.taskId) : null;
      const session: FocusSession = {
        id: uid('focus'),
        taskId: task?.id ?? null,
        taskTitle: task?.title ?? '自由专注',
        startedAt: new Date(now.getTime() - duration * 1000).toISOString(),
        endedAt: now.toISOString(),
        minutes: Math.round(duration / 60),
        mode: 'focus',
      };
      sessions = [...data.focusSessions, session];
      cycle = focus.cycle + 1;
      title = '这一轮专注完成';
      message = `已专注 ${Math.round(duration / 60)} 分钟，起身活动一下吧。`;
    } else {
      title = '休息结束';
      message = '准备好了吗？开始下一轮专注吧。';
    }

    const nextMode: FocusMode = mode === 'focus' ? (cycle % 4 === 0 ? 'longBreak' : 'shortBreak') : 'focus';
    set({
      data: { ...data, focusSessions: sessions },
      focus: {
        ...focus,
        mode: nextMode,
        running: false,
        endAt: null,
        cycle,
        remaining: focusDuration(nextMode, data.settings),
      },
    });

    state.addToast({ type: 'success', title, message });
    if (data.settings.notifications) {
      void getDesktop().notify({ title: `拾光 · ${title}`, body: message, id: 'focus' });
    }
    if (data.settings.autoStartBreak && nextMode !== 'focus') {
      window.setTimeout(() => {
        get().startFocus();
      }, 800);
    }
  },

  skipFocus: () => {
    const state = get();
    const mode = state.focus.mode;
    const nextMode: FocusMode = mode === 'focus' ? (state.focus.cycle % 4 === 3 ? 'longBreak' : 'shortBreak') : 'focus';
    set({
      focus: {
        ...state.focus,
        mode: nextMode,
        running: false,
        endAt: null,
        remaining: focusDuration(nextMode, state.data.settings),
      },
    });
  },

  focusOnTask: (taskId) => {
    const state = get();
    set({
      activeView: 'focus',
      focus: {
        ...state.focus,
        taskId,
        mode: state.focus.running ? state.focus.mode : 'focus',
        remaining: state.focus.running ? state.focus.remaining : focusDuration('focus', state.data.settings),
      },
    });
  },

  // ---------- 账号与同步动作 ----------
  openAuth: (mode = 'login', notice = null) => set({ authOpen: true, authMode: mode, authNotice: notice }),
  closeAuth: () => set({ authOpen: false, authNotice: null }),
  setApiBaseUrl: (raw) => set({ apiBase: setApiBase(raw) }),

  login: async (email, password) => {
    const account = email.trim().toLowerCase();
    if (!account) return { ok: false, error: '请输入邮箱地址' };
    if (!password) return { ok: false, error: '请输入密码' };
    try {
      const auth = await apiLogin(account, password);
      await completeAuth(auth, { isRegister: false });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: describeCloudError(err) };
    }
  },

  register: async ({ email, password, nickname }) => {
    const account = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(account)) return { ok: false, error: '请输入正确的邮箱地址' };
    if (password.length < 8) return { ok: false, error: '密码至少需要 8 位' };
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return { ok: false, error: '密码需要同时包含字母和数字' };
    try {
      const auth = await apiRegister({ email: account, password, nickname: nickname?.trim() || undefined });
      await completeAuth(auth, { isRegister: true, nickname: nickname?.trim() || undefined });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: describeCloudError(err) };
    }
  },

  logout: async () => {
    const s = get();
    if (!s.user && !s.token) return;
    clearSyncTimers();
    const userId = s.user?.id ?? null;
    const token = s.token;
    // 退出前尽力把未同步的改动推上去（失败不阻塞退出，本机缓存与 dirty 标记会保留）
    if (token && userId && syncMeta.dirty && !s.conflict && !s.pendingImport) {
      try {
        const res = await apiPushData(token, s.data, syncMeta.version);
        syncMeta = { version: res.version, lastSyncedAt: res.updatedAt, dirty: false };
        saveMeta(userId, syncMeta);
      } catch {
        /* 下次登录同一账号时继续尝试推送 */
      }
    }
    if (token) void apiLogout(token).catch(() => undefined);
    await getDesktop().saveData(s.data, userId);
    saveStoredAuth(null);
    syncInFlight = false;
    syncQueued = false;
    syncMeta = { version: 0, lastSyncedAt: null, dirty: false };
    // 先读出游客数据，再一次性切换界面，避免出现「已退出但还显示账号数据」的闪烁
    const guestRaw = await getDesktop().loadData(null);
    set({
      token: null,
      user: null,
      conflict: null,
      pendingImport: false,
      syncStatus: 'idle',
      syncError: null,
      syncPending: false,
      lastSyncedAt: null,
      authOpen: false,
      authNotice: null,
    });
    applyUserData(guestRaw ? normalizeData(guestRaw) : createSeedData());
    set({ activeView: 'today' });
    get().addToast({
      type: 'info',
      title: '已退出登录',
      message: '当前显示本机游客数据；账号数据仍保存在云端，下次登录即可恢复',
    });
  },

  syncNow: async () => {
    const s = get();
    if (!s.token || !s.user || s.pendingImport || s.conflict) return;
    if (syncMeta.dirty) await get().pushSync();
    else await get().pullSync();
  },

  pushSync: async () => {
    const s = get();
    if (!s.token || !s.user || s.conflict || s.pendingImport) return;
    if (syncInFlight) {
      syncQueued = true;
      return;
    }
    syncInFlight = true;
    const pushedData = s.data;
    set({ syncStatus: 'syncing', syncError: null });
    try {
      const res = await apiPushData(s.token, pushedData, syncMeta.version);
      if (get().token !== s.token) return;
      void rememberBase(s.user.id, res.version, pushedData);
      const stillSame = get().data === pushedData;
      syncMeta = { version: res.version, lastSyncedAt: res.updatedAt, dirty: !stillSame };
      saveMeta(s.user.id, syncMeta);
      set({
        syncStatus: stillSame ? 'synced' : 'syncing',
        syncError: null,
        lastSyncedAt: res.updatedAt,
        syncPending: !stillSame,
      });
      if (!stillSame) schedulePush(300);
    } catch (err) {
      if (get().token !== s.token) return;
      if (err instanceof CloudError && err.status === 409) {
        const server = snapshotFromConflict(err);
        if (server) {
          syncMeta = { ...syncMeta, dirty: true };
          saveMeta(s.user.id, syncMeta);
          await reconcileCloud(server);
        }
      } else {
        handleSyncError(err);
      }
    } finally {
      syncInFlight = false;
      if (syncQueued) {
        syncQueued = false;
        schedulePush(200);
      }
    }
  },

  pullSync: async () => {
    const s = get();
    if (!s.token || !s.user || s.conflict || s.pendingImport) return;
    if (syncMeta.dirty) {
      await get().pushSync();
      return;
    }
    if (syncInFlight) return;
    syncInFlight = true;
    set({ syncStatus: 'syncing', syncError: null });
    try {
      const snap = await apiFetchData(s.token);
      const latest = get();
      if (latest.token !== s.token || !latest.user) return;
      if (!snap.data) {
        // 云端还没有数据：把本机当前数据作为初始版本上传
        syncMeta = { ...syncMeta, dirty: true };
        saveMeta(latest.user.id, syncMeta);
        syncInFlight = false;
        await get().pushSync();
        return;
      }
      if (syncMeta.dirty) {
        // 拉取期间本机又产生了改动
        if (snap.version !== syncMeta.version) {
          await reconcileCloud(snap);
        } else {
          syncInFlight = false;
          await get().pushSync();
        }
        return;
      }
      void rememberBase(latest.user.id, snap.version, snap.data);
      if (snap.version !== syncMeta.version) {
        applyUserData(normalizeData(snap.data));
        void getDesktop().saveData(get().data, latest.user.id);
      }
      syncMeta = { version: snap.version, lastSyncedAt: snap.updatedAt, dirty: false };
      saveMeta(latest.user.id, syncMeta);
      set({ syncStatus: 'synced', syncError: null, lastSyncedAt: snap.updatedAt, syncPending: false });
    } catch (err) {
      handleSyncError(err);
    } finally {
      syncInFlight = false;
      if (syncQueued) {
        syncQueued = false;
        schedulePush(200);
      }
    }
  },

  resolveConflict: async (choice) => {
    const s = get();
    if (!s.conflict || !s.user) return;
    const server = s.conflict.server;
    try {
      await backup(s.user.id, s.data, '解决冲突前 · 本机');
      if (server.data) await backup(s.user.id, server.data, '解决冲突前 · 云端');
    } catch {
      s.addToast({type:'error',title:'备份失败，未覆盖数据'});
      return;
    }
    if (get().token !== s.token || get().data !== s.data || s.conflict !== get().conflict) return;
    if (server.data) void rememberBase(s.user.id, server.version, server.data);
    if (choice === 'cloud') {
      if (server.data) {
        applyUserData(normalizeData(server.data));
        syncMeta = { version: server.version, lastSyncedAt: server.updatedAt, dirty: false };
        saveMeta(s.user.id, syncMeta);
        void getDesktop().saveData(get().data, s.user.id);
        set({ conflict: null, syncStatus: 'synced', syncError: null, lastSyncedAt: server.updatedAt, syncPending: false });
        get().addToast({ type: 'info', title: '已采用云端数据', message: '本机未同步的改动已被云端版本替换' });
      } else {
        set({ conflict: null, syncStatus: 'idle' });
      }
      return;
    }
    // 以本机覆盖云端：把基准版本推进到云端当前版本再推送
    syncMeta = { ...syncMeta, version: server.version, dirty: true };
    saveMeta(s.user.id, syncMeta);
    set({ conflict: null, syncPending: true });
    await get().pushSync();
    if (get().syncStatus === 'synced') {
      get().addToast({ type: 'success', title: '已用本机数据覆盖云端', message: '其他设备下次同步时会更新为这份数据' });
    }
  },

  resolvePendingImport: async (useLocal) => {
    const s = get();
    if (!s.user || !s.token || !s.pendingImport) return;
    const userId = s.user.id;
    if (useLocal) {
      applyUserData(normalizeData(s.data));
    } else {
      applyUserData(createEmptyData(accountSettings(s.user, s.data.settings)));
    }
    syncMeta = { version: 0, lastSyncedAt: null, dirty: true };
    saveMeta(userId, syncMeta);
    set({ pendingImport: false, syncPending: true });
    await getDesktop().saveData(get().data, userId);
    await get().pushSync();
    if (get().syncStatus === 'synced') {
      get().addToast({
        type: 'success',
        title: useLocal ? '本机数据已导入账号' : '已从空白数据开始',
        message: useLocal ? '这些待办、日程与目标现在会同步到你的其他设备' : '所有内容只属于这个账号，可随时在设置里导出备份',
      });
    }
  },

  updateProfile: async (patch) => {
    const s = get();
    if (!s.token) return { ok: false, error: '请先登录' };
    try {
      const user = await apiUpdateProfile(s.token, patch);
      saveStoredAuth({ token: s.token, user });
      set({ user });
      const nickname = patch.nickname?.trim();
      if (nickname && nickname !== s.data.settings.userName) {
        set({ data: { ...get().data, settings: { ...get().data.settings, userName: nickname.slice(0, 24) } } });
      }
      return { ok: true };
    } catch (err) {
      if (err instanceof CloudError && err.status === 401) expireSession();
      return { ok: false, error: describeCloudError(err) };
    }
  },

  exportData: async () => {
    const state = get();
    const result = await getDesktop().exportData(state.data);
    if (result.ok) {
      get().addToast({ type: 'success', title: '数据已导出', message: result.path || '备份文件已保存' });
    } else if (!result.canceled) {
      get().addToast({ type: 'error', title: '导出失败', message: result.error || '请稍后重试' });
    }
  },

  importData: async () => {
    const result = await getDesktop().importData();
    if (result.ok && result.data) {
      const data = normalizeData(result.data);
      set({
        data,
        focus: initialFocus(data.settings),
        calendarDate: todayStr(),
        taskDetailId: null,
        goalDetailId: null,
      });
      get().addToast({ type: 'success', title: '备份已恢复', message: '所有待办、日程与目标已更新' });
    } else if (!result.canceled) {
      get().addToast({ type: 'error', title: '导入失败', message: result.error || '备份文件无法读取' });
    }
  },

  resetToSeed: () => {
    const data = createSeedData();
    set({ data, focus: initialFocus(data.settings), calendarDate: todayStr(), filters: { ...defaultFilters } });
    get().addToast({ type: 'success', title: '已重置为示例数据', message: '可以重新体验完整的拾光工作台' });
  },

  clearAllData: () => {
    const state = get();
    const keep = {
      userName: state.data.settings.userName,
      theme: state.data.settings.theme,
      accent: state.data.settings.accent,
    };
    const data = createEmptyData({ ...DEFAULT_SETTINGS, ...keep });
    set({ data, focus: initialFocus(data.settings), filters: { ...defaultFilters } });
    get().addToast({ type: 'info', title: '数据已清空', message: '保留了个性化设置，开始记录全新的生活吧' });
  },
  };
});

// 数据变化 → 标记「本机已修改」并防抖推送到云端（仅登录状态；远端数据应用与命名空间切换会被屏蔽）
useAppStore.subscribe((state, prev) => {
  if (!state.hydrated || !prev.hydrated) return;
  if (state.data === prev.data) return;
  if (suppressDirty) return;
  if (!state.token || !state.user) return;
  schedulePush();
});

export function receiveTabChange(key:string|null) {
  const s=useAppStore.getState();
  if(!s.hydrated || s.pendingImport || !key || key!==storageKey(s.user?.id)) return;
  const raw=localStorage.getItem(key);
  const old=tabBase(key);
  if(!raw || raw===old) return;
  let incoming:AppData;
  let base:AppData|null;
  try {
    incoming=JSON.parse(raw);
    base=old?JSON.parse(old):null;
    if(!Array.isArray(incoming.tasks)||!incoming.settings) return;
  } catch {return;}
  acceptSnapshot(key,raw);
  const merged=base?mergeData(base,s.data,incoming):incoming;
  if(!merged){
    // Keep the shared version active and retain this tab's edit for recovery.
    void backup(s.user?.id || 'guest',s.data,'标签页冲突前').then(()=>{
      s.addToast({type:'warning',title:'另一标签页也修改了同一记录',message:'已保留共享版本。当前标签页的修改可在设置的历史备份中找回。'});
    }).catch(()=>{s.addToast({type:'error',title:'冲突备份失败，请导出本页副本',actionLabel:'导出',action:()=>{void getDesktop().exportData(s.data);}});});
  }
  const next=merged?{...merged,meta:incoming.meta}:incoming;
  const needsSave=JSON.stringify(next)!==raw;
  if(s.user && !syncInFlight) syncMeta=loadMeta(s.user.id);
  suppressDirty=true;
  try {useAppStore.setState({data:next});} finally {suppressDirty=false;}
  if(needsSave && s.token) schedulePush(350);
}
