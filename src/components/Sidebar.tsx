import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChartNoAxesColumn,
  Flame,
  Inbox,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  SunMedium,
  Target,
  Timer,
  Trash2,
  UserRound,
  X,
  ListTodo,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useSyncView } from '../hooks/useSyncView';
import { COLOR_PALETTE } from '../lib/constants';
import { todayStr } from '../lib/date';
import { getActiveStreak, getFocusMinutesOn } from '../lib/analytics';
import type { ViewId } from '../types';
import { Modal } from './Modal';
import { ColorPicker } from './ColorPicker';

interface NavDef {
  view: ViewId;
  label: string;
  icon: typeof Sun;
}

const NAV_ITEMS: NavDef[] = [
  { view: 'today', label: '今日', icon: Sun },
  { view: 'tasks', label: '全部待办', icon: Inbox },
  { view: 'calendar', label: '日历日程', icon: CalendarDays },
  { view: 'goals', label: '目标规划', icon: Target },
  { view: 'focus', label: '专注空间', icon: Timer },
  { view: 'stats', label: '数据统计', icon: ChartNoAxesColumn },
];

export function Sidebar() {
  const data = useAppStore((s) => s.data);
  const activeView = useAppStore((s) => s.activeView);
  const filters = useAppStore((s) => s.filters);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setFilters = useAppStore((s) => s.setFilters);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const addList = useAppStore((s) => s.addList);
  const updateList = useAppStore((s) => s.updateList);
  const deleteList = useAppStore((s) => s.deleteList);
  const deleteTag = useAppStore((s) => s.deleteTag);
  const askConfirm = useAppStore((s) => s.askConfirm);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const addToast = useAppStore((s) => s.addToast);
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const openAuth = useAppStore((s) => s.openAuth);
  const syncNow = useAppStore((s) => s.syncNow);
  const sync = useSyncView();

  const [listModalOpen, setListModalOpen] = useState(false);
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [listName, setListName] = useState('');
  const [listColor, setListColor] = useState(COLOR_PALETTE[5].value);
  const [syncing, setSyncing] = useState(false);

  const accountName = user ? user.nickname || user.email : '';
  const avatarChar = (user ? accountName : data.settings.userName).slice(0, 1).toUpperCase() || '拾';

  const handleQuickSync = async () => {
    if (!user) {
      openAuth('login');
      return;
    }
    if (!token) {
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
  const pendingToday = useMemo(
    () => data.tasks.filter((t) => !t.completed && t.dueDate === today).length,
    [data.tasks, today],
  );
  const inboxCount = useMemo(
    () => data.tasks.filter((t) => !t.completed && t.listId === 'list-inbox').length,
    [data.tasks],
  );
  const streak = useMemo(() => getActiveStreak(data, today), [data, today]);
  const todayFocus = useMemo(() => getFocusMinutesOn(data.focusSessions, today), [data.focusSessions, today]);
  const goalMinutes = data.settings.dailyGoalMinutes;
  const focusPercent = Math.min(100, Math.round((todayFocus / Math.max(1, goalMinutes)) * 100));
  const isDark = data.settings.theme === 'dark';

  const sortedLists = useMemo(() => [...data.lists].sort((a, b) => a.order - b.order), [data.lists]);

  const badgeFor = (view: ViewId): number => {
    if (view === 'today') return pendingToday;
    if (view === 'tasks') return inboxCount;
    return 0;
  };

  const handleListClick = (listId: string) => {
    resetFilters();
    setFilters({ listId });
    setActiveView('tasks');
  };

  const handleTagClick = (tagId: string) => {
    resetFilters();
    setFilters({ tag: tagId });
    setActiveView('tasks');
  };

  const openCreateList = () => {
    setEditingListId(null);
    setListName('');
    setListColor(COLOR_PALETTE[5].value);
    setListModalOpen(true);
  };

  const openEditList = (listId: string) => {
    const list = data.lists.find((l) => l.id === listId);
    if (!list) return;
    setEditingListId(listId);
    setListName(list.name);
    setListColor(list.color);
    setListModalOpen(true);
  };

  const closeListModal = () => {
    setListModalOpen(false);
    setEditingListId(null);
    setListName('');
  };

  const handleSaveList = () => {
    const name = listName.trim();
    if (!name) return;
    if (editingListId) {
      updateList(editingListId, { name, color: listColor });
      addToast({ type: 'success', title: `清单「${name}」已更新` });
    } else {
      addList(name, listColor);
      addToast({ type: 'success', title: `清单「${name}」已创建` });
    }
    closeListModal();
  };

  const handleDeleteList = () => {
    if (!editingListId || editingListId === 'list-inbox') return;
    const list = data.lists.find((l) => l.id === editingListId);
    if (!list) return;
    const targetId = editingListId;
    const count = data.tasks.filter((t) => t.listId === targetId).length;
    closeListModal();
    askConfirm({
      title: '删除这个清单？',
      message: count > 0 ? `「${list.name}」中的 ${count} 条待办会被移到「收件箱」，不会被删除。` : `「${list.name}」将从侧边栏移除。`,
      confirmLabel: '删除清单',
      tone: 'danger',
      onConfirm: () => deleteList(targetId),
    });
  };

  const confirmDeleteTag = (tagId: string, tagName: string) => {
    const count = data.tasks.filter((t) => t.tags.includes(tagId)).length;
    askConfirm({
      title: '删除这个标签？',
      message: count > 0 ? `标签「${tagName}」会从 ${count} 条待办上移除，待办本身不受影响。` : `标签「${tagName}」将被删除。`,
      confirmLabel: '删除标签',
      tone: 'danger',
      onConfirm: () => {
        deleteTag(tagId);
        addToast({ type: 'info', title: `标签「${tagName}」已删除` });
      },
    });
  };

  const isListActive = (listId: string) =>
    activeView === 'tasks' && filters.listId === listId && !filters.tag && filters.status === 'all' && filters.priority === 'all';

  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-brand">
        <img className="brand-logo" src="./logo.png" alt="拾光" draggable={false} />
        <div className="brand-text">
          <span className="brand-name">拾光</span>
          <span className="brand-sub">SHIGUANG</span>
        </div>
      </div>

      <div className="sidebar-scroll">
        <div className="sidebar-section-label">
          <span>工作台</span>
        </div>
        <nav>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const badge = badgeFor(item.view);
            const active =
              activeView === item.view &&
              !(item.view === 'tasks' && (filters.listId || filters.tag || filters.status !== 'all' || filters.priority !== 'all'));
            return (
              <button
                key={item.view}
                className={`nav-item ${active ? 'active' : ''}`}
                onClick={() => {
                  if (item.view === 'tasks') resetFilters();
                  setActiveView(item.view);
                }}
                title={collapsed ? item.label : undefined}
              >
                <Icon size={18} strokeWidth={1.9} />
                <span className="nav-label">{item.label}</span>
                {badge > 0 && <span className="nav-count">{badge}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-section-label">
          <span>我的清单</span>
          {!collapsed && (
            <button className="side-add" onClick={openCreateList} title="新建清单" aria-label="新建清单">
              <Plus size={14} />
            </button>
          )}
        </div>
        <div>
          {sortedLists.map((list) => {
            const count = data.tasks.filter((t) => !t.completed && t.listId === list.id).length;
            const active = isListActive(list.id);
            return (
              <div key={list.id} className={`nav-list-row ${active ? 'active' : ''}`}>
                <button
                  className={`nav-item nav-list-item ${active ? 'active' : ''}`}
                  onClick={() => handleListClick(list.id)}
                  title={collapsed ? list.name : undefined}
                >
                  <span className="nav-dot" style={{ background: list.color }} />
                  <span className="nav-label">{list.name}</span>
                  {count > 0 && <span className="nav-count">{count}</span>}
                </button>
                {!collapsed && (
                  <button
                    className="nav-list-edit"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditList(list.id);
                    }}
                    title={`管理清单「${list.name}」`}
                    aria-label={`编辑清单 ${list.name}`}
                  >
                    <Pencil size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {!collapsed && (
          <>
            <div className="sidebar-section-label">
              <span>标签</span>
            </div>
            {data.tags.length > 0 ? (
              <div className="side-tags">
                {data.tags.map((tag) => (
                  <span key={tag.id} className="side-tag-wrap">
                    <button
                      className={`side-tag ${activeView === 'tasks' && filters.tag === tag.id ? 'active' : ''}`}
                      onClick={() => handleTagClick(tag.id)}
                      title={`查看标签「${tag.name}」下的待办`}
                    >
                      <span className="tag-dot" style={{ background: tag.color }} />
                      {tag.name}
                    </button>
                    <button
                      className="side-tag-del"
                      onClick={() => confirmDeleteTag(tag.id, tag.name)}
                      title={`删除标签「${tag.name}」`}
                      aria-label={`删除标签 ${tag.name}`}
                    >
                      <X size={10} strokeWidth={3} />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <div className="side-empty">还没有标签，创建待办时用 @ 添加</div>
            )}
          </>
        )}
      </div>

      {!collapsed && (
        <div className="sidebar-streak">
          <div className="streak-top">
            <Flame size={14} />
            <span>连续专注记录</span>
          </div>
          <div className="streak-num">
            <strong>{streak}</strong>
            <span>天 · 保持节奏</span>
          </div>
          <div className="streak-bar">
            <i style={{ width: `${focusPercent}%` }} />
          </div>
          <div className="streak-foot">
            今日专注 {todayFocus} / {goalMinutes} 分钟
          </div>
        </div>
      )}

      <div className="sidebar-footer">
        <button
          className={`user-chip ${user ? 'is-account' : 'is-guest'}`}
          onClick={() => (user ? setActiveView('settings') : openAuth('login'))}
          title={user ? `已登录 ${user.email} · ${sync.label} · 点击查看账号与同步` : '登录 / 注册拾光账号，开启多设备同步'}
        >
          <span className="user-avatar-wrap">
            <span className={`user-avatar ${user ? '' : 'is-guest'}`}>
              {user ? avatarChar : <UserRound size={16} />}
            </span>
            {user && <i className={`sync-dot tone-${sync.tone} on-dark`} />}
          </span>
          <span className="user-meta">
            <strong>{user ? accountName : '登录 / 注册'}</strong>
            <span className={`user-sub tone-${user ? sync.tone : 'idle'}`}>{user ? sync.label : '多设备同步 · 数据独立'}</span>
          </span>
        </button>
        <div className="footer-actions">
          {user && (
            <button
              className="icon-btn"
              title={token ? `${sync.label} · 点击立即同步` : '登录已过期，点击重新登录'}
              aria-label="立即同步"
              onClick={() => void handleQuickSync()}
            >
              <RefreshCw size={16} className={syncing || sync.tone === 'syncing' ? 'spin' : ''} />
            </button>
          )}
          <button
            className="icon-btn"
            title={isDark ? '切换到浅色模式' : '切换到深色模式'}
            onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
          >
            {isDark ? <SunMedium size={17} /> : <Moon size={17} />}
          </button>
          <button className="icon-btn" title="设置" onClick={() => setActiveView('settings')}>
            <Settings size={17} />
          </button>
        </div>
      </div>

      <Modal
        open={listModalOpen}
        onClose={closeListModal}
        title={editingListId ? '编辑清单' : '新建清单'}
        subtitle={editingListId ? '修改名称与颜色，或删除这个清单。' : '用不同颜色区分生活的不同面向。'}
        size="sm"
        footer={
          <>
            {editingListId && editingListId !== 'list-inbox' && (
              <button className="btn btn-ghost foot-left list-modal-del" onClick={handleDeleteList}>
                <Trash2 size={15} /> 删除清单
              </button>
            )}
            <button className="btn btn-secondary" onClick={closeListModal}>
              取消
            </button>
            <button className="btn btn-primary" onClick={handleSaveList} disabled={!listName.trim()}>
              {editingListId ? (
                <>
                  <Pencil size={14} /> 保存修改
                </>
              ) : (
                <>
                  <Plus size={15} /> 创建清单
                </>
              )}
            </button>
          </>
        }
      >
        <div className="form-stack">
          <div className="field">
            <label className="field-label">清单名称</label>
            <input
              className="input"
              autoFocus
              value={listName}
              maxLength={12}
              placeholder="例如：副业项目、旅行计划"
              onChange={(e) => setListName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleSaveList();
              }}
            />
          </div>
          <div className="field">
            <label className="field-label">标识颜色</label>
            <ColorPicker value={listColor} onChange={setListColor} />
          </div>
          <div className="list-preview-row">
            <span className="nav-dot" style={{ background: listColor }} />
            <span>{listName.trim() || '清单预览'}</span>
          </div>
          {editingListId === 'list-inbox' && <div className="field-hint">「收件箱」是默认清单，不能删除，但可以改名或换色。</div>}
        </div>
      </Modal>
    </aside>
  );
}
