import { useEffect, useState } from 'react';
import { Bell, CalendarDays, Check, Clock, Flag, FolderKanban, ListChecks, Plus, Repeat, Tag, Target, Trash2, X } from 'lucide-react';
import { useAppStore, uid } from '../store/useAppStore';
import { PRIORITY_META, PRIORITY_OPTIONS, RECURRENCE_OPTIONS, REMINDER_OPTIONS } from '../lib/constants';
import { todayStr } from '../lib/date';
import type { Priority, RecurrenceType, Subtask } from '../types';
import { Modal } from './Modal';

export function TaskModal() {
  const modal = useAppStore((s) => s.taskModal);
  const closeTaskModal = useAppStore((s) => s.closeTaskModal);
  const data = useAppStore((s) => s.data);
  const filters = useAppStore((s) => s.filters);
  const addTask = useAppStore((s) => s.addTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const addToast = useAppStore((s) => s.addToast);

  const editing = modal.taskId ? data.tasks.find((t) => t.id === modal.taskId) : null;
  const today = todayStr();

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [listId, setListId] = useState('list-inbox');
  const [priority, setPriority] = useState<Priority>('none');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [reminder, setReminder] = useState<number | null>(null);
  const [recurrence, setRecurrence] = useState<RecurrenceType>('none');
  const [goalId, setGoalId] = useState('');
  const [tagNames, setTagNames] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtask, setNewSubtask] = useState('');

  useEffect(() => {
    if (!modal.open) return;
    const defaults = modal.defaults || {};
    if (editing) {
      setTitle(editing.title);
      setNotes(editing.notes);
      setListId(editing.listId);
      setPriority(editing.priority);
      setDueDate(editing.dueDate || '');
      setDueTime(editing.dueTime || '');
      setReminder(editing.reminder);
      setRecurrence(editing.recurrence.type);
      setGoalId(editing.goalId || '');
      setTagNames(editing.tags.map((id) => data.tags.find((t) => t.id === id)?.name).filter((n): n is string => !!n));
      setSubtasks(editing.subtasks.map((s) => ({ ...s })));
    } else {
      setTitle(defaults.title || '');
      setNotes(defaults.notes || '');
      setListId(defaults.listId || filters.listId || 'list-inbox');
      setPriority(defaults.priority || 'none');
      setDueDate(defaults.dueDate || '');
      setDueTime(defaults.dueTime || '');
      setReminder(defaults.reminder ?? null);
      setRecurrence(defaults.recurrence?.type || 'none');
      setGoalId(defaults.goalId || '');
      setTagNames(defaults.tagNames || []);
      setSubtasks(defaults.subtasks ? defaults.subtasks.map((s) => ({ ...s })) : []);
    }
    setTagInput('');
    setNewSubtask('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal.open, modal.taskId]);

  const sortedLists = [...data.lists].sort((a, b) => a.order - b.order);
  const goalOptions = data.goals.filter((g) => g.status === 'active' || g.id === goalId);

  const addTagFromInput = () => {
    const parts = tagInput
      .split(/[,，\s]+/)
      .map((p) => p.replace(/^[#@]/, '').trim())
      .filter(Boolean);
    if (!parts.length) return;
    setTagNames((prev) => Array.from(new Set([...prev, ...parts])));
    setTagInput('');
  };

  const addSubtaskDraft = () => {
    const text = newSubtask.trim();
    if (!text) return;
    setSubtasks((prev) => [...prev, { id: uid('sub'), title: text, done: false }]);
    setNewSubtask('');
  };

  const handleSave = () => {
    const finalTitle = title.trim();
    if (!finalTitle) return;
    let finalTags = [...tagNames];
    if (tagInput.trim()) {
      const extra = tagInput
        .split(/[,，\s]+/)
        .map((p) => p.replace(/^[#@]/, '').trim())
        .filter(Boolean);
      finalTags = Array.from(new Set([...finalTags, ...extra]));
    }
    const finalSubtasks = [
      ...subtasks.filter((s) => s.title.trim()).map((s) => ({ ...s, title: s.title.trim() })),
      ...(newSubtask.trim() ? [{ id: uid('sub'), title: newSubtask.trim(), done: false }] : []),
    ];
    const payload = {
      title: finalTitle,
      notes: notes.trim(),
      listId,
      priority,
      dueDate: dueDate || null,
      dueTime: dueDate && dueTime ? dueTime : null,
      reminder: dueDate ? reminder : null,
      recurrence: { type: recurrence },
      goalId: goalId || null,
      subtasks: finalSubtasks,
      tagNames: finalTags,
    };
    if (editing) {
      updateTask(editing.id, payload);
      addToast({ type: 'success', title: '待办已更新' });
    } else {
      addTask(payload);
      addToast({ type: 'success', title: '待办已创建', message: finalTitle });
    }
    closeTaskModal();
  };

  return (
    <Modal
      open={modal.open}
      onClose={closeTaskModal}
      title={editing ? '编辑待办' : '新建待办'}
      subtitle={editing ? '调整细节，让这件事更容易开始。' : '把脑海里的事情写下来，它就有了落点。'}
      size="lg"
      className="task-modal"
      footer={
        <>
          <button className="btn btn-secondary" onClick={closeTaskModal}>
            取消
          </button>
          <button className="btn btn-primary" onClick={handleSave} disabled={!title.trim()}>
            <Check size={16} /> {editing ? '保存修改' : '创建待办'}
          </button>
        </>
      }
    >
      <div className="form-stack">
        <input
          className="title-input"
          autoFocus
          value={title}
          placeholder="准备做点什么？"
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleSave();
          }}
        />

        <div className="field">
          <label className="field-label">
            <Flag size={13} /> 优先级
          </label>
          <div className="segmented priority-seg">
            {PRIORITY_OPTIONS.map((p) => (
              <button
                key={p}
                type="button"
                className={priority === p ? 'active' : ''}
                style={{ ['--seg-color' as string]: PRIORITY_META[p].color }}
                onClick={() => setPriority(p)}
              >
                <span className="seg-dot" style={{ background: PRIORITY_META[p].color }} />
                {p === 'none' ? '无' : PRIORITY_META[p].label}
              </button>
            ))}
          </div>
        </div>

        <div className="modal-grid-2">
          <div className="field">
            <label className="field-label">
              <FolderKanban size={13} /> 所属清单
            </label>
            <select className="select" value={listId} onChange={(e) => setListId(e.target.value)}>
              {sortedLists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label">
              <Target size={13} /> 关联目标
            </label>
            <select className="select" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
              <option value="">不关联目标</option>
              {goalOptions.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.type === 'long' ? '长期' : '阶段'} · {g.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field-row-3">
          <div className="field">
            <label className="field-label">
              <CalendarDays size={13} /> 截止日期
            </label>
            <input className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div className="field">
            <label className="field-label">
              <Clock size={13} /> 截止时间
            </label>
            <input
              className="input"
              type="time"
              value={dueTime}
              disabled={!dueDate}
              onChange={(e) => setDueTime(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label">
              <Bell size={13} /> 提醒
            </label>
            <select
              className="select"
              value={reminder === null ? 'none' : String(reminder)}
              disabled={!dueDate}
              onChange={(e) => setReminder(e.target.value === 'none' ? null : Number(e.target.value))}
            >
              {REMINDER_OPTIONS.map((o) => (
                <option key={String(o.value)} value={o.value === null ? 'none' : String(o.value)}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="modal-grid-2">
          <div className="field">
            <label className="field-label">
              <Repeat size={13} /> 重复
            </label>
            <select
              className="select"
              value={recurrence}
              onChange={(e) => {
                const val = e.target.value as RecurrenceType;
                setRecurrence(val);
                if (val !== 'none' && !dueDate) setDueDate(today);
              }}
            >
              {RECURRENCE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label">
              <Tag size={13} /> 标签
            </label>
            <div className="tag-editor">
              {tagNames.map((name) => (
                <span key={name} className="tag-edit-chip">
                  #{name}
                  <button type="button" onClick={() => setTagNames((prev) => prev.filter((n) => n !== name))} aria-label="移除标签">
                    <X size={11} />
                  </button>
                </span>
              ))}
              <input
                value={tagInput}
                placeholder={tagNames.length ? '继续添加…' : '输入标签后按 Enter'}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ',' || e.key === '，') && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    addTagFromInput();
                  } else if (e.key === 'Backspace' && !tagInput && tagNames.length) {
                    setTagNames((prev) => prev.slice(0, -1));
                  }
                }}
                onBlur={addTagFromInput}
              />
            </div>
          </div>
        </div>

        <div className="field">
          <label className="field-label">
            <ListChecks size={13} /> 子任务
            {subtasks.length > 0 && (
              <span className="field-hint" style={{ marginLeft: 'auto' }}>
                已完成 {subtasks.filter((s) => s.done).length} / {subtasks.length}
              </span>
            )}
          </label>
          <div className="subtask-editor">
            {subtasks.map((st) => (
              <div className="subtask-row" key={st.id}>
                <button
                  type="button"
                  className={`t-check square ${st.done ? 'checked' : ''}`}
                  onClick={() => setSubtasks((prev) => prev.map((s) => (s.id === st.id ? { ...s, done: !s.done } : s)))}
                  aria-label="切换子任务完成状态"
                >
                  <Check size={11} strokeWidth={3} />
                </button>
                <input
                  type="text"
                  value={st.title}
                  onChange={(e) => setSubtasks((prev) => prev.map((s) => (s.id === st.id ? { ...s, title: e.target.value } : s)))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      addSubtaskDraft();
                    }
                  }}
                />
                <button
                  type="button"
                  className="icon-btn sm danger"
                  onClick={() => setSubtasks((prev) => prev.filter((s) => s.id !== st.id))}
                  aria-label="删除子任务"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <div className="subtask-add">
              <Plus size={14} />
              <input
                value={newSubtask}
                placeholder="添加子任务，按 Enter 保存"
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    addSubtaskDraft();
                  }
                }}
              />
            </div>
          </div>
        </div>

        <div className="field">
          <label className="field-label">备注</label>
          <textarea
            className="textarea"
            value={notes}
            placeholder="补充背景、链接或下一步行动…"
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  );
}
