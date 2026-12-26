import { useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  Clock,
  Flag,
  GripVertical,
  Inbox,
  ListChecks,
  Pencil,
  Plus,
  Repeat,
  Search,
  Target,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { PRIORITY_META, PRIORITY_OPTIONS } from '../lib/constants';
import { filterTasks, getGoalLinkedTasks } from '../lib/analytics';
import { addDaysStr, formatDateWithWeek, relativeDayLabel, todayStr } from '../lib/date';
import type { Task, TaskFilters } from '../types';
import { EmptyState } from '../components/EmptyState';

interface Group {
  key: string;
  title: string;
  tone?: 'danger' | 'accent' | 'muted' | 'normal';
  items: Task[];
  showClear?: boolean;
}

export function TasksPage() {
  const data = useAppStore((s) => s.data);
  const filters = useAppStore((s) => s.filters);
  const setFilters = useAppStore((s) => s.setFilters);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const openTaskModal = useAppStore((s) => s.openTaskModal);
  const openTaskDetail = useAppStore((s) => s.openTaskDetail);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const clearCompletedTasks = useAppStore((s) => s.clearCompletedTasks);
  const reorderTasks = useAppStore((s) => s.reorderTasks);
  const focusOnTask = useAppStore((s) => s.focusOnTask);
  const askConfirm = useAppStore((s) => s.askConfirm);
  const addToast = useAppStore((s) => s.addToast);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [selection, select] = useState<string[] | null>(null);
  const touch = useRef<{x:number;y:number} | null>(null);
  const today = todayStr();

  const baseFilters: TaskFilters = { ...filters, status: 'all' };
  const counts = useMemo(
    () => ({
      all: filterTasks(data.tasks, { ...filters, status: 'all' }, today).length,
      today: filterTasks(data.tasks, { ...filters, status: 'today' }, today).length,
      upcoming: filterTasks(data.tasks, { ...filters, status: 'upcoming' }, today).length,
      completed: filterTasks(data.tasks, { ...filters, status: 'completed' }, today).length,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.tasks, filters, today],
  );

  const visible = useMemo(() => filterTasks(data.tasks, filters, today), [data.tasks, filters, today]);

  const selected = visible.filter(t => selection?.includes(t.id));
  const batch = (changes: Partial<Task>) => {
    const ids = new Set(selected.map(t => t.id));
    const updatedAt = new Date().toISOString();
    useAppStore.setState({data:{...data,tasks:data.tasks.map(t => ids.has(t.id) ? {...t,...changes,updatedAt} : t)}});
    select(null);
    addToast({type:'success',title:'已更新 '+ids.size+' 项待办'});
  };

  const groups = useMemo<Group[]>(() => {
    const byOrder = (a: Task, b: Task) => a.order - b.order;
    const byCompletedDesc = (a: Task, b: Task) => new Date(b.completedAt || 0).getTime() - new Date(a.completedAt || 0).getTime();
    const pending = visible.filter((t) => !t.completed);
    const completed = visible.filter((t) => t.completed);

    if (filters.status === 'completed') {
      return [{ key: 'completed', title: '已完成', tone: 'muted', items: [...completed].sort(byCompletedDesc), showClear: true }];
    }
    if (filters.status === 'upcoming') {
      const sorted = [...pending].sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || byOrder(a, b));
      return [{ key: 'upcoming', title: '即将到来', tone: 'accent', items: sorted }];
    }
    if (filters.status === 'today') {
      const overdue = pending.filter((t) => t.dueDate && t.dueDate < today).sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
      const todayPending = pending.filter((t) => t.dueDate === today).sort((a, b) => (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99') || byOrder(a, b));
      const doneToday = [...completed].sort(byCompletedDesc);
      const result: Group[] = [];
      if (overdue.length) result.push({ key: 'overdue', title: '已逾期', tone: 'danger', items: overdue });
      if (todayPending.length) result.push({ key: 'today', title: '今天', tone: 'accent', items: todayPending });
      if (doneToday.length) result.push({ key: 'completed', title: '已完成', tone: 'muted', items: doneToday });
      return result;
    }
    // all
    const result: Group[] = [];
    if (pending.length) result.push({ key: 'pending', title: '待办中', items: [...pending].sort(byOrder) });
    if (completed.length) result.push({ key: 'completed', title: '已完成', tone: 'muted', items: [...completed].sort(byCompletedDesc), showClear: true });
    return result;
  }, [visible, filters.status, today]);

  const activeList = filters.listId ? data.lists.find((l) => l.id === filters.listId) : null;
  const activeTag = filters.tag ? data.tags.find((t) => t.id === filters.tag) : null;
  const activeGoal = filters.goalId ? data.goals.find((g) => g.id === filters.goalId) : null;

  const pageTitle = activeList ? activeList.name : activeTag ? `# ${activeTag.name}` : activeGoal ? '目标待办' : '全部待办';
  const pageSub = activeGoal
    ? `与目标「${activeGoal.title}」相关的所有行动，共 ${visible.length} 项。`
    : `共 ${data.tasks.length} 项待办，${data.tasks.filter((t) => !t.completed).length} 项待完成。把每一件事安放妥当。`;

  const hasActiveFilter = !!(filters.listId || filters.tag || filters.goalId || filters.priority !== 'all' || filters.search.trim());
  const canDrag = filters.status === 'all' && !filters.search.trim();

  const handleDelete = (task: Task) => {
    askConfirm({
      title: '删除这条待办？',
      message: `「${task.title}」将移入设置中的待办回收站。`,
      confirmLabel: '删除待办',
      tone: 'danger',
      onConfirm: () => {
        deleteTask(task.id);
        addToast({ type: 'info', title: '待办已删除' });
      },
    });
  };

  const handleClearCompleted = () => {
    askConfirm({
      title: '清理所有已完成待办？',
      message: '已完成待办将移入回收站。回收站仅保留最近 100 项。',
      confirmLabel: '清理已完成',
      tone: 'danger',
      onConfirm: clearCompletedTasks,
    });
  };

  const statusTabs: { key: TaskFilters['status']; label: string; count: number }[] = [
    { key: 'all', label: '全部', count: counts.all },
    { key: 'today', label: '今天', count: counts.today },
    { key: 'upcoming', label: '即将到来', count: counts.upcoming },
    { key: 'completed', label: '已完成', count: counts.completed },
  ];

  const listOf = (task: Task) => data.lists.find((l) => l.id === task.listId);
  const goalOf = (task: Task) => (task.goalId ? data.goals.find((g) => g.id === task.goalId) : null);

  return (
    <div className="page tasks-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">TASKS · {counts.all} ITEMS</div>
          <h1>{pageTitle}</h1>
          <p className="page-sub">{pageSub}</p>
        </div>
        <div className="page-head-actions">
          {data.tasks.some((t) => t.completed) && (
            <button className="btn btn-secondary" onClick={handleClearCompleted}>
              <Trash2 size={15} /> 清理已完成
            </button>
          )}
          <button className="btn btn-primary" onClick={() => openTaskModal(null, { listId: filters.listId || 'list-inbox', goalId: filters.goalId, dueDate: filters.status === 'today' ? today : undefined })}>
            <Plus size={16} strokeWidth={2.3} /> 新建待办
          </button>
        </div>
      </div>

      <div className="tasks-toolbar card">
        <div className="filter-tabs">
          {statusTabs.map((tab) => (
            <button
              key={tab.key}
              className={`filter-tab ${filters.status === tab.key ? 'active' : ''}`}
              onClick={() => setFilters({ status: tab.key })}
            >
              {tab.label}
              <span>{tab.count}</span>
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <div className="toolbar-search">
            <Search size={15} />
            <input
              value={filters.search}
              placeholder="搜索待办标题、备注…"
              onChange={(e) => setFilters({ search: e.target.value })}
            />
            {filters.search && (
              <button onClick={() => setFilters({ search: '' })} aria-label="清空搜索">
                <X size={13} />
              </button>
            )}
          </div>
          <select
            className="select select-sm toolbar-select"
            value={filters.priority}
            onChange={(e) => setFilters({ priority: e.target.value as TaskFilters['priority'] })}
            title="按优先级筛选"
          >
            <option value="all">全部优先级</option>
            {PRIORITY_OPTIONS.filter((p) => p !== 'none').map((p) => (
              <option key={p} value={p}>
                {PRIORITY_META[p].label}优先级
              </option>
            ))}
            <option value="none">无优先级</option>
          </select>
        </div>
      </div>

      {hasActiveFilter && (
        <div className="active-filters">
          <span className="af-label">当前筛选</span>
          {activeList && (
            <button className="af-chip" onClick={() => setFilters({ listId: null })}>
              <span className="chip-dot" style={{ background: activeList.color }} /> 清单：{activeList.name} <X size={12} />
            </button>
          )}
          {activeTag && (
            <button className="af-chip" onClick={() => setFilters({ tag: null })}>
              <span className="chip-dot" style={{ background: activeTag.color }} /> 标签：{activeTag.name} <X size={12} />
            </button>
          )}
          {activeGoal && (
            <button className="af-chip" onClick={() => setFilters({ goalId: null })}>
              <Target size={12} /> 目标：{activeGoal.title} <X size={12} />
            </button>
          )}
          {filters.priority !== 'all' && (
            <button className="af-chip" onClick={() => setFilters({ priority: 'all' })}>
              <Flag size={12} /> 优先级：{PRIORITY_META[filters.priority as Exclude<TaskFilters['priority'], 'all'>].label} <X size={12} />
            </button>
          )}
          {filters.search.trim() && (
            <button className="af-chip" onClick={() => setFilters({ search: '' })}>
              <Search size={12} /> 搜索：{filters.search} <X size={12} />
            </button>
          )}
          <button className="link-btn af-clear" onClick={resetFilters}>
            清除全部
          </button>
        </div>
      )}

      {visible.length > 0 && <div className="batch-tools">
        <button className="link-btn" onClick={() => select(selection ? null : [])}>{selection ? '取消多选' : '批量操作'}</button>
        {selection && <>
          <button className="link-btn" onClick={() => select(selected.length === visible.length ? [] : visible.map(t => t.id))}>全选 · {selected.length}/{visible.length}</button>
          <button className="btn btn-secondary btn-sm" disabled={!selected.length} onClick={() => batch({dueDate:today})}>安排到今天</button>
          <button className="btn btn-secondary btn-sm" disabled={!selected.length} onClick={() => batch({dueDate:addDaysStr(today,1)})}>安排到明天</button>
          <select className="input" aria-label="移动到清单" value="" disabled={!selected.length} onChange={e => batch({listId:e.target.value})}>
            <option value="" disabled>移动到清单</option>
            {data.lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </>}
      </div>}
      <div className="task-list-panel card">
        {visible.length === 0 ? (
          data.tasks.length === 0 ? (
            <EmptyState
              icon={<Inbox size={26} />}
              title="还没有任何待办"
              description="写下第一件想完成的事，或者用快速添加一句话记录灵感。"
              action={
                <button className="btn btn-primary" onClick={() => openTaskModal(null, { dueDate: today })}>
                  <Plus size={15} /> 创建第一条待办
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={<Search size={25} />}
              title="没有符合条件的待办"
              description="换一个关键词，或者清除筛选条件看看全部内容。"
              action={
                <button className="btn btn-secondary" onClick={resetFilters}>
                  清除筛选条件
                </button>
              }
            />
          )
        ) : (
          groups.map((group) => (
            <div className="task-group" key={group.key}>
              <div className={`task-group-head ${group.tone || ''}`}>
                <div className="tgh-left">
                  <span className="tgh-title">{group.title}</span>
                  <span className="count-badge">{group.items.length}</span>
                </div>
                {group.showClear && group.key === 'completed' && (
                  <button className="link-btn" onClick={handleClearCompleted}>
                    <Trash2 size={13} /> 清理已完成
                  </button>
                )}
                {group.key === 'pending' && canDrag && group.items.length > 1 && (
                  <span className="drag-hint">
                    <GripVertical size={13} /> 拖动调整顺序
                  </span>
                )}
              </div>
              <div className="task-rows">
                {group.items.map((task) => {
                  const p = PRIORITY_META[task.priority];
                  const list = listOf(task);
                  const goal = goalOf(task);
                  const doneSubs = task.subtasks.filter((s) => s.done).length;
                  const overdue = !task.completed && !!task.dueDate && task.dueDate < today;
                  const isDraggable = canDrag && group.key === 'pending';
                  const checkColor = task.completed ? 'var(--success)' : task.priority !== 'none' ? p.color : 'var(--success)';
                  return (
                    <div
                      key={task.id}
                      className={`task-row ${task.completed ? 'completed' : ''} ${draggingId === task.id ? 'dragging' : ''} ${dragOverId === task.id && draggingId !== task.id ? 'drag-over' : ''}`}
                      onTouchStart={e => {
                        const point = e.touches[0];
                        touch.current = !selection && e.touches.length === 1 ? {x:point.clientX,y:point.clientY} : null;
                      }}
                      onTouchEnd={e => {
                        const start = touch.current;
                        touch.current = null;
                        if (!start) return;
                        const point = e.changedTouches[0];
                        const dx = point.clientX - start.x;
                        if (Math.abs(dx) < 85 || Math.abs(point.clientY-start.y) > 30) return;
                        if (dx < 0) handleDelete(task);
                        else if (!task.completed) toggleTask(task.id);
                      }}
                      draggable={isDraggable && !selection}
                      onDragStart={(e) => {
                        if (!isDraggable) return;
                        setDraggingId(task.id);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', task.id);
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverId(null);
                      }}
                      onDragOver={(e) => {
                        if (!isDraggable || !draggingId) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverId !== task.id) setDragOverId(task.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverId === task.id) setDragOverId(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (isDraggable && draggingId && draggingId !== task.id) reorderTasks(draggingId, task.id);
                        setDraggingId(null);
                        setDragOverId(null);
                      }}
                    >
                      {selection ? <input type="checkbox" aria-label={'选择 '+task.title} checked={selection.includes(task.id)}
                        onChange={e => select(e.target.checked ? [...selection,task.id] : selection.filter(id => id !== task.id))}/> :
                      <span className={`drag-handle ${isDraggable ? '' : 'hidden'}`} title="拖动排序">
                        <GripVertical size={15} />
                      </span>}
                      <button
                        className={`t-check ${task.completed ? 'checked' : ''}`}
                        style={{ ['--check-color' as string]: checkColor }}
                        onClick={() => toggleTask(task.id)}
                        aria-label="切换完成状态"
                      >
                        <Check size={12} strokeWidth={3} />
                      </button>
                      <button className="task-row-body" onClick={() => openTaskDetail(task.id)}>
                        <span className="tr-title">{task.title}</span>
                        <span className="tr-meta">
                          {list && (
                            <span className="tr-meta-item">
                              <span className="chip-dot" style={{ background: list.color }} /> {list.name}
                            </span>
                          )}
                          {task.dueDate && (
                            <span className={`tr-meta-item ${overdue ? 'overdue' : task.dueDate === today ? 'today' : ''}`}>
                              <CalendarDays size={12} /> {relativeDayLabel(task.dueDate, today)}
                              {task.dueTime ? ` ${task.dueTime}` : ''}
                              {overdue ? ' · 已逾期' : ''}
                            </span>
                          )}
                          {task.dueDate && !task.dueTime && !overdue && task.dueDate !== today && (
                            <span className="tr-meta-item">{formatDateWithWeek(task.dueDate).split(' ')[1]}</span>
                          )}
                          {task.priority !== 'none' && (
                            <span className="tr-meta-item" style={{ color: p.color }}>
                              <Flag size={12} /> {p.label}
                            </span>
                          )}
                          {task.subtasks.length > 0 && (
                            <span className="tr-meta-item">
                              <ListChecks size={12} /> {doneSubs}/{task.subtasks.length}
                            </span>
                          )}
                          {task.recurrence.type !== 'none' && (
                            <span className="tr-meta-item">
                              <Repeat size={12} /> 重复
                            </span>
                          )}
                          {goal && (
                            <span className="tr-meta-item">
                              <Target size={12} /> {goal.title}
                            </span>
                          )}
                          {task.tags.map((tagId) => {
                            const tag = data.tags.find((t) => t.id === tagId);
                            return tag ? (
                              <span key={tagId} className="tr-meta-item tag">
                                #{tag.name}
                              </span>
                            ) : null;
                          })}
                        </span>
                      </button>
                      <div className="tr-actions">
                        {!task.completed && (
                          <button className="icon-btn sm tr-focus-btn" title="开始专注" onClick={() => focusOnTask(task.id)}>
                            <Timer size={15} />
                          </button>
                        )}
                        <button className="icon-btn sm tr-edit-btn" title="编辑待办" onClick={() => openTaskModal(task.id)}>
                          <Pencil size={15} />
                        </button>
                        <button className="icon-btn sm danger tr-del-btn" title="删除待办" onClick={() => handleDelete(task)}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
