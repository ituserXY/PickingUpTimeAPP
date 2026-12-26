export type Priority = 'none' | 'low' | 'medium' | 'high' | 'urgent';

export type RecurrenceType = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';

export interface Recurrence {
  type: RecurrenceType;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  notes: string;
  listId: string;
  tags: string[];
  priority: Priority;
  dueDate: string | null;
  dueTime: string | null;
  reminder: number | null;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  subtasks: Subtask[];
  recurrence: Recurrence;
  goalId: string | null;
  order: number;
}

export interface TaskList {
  id: string;
  name: string;
  color: string;
  order: number;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  notes: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  allDay: boolean;
  color: string;
  location: string;
  reminder: number | null;
  goalId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Milestone {
  id: string;
  title: string;
  done: boolean;
  dueDate: string | null;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  type: 'long' | 'short';
  parentId: string | null;
  category: string;
  color: string;
  startDate: string;
  targetDate: string;
  status: 'active' | 'completed' | 'paused';
  milestones: Milestone[];
  createdAt: string;
  updatedAt: string;
}

export interface FocusSession {
  id: string;
  taskId: string | null;
  taskTitle: string;
  startedAt: string;
  endedAt: string;
  minutes: number;
  mode: 'focus' | 'shortBreak' | 'longBreak';
}

export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentKey = 'coral' | 'forest' | 'ocean' | 'violet' | 'amber';

export interface Settings {
  userName: string;
  theme: ThemeMode;
  accent: AccentKey;
  weekStart: 0 | 1;
  notifications: boolean;
  minimizeToTray: boolean;
  showLunar: boolean;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  dailyGoalMinutes: number;
  autoStartBreak: boolean;
  soundEnabled: boolean;
}

export interface Habit {
  id: string;
  title: string;
  dates: string[];
}
export interface AppData {
  habits?: Habit[];
  trash?: (Task & { deletedAt: string })[];
  dailyPicks?: { id: string; taskIds: string[] }[];

  version: number;
  tasks: Task[];
  lists: TaskList[];
  tags: Tag[];
  events: CalendarEvent[];
  goals: Goal[];
  focusSessions: FocusSession[];
  settings: Settings;
  meta: {
    createdAt: string;
    lastOpenedAt: string;
  };
}

export type ViewId = 'today' | 'tasks' | 'calendar' | 'goals' | 'focus' | 'stats' | 'settings';

export type CalendarMode = 'month' | 'week' | 'day';

export interface Toast {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error' | 'reminder';
  title: string;
  message?: string;
  actionLabel?: string;
  action?: () => void;
}

export interface TaskModalState {
  open: boolean;
  taskId: string | null;
  defaults?: (Partial<Task> & { tagNames?: string[] }) | null;
}

export interface EventModalState {
  open: boolean;
  eventId: string | null;
  defaults?: Partial<CalendarEvent> | null;
}

export interface GoalModalState {
  open: boolean;
  goalId: string | null;
  defaults?: Partial<Goal> | null;
}

export interface ConfirmState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
}

export interface TaskFilters {
  status: 'all' | 'today' | 'upcoming' | 'completed';
  listId: string | null;
  tag: string | null;
  priority: Priority | 'all';
  goalId: string | null;
  search: string;
}

export type DesktopPlatform = 'win32' | 'darwin' | 'linux' | 'web' | 'android' | 'ios';

/** 云端账号（服务端返回的公开信息） */
export interface CloudUser {
  id: string;
  email: string;
  nickname: string;
  createdAt: string;
}

/** 云端数据快照 */
export interface CloudSnapshot {
  version: number;
  updatedAt: string | null;
  data: AppData | null;
}

/** 同步状态：idle 未登录 / syncing 同步中 / synced 已同步 / error 失败 / conflict 冲突待处理 */
export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'conflict';

/**
 * 应用内更新状态：
 * idle 未检查 / checking 检查中 / available 发现新版本 / downloading 下载中 / downloaded 已下载待安装
 * up-to-date 已是最新 / error 失败 / unsupported 当前版本不支持应用内更新 / web-ready 网页版有新版本待刷新
 */
export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up-to-date'
  | 'error'
  | 'unsupported'
  | 'web-ready';

export type UpdatePlatform = 'desktop' | 'android' | 'web';

export interface UpdateState {
  platform: UpdatePlatform;
  phase: UpdatePhase;
  currentVersion: string;
  latestVersion: string | null;
  notes: string | null;
  /** 下载进度 0–100（仅在 downloading 时有值） */
  progress: number | null;
  error: string | null;
  checkedAt: string | null;
  /** 当前形态是否支持应用内更新（桌面安装版 / 安卓 / 网页版为 true；便携版为 false） */
  supported: boolean;
  /** 附加说明，例如便携版不支持应用内更新 */
  message: string | null;
}

export interface DesktopApi {
  isDesktop: boolean;
  platform: DesktopPlatform;
  /** 读取某个数据命名空间：不传或 null = 游客（本机）数据；传 userId = 该账号独立的本地缓存 */
  loadData: (userId?: string | null) => Promise<AppData | null>;
  /** 写入某个数据命名空间（同上） */
  saveData: (data: AppData, userId?: string | null) => Promise<{ ok: boolean; error?: string }>;
  exportData: (data: AppData) => Promise<{ ok: boolean; canceled?: boolean; path?: string; error?: string }>;
  importData: () => Promise<{ ok: boolean; canceled?: boolean; data?: AppData; path?: string; error?: string }>;
  notify: (payload: { title: string; body: string; id?: string }) => Promise<{ ok: boolean }>;
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  resetBounds: () => Promise<boolean>;
  getAppInfo: (userId?: string | null) => Promise<{ version: string; platform: string; dataPath: string; isPackaged: boolean }>;
  openDataFolder: () => Promise<boolean>;
  toggleBoard?: () => void;
  boardItems?: (rows: {id:string;title:string}[]) => void;
  onBoardDone?: (cb:(id:string)=>void) => () => void;
  toggleMini?: () => void;
  miniTime?: (value: string) => void;
  setTodayCount?: (count: number) => void;
  setCloseToTray: (value: boolean) => void;
  onMaximizedChange: (cb: (value: boolean) => void) => () => void;
  onQuickAdd: (cb: () => void) => () => void;
  onNotificationClick: (cb: (id: string | null) => void) => () => void;
  /** 应用内更新（桌面端由主进程 electron-updater 驱动；其他端返回默认值） */
  getUpdateState?: () => Promise<UpdateState>;
  checkUpdate?: () => Promise<UpdateState>;
  installUpdate?: () => Promise<{ ok: boolean; error?: string }>;
  onUpdateState?: (cb: (state: UpdateState) => void) => () => void;
  /** Android 原生返回键（其他平台不会触发） */
  onBackButton?: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    shiguang?: DesktopApi;
  }
}
