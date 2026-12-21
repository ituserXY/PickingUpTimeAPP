import { useEffect, useState } from 'react';
import { CalendarDays, Check, Flag, Milestone, Plus, Target, Trash2 } from 'lucide-react';
import { useAppStore, uid } from '../store/useAppStore';
import { GOAL_CATEGORIES } from '../lib/constants';
import { todayStr } from '../lib/date';
import { createGoalDefaults } from '../lib/seed';
import type { Goal, Milestone as MilestoneType } from '../types';
import { Modal } from './Modal';
import { ColorPicker } from './ColorPicker';

export function GoalModal() {
  const modal = useAppStore((s) => s.goalModal);
  const close = useAppStore((s) => s.closeGoalModal);
  const data = useAppStore((s) => s.data);
  const addGoal = useAppStore((s) => s.addGoal);
  const updateGoal = useAppStore((s) => s.updateGoal);
  const addToast = useAppStore((s) => s.addToast);

  const editing = modal.goalId ? data.goals.find((g) => g.id === modal.goalId) : null;

  const [type, setType] = useState<'long' | 'short'>('short');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('学习');
  const [color, setColor] = useState('#D29A3A');
  const [parentId, setParentId] = useState('');
  const [startDate, setStartDate] = useState(todayStr());
  const [targetDate, setTargetDate] = useState(todayStr());
  const [milestones, setMilestones] = useState<MilestoneType[]>([]);
  const [newMilestone, setNewMilestone] = useState('');

  useEffect(() => {
    if (!modal.open) return;
    if (editing) {
      setType(editing.type);
      setTitle(editing.title);
      setDescription(editing.description);
      setCategory(editing.category);
      setColor(editing.color);
      setParentId(editing.parentId || '');
      setStartDate(editing.startDate);
      setTargetDate(editing.targetDate);
      setMilestones(editing.milestones.map((m) => ({ ...m })));
    } else {
      const d = modal.defaults || {};
      const t = d.type || 'short';
      const base = createGoalDefaults(t);
      setType(t);
      setTitle(d.title || '');
      setDescription(d.description || '');
      setCategory(d.category || base.category || '学习');
      setColor(d.color || base.color || '#D29A3A');
      setParentId(d.parentId || '');
      setStartDate(d.startDate || base.startDate || todayStr());
      setTargetDate(d.targetDate || base.targetDate || todayStr());
      setMilestones(d.milestones ? d.milestones.map((m) => ({ ...m })) : []);
    }
    setNewMilestone('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal.open, modal.goalId]);

  const parentOptions = data.goals.filter((g) => g.type === 'long' && g.status === 'active' && g.id !== editing?.id);
  const invalidRange = targetDate < startDate;

  const addMilestoneDraft = () => {
    const text = newMilestone.trim();
    if (!text) return;
    setMilestones((prev) => [...prev, { id: uid('ms'), title: text, done: false, dueDate: null }]);
    setNewMilestone('');
  };

  const handleSave = () => {
    if (!title.trim() || invalidRange) return;
    const finalMilestones = [
      ...milestones.filter((m) => m.title.trim()).map((m) => ({ ...m, title: m.title.trim() })),
      ...(newMilestone.trim() ? [{ id: uid('ms'), title: newMilestone.trim(), done: false, dueDate: null }] : []),
    ];
    const payload: Partial<Goal> & { title: string } = {
      title: title.trim(),
      description: description.trim(),
      type,
      category,
      color,
      parentId: type === 'short' ? parentId || null : null,
      startDate,
      targetDate,
      milestones: finalMilestones,
    };
    if (editing) {
      updateGoal(editing.id, payload);
      addToast({ type: 'success', title: '目标已更新' });
    } else {
      addGoal({ ...payload, status: 'active' });
      addToast({ type: 'success', title: '目标已创建', message: '接下来，把它拆成一个个可完成的小步骤吧' });
    }
    close();
  };

  return (
    <Modal
      open={modal.open}
      onClose={close}
      title={editing ? '编辑目标' : '新建目标'}
      subtitle="把远方的愿望，拆成看得见的里程碑。"
      size="lg"
      footer={
        <>
          <button className="btn btn-secondary" onClick={close}>
            取消
          </button>
          <button className="btn btn-primary" onClick={handleSave} disabled={!title.trim() || invalidRange}>
            <Check size={16} /> {editing ? '保存修改' : '创建目标'}
          </button>
        </>
      }
    >
      <div className="form-stack">
        <div className="goal-type-cards">
          <button
            type="button"
            className={`goal-type-card ${type === 'long' ? 'active' : ''}`}
            onClick={() => {
              setType('long');
              setParentId('');
              setCategory((c) => (c === '学习' ? '事业' : c));
            }}
          >
            <span className="gt-icon">
              <Target size={17} />
            </span>
            <span>
              <strong>长期目标</strong>
              <span>3 个月以上的人生方向或年度愿望</span>
            </span>
          </button>
          <button
            type="button"
            className={`goal-type-card ${type === 'short' ? 'active' : ''}`}
            onClick={() => setType('short')}
          >
            <span className="gt-icon">
              <Flag size={17} />
            </span>
            <span>
              <strong>阶段目标</strong>
              <span>几周内可推进、可验证的具体成果</span>
            </span>
          </button>
        </div>

        <input
          className="title-input"
          autoFocus
          value={title}
          placeholder={type === 'long' ? '例如：成为独当一面的产品负责人' : '例如：完成 Q4 产品复盘与新年规划'}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
        />

        <div className="field">
          <label className="field-label">为什么想实现它？</label>
          <textarea
            className="textarea"
            style={{ minHeight: 72 }}
            value={description}
            placeholder="写下动机或成功的画面，它会在想放弃的时候提醒你。"
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="field-row-3">
          <div className="field">
            <label className="field-label">分类</label>
            <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
              {GOAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label">
              <CalendarDays size={13} /> 开始日期
            </label>
            <input className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="field">
            <label className="field-label">
              <CalendarDays size={13} /> 目标日期
            </label>
            <input className="input" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </div>
        </div>
        {invalidRange && <span className="field-hint text-danger">目标日期不能早于开始日期</span>}

        {type === 'short' && (
          <div className="field">
            <label className="field-label">
              <Target size={13} /> 支撑哪个长期目标？
            </label>
            <select className="select" value={parentId} onChange={(e) => setParentId(e.target.value)}>
              <option value="">独立阶段目标</option>
              {parentOptions.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="field">
          <label className="field-label">目标颜色</label>
          <ColorPicker value={color} onChange={setColor} />
        </div>

        <div className="field">
          <label className="field-label">
            <Milestone size={13} /> 里程碑
            {milestones.length > 0 && (
              <span className="field-hint" style={{ marginLeft: 'auto' }}>
                完成 {milestones.filter((m) => m.done).length} / {milestones.length}
              </span>
            )}
          </label>
          <div className="subtask-editor">
            {milestones.map((m) => (
              <div className="subtask-row" key={m.id}>
                <button
                  type="button"
                  className={`t-check square ${m.done ? 'checked' : ''}`}
                  style={{ ['--check-color' as string]: color }}
                  onClick={() => setMilestones((prev) => prev.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)))}
                  aria-label="切换里程碑状态"
                >
                  <Check size={11} strokeWidth={3} />
                </button>
                <input
                  type="text"
                  value={m.title}
                  onChange={(e) => setMilestones((prev) => prev.map((x) => (x.id === m.id ? { ...x, title: e.target.value } : x)))}
                />
                <input
                  type="date"
                  value={m.dueDate || ''}
                  title="里程碑截止日期"
                  onChange={(e) => setMilestones((prev) => prev.map((x) => (x.id === m.id ? { ...x, dueDate: e.target.value || null } : x)))}
                />
                <button
                  type="button"
                  className="icon-btn sm danger"
                  onClick={() => setMilestones((prev) => prev.filter((x) => x.id !== m.id))}
                  aria-label="删除里程碑"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <div className="subtask-add">
              <Plus size={14} />
              <input
                value={newMilestone}
                placeholder="添加里程碑，按 Enter 保存（可稍后设置日期）"
                onChange={(e) => setNewMilestone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    addMilestoneDraft();
                  }
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
