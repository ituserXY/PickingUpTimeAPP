import type { SyncStatus } from '../types';

export type SyncTone = 'idle' | 'syncing' | 'synced' | 'pending' | 'error' | 'conflict';

export interface SyncView {
  tone: SyncTone;
  /** 简短状态词，例如「已同步」「同步中…」「待同步」 */
  label: string;
  /** 补充说明，例如上次同步时间或错误原因 */
  detail: string;
}

export interface SyncInput {
  hasUser: boolean;
  hasToken: boolean;
  status: SyncStatus;
  pending: boolean;
  error: string | null;
  conflict: boolean;
  pendingImport: boolean;
  lastSyncedAt: string | null;
}

export function formatSyncTime(iso: string | null, now = Date.now()): string {
  if (!iso) return '尚未同步';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '尚未同步';
  const diff = Math.max(0, now - t);
  if (diff < 45_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.max(1, Math.round(diff / 60_000))} 分钟前`;
  const d = new Date(t);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const today = new Date(now).toDateString();
  if (today === d.toDateString()) return `今天 ${hh}:${mm}`;
  const yesterday = new Date(now - 86_400_000).toDateString();
  if (yesterday === d.toDateString()) return `昨天 ${hh}:${mm}`;
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${hh}:${mm}`;
}

export function describeSync(s: SyncInput): SyncView {
  if (!s.hasUser) {
    return { tone: 'idle', label: '游客模式', detail: '数据仅保存在本机，登录后可多设备同步' };
  }
  if (!s.hasToken) {
    return { tone: 'error', label: '登录已过期', detail: '请重新登录后继续同步，本机数据不会丢失' };
  }
  if (s.pendingImport) {
    return { tone: 'pending', label: '等待确认', detail: '请选择是否把本机现有的游客数据导入这个账号' };
  }
  if (s.conflict) {
    return { tone: 'conflict', label: '数据冲突', detail: '云端与本机都有新的改动，需要你选择保留哪一份' };
  }
  if (s.status === 'syncing' || (s.status === 'synced' && s.pending)) {
    return { tone: 'syncing', label: '同步中…', detail: '正在与云端同步' };
  }
  if (s.status === 'error') {
    return { tone: 'error', label: '同步失败', detail: s.error || '暂时无法连接云端，稍后会自动重试' };
  }
  if (s.pending) {
    return { tone: 'pending', label: '待同步', detail: '本机有新改动，稍后自动上传到云端' };
  }
  if (s.status === 'synced') {
    return {
      tone: 'synced',
      label: '已同步',
      detail: s.lastSyncedAt ? `上次同步：${formatSyncTime(s.lastSyncedAt)}` : '已与云端保持一致',
    };
  }
  return {
    tone: 'idle',
    label: '已连接',
    detail: s.lastSyncedAt ? `上次同步：${formatSyncTime(s.lastSyncedAt)}` : '登录成功，等待首次同步',
  };
}
