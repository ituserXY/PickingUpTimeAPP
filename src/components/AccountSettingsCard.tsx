import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Server,
  ShieldCheck,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useSyncView } from '../hooks/useSyncView';
import { formatSyncTime } from '../lib/syncState';
import { normalizeApiBase, requiresApiBase } from '../lib/cloud';

/** 设置页「账号与同步」卡片：登录入口、账号信息、同步状态、改昵称 / 改密码 / 退出、服务器地址 */
export function AccountSettingsCard() {
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const apiBase = useAppStore((s) => s.apiBase);
  const conflict = useAppStore((s) => s.conflict);
  const pendingImport = useAppStore((s) => s.pendingImport);
  const openAuth = useAppStore((s) => s.openAuth);
  const logout = useAppStore((s) => s.logout);
  const syncNow = useAppStore((s) => s.syncNow);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const setApiBaseUrl = useAppStore((s) => s.setApiBaseUrl);
  const resolveConflict = useAppStore((s) => s.resolveConflict);
  const resolvePendingImport = useAppStore((s) => s.resolvePendingImport);
  const askConfirm = useAppStore((s) => s.askConfirm);
  const addToast = useAppStore((s) => s.addToast);
  const sync = useSyncView();

  const needServer = requiresApiBase();

  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [nickError, setNickError] = useState<string | null>(null);
  const [savingNick, setSavingNick] = useState(false);

  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [savingPwd, setSavingPwd] = useState(false);

  const [serverInput, setServerInput] = useState(apiBase);
  const [syncing, setSyncing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [busyAction, setBusyAction] = useState<'cloud' | 'local' | 'import' | 'empty' | null>(null);

  useEffect(() => {
    setNickname(user?.nickname ?? '');
    setNickError(null);
    setPwdError(null);
    setCurrentPwd('');
    setNewPwd('');
    setConfirmPwd('');
  }, [user?.id, user?.nickname]);

  useEffect(() => {
    setServerInput(apiBase);
  }, [apiBase]);

  const avatarChar = (user?.nickname || user?.email || '拾').slice(0, 1).toUpperCase();

  const handleSyncNow = async () => {
    if (!user) return openAuth('login');
    if (!token) return openAuth('login', '登录已过期，请重新登录后继续同步（本机数据不会丢失）');
    if (syncing) return;
    setSyncing(true);
    try {
      await syncNow();
      const st = useAppStore.getState();
      if (st.conflict) {
        addToast({ type: 'warning', title: '发现数据冲突', message: '云端与本机都有新改动，请选择保留哪一份' });
      } else if (st.syncStatus === 'error') {
        addToast({ type: 'error', title: '同步失败', message: st.syncError || '请稍后重试' });
      } else if (st.syncStatus === 'synced') {
        addToast({ type: 'success', title: '已与云端同步', message: st.lastSyncedAt ? `上次同步：${formatSyncTime(st.lastSyncedAt)}` : undefined });
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleLogout = () => {
    if (loggingOut) return;
    askConfirm({
      title: '退出当前账号？',
      message: '退出后会回到本机游客数据；你的账号数据仍安全保存在云端，下次登录同一账号即可恢复。',
      confirmLabel: '退出登录',
      onConfirm: () => {
        setLoggingOut(true);
        void logout().finally(() => setLoggingOut(false));
      },
    });
  };

  const saveNickname = async () => {
    if (!user || savingNick) return;
    const value = nickname.trim();
    if (!value) {
      setNickError('昵称不能为空');
      return;
    }
    if (value.length > 24) {
      setNickError('昵称最多 24 个字符');
      return;
    }
    if (value === user.nickname) {
      setNickError(null);
      addToast({ type: 'info', title: '昵称没有变化' });
      return;
    }
    setNickError(null);
    setSavingNick(true);
    try {
      const res = await updateProfile({ nickname: value });
      if (res.ok) {
        addToast({ type: 'success', title: '昵称已更新', message: `现在可以称呼你为「${value}」` });
      } else {
        setNickError(res.error || '保存失败，请稍后重试');
      }
    } finally {
      setSavingNick(false);
    }
  };

  const savePassword = async () => {
    if (!user || savingPwd) return;
    setPwdError(null);
    if (!currentPwd) {
      setPwdError('请输入当前密码');
      return;
    }
    if (newPwd.length < 8) {
      setPwdError('新密码至少需要 8 位');
      return;
    }
    if (!/[A-Za-z]/.test(newPwd) || !/\d/.test(newPwd)) {
      setPwdError('新密码需要同时包含字母和数字');
      return;
    }
    if (newPwd === currentPwd) {
      setPwdError('新密码不能与当前密码相同');
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError('两次输入的新密码不一致');
      return;
    }
    setSavingPwd(true);
    try {
      const res = await updateProfile({ currentPassword: currentPwd, newPassword: newPwd });
      if (res.ok) {
        setCurrentPwd('');
        setNewPwd('');
        setConfirmPwd('');
        addToast({ type: 'success', title: '密码已更新', message: '其他设备上的登录已失效，需要用新密码重新登录' });
      } else {
        setPwdError(res.error || '修改失败，请稍后重试');
      }
    } finally {
      setSavingPwd(false);
    }
  };

  const applyServer = () => {
    const raw = serverInput.trim();
    const next = normalizeApiBase(raw);
    if (raw && !/^https?:\/\/[^\s/]+/i.test(next)) {
      addToast({ type: 'error', title: '服务器地址格式不正确', message: '请填写形如 https://shiguang.example.com 的地址' });
      return;
    }
    if (next === apiBase) {
      addToast({ type: 'info', title: '服务器地址没有变化' });
      return;
    }
    setApiBaseUrl(raw);
    addToast({
      type: 'success',
      title: next ? '同步服务器地址已保存' : '已切换为当前网站同源 /api',
      message: next
        ? user
          ? '更换服务器后，请退出登录并重新登录该服务器上的账号'
          : '登录与同步将通过这个地址访问拾光账号服务'
        : '网页版会通过当前网站的 /api 访问拾光账号服务',
    });
  };

  const runConflict = async (choice: 'cloud' | 'local') => {
    if (busyAction) return;
    setBusyAction(choice);
    try {
      await resolveConflict(choice);
    } finally {
      setBusyAction(null);
    }
  };

  const runImport = async (useLocal: boolean) => {
    if (busyAction) return;
    setBusyAction(useLocal ? 'import' : 'empty');
    try {
      await resolvePendingImport(useLocal);
    } finally {
      setBusyAction(null);
    }
  };

  const serverNow = apiBase || (needServer ? '未配置' : '当前网站同源 /api');

  return (
    <section className="card card-pad settings-card account-card">
      <div className="settings-card-head">
        <span className="sc-icon">
          <Cloud size={18} />
        </span>
        <div className="account-card-title">
          <h3>账号与同步</h3>
          <p>
            {user
              ? `已登录 ${user.email} · 数据按账号独立保存，并在登录同一账号的设备间同步`
              : '登录后，待办、日程与目标会在电脑、手机与网页之间同步；每个账号的数据彼此独立'}
          </p>
        </div>
        {user && (
          <span className={`account-status-chip tone-${sync.tone}`}>
            <i className={`sync-dot tone-${sync.tone}`} />
            {sync.label}
          </span>
        )}
      </div>

      {user ? (
        <div className="account-box">
          <div className="account-identity">
            <span className="user-avatar account-avatar">{avatarChar}</span>
            <div className="account-identity-text">
              <strong>{user.nickname || '拾光用户'}</strong>
              <span>{user.email}</span>
              <em className={`account-sync-detail tone-${sync.tone}`}>{sync.detail}</em>
            </div>
            <div className="account-actions">
              <button
                className="btn btn-primary btn-sm"
                onClick={() => void handleSyncNow()}
                disabled={syncing || sync.tone === 'syncing'}
              >
                {syncing || sync.tone === 'syncing' ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                {syncing ? '同步中…' : '立即同步'}
              </button>
              <button className="btn btn-secondary btn-sm" onClick={handleLogout} disabled={loggingOut}>
                {loggingOut ? <Loader2 size={14} className="spin" /> : <LogOut size={14} />}
                {loggingOut ? '正在退出…' : '退出登录'}
              </button>
            </div>
          </div>

          {!token && (
            <div className="account-alert danger">
              <AlertTriangle size={15} />
              <span>登录已过期，本机数据不会丢失。重新登录后会自动继续同步尚未上传的改动。</span>
              <button className="btn btn-primary btn-sm" onClick={() => openAuth('login', '登录已过期，请重新登录后继续同步（本机数据不会丢失）')}>
                <LogIn size={14} /> 重新登录
              </button>
            </div>
          )}

          {token && sync.tone === 'error' && (
            <div className="account-alert danger">
              <AlertTriangle size={15} />
              <span>{sync.detail}。稍后会自动重试，也可以点击「立即同步」。</span>
            </div>
          )}

          {conflict && (
            <div className="account-alert warning">
              <AlertTriangle size={15} />
              <span>
                云端（版本 v{conflict.server.version}
                {conflict.server.updatedAt ? `，${formatSyncTime(conflict.server.updatedAt)}更新` : ''}）与本机都有新改动，请选择保留哪一份：
              </span>
              <div className="account-alert-actions">
                <button className="btn btn-secondary btn-sm" disabled={!!busyAction} onClick={() => void runConflict('cloud')}>
                  {busyAction === 'cloud' ? <Loader2 size={14} className="spin" /> : <Cloud size={14} />} 保留云端数据
                </button>
                <button className="btn btn-secondary btn-sm" disabled={!!busyAction} onClick={() => void runConflict('local')}>
                  {busyAction === 'local' ? <Loader2 size={14} className="spin" /> : <HardDrive size={14} />} 用本机数据覆盖云端
                </button>
              </div>
            </div>
          )}

          {pendingImport && (
            <div className="account-alert warning">
              <AlertTriangle size={15} />
              <span>这个账号的云端还没有数据，而本机（游客模式）里已有内容。要把本机数据导入账号吗？</span>
              <div className="account-alert-actions">
                <button className="btn btn-primary btn-sm" disabled={!!busyAction} onClick={() => void runImport(true)}>
                  {busyAction === 'import' ? <Loader2 size={14} className="spin" /> : <Cloud size={14} />} 导入本机数据
                </button>
                <button className="btn btn-secondary btn-sm" disabled={!!busyAction} onClick={() => void runImport(false)}>
                  {busyAction === 'empty' ? <Loader2 size={14} className="spin" /> : <HardDrive size={14} />} 从空白开始
                </button>
              </div>
            </div>
          )}

          <div className="settings-divider" />

          <div className="account-forms">
            <div className="account-form">
              <label className="field-label" htmlFor="acc-nickname">
                <UserRound size={13} /> 账号昵称
              </label>
              <div className="account-inline">
                <input
                  id="acc-nickname"
                  className="input"
                  value={nickname}
                  maxLength={24}
                  placeholder="1-24 个字符"
                  autoComplete="nickname"
                  onChange={(e) => {
                    setNickname(e.target.value);
                    if (nickError) setNickError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) void saveNickname();
                  }}
                />
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => void saveNickname()}
                  disabled={savingNick || !nickname.trim() || nickname.trim() === user.nickname}
                >
                  {savingNick ? <Loader2 size={14} className="spin" /> : <CheckCircle2 size={14} />}
                  {savingNick ? '保存中…' : '保存昵称'}
                </button>
              </div>
              {nickError && (
                <div className="field-error" role="alert">
                  {nickError}
                </div>
              )}
              <div className="field-hint">昵称会显示在登录后的侧边栏、移动端菜单与设置页中。</div>
            </div>

            <div className="account-form">
              <label className="field-label">
                <KeyRound size={13} /> 修改密码
              </label>
              <div className="account-pwd-grid">
                <input
                  className="input"
                  type={showPwd ? 'text' : 'password'}
                  value={currentPwd}
                  placeholder="当前密码"
                  autoComplete="current-password"
                  onChange={(e) => {
                    setCurrentPwd(e.target.value);
                    if (pwdError) setPwdError(null);
                  }}
                />
                <input
                  className="input"
                  type={showPwd ? 'text' : 'password'}
                  value={newPwd}
                  placeholder="新密码（至少 8 位，含字母和数字）"
                  autoComplete="new-password"
                  onChange={(e) => {
                    setNewPwd(e.target.value);
                    if (pwdError) setPwdError(null);
                  }}
                />
                <input
                  className="input"
                  type={showPwd ? 'text' : 'password'}
                  value={confirmPwd}
                  placeholder="确认新密码"
                  autoComplete="new-password"
                  onChange={(e) => {
                    setConfirmPwd(e.target.value);
                    if (pwdError) setPwdError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) void savePassword();
                  }}
                />
              </div>
              <div className="account-inline">
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => void savePassword()}
                  disabled={savingPwd || !currentPwd || !newPwd || !confirmPwd}
                >
                  {savingPwd ? <Loader2 size={14} className="spin" /> : <ShieldCheck size={14} />}
                  {savingPwd ? '更新中…' : '更新密码'}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPwd((v) => !v)}>
                  {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
                  {showPwd ? '隐藏密码' : '显示密码'}
                </button>
              </div>
              {pwdError && (
                <div className="field-error" role="alert">
                  {pwdError}
                </div>
              )}
              <div className="field-hint">修改密码后，其他设备上的登录会失效，需要用新密码重新登录；当前设备保持登录。</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="account-box account-guest">
          <div className="account-identity">
            <span className="user-avatar account-avatar is-guest">
              <UserRound size={20} />
            </span>
            <div className="account-identity-text">
              <strong>还没有登录账号</strong>
              <span>当前是游客模式：所有数据只保存在本机，换一台设备就看不到了。</span>
              <em>登录后自动同步到你的账号，每个账号的数据彼此独立、只有你自己能看到。</em>
            </div>
          </div>
          <div className="account-guest-actions">
            <button className="btn btn-primary" onClick={() => openAuth('login')}>
              <LogIn size={15} /> 登录已有账号
            </button>
            <button className="btn btn-secondary" onClick={() => openAuth('register')}>
              <UserPlus size={15} /> 注册新账号
            </button>
          </div>
          <ul className="account-perks">
            <li>
              <ShieldCheck size={14} />
              <span>每人独立空间：服务端按账号 ID 隔离存储，任何请求都无法读取其他账号的数据</span>
            </li>
            <li>
              <Cloud size={14} />
              <span>多端同步：电脑、安卓手机与网页版登录同一账号，待办、日程、目标与专注记录保持一致</span>
            </li>
            <li>
              <HardDrive size={14} />
              <span>离线可用：没网时照常记录，联网后自动同步；登录前的游客数据也可以一键导入账号</span>
            </li>
          </ul>
        </div>
      )}

      <div className="settings-divider" />

      <div className="settings-row account-server-row">
        <div className="sr-info">
          <strong>同步服务器地址</strong>
          <span>
            {needServer
              ? '桌面端与安卓端需要填写已部署的拾光服务器地址，例如 https://shiguang.example.com（只需填写一次）'
              : '网页版默认使用当前网站同源 /api（由 Nginx 反向代理到拾光账号服务）；如果账号服务部署在其他地址，可在此填写'}
          </span>
        </div>
        <div className="account-server-edit">
          <input
            className="input"
            value={serverInput}
            placeholder={needServer ? 'https://shiguang.example.com' : '留空使用当前网站 /api'}
            autoCapitalize="off"
            spellCheck={false}
            onChange={(e) => setServerInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) applyServer();
            }}
          />
          <button className="btn btn-secondary btn-sm" onClick={applyServer} disabled={normalizeApiBase(serverInput) === apiBase}>
            <Server size={14} /> 保存
          </button>
        </div>
      </div>
      <div className="account-server-now">
        <Server size={13} />
        <span>
          当前生效：<code>{serverNow}</code>
        </span>
      </div>
    </section>
  );
}
