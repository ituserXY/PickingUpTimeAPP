import { Roadmap } from '../components/Insights';
import { useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronRight,
  CircleCheck,
  Flag,
  ListTodo,
  Milestone,
  Pencil,
  Plus,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { getGoalLinkedTasks, getGoalSummary } from '../lib/analytics';
import { daysLeftLabel, formatDateShort, todayStr } from '../lib/date';
import { describeGoalRange, getGoalProgress } from '../lib/seed';
import type { Goal } from '../types';
import { ProgressRing } from '../components/ProgressRing';
import { EmptyState } from '../components/EmptyState';

type GoalTab = 'all' | 'long' | 'short' | 'completed';

export function GoalsPage() {
  const data = useAppStore((s) => s.data);
  const openGoalModal = useAppStore((s) => s.openGoalModal);
  const openGoalDetail = useAppStore((s) => s.openGoalDetail);
  const [tab, setTab] = useState<GoalTab>('all');
  const today = todayStr();

  const summary = useMemo(() => getGoalSummary(data.goals), [data.goals]);
  const activeLong = useMemo(
    () => data.goals.filter((g) => g.type === 'long' && g.status === 'active').sort((a, b) => a.targetDate.localeCompare(b.targetDate)),
    [data.goals],
  );
  const activeShort = useMemo(
    () => data.goals.filter((g) => g.type === 'short' && g.status === 'active').sort((a, b) => a.targetDate.localeCompare(b.targetDate)),
    [data.goals],
  );
  const completed = useMemo(
    () => data.goals.filter((g) => g.status === 'completed').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [data.goals],
  );

  const counts: Record<GoalTab, number> = {
    all: activeLong.length + activeShort.length,
    long: activeLong.length,
    short: activeShort.length,
    completed: completed.length,
  };

  const showLong = tab === 'all' || tab === 'long';
  const showShort = tab === 'all' || tab === 'short';
  const showCompleted = tab === 'all' || tab === 'completed';

  const tabs: { key: GoalTab; label: string }[] = [
    { key: 'all', label: '全部目标' },
    { key: 'long', label: '长期目标' },
    { key: 'short', label: '阶段目标' },
    { key: 'completed', label: '已达成' },
  ];

  const newGoal = (type: 'long' | 'short') => openGoalModal(null, { type });

  return (
    <div className="page goals-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">GOALS &amp; MILESTONES</div>
          <h1>目标与规划</h1>
          <p className="page-sub">把远方拆成今天走得完的路。长期方向不偏航，阶段成果可验证。</p>
        </div>
        <div className="page-head-actions">
          <button className="btn btn-secondary" onClick={() => newGoal('long')}>
            <Milestone size={15} /> 新建长期目标
          </button>
          <button className="btn btn-primary" onClick={() => newGoal('short')}>
            <Plus size={16} strokeWidth={2.3} /> 新建目标
          </button>
        </div>
      </div>

      <Roadmap/>
      <div className="today-stats-row goals-stats-row">
        <div className="stat-card static">
          <span className="stat-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)' }}>
            <Target size={20} />
          </span>
          <span className="stat-info">
            <span className="stat-label">进行中的目标</span>
            <span className="stat-value num">
              {summary.activeLong + summary.activeShort}
              <small>个</small>
            </span>
            <span className="stat-foot">长期 {summary.activeLong} · 阶段 {summary.activeShort}</span>
          </span>
        </div>
        <div className="stat-card static">
          <span className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
            <Milestone size={20} />
          </span>
          <span className="stat-info">
            <span className="stat-label">长期目标</span>
            <span className="stat-value num">
              {summary.activeLong}
              <small>个</small>
            </span>
            <span className="stat-foot">3 个月以上的方向</span>
          </span>
        </div>
        <div className="stat-card static">
          <span className="stat-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
            <Flag size={20} />
          </span>
          <span className="stat-info">
            <span className="stat-label">阶段目标</span>
            <span className="stat-value num">
              {summary.activeShort}
              <small>个</small>
            </span>
            <span className="stat-foot">正在推进的具体成果</span>
          </span>
        </div>
        <div className="stat-card static">
          <span className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
            <TrendingUp size={20} />
          </span>
          <span className="stat-info">
            <span className="stat-label">平均完成度</span>
            <span className="stat-value num">
              {summary.avgProgress}
              <small>%</small>
            </span>
            <span className="stat-foot">已达成 {summary.completed} 个目标</span>
          </span>
        </div>
      </div>

      <div className="goal-tabs card">
        {tabs.map((t) => (
          <button key={t.key} className={`filter-tab ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
            {t.label}
            <span>{counts[t.key]}</span>
          </button>
        ))}
        <span className="goal-tabs-hint">点击卡片查看里程碑与关联待办</span>
      </div>

      {data.goals.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Target size={26} />}
            title="还没有目标"
            description="先写下最想实现的一件事。它可以很远大，也可以只是这个月想养成的一个习惯。"
            action={
              <button className="btn btn-primary" onClick={() => newGoal('short')}>
                <Plus size={15} /> 创建第一个目标
              </button>
            }
          />
        </div>
      ) : (
        <>
          {showLong && (
            <section className="goal-section">
              <div className="section-head">
                <h3>
                  长期目标 <span className="count-badge">{activeLong.length} 个进行中</span>
                </h3>
                <button className="link-btn" onClick={() => newGoal('long')}>
                  <Plus size={14} /> 新建长期目标
                </button>
              </div>
              {activeLong.length > 0 ? (
                <div className="long-goals-grid">
                  {activeLong.map((g) => (
                    <LongGoalCard
                      key={g.id}
                      goal={g}
                      allGoals={data.goals}
                      today={today}
                      linkedCount={getGoalLinkedTasks(data.tasks, g.id).length}
                      onOpen={() => openGoalDetail(g.id)}
                      onEdit={() => openGoalModal(g.id)}
                      onOpenChild={(id) => openGoalDetail(id)}
                    />
                  ))}
                </div>
              ) : (
                <div className="card">
                  <EmptyState
                    compact
                    icon={<Milestone size={22} />}
                    title="还没有长期目标"
                    description="想一想半年后你希望自己站在哪里，然后把它写下来。"
                    action={
                      <button className="btn btn-primary btn-sm" onClick={() => newGoal('long')}>
                        <Plus size={14} /> 新建长期目标
                      </button>
                    }
                  />
                </div>
              )}
            </section>
          )}

          {showShort && (
            <section className="goal-section">
              <div className="section-head">
                <h3>
                  阶段目标 <span className="count-badge">{activeShort.length} 个进行中</span>
                </h3>
                <button className="link-btn" onClick={() => newGoal('short')}>
                  <Plus size={14} /> 新建阶段目标
                </button>
              </div>
              {activeShort.length > 0 ? (
                <div className="short-goals-grid">
                  {activeShort.map((g) => (
                    <ShortGoalCard
                      key={g.id}
                      goal={g}
                      parent={g.parentId ? data.goals.find((p) => p.id === g.parentId) : undefined}
                      today={today}
                      linked={getGoalLinkedTasks(data.tasks, g.id)}
                      onOpen={() => openGoalDetail(g.id)}
                      onEdit={() => openGoalModal(g.id)}
                    />
                  ))}
                </div>
              ) : (
                <div className="card">
                  <EmptyState
                    compact
                    icon={<Flag size={22} />}
                    title="还没有阶段目标"
                    description="把长期目标拆成未来几周就能完成的小成果，进度会立刻清晰起来。"
                    action={
                      <button className="btn btn-primary btn-sm" onClick={() => newGoal('short')}>
                        <Plus size={14} /> 新建阶段目标
                      </button>
                    }
                  />
                </div>
              )}
            </section>
          )}

          {showCompleted && (
            <section className="goal-section">
              <div className="section-head">
                <h3>
                  已达成 <span className="count-badge">{completed.length} 个</span>
                </h3>
              </div>
              {completed.length > 0 ? (
                <div className="done-goals-grid">
                  {completed.map((g) => (
                    <button key={g.id} className="done-goal-card card" onClick={() => openGoalDetail(g.id)}>
                      <span className="dgc-check">
                        <Check size={16} strokeWidth={3} />
                      </span>
                      <span className="dgc-body">
                        <span className="dgc-title">{g.title}</span>
                        <span className="dgc-meta">
                          {g.type === 'long' ? '长期目标' : '阶段目标'} · {g.category} · {g.milestones.length} 个里程碑
                        </span>
                      </span>
                      <ChevronRight size={16} className="dgc-arrow" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="card">
                  <EmptyState
                    compact
                    icon={<CircleCheck size={22} />}
                    title="还没有达成的目标"
                    description="每完成一个里程碑，都离这里更近一步。"
                  />
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

interface LongGoalCardProps {
  goal: Goal;
  allGoals: Goal[];
  today: string;
  linkedCount: number;
  onOpen: () => void;
  onEdit: () => void;
  onOpenChild: (id: string) => void;
}

function LongGoalCard({ goal, allGoals, today, linkedCount, onOpen, onEdit, onOpenChild }: LongGoalCardProps) {
  const p = getGoalProgress(goal);
  const done = goal.milestones.filter((m) => m.done).length;
  const nextMs = goal.milestones.find((m) => !m.done);
  const days = daysLeftLabel(goal.targetDate, today);
  const children = allGoals.filter((g) => g.parentId === goal.id && g.status === 'active');
  const childrenDone = allGoals.filter((g) => g.parentId === goal.id && g.status === 'completed').length;

  return (
    <article
      className="long-goal-card card"
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen();
      }}
    >
      <span className="lgc-accent" style={{ background: goal.color }} />
      <div className="lgc-head">
        <div className="lgc-tags">
          <span className="chip" style={{ background: `color-mix(in srgb, ${goal.color} 15%, transparent)`, color: goal.color }}>
            <span className="chip-dot" style={{ background: goal.color }} />
            {goal.category}
          </span>
          <span className="lgc-type">长期目标</span>
        </div>
        <button
          className="icon-btn sm"
          title="编辑目标"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
        >
          <Pencil size={15} />
        </button>
      </div>

      <h3 className="lgc-title serif">{goal.title}</h3>
      {goal.description && <p className="lgc-desc line-clamp-2">{goal.description}</p>}

      <div className="lgc-progress-row">
        <div className="lgc-progress-main">
          <div className="lgc-progress-top">
            <span>完成进度</span>
            <strong className="num" style={{ color: goal.color }}>
              {p}%
            </strong>
          </div>
          <div className="lgc-bar">
            <i style={{ width: `${p}%`, background: goal.color }} />
          </div>
          <div className="lgc-milestone-count">
            {done} / {goal.milestones.length} 个里程碑已完成
            {linkedCount > 0 ? ` · ${linkedCount} 项关联待办` : ''}
          </div>
        </div>
        <ProgressRing value={p} size={64} stroke={6} color={goal.color}>
          <Target size={20} style={{ color: goal.color }} />
        </ProgressRing>
      </div>

      {nextMs && (
        <div className="lgc-next">
          <span className="lgc-next-label">下一步</span>
          <span className="lgc-next-title">{nextMs.title}</span>
          {nextMs.dueDate && <span className="lgc-next-date">{formatDateShort(nextMs.dueDate)}</span>}
        </div>
      )}

      {children.length > 0 && (
        <div className="lgc-shorts">
          <div className="lgc-shorts-label">
            支撑的阶段目标 · {children.length}
            {childrenDone > 0 ? `（已达成 ${childrenDone}）` : ''}
          </div>
          {children.slice(0, 3).map((c) => {
            const cp = getGoalProgress(c);
            return (
              <button
                key={c.id}
                className="lgc-short-row"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenChild(c.id);
                }}
              >
                <span className="nav-dot" style={{ background: c.color, margin: 0 }} />
                <span className="lgc-short-title">{c.title}</span>
                <span className="lgc-short-bar">
                  <i style={{ width: `${cp}%`, background: c.color }} />
                </span>
                <em className="num">{cp}%</em>
              </button>
            );
          })}
        </div>
      )}

      <div className="lgc-foot">
        <span className="lgc-date">
          <CalendarDays size={13} /> {describeGoalRange(goal)}
        </span>
        <span className={`days-chip ${days.tone}`}>{days.text}</span>
      </div>
    </article>
  );
}

interface ShortGoalCardProps {
  goal: Goal;
  parent?: Goal;
  today: string;
  linked: { id: string; completed: boolean }[];
  onOpen: () => void;
  onEdit: () => void;
}

function ShortGoalCard({ goal, parent, today, linked, onOpen, onEdit }: ShortGoalCardProps) {
  const p = getGoalProgress(goal);
  const done = goal.milestones.filter((m) => m.done).length;
  const nextMs = goal.milestones.find((m) => !m.done);
  const days = daysLeftLabel(goal.targetDate, today);
  const linkedDone = linked.filter((t) => t.completed).length;

  return (
    <article
      className="short-goal-card card"
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen();
      }}
    >
      <div className="sgc-top">
        <span className="chip" style={{ background: `color-mix(in srgb, ${goal.color} 15%, transparent)`, color: goal.color }}>
          <span className="chip-dot" style={{ background: goal.color }} />
          {goal.category}
        </span>
        <button
          className="icon-btn sm sgc-edit"
          title="编辑目标"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
        >
          <Pencil size={14} />
        </button>
      </div>

      <h3 className="sgc-title serif">{goal.title}</h3>

      {parent && (
        <div className="sgc-parent" title={`支撑长期目标：${parent.title}`}>
          <Target size={12} /> {parent.title}
        </div>
      )}

      <div className="sgc-progress">
        <div className="sgc-progress-top">
          <span>
            {done} / {goal.milestones.length} 个里程碑
          </span>
          <strong className="num" style={{ color: goal.color }}>
            {p}%
          </strong>
        </div>
        <div className="sgc-bar">
          <i style={{ width: `${p}%`, background: goal.color }} />
        </div>
      </div>

      <div className="sgc-next">
        <span className="sgc-next-dot" style={{ background: goal.color }} />
        <span>{nextMs ? nextMs.title : '所有里程碑已完成'}</span>
      </div>

      {linked.length > 0 && (
        <div className="sgc-linked">
          <ListTodo size={13} /> 关联待办 {linkedDone} / {linked.length} 已完成
        </div>
      )}

      <div className="sgc-foot">
        <span>
          <CalendarDays size={13} /> {formatDateShort(goal.targetDate)} 截止
        </span>
        <span className={`days-chip ${days.tone}`}>{days.text}</span>
      </div>
    </article>
  );
}
