import { Assistant } from './Assistant';
import { useEffect, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  Flag,
  FolderKanban,
  ListChecks,
  ListTodo,
  Pencil,
  Plus,
  Repeat,
  Target,
  Timer,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { PRIORITY_META, RECURRENCE_OPTIONS, REMINDER_OPTIONS } from '../lib/constants';
import { addDaysStr, formatDateWithWeek, relativeDayLabel, todayStr } from '../lib/date';
import { getGoalProgress } from '../lib/seed';
import { Drawer } from './Drawer';
import { ProgressRing } from './ProgressRing';

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function TaskDetailDrawer() {
  const taskId = useAppStore((s) => s.taskDetailId);
  const data = useAppStore((s) => s.data);
  const close = () => useAppStore.getState().openTaskDetail(null);
  const openTaskModal = useAppStore((s) => s.openTaskModal);
  const openGoalDetail = useAppStore((s) => s.openGoalDetail);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const toggleSubtask = useAppStore((s) => s.toggleSubtask);
  const addSubtask = useAppStore((s) => s.addSubtask);
  const deleteSubtask = useAppStore((s) => s.deleteSubtask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const rescheduleTask = useAppStore((s) => s.rescheduleTask);
  const askConfirm = useAppStore((s) => s.askConfirm);
  const addToast = useAppStore((s) => s.addToast);
  const focusOnTask = useAppStore((s) => s.focusOnTask);

  const [newSub, setNewSub] = useState('');
  useEffect(() => {
    setNewSub('');
  }, [taskId]);

  const task = taskId ? data.tasks.find((t) => t.id === taskId) : null;
  if (!task) return null;

  const today = todayStr();
  const list = data.lists.find((l) => l.id === task.listId);
  const goal = task.goalId ? data.goals.find((g) => g.id === task.goalId) : null;
  const tagObjs = task.tags.map((id) => data.tags.find((t) => t.id === id)).filter(Boolean);
  const overdue = !task.completed && !!task.dueDate && task.dueDate < today;
  const reminderLabel = task.reminder === null ? '不提醒' : REMINDER_OPTIONS.find((o) => o.value === task.reminder)?.label || '提醒';
  const recurrenceLabel = RECURRENCE_OPTIONS.find((o) => o.value === task.recurrence.type)?.label;
  const doneSubs = task.subtasks.filter((s) => s.done).length;
  const subPercent = task.subtasks.length ? Math.round((doneSubs / task.subtasks.length) * 100) : 0;
  const checkColor = task.completed ? 'var(--success)' : task.priority !== 'none' ? PRIORITY_META[task.priority].color : 'var(--success)';

  const handleAddSub = () => {
    const text = newSub.trim();
    if (!text) return;
    addSubtask(task.id, text);
    setNewSub('');
  };

  const handleSnooze = () => {
    const next = task.dueDate ? addDaysStr(task.dueDate, 1) : today;
    rescheduleTask(task.id, next);
    addToast({
      type: 'success',
      title: task.dueDate ? '截止日期已顺延一天' : '已把截止日期设为今天',
      message: `${task.title} · ${relativeDayLabel(next, today)} ${formatDateWithWeek(next)}`,
    });
  };

  const handleDelete = () => {
    askConfirm({
      title: '删除这条待办？',
      message: `「${task.title}」和子任务将移入设置中的待办回收站。`,
      confirmLabel: '删除待办',
      tone: 'danger',
      onConfirm: () => {
        deleteTask(task.id);
        addToast({ type: 'info', title: '待办已删除' });
      },
    });
  };

  return (
    <Drawer
      open={!!task}
      onClose={close}
      label={
        <>
          <ListTodo size={14} /> 待办详情
        </>
      }
      headActions={
        <>
          <button className="icon-btn" onClick={() => openTaskModal(task.id)} title="编辑待办">
            <Pencil size={16} />
          </button>
          <button className="icon-btn danger" onClick={handleDelete} title="删除待办">
            <Trash2 size={16} />
          </button>
        </>
      }
      footer={
        <>
          <button
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={() => {
              focusOnTask(task.id);
              close();
            }}
          >
            <Timer size={16} /> 开始专注
          </button>
          <button className="btn btn-secondary" onClick={() => openTaskModal(task.id)}>
            <Pencil size={15} /> 编辑
          </button>
          <button className="icon-btn danger" onClick={handleDelete} title="删除待办">
            <Trash2 size={17} />
          </button>
        </>
      }
    >
      <div className="detail-title-row">
        <button
          className={`t-check lg ${task.completed ? 'checked' : ''}`}
          style={{ ['--check-color' as string]: checkColor }}
          onClick={() => toggleTask(task.id)}
          aria-label="切换完成状态"
        >
          <Check size={14} strokeWidth={3} />
        </button>
        <h2 className={`detail-title ${task.completed ? 'done' : ''}`}>{task.title}</h2>
      </div>

      <div className="detail-chips">
        {list && (
          <span className="chip">
            <span className="chip-dot" style={{ background: list.color }} />
            {list.name}
          </span>
        )}
        {task.priority !== 'none' && (
          <span className="chip" style={{ background: `${PRIORITY_META[task.priority].color}1c`, color: PRIORITY_META[task.priority].color }}>
            <Flag size={12} /> {PRIORITY_META[task.priority].label}优先级
          </span>
        )}
        {task.recurrence.type !== 'none' && (
          <span className="chip info">
            <Repeat size={12} /> {recurrenceLabel}
          </span>
        )}
        {tagObjs.map(
          (tag) =>
            tag && (
              <span key={tag.id} className="chip tag-chip">
                <span className="chip-dot" style={{ background: tag.color }} />
                {tag.name}
              </span>
            ),
        )}
        {task.completed && (
          <span className="chip success">
            <Check size={12} /> 已完成
          </span>
        )}
      </div>

      <Assistant key={task.id+task.title} task={task}/>
      <div className="detail-meta">
        <div className="detail-meta-item">
          <span className="dm-icon">
            <CalendarDays size={15} />
          </span>
          <span className="dm-body">
            <span className="dm-label">截止日期</span>
            <span className={`dm-value dm-value-action ${overdue ? 'overdue' : ''}`}>
              <span className="dm-text">
                {task.dueDate ? `${relativeDayLabel(task.dueDate, today)} · ${formatDateWithWeek(task.dueDate)}` : '未设置日期'}
              </span>
              <button
                className="dm-snooze"
                onClick={handleSnooze}
                title={task.dueDate ? '把截止日期顺延一天' : '把截止日期设为今天'}
              >
                {task.dueDate ? '顺延一天' : '设为今天'}
              </button>
            </span>
          </span>
        </div>
        <div className="detail-meta-item">
          <span className="dm-icon">
            <Clock size={15} />
          </span>
          <span className="dm-body">
            <span className="dm-label">截止时间</span>
            <span className="dm-value">{task.dueTime || '未设置时间'}</span>
          </span>
        </div>
        <div className="detail-meta-item">
          <span className="dm-icon">
            <Bell size={15} />
          </span>
          <span className="dm-body">
            <span className="dm-label">提醒</span>
            <span className="dm-value">{task.dueDate ? reminderLabel : '未设置日期'}</span>
          </span>
        </div>
        <div className="detail-meta-item">
          <span className="dm-icon">
            <FolderKanban size={15} />
          </span>
          <span className="dm-body">
            <span className="dm-label">所属清单</span>
            <span className="dm-value">{list?.name || '收件箱'}</span>
          </span>
        </div>
        <div className="detail-meta-item wide">
          <span className="dm-icon">
            <Clock size={15} />
          </span>
          <span className="dm-body">
            <span className="dm-label">{task.completed ? '完成时间' : '创建时间'}</span>
            <span className="dm-value">{fmtDateTime(task.completed && task.completedAt ? task.completedAt : task.createdAt)}</span>
          </span>
        </div>
      </div>

      {goal && (
        <div className="detail-section" style={{ marginTop: 0 }}>
          <div className="detail-section-title">
            <span>
              <Target size={13} /> 关联目标
            </span>
          </div>
          <button
            className="linked-goal-card"
            onClick={() => {
              close();
              setActiveView('goals');
              openGoalDetail(goal.id);
            }}
          >
            <ProgressRing value={getGoalProgress(goal)} size={38} stroke={4} color={goal.color}>
              <span className="num" style={{ fontSize: 10.5, fontWeight: 700 }}>
                {getGoalProgress(goal)}%
              </span>
            </ProgressRing>
            <span className="lg-body">
              <span className="lg-title">{goal.title}</span>
              <span className="lg-sub">
                {goal.type === 'long' ? '长期目标' : '阶段目标'} · {goal.category}
              </span>
            </span>
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      {task.notes && (
        <div className="detail-section">
          <div className="detail-section-title">
            <span>备注</span>
          </div>
          <div className="detail-notes">{task.notes}</div>
        </div>
      )}

      <div className="detail-section">
        <div className="detail-section-title">
          <span>
            <ListChecks size={14} /> 子任务
          </span>
          {task.subtasks.length > 0 && (
            <span className="mini">
              {doneSubs} / {task.subtasks.length} 已完成
            </span>
          )}
        </div>
        {task.subtasks.length > 0 && (
          <>
            <div className="subtask-progress">
              <i style={{ width: `${subPercent}%` }} />
            </div>
            <div className="detail-subtasks">
              {task.subtasks.map((st) => (
                <div key={st.id} className={`detail-subtask ${st.done ? 'done' : ''}`}>
                  <button
                    className={`t-check square ${st.done ? 'checked' : ''}`}
                    style={{ ['--check-color' as string]: 'var(--success)' }}
                    onClick={() => toggleSubtask(task.id, st.id)}
                    aria-label="切换子任务状态"
                  >
                    <Check size={11} strokeWidth={3} />
                  </button>
                  <span className="st-title">{st.title}</span>
                  <button className="icon-btn sm danger" onClick={() => deleteSubtask(task.id, st.id)} title="删除子任务">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="subtask-inline-add">
          <Plus size={15} />
          <input
            value={newSub}
            placeholder="添加子任务，按 Enter 保存"
            onChange={(e) => setNewSub(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleAddSub();
              }
            }}
          />
        </div>
      </div>
    </Drawer>
  );
}
