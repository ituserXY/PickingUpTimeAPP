import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChartNoAxesColumn,
  ChevronRight,
  Cloud,
  Flame,
  ListTodo,
  LogIn,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  SunMedium,
  Target,
  Timer,
  Trash2,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useSyncView } from '../hooks/useSyncView';
import { COLOR_PALETTE } from '../lib/constants';
import { formatDateWithWeek, getLunarInfo, todayStr } from '../lib/date';
import { getActiveStreak, getFocusMinutesOn } from '../lib/analytics';
import type { TaskList, ViewId } from '../types';
import { ColorPicker } from './ColorPicker';

const VIEW_TITLES: Record<string, string> = {
  today: '今日',
  tasks: '待办',
  calendar: '日历',
  goals: '目标',
  focus: '专注',
  stats: '统计',
  settings: '设置',
};

const TABS: { view: ViewId; label: string; icon: typeof SunMedium }[] = [
  { view: 'today', label: '今日', icon: SunMedium },
  { view: 'tasks', label: '待办', icon: ListTodo },
  { view: 'calendar', label: '日历', icon: CalendarDays },
  { view: 'goals', label: '目标', icon: Target },
  { view: 'focus', label: '专注', icon: Timer },
];

/** 移动端顶部栏：品牌 / 页面标题 + 搜索、快速添加、更多菜单 */
export function MobileTopbar() {
  const activeView = useAppStore((s) => s.activeView);
  const data = useAppStore((s) => s.data);
  const user = useAppStore((s) => s.user);
  const setSearchOpen = useAppStore((s) => s.setSearchOpen);
  const setQuickAddOpen = useAppStore((s) => s.setQuickAddOpen);
  const sync = useSyncView();
  const [menuOpen, setMenuOpen] = useState(false);

  const dateText = useMemo(() => {
    const today = todayStr();
    const lunar = getLunarInfo(new Date());
    return `${formatDateWithWeek(today)}${lunar.fullText ? ` · ${lunar.fullText}` : ''}`;
  }, []);

  const avatarChar = (user ? user.nickname || user.email : data.settings.userName).slice(0, 1).toUpperCase() || '拾';

  return (
    <>
      <header className="m-topbar">
        <div className="m-topbar-left">
          <img className="m-logo" src="./logo.png" alt="拾光" draggable={false} />
          <div className="m-topbar-titles">
            <strong className="serif">{VIEW_TITLES[activeView] || '拾光'}</strong>
            <span>{dateText}</span>
          </div>
        </div>
        <div className="m-topbar-actions">
          <button className="m-icon-btn" onClick={() => setSearchOpen(true)} aria-label="搜索">
            <Search size={19} />
          </button>
          <button className="m-icon-btn m-icon-primary" onClick={() => setQuickAddOpen(true)} aria-label="快速添加">
            <Plus size={20} strokeWidth={2.5} />
          </button>
          <button
            className={`m-avatar ${user ? '' : 'is-guest'}`}
            onClick={() => setMenuOpen(true)}
            aria-label={user ? '更多功能与设置' : '更多功能、登录与设置'}
          >
            {user ? avatarChar : <UserRound size={17} />}
            {user && <i className={`sync-dot m-avatar-dot tone-${sync.tone}`} />}
          </button>
        </div>
      </header>
      {menuOpen && <MobileMenuSheet onClose={() => setMenuOpen(false)} />}
    </>
  );
}

