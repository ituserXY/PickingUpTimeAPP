import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Cloud,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Server,
  ShieldCheck,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { apiBaseHint, normalizeApiBase, requiresApiBase } from '../lib/cloud';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validatePassword(pwd: string): string | null {
  if (pwd.length < 8) return '密码至少需要 8 位';
  if (pwd.length > 72) return '密码不能超过 72 位';
  if (!/[A-Za-z]/.test(pwd) || !/\d/.test(pwd)) return '密码需要同时包含字母和数字';
  return null;
}

/** 登录 / 注册弹窗：三端共用的账号入口 */
export function AuthModal() {
  const open = useAppStore((s) => s.authOpen);
  const mode = useAppStore((s) => s.authMode);
  const notice = useAppStore((s) => s.authNotice);
  const apiBase = useAppStore((s) => s.apiBase);
  const user = useAppStore((s) => s.user);
  const closeAuth = useAppStore((s) => s.closeAuth);
  const openAuth = useAppStore((s) => s.openAuth);
  const login = useAppStore((s) => s.login);
  const register = useAppStore((s) => s.register);
  const setApiBaseUrl = useAppStore((s) => s.setApiBaseUrl);
  const addToast = useAppStore((s) => s.addToast);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [nickname, setNickname] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [serverOpen, setServerOpen] = useState(false);
  const [serverInput, setServerInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  const needServer = requiresApiBase();
  const isRegister = mode === 'register';

  // 每次打开时重置表单与服务器地址
  useEffect(() => {
    if (!open) return;
    setEmail('');
    setPassword('');
    setConfirm('');
    setNickname('');
    setShowPwd(false);
    setError(null);
    setSubmitting(false);
    const base = useAppStore.getState().apiBase;
    setServerInput(base);
    setServerOpen(requiresApiBase() || !!base);
    const timer = window.setTimeout(() => emailRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [open]);

  // 切换登录 / 注册时清除上一次的报错
  useEffect(() => {
    setError(null);
  }, [mode]);

  // Esc 关闭（提交过程中不响应）
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        e.stopPropagation();
        closeAuth();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, submitting, closeAuth]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitting) return;
    setError(null);

    // 先保存服务器地址（桌面端 / 安卓端必须填写）
    const nextBase = normalizeApiBase(serverInput);
    if (nextBase !== apiBase) setApiBaseUrl(serverInput);
    if (needServer && !nextBase) {
      setServerOpen(true);
      setError('请先填写拾光服务器的地址（例如 https://shiguang.example.com），登录后数据才能同步到你的账号');
      return;
    }

    const account = email.trim().toLowerCase();
    if (!account) {
      setError('请输入邮箱地址');
      return;
    }
    if (!EMAIL_RE.test(account)) {
      setError('邮箱格式不正确，例如 name@example.com');
      return;
    }
    if (!password) {
      setError('请输入密码');
      return;
    }

    if (isRegister) {
      if (nickname.trim().length > 24) {
        setError('昵称最多 24 个字符');
        return;
      }
      const pwdError = validatePassword(password);
      if (pwdError) {
        setError(pwdError);
        return;
      }
      if (password !== confirm) {
        setError('两次输入的密码不一致');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = isRegister
        ? await register({ email: account, password, nickname: nickname.trim() || undefined })
        : await login(account, password);
      if (!res.ok) {
        setError(res.error || '操作失败，请稍后重试');
        return;
      }
      const st = useAppStore.getState();
      const name = st.user?.nickname || st.data.settings.userName || '拾光用户';
      addToast({
        type: 'success',
        title: isRegister ? `账号创建成功，欢迎你，${name}` : `欢迎回来，${name}`,
        message: st.pendingImport
          ? '请选择是否把本机现有的数据导入这个账号'
          : '你的待办、日程与目标会自动同步到这个账号',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const serverLabel = serverInput.trim()
    ? normalizeApiBase(serverInput)
    : needServer
      ? '未设置'
      : '当前网站同源 /api';

  return (
    <div
      className={`overlay auth-overlay ${open ? '' : 'is-hidden'}`}
      style={open ? undefined : { display: 'none' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) closeAuth();
      }}
      aria-hidden={!open}
    >
      <div className="modal modal-sm auth-modal" role="dialog" aria-modal="true" aria-label="登录或注册拾光账号">
        <div className="auth-inner">
          <button className="icon-btn auth-close" onClick={closeAuth} aria-label="关闭" title="关闭 (Esc)" disabled={submitting}>
            <X size={18} />
          </button>

          <div className="auth-hero">
            <img src="./logo.png" alt="拾光" className="auth-logo" draggable={false} />
            <div>
              <div className="auth-brand serif">拾光</div>
              <div className="auth-tagline">{isRegister ? '创建属于你的拾光账号' : '登录，让时光在多设备间延续'}</div>
            </div>
          </div>

          {notice && (
            <div className="auth-notice">
              <AlertCircle size={15} />
              <span>{notice}</span>
            </div>
          )}

          {user && !notice && (
            <div className="auth-notice">
              <AlertCircle size={15} />
              <span>当前账号 {user.email} 的登录已过期，重新登录后会继续同步本机尚未上传的改动</span>
            </div>
          )}

          <div className="auth-tabs segmented" role="tablist" aria-label="登录或注册">
            <button
              type="button"
              role="tab"
              aria-selected={!isRegister}
              className={!isRegister ? 'active' : ''}
              onClick={() => openAuth('login')}
              disabled={submitting}
            >
              登录
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegister}
              className={isRegister ? 'active' : ''}
              onClick={() => openAuth('register')}
              disabled={submitting}
            >
              注册
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {isRegister && (
              <div className="field">
                <label className="field-label" htmlFor="auth-nickname">
                  <UserRound size={13} /> 昵称（可选）
                </label>
                <input
                  id="auth-nickname"
                  className="input"
                  value={nickname}
                  maxLength={24}
                  placeholder="怎么称呼你，例如：知夏"
                  autoComplete="nickname"
                  onChange={(e) => setNickname(e.target.value)}
                />
              </div>
            )}

            <div className="field">
              <label className="field-label" htmlFor="auth-email">
                <Mail size={13} /> 邮箱
              </label>
              <input
                id="auth-email"
                ref={emailRef}
                className="input"
                type="email"
                value={email}
                placeholder="name@example.com"
                autoComplete="email"
                autoCapitalize="off"
                spellCheck={false}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="auth-password">
                <Lock size={13} /> 密码
              </label>
              <div className="auth-pwd-wrap">
                <input
                  id="auth-password"
                  className="input"
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  placeholder={isRegister ? '至少 8 位，同时包含字母和数字' : '输入密码'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="auth-pwd-eye"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={showPwd ? '隐藏密码' : '显示密码'}
                  title={showPwd ? '隐藏密码' : '显示密码'}
                  tabIndex={-1}
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {isRegister && (
              <div className="field">
                <label className="field-label" htmlFor="auth-confirm">
                  <ShieldCheck size={13} /> 确认密码
                </label>
                <input
                  id="auth-confirm"
                  className="input"
                  type={showPwd ? 'text' : 'password'}
                  value={confirm}
                  placeholder="再输入一次密码"
                  autoComplete="new-password"
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
            )}

            <div className={`auth-server ${serverOpen ? 'open' : ''}`}>
              <button
                type="button"
                className="auth-server-toggle"
                onClick={() => setServerOpen((v) => !v)}
                aria-expanded={serverOpen}
              >
                <Server size={13} />
                <span className="auth-server-label">
                  同步服务器：<em>{serverLabel}</em>
                </span>
                <ChevronDown size={14} className="auth-server-arrow" />
              </button>
              {serverOpen && (
                <div className="auth-server-body">
                  <input
                    className="input input-sm"
                    value={serverInput}
                    placeholder={needServer ? 'https://shiguang.example.com' : '留空使用当前网站同源 /api'}
                    autoCapitalize="off"
                    spellCheck={false}
                    onChange={(e) => setServerInput(e.target.value)}
                  />
                  <div className="field-hint">
                    {needServer
                      ? '桌面端与安卓端需要填写已部署的拾光服务器地址（只需填写一次）。'
                      : '网页版默认使用当前网站同源 /api，由服务器反向代理到拾光账号服务；如果账号服务部署在其他地址，可在此填写。'}
                    {!needServer && apiBaseHint() ? ` 当前生效：${apiBaseHint()}` : ''}
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className="auth-error" role="alert">
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-lg auth-submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 size={16} className="spin" /> {isRegister ? '正在创建账号…' : '正在登录…'}
                </>
              ) : isRegister ? (
                <>
                  <UserPlus size={16} /> 注册并登录
                </>
              ) : (
                <>
                  <LogIn size={16} /> 登录
                </>
              )}
            </button>
          </form>

          <div className="auth-switch">
            {isRegister ? (
              <>
                已经有账号了？
                <button type="button" onClick={() => openAuth('login')} disabled={submitting}>
                  直接登录
                </button>
              </>
            ) : (
              <>
                还没有账号？
                <button type="button" onClick={() => openAuth('register')} disabled={submitting}>
                  免费注册一个
                </button>
              </>
            )}
          </div>

          <div className="auth-foot">
            <Cloud size={13} />
            <span>每个账号的数据相互独立并加密保存密码，只有登录该账号的设备才能看到你的待办、日程与目标。</span>
          </div>
        </div>
      </div>
    </div>
  );
}
