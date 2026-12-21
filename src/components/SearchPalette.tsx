import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarDays,
  CalendarPlus,
  CornerDownLeft,
  Moon,
  Plus,
  Search,
  Sun,
  Target,
  Timer,
  ListTodo,
  Sparkles,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatDateWithWeek, relativeDayLabel, todayStr } from '../lib/date';

interface PaletteItem {
  key: string;
  group: string;
  icon: ReactNode;
  title: string;
  sub: string;
  run: () => void;
}

export function SearchPalette() {
  const open = useAppStore((s) => s.searchOpen);
  const setOpen = useAppStore((s) => s.setSearchOpen);
  const data = useAppStore((s) => s.data);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setCalendarDate = useAppStore((s) => s.setCalendarDate);
  const openTaskDetail = useAppStore((s) => s.openTaskDetail);
  const openEventModal = useAppStore((s) => s.openEventModal);
  const openGoalDetail = useAppStore((s) => s.openGoalDetail);
  const openTaskModal = useAppStore((s) => s.openTaskModal);
  const setQuickAddOpen = useAppStore((s) => s.setQuickAddOpen);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const setCalendarMode = useAppStore((s) => s.setCalendarMode);

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const today = todayStr();

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return [
        {
          key: 'act-new-task',
          group: '快捷操作',
          icon: <Plus size={16} />,
          title: '新建待办',
          sub: '打开完整待办编辑器',
          run: () => openTaskModal(null, { dueDate: today }),
        },
        {
          key: 'act-quick-add',
          group: '快捷操作',
          icon: <Sparkles size={16} />,
          title: '智能快速添加',
          sub: '一句话识别日期、优先级与清单',
          run: () => setQuickAddOpen(true),
        },
        {
          key: 'act-new-event',
          group: '快捷操作',
          icon: <CalendarPlus size={16} />,
          title: '新建日程',
          sub: '在日历中安排一段专注时间',
          run: () => openEventModal(null, { date: today }),
        },
        {
          key: 'act-new-goal',
          group: '快捷操作',
          icon: <Target size={16} />,
          title: '新建目标',
          sub: '把想法变成可衡量的里程碑',
          run: () => useAppStore.getState().openGoalModal(null, { type: 'short' }),
        },
        {
          key: 'act-focus',
          group: '快捷操作',
          icon: <Timer size={16} />,
          title: '进入专注空间',
          sub: '开始一轮 25 分钟番茄专注',
          run: () => setActiveView('focus'),
        },
        {
          key: 'act-theme',
          group: '快捷操作',
          icon: data.settings.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />,
          title: data.settings.theme === 'dark' ? '切换到浅色模式' : '切换到深色模式',
          sub: '换一种心情继续今天的节奏',
          run: () => updateSettings({ theme: data.settings.theme === 'dark' ? 'light' : 'dark' }),
        },
      ];
    }

    const result: PaletteItem[] = [];
    const tagName = (id: string) => data.tags.find((t) => t.id === id)?.name || '';
    const listName = (id: string) => data.lists.find((l) => l.id === id)?.name || '收件箱';

    const tasks = data.tasks
      .filter((t) => `${t.title} ${t.notes} ${t.tags.map(tagName).join(' ')} ${listName(t.listId)}`.toLowerCase().includes(q))
      .sort((a, b) => Number(a.completed) - Number(b.completed))
      .slice(0, 6);
    for (const t of tasks) {
      result.push({
        key: `task-${t.id}`,
        group: '待办',
        icon: <ListTodo size={16} />,
        title: t.title,
        sub: `${t.completed ? '已完成' : listName(t.listId)}${t.dueDate ? ` · ${relativeDayLabel(t.dueDate, today)}${t.dueTime ? ` ${t.dueTime}` : ''}` : ''}`,
        run: () => {
          resetFilters();
          setActiveView('tasks');
          openTaskDetail(t.id);
        },
      });
    }

    const events = data.events
      .filter((e) => `${e.title} ${e.notes} ${e.location}`.toLowerCase().includes(q))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 4);
    for (const e of events) {
      result.push({
        key: `event-${e.id}`,
        group: '日程',
        icon: <CalendarDays size={16} />,
        title: e.title,
        sub: `${formatDateWithWeek(e.date)}${e.allDay ? ' · 全天' : e.startTime ? ` · ${e.startTime}` : ''}${e.location ? ` · ${e.location}` : ''}`,
        run: () => {
          setCalendarDate(e.date);
          setCalendarMode('month');
          setActiveView('calendar');
          window.setTimeout(() => openEventModal(e.id), 60);
        },
      });
    }

    const goals = data.goals
      .filter((g) => `${g.title} ${g.description} ${g.category}`.toLowerCase().includes(q))
      .slice(0, 4);
    for (const g of goals) {
      const done = g.milestones.filter((m) => m.done).length;
      result.push({
        key: `goal-${g.id}`,
        group: '目标',
        icon: <Target size={16} />,
        title: g.title,
        sub: `${g.type === 'long' ? '长期目标' : '阶段目标'} · ${g.category} · ${done}/${g.milestones.length} 个里程碑`,
        run: () => {
          setActiveView('goals');
          openGoalDetail(g.id);
        },
      });
    }

    return result;
  }, [
    query,
    data.tasks,
    data.events,
    data.goals,
    data.tags,
    data.lists,
    data.settings.theme,
    today,
    openEventModal,
    openGoalDetail,
    openTaskDetail,
    openTaskModal,
    resetFilters,
    setActiveView,
    setCalendarDate,
    setCalendarMode,
    setQuickAddOpen,
    updateSettings,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const el = document.querySelector(`.palette-item[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open) return null;

  const close = () => setOpen(false);
  const runItem = (item: PaletteItem | undefined) => {
    if (!item) return;
    close();
    window.setTimeout(() => item.run(), 20);
  };

  let lastGroup = '';

  return createPortal(
    <div
      className="overlay palette-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="palette" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <div className="palette-input-row">
          <Search size={19} />
          <input
            ref={inputRef}
            className="palette-input"
            value={query}
            placeholder="搜索待办、日程、目标，或输入操作…"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => (items.length ? (i + 1) % items.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
              } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                runItem(items[activeIndex]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                close();
              }
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="palette-results">
          {items.length === 0 ? (
            <div className="palette-empty">
              <strong>没有找到「{query.trim()}」</strong>
              换一个关键词试试，或者按 Esc 返回后快速添加一条新待办。
            </div>
          ) : (
            items.map((item, index) => {
              const showGroup = item.group !== lastGroup;
              lastGroup = item.group;
              return (
                <div key={item.key}>
                  {showGroup && <div className="palette-group-label">{item.group}</div>}
                  <button
                    className={`palette-item ${index === activeIndex ? 'active' : ''}`}
                    data-index={index}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => runItem(item)}
                  >
                    <span className="palette-item-icon">{item.icon}</span>
                    <span className="palette-item-body">
                      <span className="palette-item-title">{item.title}</span>
                      <span className="palette-item-sub">{item.sub}</span>
                    </span>
                    <CornerDownLeft size={15} className="palette-item-enter" />
                  </button>
                </div>
              );
            })
          )}
        </div>
        <div className="palette-foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> 选择
          </span>
          <span>
            <kbd>Enter</kbd> 打开
          </span>
          <span>
            <kbd>Esc</kbd> 关闭
          </span>
          <span className="right">拾光 · 全局搜索</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
