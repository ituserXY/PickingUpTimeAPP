import { useEffect, useState } from 'react';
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
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { daysLeftLabel, formatDateShort, relativeDayLabel, todayStr } from '../lib/date';
import { describeGoalRange, getGoalProgress } from '../lib/seed';
import { getGoalLinkedTasks } from '../lib/analytics';
import { Drawer } from './Drawer';
import { ProgressRing } from './ProgressRing';

export function GoalDetailDrawer() {
  const goalId = useAppStore((s) => s.goalDetailId);
  const data = useAppStore((s) => s.data);
  const close = () => useAppStore.getState().openGoalDetail(null);
  const openGoalDetail = useAppStore((s) => s.openGoalDetail);
  const openGoalModal = useAppStore((s) => s.openGoalModal);
  const openTaskDetail = useAppStore((s) => s.openTaskDetail);
  const openTaskModal = useAppStore((s) => s.openTaskModal);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const toggleMilestone = useAppStore((s) => s.toggleMilestone);
  const addMilestone = useAppStore((s) => s.addMilestone);
  const updateMilestone = useAppStore((s) => s.updateMilestone);
  const deleteMilestone = useAppStore((s) => s.deleteMilestone);
  const toggleGoalStatus = useAppStore((s) => s.toggleGoalStatus);
  const deleteGoal = useAppStore((s) => s.deleteGoal);
  const askConfirm = useAppStore((s) => s.askConfirm);
  const addToast = useAppStore((s) => s.addToast);

  const [newMilestone, setNewMilestone] = useState('');
  const [editingMsId, setEditingMsId] = useState<string | null>(null);
  const [msTitle, setMsTitle] = useState('');
  const [msDate, setMsDate] = useState('');
  useEffect(() => {
    setNewMilestone('');
    setEditingMsId(null);
  }, [goalId]);

  const goal = goalId ? data.goals.find((g) => g.id === goalId) : null;
  if (!goal) return null;

  const today = todayStr();
  const progress = getGoalProgress(goal);
  const doneCount = goal.milestones.filter((m) => m.done).length;
  const parent = goal.parentId ? data.goals.find((g) => g.id === goal.parentId) : null;
  const children = data.goals.filter((g) => g.parentId === goal.id);
  const linkedTasks = getGoalLinkedTasks(data.tasks, goal.id).sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
  });
  const linkedDone = linkedTasks.filter((t) => t.completed).length;
  const days = daysLeftLabel(goal.targetDate, today);
  const isCompleted = goal.status === 'completed';

  const handleAddMilestone = () => {
    const text = newMilestone.trim();
    if (!text) return;
    addMilestone(goal.id, text);
    setNewMilestone('');
  };

  const startEditMs = (m: { id: string; title: string; dueDate: string | null }) => {
    setEditingMsId(m.id);
    setMsTitle(m.title);
    setMsDate(m.dueDate || '');
  };

  const saveEditMs = () => {
    if (!editingMsId) return;
    const text = msTitle.trim();
    if (!text) return;
    updateMilestone(goal.id, editingMsId, { title: text, dueDate: msDate || null });
    setEditingMsId(null);
  };

  const handleDelete = () => {
    askConfirm({
      title: '删除这个目标？',
      message: `「${goal.title}」及其 ${goal.milestones.length} 个里程碑将被删除；关联的待办会保留，但不再关联目标。`,
      confirmLabel: '删除目标',
      tone: 'danger',
      onConfirm: () => {
        deleteGoal(goal.id);
        addToast({ type: 'info', title: '目标已删除' });
      },
    });
  };

  return (
    <Drawer
      open={!!goal}
      onClose={close}
      label={
        <>
          <Target size={14} /> 目标详情
        </>
      }
      headActions={
        <>
          <button className="icon-btn" onClick={() => openGoalModal(goal.id)} title="编辑目标">
            <Pencil size={16} />
          </button>
          <button className="icon-btn danger" onClick={handleDelete} title="删除目标">
            <Trash2 size={16} />
          </button>
        </>
      }
      footer={
        <>
          <button
            className={`btn ${isCompleted ? 'btn-secondary' : 'btn-primary'}`}
            style={{ flex: 1 }}
            onClick={() => toggleGoalStatus(goal.id)}
          >
            <CircleCheck size={16} /> {isCompleted ? '重新激活目标' : '标记为已达成'}
          </button>
          <button className="btn btn-secondary" onClick={() => openGoalModal(goal.id)}>
            <Pencil size={15} /> 编辑
          </button>
          <button className="icon-btn danger" onClick={handleDelete} title="删除目标">
            <Trash2 size={17} />
          </button>
        </>
      }
    >
      <div className="goal-detail-hero" style={{ ['--goal-soft' as string]: `color-mix(in srgb, ${goal.color} 20%, var(--surface))` }}>
        <div className="goal-detail-chips">
          <span className="chip" style={{ background: `color-mix(in srgb, ${goal.color} 16%, transparent)`, color: goal.color }}>
            <span className="chip-dot" style={{ background: goal.color }} />
            {goal.category}
          </span>
          <span className="chip">{goal.type === 'long' ? '长期目标' : '阶段目标'}</span>
          {isCompleted ? (
            <span className="chip success">
              <Check size={12} /> 已达成
            </span>
          ) : (
            <span className={`chip ${days.tone === 'danger' || days.tone === 'warning' ? 'warning' : ''}`}>
              <Flag size={12} /> {days.text}
            </span>
          )}
        </div>
        <h2 className="goal-detail-title">{goal.title}</h2>
        {goal.description && <p className="goal-detail-desc">{goal.description}</p>}
      </div>

      <div className="goal-progress-card">
        <ProgressRing value={progress} size={82} stroke={7} color={goal.color}>
          <span className="num" style={{ fontSize: 21, fontWeight: 700 }}>
            {progress}%
          </span>
        </ProgressRing>
        <div className="goal-progress-info">
          <div className="gp-label">目标完成度</div>
          <div className="gp-value">
            {doneCount}
            <small> / {goal.milestones.length} 个里程碑</small>
          </div>
          <div className="gp-meta">
            <span>
              <CalendarDays size={11} style={{ verticalAlign: -1, marginRight: 3 }} />
              {describeGoalRange(goal)}
            </span>
            {linkedTasks.length > 0 && <span>关联 {linkedTasks.length} 项待办</span>}
          </div>
          <div className="goal-progress-bar">
            <i style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>

      {parent && (
        <div className="detail-section" style={{ marginTop: 0 }}>
          <div className="detail-section-title">
            <span>
              <Target size={13} /> 支撑的长期目标
            </span>
          </div>
          <button className="linked-goal-card" onClick={() => openGoalDetail(parent.id)}>
            <ProgressRing value={getGoalProgress(parent)} size={38} stroke={4} color={parent.color}>
              <span className="num" style={{ fontSize: 10.5, fontWeight: 700 }}>
                {getGoalProgress(parent)}%
              </span>
            </ProgressRing>
            <span className="lg-body">
              <span className="lg-title">{parent.title}</span>
              <span className="lg-sub">
                长期目标 · {parent.category}
              </span>
            </span>
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      <div className="detail-section">
        <div className="detail-section-title">
          <span>
            <Milestone size={14} /> 里程碑
          </span>
          <span className="mini">
            {doneCount} / {goal.milestones.length} 已完成
          </span>
        </div>
        {goal.milestones.length > 0 ? (
          <div className="milestone-list">
            {goal.milestones.map((m) => {
              const overdue = !m.done && !!m.dueDate && m.dueDate < today;
              if (editingMsId === m.id) {
                return (
                  <div key={m.id} className="milestone-row editing">
                    <div className="ms-edit">
                      <input
                        className="input"
                        autoFocus
                        value={msTitle}
                        maxLength={60}
                        placeholder="里程碑名称"
                        onChange={(e) => setMsTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            saveEditMs();
                          } else if (e.key === 'Escape') {
                            e.stopPropagation();
                            setEditingMsId(null);
                          }
                        }}
                      />
                      <div className="ms-edit-row">
                        <input
                          className="input"
                          type="date"
                          value={msDate}
                          onChange={(e) => setMsDate(e.target.value)}
                          aria-label="里程碑日期"
                        />
                        <button className="btn btn-primary btn-sm" onClick={saveEditMs} disabled={!msTitle.trim()}>
                          保存
                        </button>
                        <button className="btn btn-secondary btn-sm" onClick={() => setEditingMsId(null)}>
                          取消
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }
              return (
                <div key={m.id} className={`milestone-row ${m.done ? 'done' : ''}`}>
                  <button
                    className={`t-check ${m.done ? 'checked' : ''}`}
                    style={{ ['--check-color' as string]: goal.color }}
                    onClick={() => toggleMilestone(goal.id, m.id)}
                    aria-label="切换里程碑状态"
                  >
                    <Check size={12} strokeWidth={3} />
                  </button>
                  <div className="ms-body">
                    <div className="ms-title">{m.title}</div>
                    {m.dueDate && (
                      <div className={`ms-due ${overdue ? 'text-danger' : ''}`}>
                        <CalendarDays size={11} /> {overdue ? '已逾期 · ' : ''}
                        {relativeDayLabel(m.dueDate, today)} · {formatDateShort(m.dueDate)}
                      </div>
                    )}
                  </div>
                  <button className="icon-btn sm ms-edit-btn" onClick={() => startEditMs(m)} title="编辑里程碑">
                    <Pencil size={13} />
                  </button>
                  <button className="icon-btn sm danger ms-del" onClick={() => deleteMilestone(goal.id, m.id)} title="删除里程碑">
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="field-hint" style={{ padding: '2px 2px 6px' }}>
            还没有里程碑。把目标拆成 3–5 个可验证的小步骤，会更容易坚持。
          </div>
        )}
        <div className="subtask-inline-add">
          <Plus size={15} />
          <input
            value={newMilestone}
            placeholder="添加里程碑，按 Enter 保存"
            onChange={(e) => setNewMilestone(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleAddMilestone();
              }
            }}
          />
        </div>
      </div>

      {children.length > 0 && (
        <div className="detail-section">
          <div className="detail-section-title">
            <span>
              <Flag size={13} /> 支撑的阶段目标
            </span>
            <span className="mini">{children.length} 个</span>
          </div>
          <div className="detail-linked-tasks">
            {children.map((c) => (
              <button key={c.id} className="detail-linked-task" onClick={() => openGoalDetail(c.id)}>
                <span className="nav-dot" style={{ background: c.color, margin: 0 }} />
                <span className="lt-title">{c.title}</span>
                <span className="lt-date">{getGoalProgress(c)}%</span>
                <ChevronRight size={14} style={{ color: 'var(--ink-4)', flexShrink: 0 }} />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="detail-section">
        <div className="detail-section-title">
          <span>
            <ListTodo size={14} /> 关联待办
          </span>
          <button
            className="link-btn"
            onClick={() => openTaskModal(null, { goalId: goal.id, listId: 'list-inbox' })}
            title="新建并关联一条待办"
          >
            <Plus size={13} /> 添加待办
          </button>
        </div>
        {linkedTasks.length > 0 ? (
          <>
            <div className="subtask-progress">
              <i style={{ width: `${linkedTasks.length ? Math.round((linkedDone / linkedTasks.length) * 100) : 0}%`, background: goal.color }} />
            </div>
            <div className="detail-linked-tasks">
              {linkedTasks.map((t) => (
                <div key={t.id} className={`detail-linked-task ${t.completed ? 'done' : ''}`}>
                  <button
                    className={`t-check square ${t.completed ? 'checked' : ''}`}
                    style={{ ['--check-color' as string]: goal.color }}
                    onClick={() => toggleTask(t.id)}
                    aria-label="切换待办状态"
                  >
                    <Check size={11} strokeWidth={3} />
                  </button>
                  <button
                    className="lt-title"
                    style={{ textAlign: 'left', background: 'none' }}
                    onClick={() => {
                      close();
                      openTaskDetail(t.id);
                    }}
                  >
                    {t.title}
                  </button>
                  <span className="lt-date">{t.dueDate ? relativeDayLabel(t.dueDate, today) : '收件箱'}</span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="field-hint" style={{ padding: '2px 2px 4px' }}>
            把每天的行动和这个目标连起来，进度会更有体感。
          </div>
        )}
      </div>
    </Drawer>
  );
}