/** 移动端底部标签栏 */
export function MobileTabBar() {
  const activeView = useAppStore((s) => s.activeView);
  const data = useAppStore((s) => s.data);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const resetFilters = useAppStore((s) => s.resetFilters);

  const today = todayStr();
  const pendingToday = useMemo(
    () => data.tasks.filter((t) => !t.completed && t.dueDate === today).length,
    [data.tasks, today],
  );

  return (
    <nav className="m-tabbar" aria-label="主导航">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const active = activeView === tab.view;
        return (
          <button
            key={tab.view}
            className={`m-tab ${active ? 'active' : ''}`}
            onClick={() => {
              if (tab.view === 'tasks') resetFilters();
              setActiveView(tab.view);
            }}
            aria-current={active ? 'page' : undefined}
          >
            <span className="m-tab-icon">
              <Icon size={20} strokeWidth={active ? 2.3 : 1.8} />
              {tab.view === 'today' && pendingToday > 0 && (
                <i className="m-tab-badge">{pendingToday > 99 ? '99+' : pendingToday}</i>
              )}
            </span>
            <span className="m-tab-label">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

/** 移动端「更多」底部面板：统计、设置、主题、清单与标签 */
function MobileMenuSheet({ onClose }: { onClose: () => void }) {
  const data = useAppStore((s) => s.data);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setFilters = useAppStore((s) => s.setFilters);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const setQuickAddOpen = useAppStore((s) => s.setQuickAddOpen);
  const addList = useAppStore((s) => s.addList);
  const updateList = useAppStore((s) => s.updateList);
  const deleteList = useAppStore((s) => s.deleteList);
  const askConfirm = useAppStore((s) => s.askConfirm);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const addToast = useAppStore((s) => s.addToast);
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const openAuth = useAppStore((s) => s.openAuth);
  const syncNow = useAppStore((s) => s.syncNow);
  const sync = useSyncView();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLOR_PALETTE[5].value);
  const [syncing, setSyncing] = useState(false);

  const accountName = user ? user.nickname || user.email : '';
  const avatarChar = (user ? accountName : data.settings.userName).slice(0, 1).toUpperCase() || '拾';

  const goAuth = (mode: 'login' | 'register') => {
    onClose();
    openAuth(mode);
  };

  const handleSync = async () => {
    if (!user) return goAuth('login');
    if (!token) {
      onClose();
      openAuth('login', '登录已过期，请重新登录后继续同步（本机数据不会丢失）');
      return;
    }
    if (syncing) return;
    setSyncing(true);
    try {
      await syncNow();
    } finally {
      setSyncing(false);
    }
  };

  const today = todayStr();
  const streak = useMemo(() => getActiveStreak(data, today), [data, today]);
  const focusMinutes = useMemo(() => getFocusMinutesOn(data.focusSessions, today), [data.focusSessions, today]);
  const sortedLists = useMemo(() => [...data.lists].sort((a, b) => a.order - b.order), [data.lists]);
  const isDark =
    data.settings.theme === 'dark' ||
    (data.settings.theme === 'system' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches);

  const go = (view: ViewId) => {
    if (view === 'tasks') resetFilters();
    setActiveView(view);
    onClose();
  };

  const startCreate = () => {
    setEditingId(null);
    setCreating(true);
    setName('');
    setColor(COLOR_PALETTE[5].value);
  };

  const startEdit = (list: TaskList) => {
    setCreating(false);
    setEditingId(list.id);
    setName(list.name);
    setColor(list.color);
  };

  const cancelEdit = () => {
    setCreating(false);
    setEditingId(null);
    setName('');
  };

  const saveList = () => {
    const value = name.trim();
    if (!value) return;
    if (editingId) {
      updateList(editingId, { name: value, color });
      addToast({ type: 'success', title: `清单「${value}」已更新` });
    } else {
      addList(value, color);
      addToast({ type: 'success', title: `清单「${value}」已创建` });
    }
    cancelEdit();
  };

  const removeList = (list: TaskList) => {
    if (list.id === 'list-inbox') return;
    const count = data.tasks.filter((t) => t.listId === list.id).length;
    cancelEdit();
    askConfirm({
      title: '删除这个清单？',
      message: count > 0 ? `「${list.name}」中的 ${count} 条待办会被移到「收件箱」，不会被删除。` : `「${list.name}」将从清单中移除。`,
      confirmLabel: '删除清单',
      tone: 'danger',
      onConfirm: () => deleteList(list.id),
    });
  };

  const editingList = editingId ? data.lists.find((l) => l.id === editingId) : null;

  return (
    <div className="m-sheet-overlay" onClick={onClose}>
      <div className="m-sheet" role="dialog" aria-modal="true" aria-label="更多功能" onClick={(e) => e.stopPropagation()}>
        <div className="m-sheet-grab" />
        <div className="m-sheet-head">
          <div className="m-sheet-user">
            <span className="user-avatar-wrap">
              <span className={`user-avatar ${user ? '' : 'is-guest'}`}>{user ? avatarChar : <UserRound size={19} />}</span>
              {user && <i className={`sync-dot tone-${sync.tone}`} />}
            </span>
            <div className="m-sheet-user-meta">
              <strong>{user ? accountName : '未登录 · 游客模式'}</strong>
              <span>
                {user
                  ? `${sync.label}${sync.tone === 'synced' && sync.detail ? ` · ${sync.detail.replace('上次同步：', '')}` : ''}`
                  : `数据仅保存在本机 · 连续 ${streak} 天 · 今日专注 ${focusMinutes} 分钟`}
              </span>
            </div>
          </div>
          <button className="m-icon-btn" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="m-sheet-scroll">
          {user ? (
            <div className="m-account-card">
              <div className="m-account-info">
                <span className={`sync-dot tone-${sync.tone}`} />
                <div className="m-account-text">
                  <strong>{user.email}</strong>
                  <span>{sync.detail}</span>
                </div>
              </div>
              <div className="m-account-actions">
                <button className="btn btn-secondary btn-sm" onClick={() => void handleSync()} disabled={syncing}>
                  <RefreshCw size={14} className={syncing || sync.tone === 'syncing' ? 'spin' : ''} />
                  {syncing ? '同步中…' : '立即同步'}
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => go('settings')}>
                  账号设置 <ChevronRight size={14} />
                </button>
              </div>
            </div>
          ) : (
            <div className="m-account-card is-guest">
              <div className="m-account-info">
                <span className="m-account-icon">
                  <Cloud size={18} />
                </span>
                <div className="m-account-text">
                  <strong>登录 / 注册拾光账号</strong>
                  <span>待办、日程与目标在多设备间同步，每个账号的数据彼此独立</span>
                </div>
              </div>
              <div className="m-account-actions">
                <button className="btn btn-primary btn-sm" onClick={() => goAuth('login')}>
                  <LogIn size={14} /> 登录
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => goAuth('register')}>
                  <UserPlus size={14} /> 注册
                </button>
              </div>
            </div>
          )}

          <div className="m-sheet-grid">
            <button className="m-sheet-tile" onClick={() => go('stats')}>
              <span className="m-sheet-tile-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
                <ChartNoAxesColumn size={19} />
              </span>
              <strong>数据统计</strong>
              <small>趋势 · 热力图 · 洞察</small>
            </button>
            <button className="m-sheet-tile" onClick={() => go('settings')}>
              <span className="m-sheet-tile-icon" style={{ background: 'var(--surface-3)', color: 'var(--ink-2)' }}>
                <Settings size={19} />
              </span>
              <strong>设置</strong>
              <small>账号 · 外观 · 提醒 · 备份</small>
            </button>
            <button className="m-sheet-tile" onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}>
              <span className="m-sheet-tile-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)' }}>
                {isDark ? <SunMedium size={19} /> : <Moon size={19} />}
              </span>
              <strong>{isDark ? '浅色模式' : '深色模式'}</strong>
              <small>一键切换外观</small>
            </button>
            <button
              className="m-sheet-tile"
              onClick={() => {
                onClose();
                setQuickAddOpen(true);
              }}
            >
              <span className="m-sheet-tile-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
                <Sparkles size={19} />
              </span>
              <strong>智能添加</strong>
              <small>一句话记下待办或日程</small>
            </button>
          </div>

          <div className="m-sheet-section">
            <div className="m-sheet-label">
              <span>我的清单</span>
              <button className="m-sheet-label-btn" onClick={startCreate}>
                <Plus size={14} /> 新建
              </button>
            </div>

            {(creating || editingList) && (
              <div className="m-list-form">
                <input
                  className="input"
                  autoFocus
                  value={name}
                  maxLength={12}
                  placeholder="清单名称，例如：副业项目"
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveList();
                  }}
                />
                <ColorPicker value={color} onChange={setColor} />
                <div className="m-list-form-actions">
                  {editingList && editingList.id !== 'list-inbox' && (
                    <button className="btn btn-ghost btn-sm m-list-del" onClick={() => removeList(editingList)}>
                      <Trash2 size={14} /> 删除
                    </button>
                  )}
                  <span className="m-list-form-spacer" />
                  <button className="btn btn-secondary btn-sm" onClick={cancelEdit}>
                    取消
                  </button>
                  <button className="btn btn-primary btn-sm" onClick={saveList} disabled={!name.trim()}>
                    {editingList ? '保存' : '创建'}
                  </button>
                </div>
                {editingList?.id === 'list-inbox' && <div className="field-hint">「收件箱」是默认清单，不能删除，但可以改名或换色。</div>}
              </div>
            )}

            <div className="m-sheet-lists">
              {sortedLists.map((list) => {
                const count = data.tasks.filter((t) => !t.completed && t.listId === list.id).length;
                return (
                  <div key={list.id} className="m-sheet-list-row">
                    <button
                      className="m-sheet-list"
                      onClick={() => {
                        resetFilters();
                        setFilters({ listId: list.id });
                        setActiveView('tasks');
                        onClose();
                      }}
                    >
                      <span className="nav-dot" style={{ background: list.color }} />
                      <span className="m-sheet-list-name">{list.name}</span>
                      <span className="m-sheet-list-count">{count}</span>
                    </button>
                    <button className="m-sheet-list-edit" onClick={() => startEdit(list)} aria-label={`编辑清单 ${list.name}`}>
                      <Pencil size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="m-sheet-section">
            <div className="m-sheet-label">
              <span>标签</span>
            </div>
            {data.tags.length > 0 ? (
              <div className="m-sheet-tags">
                {data.tags.map((tag) => (
                  <button
                    key={tag.id}
                    className="m-sheet-tag"
                    onClick={() => {
                      resetFilters();
                      setFilters({ tag: tag.id });
                      setActiveView('tasks');
                      onClose();
                    }}
                  >
                    <span className="tag-dot" style={{ background: tag.color }} />
                    {tag.name}
                  </button>
                ))}
              </div>
            ) : (
              <div className="m-sheet-empty">还没有标签，创建待办时用 @ 添加</div>
            )}
          </div>
        </div>

        <div className="m-sheet-foot">
          <Flame size={13} /> 拾光 · 把今天过成自己想要的样子
        </div>
      </div>
    </div>
  );
}
