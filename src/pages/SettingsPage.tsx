import { DeviceSettings } from '../components/Devices';
import { ensureNotificationPermission } from '../lib/native';
import { Recovery } from '../components/Recovery';
import { useEffect, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
  Database,
  Download,
  FolderOpen,
  HardDrive,
  Info,
  Keyboard,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Sun,
  Timer,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ACCENT_META } from '../lib/constants';
import { getDesktop, isNativeMobile } from '../lib/storage';
import { APP_VERSION } from '../lib/appVersion';
import { AccountSettingsCard } from '../components/AccountSettingsCard';
import { UpdateSettingsCard } from '../components/UpdateSettingsCard';
import type { AccentKey, ThemeMode } from '../types';

const THEME_OPTIONS: { value: ThemeMode; label: string; icon: typeof Sun; desc: string }[] = [
  { value: 'light', label: '浅色', icon: Sun, desc: '温暖纸张质感' },
  { value: 'dark', label: '深色', icon: Moon, desc: '静谧夜间专注' },
  { value: 'system', label: '跟随系统', icon: Monitor, desc: '自动切换外观' },
];

export function SettingsPage() {
  const data = useAppStore((s) => s.data);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const exportData = useAppStore((s) => s.exportData);
  const importData = useAppStore((s) => s.importData);
  const resetToSeed = useAppStore((s) => s.resetToSeed);
  const clearAllData = useAppStore((s) => s.clearAllData);
  const askConfirm = useAppStore((s) => s.askConfirm);
  const addToast = useAppStore((s) => s.addToast);
  const user = useAppStore((s) => s.user);

  const settings = data.settings;
  const desktop = getDesktop();
  const isDesktop = desktop.isDesktop;
  const userId = user?.id ?? null;
  const [appInfo, setAppInfo] = useState<{ version: string; platform: string; dataPath: string }>({
    version: APP_VERSION,
    platform: 'web',
    dataPath: '浏览器本地存储（localStorage）',
  });

  useEffect(() => {
    let alive = true;
    desktop.getAppInfo(userId).then((info) => {
      if (alive) setAppInfo(info);
    });
    return () => {
      alive = false;
    };
  }, [desktop, userId]);

  const handleNotifyToggle = async () => {
    const next = !settings.notifications;
    if (next && isNativeMobile() && !(await ensureNotificationPermission())) {
      addToast({type:'warning',title:'请在系统设置中允许拾光发送通知'});
      return;
    }
    if (next && !isNativeMobile() && !isDesktop && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          addToast({ type: 'info', title: '浏览器未授权桌面通知', message: '站内提醒仍会正常弹出，你可以在浏览器地址栏重新允许通知。' });
        }
      } catch {
        // ignore
      }
    }
    updateSettings({ notifications: next });
  };

  const handleResetSeed = () => {
    askConfirm({
      title: '重置为示例数据？',
      message: '当前的待办、日程、目标与专注记录会被示例数据替换，此操作无法撤销。建议先导出备份。',
      confirmLabel: '重置为示例数据',
      tone: 'danger',
      onConfirm: resetToSeed,
    });
  };

  const handleClearAll = () => {
    askConfirm({
      title: '清空所有数据？',
      message: '所有待办、日程、目标、专注记录和标签都会被永久删除，只保留你的昵称、主题与强调色。此操作无法撤销。',
      confirmLabel: '确认清空',
      tone: 'danger',
      onConfirm: clearAllData,
    });
  };

  const shortcuts: { keys: string[]; label: string; note?: string }[] = [
    { keys: ['Ctrl', 'K'], label: '打开全局搜索与快捷操作' },
    { keys: ['Ctrl', 'N'], label: '新建待办' },
    { keys: ['Ctrl', 'Shift', 'A'], label: '智能快速添加' },
    { keys: ['Space'], label: '在专注页开始 / 暂停计时', note: '专注页' },
    { keys: ['Ctrl', 'Alt', 'N'], label: '系统级快速添加（窗口在后台时也可用）', note: '桌面版' },
    { keys: ['Esc'], label: '关闭当前弹窗或抽屉' },
  ];

  return (
    <div className="page page-narrow settings-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">PREFERENCES</div>
          <h1>设置</h1>
          <p className="page-sub">让拾光更贴合你的节奏与审美。登录账号后，偏好与数据会一起同步到你的其他设备。</p>
        </div>
      </div>

      <div className="settings-stack">
        {/* Account & sync */}
        <AccountSettingsCard />
        <Recovery />
        <DeviceSettings />

        {/* Profile */}
        <section className="card card-pad settings-card">
          <div className="settings-card-head">
            <span className="sc-icon">
              <User size={18} />
            </span>
            <div>
              <h3>个人资料</h3>
              <p>
                {user
                  ? '首页问候语会使用这个称呼；登录账号的昵称可在上方「账号与同步」中修改'
                  : '首页问候语和侧边栏会使用你的称呼'}
              </p>
            </div>
          </div>
          <div className="settings-row">
            <div className="sr-info">
              <strong>怎么称呼你</strong>
              <span>最多 12 个字符，例如「知夏」或你的英文名</span>
            </div>
            <div className="settings-name-wrap">
              <span className="user-avatar settings-avatar">{settings.userName.slice(0, 1) || '拾'}</span>
              <input
                className="input settings-name-input"
                value={settings.userName}
                maxLength={12}
                placeholder="输入昵称"
                onChange={(e) => updateSettings({ userName: e.target.value })}
              />
            </div>
          </div>
        </section>

        {/* Appearance */}
        <section className="card card-pad settings-card">
          <div className="settings-card-head">
            <span className="sc-icon">
              <Palette size={18} />
            </span>
            <div>
              <h3>外观主题</h3>
              <p>选择你喜欢的界面明暗与强调色</p>
            </div>
          </div>

          <div className="theme-options">
            {THEME_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <button key={opt.value} className={`theme-option ${settings.theme === opt.value ? 'active' : ''}`} onClick={() => updateSettings({ theme: opt.value })}>
                  <span className={`theme-preview tp-${opt.value}`}>
                    <span className="tp-side" />
                    <span className="tp-main">
                      <i />
                      <i />
                      <i />
                    </span>
                  </span>
                  <span className="theme-option-info">
                    <span className="to-title">
                      <Icon size={14} /> {opt.label}
                      {settings.theme === opt.value && <Check size={14} className="to-check" />}
                    </span>
                    <span className="to-desc">{opt.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="settings-divider" />
          <div className="settings-row">
            <div className="sr-info">
              <strong>强调色</strong>
              <span>影响按钮、进度、选中态与高亮元素</span>
            </div>
            <div className="accent-options">
              {(Object.keys(ACCENT_META) as AccentKey[]).map((key) => {
                const meta = ACCENT_META[key];
                return (
                  <button
                    key={key}
                    className={`accent-option ${settings.accent === key ? 'active' : ''}`}
                    onClick={() => updateSettings({ accent: key })}
                    title={meta.label}
                  >
                    <span className="accent-swatch" style={{ background: meta.color }}>
                      {settings.accent === key && <Check size={14} strokeWidth={3} />}
                    </span>
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Calendar & notifications */}
        <section className="card card-pad settings-card">
          <div className="settings-card-head">
            <span className="sc-icon">
              <CalendarDays size={18} />
            </span>
            <div>
              <h3>日期与提醒</h3>
              <p>日历显示方式与桌面通知</p>
            </div>
          </div>

          <div className="settings-row">
            <div className="sr-info">
              <strong>每周开始于</strong>
              <span>影响日历月视图、周视图与统计中的一周排列</span>
            </div>
            <div className="segmented settings-seg">
              <button className={settings.weekStart === 1 ? 'active' : ''} onClick={() => updateSettings({ weekStart: 1 })}>
                周一
              </button>
              <button className={settings.weekStart === 0 ? 'active' : ''} onClick={() => updateSettings({ weekStart: 0 })}>
                周日
              </button>
            </div>
          </div>

          <div className="settings-divider" />
          <div className="settings-row">
            <div className="sr-info">
              <strong>显示农历与节气</strong>
              <span>在日历和日期标题中显示农历日期、传统节日与二十四节气</span>
            </div>
            <button className={`switch ${settings.showLunar ? 'on' : ''}`} onClick={() => updateSettings({ showLunar: !settings.showLunar })} aria-label="切换农历显示" />
          </div>

          <div className="settings-divider" />
          <div className="settings-row">
            <div className="sr-info">
              <strong>系统通知提醒</strong>
              <span>待办与日程到达提醒时间、专注计时结束时发送系统通知</span>
            </div>
            <button className={`switch ${settings.notifications ? 'on' : ''}`} onClick={handleNotifyToggle} aria-label="切换通知提醒" />
          </div>

          {isDesktop && (
            <>
              <div className="settings-divider" />
              <div className="settings-row">
                <div className="sr-info">
                  <strong>关闭窗口时最小化到系统托盘</strong>
                  <span>点击关闭按钮后继续在后台运行，以便接收提醒；可从托盘菜单彻底退出</span>
                </div>
                <button
                  className={`switch ${settings.minimizeToTray ? 'on' : ''}`}
                  onClick={() => updateSettings({ minimizeToTray: !settings.minimizeToTray })}
                  aria-label="切换最小化到托盘"
                />
              </div>
              <div className="settings-divider" />
              <div className="settings-row">
                <div className="sr-info">
                  <strong>窗口大小与位置</strong>
                  <span>默认按屏幕的 86% 居中显示（不超过 1280 × 820），拖动后会记住上次的位置</span>
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={async () => {
                    const ok = await desktop.resetBounds();
                    addToast(
                      ok
                        ? { type: 'success', title: '窗口已恢复默认大小并居中' }
                        : { type: 'info', title: '当前环境不支持调整窗口' },
                    );
                  }}
                >
                  <Monitor size={14} /> 恢复默认窗口
                </button>
              </div>
            </>
          )}
        </section>

        {/* Focus settings */}
        <section className="card card-pad settings-card">
          <div className="settings-card-head">
            <span className="sc-icon">
              <Timer size={18} />
            </span>
            <div>
              <h3>专注设置</h3>
              <p>调整番茄钟时长与每日专注目标</p>
            </div>
          </div>
          <div className="focus-settings-grid">
            <div className="field">
              <label className="field-label">专注时长</label>
              <div className="number-input">
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={120}
                  value={settings.focusMinutes}
                  onChange={(e) => updateSettings({ focusMinutes: Math.max(1, Math.min(120, Number(e.target.value) || 1)) })}
                />
                <span>分钟</span>
              </div>
            </div>
            <div className="field">
              <label className="field-label">短休息</label>
              <div className="number-input">
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={30}
                  value={settings.shortBreakMinutes}
                  onChange={(e) => updateSettings({ shortBreakMinutes: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })}
                />
                <span>分钟</span>
              </div>
            </div>
            <div className="field">
              <label className="field-label">长休息</label>
              <div className="number-input">
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={60}
                  value={settings.longBreakMinutes}
                  onChange={(e) => updateSettings({ longBreakMinutes: Math.max(1, Math.min(60, Number(e.target.value) || 1)) })}
                />
                <span>分钟</span>
              </div>
            </div>
            <div className="field">
              <label className="field-label">每日专注目标</label>
              <div className="number-input">
                <input
                  className="input"
                  type="number"
                  min={15}
                  max={720}
                  step={15}
                  value={settings.dailyGoalMinutes}
                  onChange={(e) => updateSettings({ dailyGoalMinutes: Math.max(15, Math.min(720, Number(e.target.value) || 15)) })}
                />
                <span>分钟</span>
              </div>
            </div>
          </div>
          <div className="settings-divider" />
          <div className="settings-row">
            <div className="sr-info">
              <strong>专注结束后自动开始休息</strong>
              <span>完成一轮专注后，自动进入小憩或长休倒计时</span>
            </div>
            <button
              className={`switch ${settings.autoStartBreak ? 'on' : ''}`}
              onClick={() => updateSettings({ autoStartBreak: !settings.autoStartBreak })}
              aria-label="切换自动开始休息"
            />
          </div>
        </section>

        {/* Data */}
        <section className="card card-pad settings-card">
          <div className="settings-card-head">
            <span className="sc-icon">
              <Database size={18} />
            </span>
            <div>
              <h3>数据管理</h3>
              <p>
                {user
                  ? `当前账号「${user.nickname || user.email}」的数据：修改后自动同步到云端，并按账号独立保存`
                  : '当前为游客模式：数据只保存在本机；登录后会自动同步到你的账号'}
              </p>
            </div>
          </div>

          <div className="data-counts">
            <div>
              <strong className="num">{data.tasks.length}</strong>
              <span>待办</span>
            </div>
            <div>
              <strong className="num">{data.events.length}</strong>
              <span>日程</span>
            </div>
            <div>
              <strong className="num">{data.goals.length}</strong>
              <span>目标</span>
            </div>
            <div>
              <strong className="num">{data.focusSessions.length}</strong>
              <span>专注记录</span>
            </div>
            <div>
              <strong className="num">{data.tags.length}</strong>
              <span>标签</span>
            </div>
          </div>

          <div className="data-path">
            <HardDrive size={15} />
            <div className="data-path-text">
              <span>{user ? '当前账号在本机的数据存储位置（按账号隔离）' : '数据存储位置（游客空间）'}</span>
              <code title={appInfo.dataPath}>{appInfo.dataPath}</code>
            </div>
            {isDesktop && (
              <button className="btn btn-secondary btn-sm" onClick={() => void desktop.openDataFolder()}>
                <FolderOpen size={14} /> 打开文件夹
              </button>
            )}
          </div>

          <div className="data-actions">
            <button className="btn btn-secondary" onClick={() => void exportData()}>
              <Download size={15} /> 导出备份
            </button>
            <button className="btn btn-secondary" onClick={() => void importData()}>
              <Upload size={15} /> 导入备份
            </button>
            <button className="btn btn-secondary" onClick={handleResetSeed}>
              <RefreshCw size={15} /> 重置为示例数据
            </button>
            <button className="btn btn-danger" onClick={handleClearAll}>
              <Trash2 size={15} /> 清空所有数据
            </button>
          </div>
          <p className="settings-note">
            <Info size={13} /> 备份文件为 JSON 格式，包含全部待办、日程、目标、专注记录与设置。导入备份会整体替换当前数据。
            {user
              ? '当前已登录：清空或导入后的结果会自动同步到这个账号的其他设备。'
              : '当前为游客模式：这些操作只影响本机数据，不会影响任何已登录账号的云端数据。'}
          </p>
        </section>

        {/* Software update */}
        <UpdateSettingsCard />

        {/* Shortcuts & About */}
        <section className="card card-pad settings-card">
          <div className="settings-card-head">
            <span className="sc-icon">
              <Keyboard size={18} />
            </span>
            <div>
              <h3>快捷键</h3>
              <p>熟练之后，双手不必离开键盘</p>
            </div>
          </div>
          <div className="shortcut-list">
            {shortcuts.map((s) => (
              <div key={s.label} className="shortcut-row">
                <span className="shortcut-label">
                  {s.label}
                  {s.note && <em>{s.note}</em>}
                </span>
                <span className="shortcut-keys">
                  {s.keys.map((k) => (
                    <kbd key={k}>{k}</kbd>
                  ))}
                </span>
              </div>
            ))}
          </div>

          <div className="settings-divider" />
          <div className="about-row">
            <img src="./logo.png" alt="拾光" className="about-logo" />
            <div className="about-info">
              <strong>拾光 · Shiguang</strong>
              <span>把今天，过成想要的样子。</span>
            </div>
            <div className="about-version">
              <span>版本 {appInfo.version}</span>
              <em>{isDesktop ? '桌面版' : isNativeMobile() ? '安卓版' : '网页版'}</em>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
