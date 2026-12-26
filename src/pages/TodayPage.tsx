import { Hills } from '../components/Hills';
import { DailyPlan } from '../components/DailyPlan';
import { useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Coffee,
  Flag,
  ListTodo,
  MapPin,
  Plus,
  Quote,
  Repeat,
  Target,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  compareTasksByUrgency,
  getActiveStreak,
  getCompletedOn,
  getEventsForDate,
  getFocusMinutesOn,
  getGoalSummary,
  getTodaySummary,
} from '../lib/analytics';
import {
  addDaysStr,
  daysLeftLabel,
  formatDateShort,
  formatTimeRange,
  formatTimeRange as fmtRange,
  getGreeting,
  getLunarInfo,
  getWeekDays,
  relativeDayLabel,
  todayStr,
  toDateStr,
} from '../lib/date';
import { PRIORITY_META, QUOTES } from '../lib/constants';
import { getGoalProgress } from '../lib/seed';
import type { Task } from '../types';
import { ProgressRing } from '../components/ProgressRing';
import { EmptyState } from '../components/EmptyState';

export function TodayPage() {
  const data = useAppStore((s) => s.data);
  const setQuickAddOpen = useAppStore((s) => s.setQuickAddOpen);
  const openTaskModal = useAppStore((s) => s.openTaskModal);
  const openTaskDetail = useAppStore((s) => s.openTaskDetail);
  const openEventModal = useAppStore((s) => s.openEventModal);
  const openGoalDetail = useAppStore((s) => s.openGoalDetail);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const addTask = useAppStore((s) => s.addTask);
  const addToast = useAppStore((s) => s.addToast);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setCalendarDate = useAppStore((s) => s.setCalendarDate);
  const focusOnTask = useAppStore((s) => s.focusOnTask);

  const [inlineTitle, setInlineTitle] = useState('');
  const [showCompleted, setShowCompleted] = useState(true);

  const today = todayStr();
  const now = new Date();
  const hour = now.getHours();
  const lunar = getLunarInfo(now);
  const summary = getTodaySummary(data, today);
  const streak = getActiveStreak(data, today);
  const goalSummary = getGoalSummary(data.goals);
  const focusMinutes = getFocusMinutesOn(data.focusSessions, today);

  const pendingToday = useMemo(
    () => data.tasks.filter((t) => !t.completed && t.dueDate === today).sort(compareTasksByUrgency),
    [data.tasks, today],
  );
  const overdueTasks = useMemo(
    () => data.tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < today).sort(compareTasksByUrgency),
    [data.tasks, today],
  );
  const completedToday = useMemo(
    () =>
      getCompletedOn(data.tasks, today).sort(
        (a, b) => new Date(b.completedAt || 0).getTime() - new Date(a.completedAt || 0).getTime(),
      ),
    [data.tasks, today],
  );
  const todayEvents = useMemo(() => getEventsForDate(data.events, today), [data.events, today]);
  const tomorrowEventsCount = useMemo(
    () => getEventsForDate(data.events, addDaysStr(today, 1)).length,
    [data.events, today],
  );
  const shortGoals = useMemo(
    () =>
      data.goals
        .filter((g) => g.type === 'short' && g.status === 'active')
        .sort((a, b) => a.targetDate.localeCompare(b.targetDate))
        .slice(0, 3),
    [data.goals],
  );

  const weekDays = useMemo(() => getWeekDays(now, data.settings.weekStart), [data.settings.weekStart]);
  const dayOfYear = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000);
  const quote = QUOTES[dayOfYear % QUOTES.length];

  const userName = data.settings.userName || '朋友';
  const heroLine = summary.total > 0 && summary.pending === 0 ? '今天的事，都稳稳完成了。' : '今天想把哪件事做好？';

  const handleInlineAdd = () => {
    const title = inlineTitle.trim();
    if (!title) return;
    addTask({ title, listId: 'list-inbox', dueDate: today });
    setInlineTitle('');
    addToast({ type: 'success', title: '已添加到今日待办', message: title });
  };

  const listOf = (task: Task) => data.lists.find((l) => l.id === task.listId);
  const focusPercent = Math.min(100, Math.round((focusMinutes / Math.max(1, data.settings.dailyGoalMinutes)) * 100));

  return (
    <div className="page today-page">
      {/* Hero */}
      <section className="today-hero">
        <Hills/>
        <div className="today-hero-main">
          <div className="hero-eyebrow">
            <span>
              {now.getMonth() + 1}月{now.getDate()}日 · {['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][now.getDay()]}
            </span>
            <i />
            <span>{lunar.fullText || lunar.ganzhi}</span>
            <i />
            <span className="hero-streak">
              <TrendingUp size={12} /> 连续 {streak} 天
            </span>
          </div>
          <h1 className="hero-title">
            {getGreeting(hour)}，{userName}。
            <span className="hero-title-soft">{heroLine}</span>
          </h1>
          <p className="hero-sub">
            今天有 <strong>{summary.pending}</strong> 项待办、<strong>{summary.eventsCount}</strong> 个日程
            {focusMinutes > 0 ? (
              <>
                ，已专注 <strong>{focusMinutes}</strong> 分钟
              </>
            ) : null}
            。慢慢来，一件一件完成。
          </p>
          <div className="hero-actions">
            <button className="hero-btn primary" onClick={() => setActiveView('focus')}>
              <Timer size={16} /> 开始专注
            </button>
            <button className="hero-btn ghost" onClick={() => openTaskModal(null, { dueDate: today })}>
              <ListTodo size={16} /> 新建待办
            </button>
          </div>
        </div>

        <div className="hero-panel">
          <ProgressRing value={summary.progress} size={118} stroke={9} color="#F08A62" track="rgba(255,255,255,0.12)">
            <strong className="hero-ring-num num">{summary.progress}%</strong>
            <span className="hero-ring-label">今日进度</span>
          </ProgressRing>
          <div className="hero-panel-info">
            <div className="hero-panel-eyebrow">今日节奏</div>
            <div className="hero-panel-stats">
              <div>
                <strong className="num">{summary.done}</strong>
                <span>已完成</span>
              </div>
              <div>
                <strong className="num">{summary.pending}</strong>
                <span>待完成</span>
              </div>
              <div>
                <strong className="num">{focusMinutes}</strong>
                <span>专注分钟</span>
              </div>
            </div>
            <div className="hero-week">
              {weekDays.map((d) => {
                const ds = toDateStr(d);
                const active = getCompletedOn(data.tasks, ds).length > 0 || getFocusMinutesOn(data.focusSessions, ds) > 0;
                const isToday = ds === today;
                return (
                  <div key={ds} className={`hero-week-day ${isToday ? 'today' : ''} ${active ? 'active' : ''}`} title={`${formatDateShort(ds)}${active ? ' · 有进展' : ''}`}>
                    <span>{['日', '一', '二', '三', '四', '五', '六'][d.getDay()]}</span>
                    <i />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <div className="today-stats-row home-summary">
        <button className="stat-card" onClick={() => setActiveView('tasks')}>
          <span className="stat-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)' }}>
            <ListTodo size={20} />
          </span>
          <span className="stat-info">
            <span className="stat-label">今日待办</span>
            <span className="stat-value num">
              {summary.total}
              <small>项</small>
            </span>
            <span className="stat-foot">{summary.pending > 0 ? `${summary.pending} 项待完成` : '今日待办已清空'}</span>
          </span>
        </button>
        <button className="stat-card" onClick={() => setActiveView('tasks')}>
          <span className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
            <Check size={20} />
          </span>
          <span className="stat-info">
            <span className="stat-label">今日已完成</span>
            <span className="stat-value num">
              {summary.done}
              <small>项</small>
            </span>
            <span className="stat-foot">完成率 {summary.progress}%</span>
          </span>
        </button>
        <button className="stat-card" onClick={() => setActiveView('focus')}>
          <span className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
            <Timer size={20} />
          </span>
          <span className="stat-info">
            <span className="stat-label">今日专注</span>
            <span className="stat-value num">
              {focusMinutes}
              <small>分钟</small>
            </span>
            <span className="stat-foot">每日目标 {data.settings.dailyGoalMinutes} 分钟</span>
          </span>
        </button>
        <button className="stat-card" onClick={() => setActiveView('goals')}>
          <span className="stat-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
            <Target size={20} />
          </span>
          <span className="stat-info">
            <span className="stat-label">目标平均进度</span>
            <span className="stat-value num">
              {goalSummary.avgProgress}
              <small>%</small>
            </span>
            <span className="stat-foot">{goalSummary.activeLong + goalSummary.activeShort} 个目标进行中</span>
          </span>
        </button>
      </div>

      <DailyPlan today={today} />
      <div className="today-grid">
        <div className="today-col-main">
          {/* Tasks */}
          <section className="card card-pad today-tasks-card">
            <div className="section-head">
              <h3>
                今日待办
                <span className="count-badge">{pendingToday.length} 项待完成</span>
              </h3>
              <button className="link-btn" onClick={() => openTaskModal(null, { dueDate: today })}>
                <Plus size={14} /> 添加待办
              </button>
            </div>

            <div className="inline-add">
              <Plus size={16} />
              <input
                value={inlineTitle}
                placeholder="快速添加一项今日待办，按 Enter 保存"
                onChange={(e) => setInlineTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleInlineAdd();
                }}
              />
              {inlineTitle.trim() && (
                <button className="btn btn-primary btn-sm" onClick={handleInlineAdd}>
                  添加
                </button>
              )}
            </div>

            {pendingToday.length === 0 && overdueTasks.length === 0 && completedToday.length === 0 ? (
              <EmptyState
                icon={<Coffee size={24} />}
                title="今天还是一张白纸"
                description="添加第一件想完成的事，或者给自己留一段不被打扰的专注时间。"
                action={
                  <button className="btn btn-primary btn-sm" onClick={() => openTaskModal(null, { dueDate: today })}>
                    <Plus size={14} /> 添加第一项待办
                  </button>
                }
              />
            ) : (
              <div className="today-task-list">
                {overdueTasks.length > 0 && (
                  <div className="overdue-group">
                    <div className="overdue-label">
                      <Clock size={13} /> 已逾期 · {overdueTasks.length} 项
                    </div>
                    {overdueTasks.map((task) => (
                      <TaskRow key={task.id} task={task} overdue onToggle={() => toggleTask(task.id)} onOpen={() => openTaskDetail(task.id)} onFocus={() => focusOnTask(task.id)} listName={listOf(task)?.name} listColor={listOf(task)?.color} today={today} />
                    ))}
                  </div>
                )}

                {pendingToday.map((task) => (
                  <TaskRow key={task.id} task={task} onToggle={() => toggleTask(task.id)} onOpen={() => openTaskDetail(task.id)} onFocus={() => focusOnTask(task.id)} listName={listOf(task)?.name} listColor={listOf(task)?.color} today={today} />
                ))}

                {pendingToday.length === 0 && overdueTasks.length === 0 && (
                  <div className="all-done-note">
                    <span className="all-done-icon">
                      <Check size={16} />
                    </span>
                    今天的待办都完成了，给自己一点掌声。
                  </div>
                )}

                {completedToday.length > 0 && (
                  <div className="completed-group">
                    <button className="completed-toggle" onClick={() => setShowCompleted((v) => !v)}>
                      {showCompleted ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                      已完成 <span className="count-badge">{completedToday.length}</span>
                    </button>
                    {showCompleted &&
                      completedToday.map((task) => (
                        <TaskRow key={task.id} task={task} onToggle={() => toggleTask(task.id)} onOpen={() => openTaskDetail(task.id)} onFocus={() => focusOnTask(task.id)} listName={listOf(task)?.name} listColor={listOf(task)?.color} today={today} />
                      ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Short-term goals */}
          <section className="today-goals-section">
            <div className="section-head">
              <h3>
                阶段目标 <span className="count-badge">正在推进 {shortGoals.length} 个</span>
              </h3>
              <button className="link-btn" onClick={() => setActiveView('goals')}>
                查看全部目标 <ChevronRight size={14} />
              </button>
            </div>
            {shortGoals.length > 0 ? (
              <div className="mini-goals-grid">
                {shortGoals.map((g) => {
                  const p = getGoalProgress(g);
                  const nextMs = g.milestones.find((m) => !m.done);
                  const days = daysLeftLabel(g.targetDate, today);
                  return (
                    <button key={g.id} className="mini-goal-card" onClick={() => openGoalDetail(g.id)}>
                      <div className="mini-goal-top">
                        <span className="chip" style={{ background: `color-mix(in srgb, ${g.color} 15%, transparent)`, color: g.color }}>
                          <span className="chip-dot" style={{ background: g.color }} />
                          {g.category}
                        </span>
                        <span className={`mg-days ${days.tone}`}>{days.text}</span>
                      </div>
                      <div className="mini-goal-title">{g.title}</div>
                      <div className="mini-goal-progress">
                        <div className="mg-bar">
                          <i style={{ width: `${p}%`, background: g.color }} />
                        </div>
                        <span className="num">{p}%</span>
                      </div>
                      <div className="mini-goal-next">
                        <span>{nextMs ? `下一步：${nextMs.title}` : '所有里程碑已完成'}</span>
                        <ChevronRight size={14} />
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="card">
                <EmptyState
                  compact
                  icon={<Target size={22} />}
                  title="还没有阶段目标"
                  description="给这个月定一个清晰的小目标，让每天的行动有方向。"
                  action={
                    <button className="btn btn-primary btn-sm" onClick={() => useAppStore.getState().openGoalModal(null, { type: 'short' })}>
                      <Plus size={14} /> 新建阶段目标
                    </button>
                  }
                />
              </div>
            )}
          </section>
        </div>

        {/* Side column */}
        <aside className="today-col-side">
          <section className="card card-pad today-schedule-card">
            <div className="section-head">
              <h3>
                今日日程 <span className="count-badge">{todayEvents.length} 个</span>
              </h3>
              <button className="icon-btn" onClick={() => openEventModal(null, { date: today })} title="添加今日日程">
                <Plus size={17} />
              </button>
            </div>
            {todayEvents.length > 0 ? (
              <div className="agenda-list">
                {todayEvents.map((ev) => {
                  const isPast =
                    !ev.allDay && ev.endTime ? timeNowMinutes() > timeToMinutesSafe(ev.endTime) : false;
                  const isOngoing =
                    !ev.allDay && !!ev.startTime && !!ev.endTime && timeNowMinutes() >= timeToMinutesSafe(ev.startTime) && timeNowMinutes() < timeToMinutesSafe(ev.endTime);
                  return (
                    <button key={ev.id} className={`agenda-item ${isPast ? 'past' : ''} ${isOngoing ? 'ongoing' : ''}`} onClick={() => openEventModal(ev.id)}>
                      <div className="agenda-time">
                        <strong>{ev.allDay ? '全天' : ev.startTime || '--:--'}</strong>
                        {!ev.allDay && ev.endTime && <span>{ev.endTime}</span>}
                      </div>
                      <span className="agenda-rail" style={{ background: ev.color }}>
                        {isOngoing && <i />}
                      </span>
                      <div className="agenda-body">
                        <div className="agenda-title">{ev.title}</div>
                        {ev.location && (
                          <div className="agenda-loc">
                            <MapPin size={12} /> {ev.location}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                compact
                icon={<CalendarDays size={22} />}
                title="今天没有安排日程"
                description="留白也很好，或者为重要的事预约一段时间。"
                action={
                  <button className="btn btn-secondary btn-sm" onClick={() => openEventModal(null, { date: today })}>
                    <Plus size={14} /> 添加日程
                  </button>
                }
              />
            )}
            <div className="schedule-foot">
              <span>{tomorrowEventsCount > 0 ? `明天有 ${tomorrowEventsCount} 个日程` : '明天暂无日程安排'}</span>
              <button
                className="link-btn"
                onClick={() => {
                  setCalendarDate(today);
                  setActiveView('calendar');
                }}
              >
                打开完整日历 <ChevronRight size={14} />
              </button>
            </div>
          </section>

          <section className="card quote-card">
            <Quote size={22} className="quote-mark" />
            <p className="quote-text">{quote.text}</p>
            <div className="quote-author">— {quote.author}</div>
          </section>

          <section className="card card-pad focus-mini-card">
            <div className="focus-mini-top">
              <span className="focus-mini-icon">
                <Timer size={20} />
              </span>
              <div>
                <div className="focus-mini-label">今日专注</div>
                <div className="focus-mini-value">
                  <strong className="num">{focusMinutes}</strong>
                  <span> / {data.settings.dailyGoalMinutes} 分钟</span>
                </div>
              </div>
              <button className="btn btn-dark btn-sm" onClick={() => setActiveView('focus')}>
                去专注
              </button>
            </div>
            <div className="focus-mini-bar">
              <i style={{ width: `${focusPercent}%` }} />
            </div>
            <div className="focus-mini-foot">
              {focusPercent >= 100 ? '今日专注目标已达成，做得很好。' : `再专注 ${Math.max(0, data.settings.dailyGoalMinutes - focusMinutes)} 分钟即可达成今日目标`}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function timeNowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}
function timeToMinutesSafe(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

interface TaskRowProps {
  task: Task;
  overdue?: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onFocus: () => void;
  listName?: string;
  listColor?: string;
  today: string;
}

function TaskRow({ task, overdue, onToggle, onOpen, onFocus, listName, listColor, today }: TaskRowProps) {
  const p = PRIORITY_META[task.priority];
  const checkColor = task.completed ? 'var(--success)' : task.priority !== 'none' ? p.color : 'var(--success)';
  const doneSubs = task.subtasks.filter((s) => s.done).length;
  const completedTime = task.completedAt
    ? `${String(new Date(task.completedAt).getHours()).padStart(2, '0')}:${String(new Date(task.completedAt).getMinutes()).padStart(2, '0')}`
    : '';
  return (
    <div className={`today-task-row ${task.completed ? 'completed' : ''}`}>
      <button className={`t-check ${task.completed ? 'checked' : ''}`} style={{ ['--check-color' as string]: checkColor }} onClick={onToggle} aria-label="切换完成状态">
        <Check size={12} strokeWidth={3} />
      </button>
      <button className="tt-body" onClick={onOpen}>
        <span className="tt-title">{task.title}</span>
        <span className="tt-meta">
          {task.completed && completedTime && (
            <span className="tt-meta-item">
              <Check size={12} /> {completedTime} 完成
            </span>
          )}
          {!task.completed && task.dueTime && (
            <span className={`tt-meta-item ${overdue ? 'text-danger' : ''}`}>
              <Clock size={12} /> {overdue ? `逾期 · ${relativeDayLabel(task.dueDate || today, today)} ${task.dueTime}` : task.dueTime}
            </span>
          )}
          {!task.completed && !task.dueTime && overdue && task.dueDate && (
            <span className="tt-meta-item text-danger">
              <Clock size={12} /> 逾期 · {relativeDayLabel(task.dueDate, today)}
            </span>
          )}
          {listName && (
            <span className="tt-meta-item">
              <span className="chip-dot" style={{ background: listColor }} /> {listName}
            </span>
          )}
          {task.priority !== 'none' && (
            <span className="tt-meta-item" style={{ color: p.color }}>
              <Flag size={12} /> {p.label}
            </span>
          )}
          {task.subtasks.length > 0 && (
            <span className="tt-meta-item">
              {doneSubs}/{task.subtasks.length} 子任务
            </span>
          )}
          {task.recurrence.type !== 'none' && (
            <span className="tt-meta-item">
              <Repeat size={12} /> 重复
            </span>
          )}
        </span>
      </button>
      {!task.completed && (
        <button className="tt-focus-btn" onClick={onFocus} title="开始专注这件事">
          <Timer size={15} />
        </button>
      )}
    </div>
  );
}
