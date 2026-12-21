import { useState } from 'react';
import { CircleArrowUp, CloudDownload, RefreshCw, RotateCw } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { getDesktop, isNativeMobile } from '../lib/storage';
import { APP_VERSION } from '../lib/appVersion';
import { formatSyncTime } from '../lib/syncState';
import type { UpdatePhase } from '../types';

function phaseTone(phase: UpdatePhase): 'idle' | 'busy' | 'ok' | 'warn' | 'error' {
  if (phase === 'checking' || phase === 'downloading' || phase === 'available') return 'busy';
  if (phase === 'up-to-date') return 'ok';
  if (phase === 'error') return 'error';
  if (phase === 'unsupported') return 'warn';
  if (phase === 'downloaded' || phase === 'web-ready') return 'ok';
  return 'idle';
}

export function UpdateSettingsCard() {
  const update = useAppStore((s) => s.update);
  const checkUpdate = useAppStore((s) => s.checkUpdate);
  const installUpdate = useAppStore((s) => s.installUpdate);
  const addToast = useAppStore((s) => s.addToast);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);

  const desktop = getDesktop();
  const isDesktop = desktop.isDesktop;
  const isAndroid = isNativeMobile();
  const platform = isDesktop ? 'desktop' : isAndroid ? 'android' : 'web';
  const platformLabel = isDesktop ? '桌面版' : isAndroid ? '安卓版' : '网页版';

  const currentVersion = update.currentVersion || APP_VERSION;
  const latestVersion = update.latestVersion;
  const { phase, progress, error } = update;
  const busy = checking || phase === 'checking';
  const downloading = phase === 'downloading';

  let phaseLabel = '尚未检查';
  let phaseDetail = '';
  if (phase === 'checking') phaseLabel = '检查中…';
  else if (phase === 'available') {
    phaseLabel = `发现新版本${latestVersion ? ` v${latestVersion}` : ''}`;
    phaseDetail = isAndroid ? '点击「立即更新」即可在应用内下载并安装。' : '正在后台下载新版本，完成后会提示你重启更新。';
  } else if (phase === 'downloading') {
    phaseLabel = `正在下载${latestVersion ? ` v${latestVersion}` : ''}`;
    phaseDetail = '更新在后台下载，期间可以继续使用拾光。';
  } else if (phase === 'downloaded') {
    phaseLabel = '更新已就绪';
    phaseDetail = isAndroid
      ? '安装包已下载完成，请在系统安装器中完成安装。'
      : '新版本已下载完成，重启拾光即可完成更新。';
  } else if (phase === 'web-ready') {
    phaseLabel = '发现新版本';
    phaseDetail = '新版本已就绪，刷新页面即可使用最新功能。';
  } else if (phase === 'up-to-date') {
    phaseLabel = '已是最新版本';
    phaseDetail = `当前版本 v${currentVersion} 已是最新。`;
  } else if (phase === 'error') {
    phaseLabel = '检查更新失败';
    phaseDetail = error || '请检查网络后重试。';
  } else if (phase === 'unsupported') {
    phaseLabel = '不支持应用内更新';
    phaseDetail = update.message || '当前版本不支持应用内更新。';
  } else {
    phaseDetail = isDesktop
      ? '启动后会自动检查，新版本在后台下载，完成后一键重启即可升级。'
      : isAndroid
        ? '应用内检查新版本并直接下载安装，待办、日程与登录状态都会保留。'
        : '网页版与 PWA 会自动检测新版本，刷新页面即可更新到最新版本。';
  }

  const canInstall =
    (platform === 'desktop' && phase === 'downloaded') ||
    (platform === 'web' && phase === 'web-ready') ||
    (platform === 'android' && (phase === 'available' || phase === 'downloaded' || (phase === 'error' && !!latestVersion)));

  let installLabel = '立即更新';
  if (platform === 'desktop') installLabel = '重启并更新';
  else if (platform === 'web') installLabel = '立即刷新';
  else if (phase === 'downloaded') installLabel = '重新打开安装器';
  else if (error) installLabel = '重试安装';

  const handleCheck = async () => {
    if (checking) return;
    setChecking(true);
    try {
      await checkUpdate();
      const u = useAppStore.getState().update;
      if (u.phase === 'up-to-date') {
        addToast({ type: 'success', title: '已是最新版本', message: `当前版本 v${u.currentVersion} 已是最新。` });
      } else if (u.phase === 'available' || u.phase === 'downloading') {
        addToast({
          type: 'info',
          title: `发现新版本${u.latestVersion ? ` v${u.latestVersion}` : ''}`,
          message: platform === 'android' ? '点击「立即更新」即可在应用内下载并安装。' : '正在后台下载，完成后会提示你重启更新。',
        });
      } else if (u.phase === 'web-ready') {
        addToast({ type: 'info', title: '发现新版本', message: '点击「立即刷新」即可更新到最新版本。' });
      } else if (u.phase === 'error') {
        addToast({ type: 'error', title: '检查更新失败', message: u.error || '请检查网络后重试。' });
      } else if (u.phase === 'unsupported') {
        addToast({ type: 'info', title: '无法应用内更新', message: u.message || '当前版本不支持应用内更新。' });
      }
    } finally {
      setChecking(false);
    }
  };

  const handleInstall = async () => {
    if (installing) return;
    setInstalling(true);
    try {
      await installUpdate();
      const u = useAppStore.getState().update;
      if (platform === 'android' && u.error) {
        addToast({ type: 'error', title: '更新未完成', message: u.error });
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <section className="card card-pad settings-card update-card" id="software-update">
      <div className="settings-card-head">
        <span className="sc-icon">
          <CloudDownload size={18} />
        </span>
        <div>
          <h3>软件更新</h3>
          <p>
            {isDesktop
              ? '安装版支持应用内自动更新：启动后自动检查，新版本在后台下载，完成后重启即可升级，无需重新下载安装包'
              : isAndroid
                ? '应用内检查新版本并直接下载安装，无需前往官网重新下载，待办、日程与登录状态都会保留'
                : '网页版与 PWA 会自动检测新版本，刷新页面即可更新到最新版本'}
          </p>
        </div>
        <span className={`account-status-chip tone-${phaseTone(phase)}`}>
          {phase === 'idle' ? platformLabel : phaseLabel}
        </span>
      </div>

      <div className="update-box">
        <div className="update-versions">
          <div className="update-ver-item">
            <span>当前版本</span>
            <strong>v{currentVersion}</strong>
          </div>
          <span className="update-ver-arrow">→</span>
          <div className="update-ver-item">
            <span>最新版本</span>
            <strong>{latestVersion ? `v${latestVersion}` : '—'}</strong>
          </div>
          <div className="update-ver-meta">
            <span className="update-platform-tag">{platformLabel}</span>
            <span className="update-checked">{update.checkedAt ? `上次检查：${formatSyncTime(update.checkedAt)}` : '尚未检查'}</span>
          </div>
        </div>

        {downloading && (
          <div className="update-progress-row">
            <div className="update-progress">
              <i style={{ width: `${Math.max(4, Math.min(100, progress ?? 0))}%` }} />
            </div>
            <span>{progress ?? 0}%</span>
          </div>
        )}

        <p className={`update-detail ${phase === 'error' ? 'is-error' : ''}`}>{phaseDetail}</p>

        {update.notes && (phase === 'available' || phase === 'downloaded' || phase === 'downloading') && (
          <div className="update-notes">
            <span>更新说明</span>
            <p>{update.notes}</p>
          </div>
        )}

        {platform === 'desktop' && phase === 'unsupported' && update.message && (
          <p className="settings-note">
            <CircleArrowUp size={13} /> {update.message}
          </p>
        )}

        <div className="update-actions">
          <button className="btn btn-secondary" onClick={() => void handleCheck()} disabled={busy || downloading || installing}>
            <RefreshCw size={15} className={busy ? 'spin' : ''} /> {busy ? '检查中…' : '检查更新'}
          </button>
          {canInstall && (
            <button className="btn btn-primary" onClick={() => void handleInstall()} disabled={installing}>
              {platform === 'web' ? <RefreshCw size={15} /> : platform === 'desktop' ? <RotateCw size={15} /> : <CircleArrowUp size={15} />}
              {installing ? '处理中…' : installLabel}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
