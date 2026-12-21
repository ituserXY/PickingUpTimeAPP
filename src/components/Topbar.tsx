import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Flame, PanelLeftClose, PanelLeftOpen, Plus, Search } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { getActiveStreak } from '../lib/analytics';
import { formatDateWithWeek, getLunarInfo, todayStr } from '../lib/date';
import { getDesktop } from '../lib/storage';

const VIEW_TITLES: Record<string, string> = {
  today: '今日',
  tasks: '待办',
  calendar: '日历',
  goals: '目标',
  focus: '专注',
  stats: '统计',
  settings: '设置',
};

export function Topbar() {
  const activeView = useAppStore((s) => s.activeView);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const setSearchOpen = useAppStore((s) => s.setSearchOpen);
  const setQuickAddOpen = useAppStore((s) => s.setQuickAddOpen);
  const data = useAppStore((s) => s.data);
  const [maximized, setMaximized] = useState(false);

  const desktop = getDesktop();
  const isDesktop = desktop.isDesktop;
  const platform = desktop.platform;
  const isMac = platform === 'darwin';
  const shortcutLabel = isMac ? '⌘ K' : 'Ctrl K';

  useEffect(() => {
    if (!isDesktop) return;
    let alive = true;
    desktop.isMaximized().then((v) => {
      if (alive) setMaximized(v);
    });
    const off = desktop.onMaximizedChange((v) => setMaximized(v));
    return () => {
      alive = false;
      off();
    };
  }, [isDesktop, desktop]);

  const today = todayStr();
  const streak = useMemo(() => getActiveStreak(data, today), [data, today]);
  const dateText = useMemo(() => {
    const lunar = getLunarInfo(new Date());
    return `${formatDateWithWeek(today)}${lunar.fullText ? ` · ${lunar.fullText}` : ''}`;
  }, [today]);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="icon-btn topbar-toggle" onClick={toggleSidebar} title={collapsed ? '展开侧边栏' : '收起侧边栏'}>
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
        <div className="topbar-heading">
          <span className="topbar-crumb">工作台</span>
          <ChevronRight size={13} />
          <span className="topbar-title">{VIEW_TITLES[activeView] || '拾光'}</span>
          <span className="topbar-date">{dateText}</span>
        </div>
      </div>

      <button className="search-trigger" onClick={() => setSearchOpen(true)} title="搜索待办、日程与目标">
        <Search size={16} />
        <span>搜索待办、日程与目标…</span>
        <kbd>{shortcutLabel}</kbd>
      </button>

      <div className="topbar-actions">
        {!isDesktop && (
          <span className="web-badge" title="当前为浏览器预览，数据保存在本地浏览器中">
            网页预览
          </span>
        )}
        <div className="streak-pill" title={`已连续 ${streak} 天完成任务或专注`}>
          <Flame size={15} />
          <span>连续 {streak} 天</span>
        </div>
        <button className="btn btn-primary topbar-add" onClick={() => setQuickAddOpen(true)} title="快速添加 (Ctrl+Shift+A)">
          <Plus size={16} strokeWidth={2.4} />
          <span>快速添加</span>
        </button>
        {isDesktop && (
          <div className="window-controls">
            <button className="window-btn" onClick={() => void desktop.minimize()} title="最小化" aria-label="最小化">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M2 6h8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </button>
            <button
              className="window-btn"
              onClick={() => void desktop.toggleMaximize().then(setMaximized)}
              title={maximized ? '还原' : '最大化'}
              aria-label={maximized ? '还原' : '最大化'}
            >
              {maximized ? (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <rect x="2.2" y="3.8" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.2" />
                  <path d="M4.2 3.8V3a1 1 0 0 1 1-1h3.6a1 1 0 0 1 1 1v3.6a1 1 0 0 1-1 1h-.8" stroke="currentColor" strokeWidth="1.2" />
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.2" stroke="currentColor" strokeWidth="1.2" />
                </svg>
              )}
            </button>
            <button className="window-btn close" onClick={() => void desktop.close()} title="关闭" aria-label="关闭">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
