import { useState } from 'react';
import { CircleArrowUp, CloudDownload, RefreshCw, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

const DISMISS_KEY = 'shiguang-update-dismissed';

function readDismissed(): string {
  try {
    return sessionStorage.getItem(DISMISS_KEY) || '';
  } catch {
    return '';
  }
}

function writeDismissed(key: string): void {
  try {
    sessionStorage.setItem(DISMISS_KEY, key);
  } catch {
    /* ignore */
  }
}

/**
 * 全局更新提示条：
 * - 网页版：发现新版本 → 立即刷新
 * - 桌面端：后台下载中 → 下载完成 → 重启并更新
 * - 安卓端：发现新版本 → 应用内下载 → 打开系统安装器
 */
export function UpdateBanner() {
  const update = useAppStore((s) => s.update);
  const installUpdate = useAppStore((s) => s.installUpdate);
  const [dismissed, setDismissed] = useState<string>(readDismissed);

  const { platform, phase, latestVersion, progress, error } = update;
  const visible =
    platform === 'web'
      ? phase === 'web-ready'
      : phase === 'available' || phase === 'downloading' || phase === 'downloaded';
  if (!visible) return null;

  const ready = phase === 'downloaded' || phase === 'web-ready';
  const key = `${platform}:${latestVersion || 'web'}:${ready ? 'ready' : 'progress'}`;
  if (dismissed === key) return null;

  const dismiss = () => {
    writeDismissed(key);
    setDismissed(key);
  };

  let Icon = CircleArrowUp;
  let title = '';
  let desc = '';
  let actionLabel: string | null = null;
  let showProgress = false;
  let percent = 0;

  if (platform === 'web' && phase === 'web-ready') {
    Icon = RefreshCw;
    title = '拾光有新版本';
    desc = '新版本已就绪，刷新页面即可使用最新功能。';
    actionLabel = '立即刷新';
  } else if (platform === 'desktop' && phase === 'downloaded') {
    title = `新版本 v${latestVersion || ''} 已准备就绪`;
    desc = '重启拾光即可完成更新，数据与登录状态都会保留。';
    actionLabel = '重启并更新';
  } else if (platform === 'desktop' && (phase === 'available' || phase === 'downloading')) {
    Icon = CloudDownload;
    title = `正在下载新版本${latestVersion ? ` v${latestVersion}` : ''}`;
    desc = progress !== null && progress > 0 ? `已在后台下载 ${progress}%，期间可以继续使用，完成后会提示重启。` : '正在后台下载更新，期间可以继续使用，完成后会提示重启。';
    showProgress = true;
    percent = progress ?? 0;
  } else if (platform === 'android' && phase === 'downloaded') {
    title = `v${latestVersion || ''} 已下载`;
    desc = '请在系统安装器中完成安装；如果安装器已关闭，可以重新打开。';
    actionLabel = '重新打开安装器';
  } else if (platform === 'android' && phase === 'downloading') {
    Icon = CloudDownload;
    title = `正在下载 v${latestVersion || ''}`;
    desc = `正在应用内下载安装包 ${progress ?? 0}%，下载完成后会调起系统安装器。`;
    showProgress = true;
    percent = progress ?? 0;
  } else if (platform === 'android' && phase === 'available') {
    title = `发现新版本 v${latestVersion || ''}`;
    desc = error || update.notes || '应用内下载并安装，待办、日程与登录状态都会保留。';
    actionLabel = error ? '重试安装' : '立即更新';
  }

  return (
    <div className="update-banner" role="status" aria-live="polite">
      <span className="ub-icon">
        <Icon size={19} />
      </span>
      <div className="ub-text">
        <strong>{title}</strong>
        <span>{desc}</span>
        {showProgress && (
          <div className="ub-progress" aria-hidden="true">
            <i style={{ width: `${Math.max(4, Math.min(100, percent))}%` }} />
          </div>
        )}
      </div>
      <div className="ub-actions">
        {actionLabel && (
          <button className="btn btn-primary btn-sm" onClick={() => void installUpdate()}>
            {actionLabel}
          </button>
        )}
        <button className="ub-close" aria-label="稍后再说" title="稍后再说" onClick={dismiss}>
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
