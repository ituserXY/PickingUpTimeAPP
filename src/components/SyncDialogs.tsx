import { useEffect, useState } from 'react';
import { AlertTriangle, Cloud, Info, Laptop, Loader2, Sparkles } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatSyncTime } from '../lib/syncState';
import { Modal } from './Modal';

/** 同步冲突：云端与本机都有未合并的改动，让用户选择保留哪一份 */
export function ConflictDialog() {
  const conflict = useAppStore((s) => s.conflict);
  const data = useAppStore((s) => s.data);
  const resolveConflict = useAppStore((s) => s.resolveConflict);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<'cloud' | 'local' | null>(null);

  const key = conflict ? `${conflict.server.version}:${conflict.server.updatedAt ?? ''}` : null;
  const open = !!conflict && dismissedKey !== key;

  if (!conflict) return null;
  const server = conflict.server;
  const cloud = server.data;
  const cloudTasks = Array.isArray(cloud?.tasks) ? cloud.tasks.length : 0;
  const cloudEvents = Array.isArray(cloud?.events) ? cloud.events.length : 0;
  const cloudGoals = Array.isArray(cloud?.goals) ? cloud.goals.length : 0;

  const choose = async (choice: 'cloud' | 'local') => {
    if (busy) return;
    setBusy(choice);
    try {
      await resolveConflict(choice);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) setDismissedKey(key);
      }}
      size="md"
      className="conflict-modal"
      title="发现数据冲突"
      subtitle="云端与本机都有尚未同步的改动，可能是在两台设备上同时编辑过。请选择要保留的那一份。"
    >
      <div className="conflict-grid">
        <button type="button" className="conflict-option" disabled={!!busy} onClick={() => void choose('cloud')}>
          <span className="conflict-icon cloud">
            {busy === 'cloud' ? <Loader2 size={18} className="spin" /> : <Cloud size={18} />}
          </span>
          <strong>保留云端数据</strong>
          <span className="conflict-meta">
            云端版本 v{server.version}
            {server.updatedAt ? ` · ${formatSyncTime(server.updatedAt)}更新` : ''}
          </span>
          <span className="conflict-counts">
            {cloudTasks} 条待办 · {cloudEvents} 条日程 · {cloudGoals} 个目标
          </span>
          <em>本机尚未同步的改动会被云端版本替换</em>
        </button>
        <button type="button" className="conflict-option" disabled={!!busy} onClick={() => void choose('local')}>
          <span className="conflict-icon local">
            {busy === 'local' ? <Loader2 size={18} className="spin" /> : <Laptop size={18} />}
          </span>
          <strong>用本机数据覆盖云端</strong>
          <span className="conflict-meta">本机当前内容</span>
          <span className="conflict-counts">
            {data.tasks.length} 条待办 · {data.events.length} 条日程 · {data.goals.length} 个目标
          </span>
          <em>云端会被本机内容替换，其他设备下次同步时更新</em>
        </button>
      </div>
      <p className="settings-note">
        <Info size={13} />
        选择后无法撤销。如果暂时拿不准，可以先关闭这个窗口，在「设置 → 账号与同步」里查看状态后再处理；在冲突解决前，本机改动不会上传，也不会覆盖任何数据。
      </p>
    </Modal>
  );
}

/** 首次登录 / 注册：本机有游客数据而账号云端为空时，询问是否导入 */
export function ImportDataDialog() {
  const pendingImport = useAppStore((s) => s.pendingImport);
  const user = useAppStore((s) => s.user);
  const data = useAppStore((s) => s.data);
  const resolvePendingImport = useAppStore((s) => s.resolvePendingImport);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState<'local' | 'empty' | null>(null);

  useEffect(() => {
    if (!pendingImport) setDismissed(false);
  }, [pendingImport]);

  if (!pendingImport || !user) return null;

  const counts = {
    tasks: data.tasks.length,
    events: data.events.length,
    goals: data.goals.length,
    focus: data.focusSessions.length,
  };

  const choose = async (useLocal: boolean) => {
    if (busy) return;
    setBusy(useLocal ? 'local' : 'empty');
    try {
      await resolvePendingImport(useLocal);
      setDismissed(false);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      open={!dismissed}
      onClose={() => {
        if (!busy) setDismissed(true);
      }}
      size="md"
      className="import-modal"
      title="把本机数据导入这个账号？"
      subtitle={`这是账号 ${user.email} 的首次同步，而本机（游客模式）里已经有内容。`}
    >
      <div className="import-summary">
        <span className="import-summary-icon">
          <Sparkles size={18} />
        </span>
        <div className="import-summary-text">
          <strong>本机现有内容</strong>
          <span>
            {counts.tasks} 条待办 · {counts.events} 条日程 · {counts.goals} 个目标 · {counts.focus} 条专注记录
          </span>
        </div>
      </div>

      <div className="import-options">
        <button type="button" className="import-option primary" disabled={!!busy} onClick={() => void choose(true)}>
          <span className="conflict-icon cloud">
            {busy === 'local' ? <Loader2 size={18} className="spin" /> : <Cloud size={18} />}
          </span>
          <span className="import-option-text">
            <strong>导入本机数据</strong>
            <em>这些待办、日程与目标会同步到「{user.nickname || user.email}」，其他设备登录后也能看到</em>
          </span>
        </button>
        <button type="button" className="import-option" disabled={!!busy} onClick={() => void choose(false)}>
          <span className="conflict-icon local">
            {busy === 'empty' ? <Loader2 size={18} className="spin" /> : <Laptop size={18} />}
          </span>
          <span className="import-option-text">
            <strong>从空白开始</strong>
            <em>账号从干净的状态开始使用；本机原有的游客数据仍保留在本机，退出登录后就能看到</em>
          </span>
        </button>
      </div>

      <p className="settings-note">
        <AlertTriangle size={13} />
        选择后本机界面会立即切换为对应内容；如果不确定，可以先关闭窗口，在「设置 → 账号与同步」里继续处理。
      </p>
    </Modal>
  );
}
