import { useAppStore } from '../store/useAppStore';
import { describeSync, type SyncView } from '../lib/syncState';

/** 读取当前账号与同步状态，返回统一的文案 / 色调，供侧边栏、移动端与设置页复用 */
export function useSyncView(): SyncView {
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const status = useAppStore((s) => s.syncStatus);
  const pending = useAppStore((s) => s.syncPending);
  const error = useAppStore((s) => s.syncError);
  const conflict = useAppStore((s) => s.conflict);
  const pendingImport = useAppStore((s) => s.pendingImport);
  const lastSyncedAt = useAppStore((s) => s.lastSyncedAt);
  return describeSync({
    hasUser: !!user,
    hasToken: !!token,
    status,
    pending,
    error,
    conflict: !!conflict,
    pendingImport,
    lastSyncedAt,
  });
}
