import { useEffect, useState } from 'react';
import { Bell, CalendarDays, Check, Clock, MapPin, Target, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ACCENT_META, REMINDER_OPTIONS } from '../lib/constants';
import { minutesToTime, timeToMinutes, todayStr } from '../lib/date';
import { Modal } from './Modal';
import { ColorPicker } from './ColorPicker';

export function EventModal() {
  const modal = useAppStore((s) => s.eventModal);
  const close = useAppStore((s) => s.closeEventModal);
  const data = useAppStore((s) => s.data);
  const calendarDate = useAppStore((s) => s.calendarDate);
  const addEvent = useAppStore((s) => s.addEvent);
  const updateEvent = useAppStore((s) => s.updateEvent);
  const deleteEvent = useAppStore((s) => s.deleteEvent);
  const addToast = useAppStore((s) => s.addToast);
  const askConfirm = useAppStore((s) => s.askConfirm);

  const editing = modal.eventId ? data.events.find((e) => e.id === modal.eventId) : null;

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayStr());
  const [allDay, setAllDay] = useState(false);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [color, setColor] = useState('#E26345');
  const [location, setLocation] = useState('');
  const [reminder, setReminder] = useState<number | null>(15);
  const [goalId, setGoalId] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!modal.open) return;
    const d = modal.defaults || {};
    if (editing) {
      setTitle(editing.title);
      setDate(editing.date);
      setAllDay(editing.allDay);
      setStartTime(editing.startTime || '09:00');
      setEndTime(editing.endTime || '10:00');
      setColor(editing.color);
      setLocation(editing.location);
      setReminder(editing.reminder);
      setGoalId(editing.goalId || '');
      setNotes(editing.notes);
    } else {
      setTitle(d.title || '');
      setDate(d.date || calendarDate || todayStr());
      setAllDay(d.allDay ?? false);
      setStartTime(d.startTime || '09:00');
      setEndTime(d.endTime || (d.startTime ? minutesToTime(timeToMinutes(d.startTime) + 60) : '10:00'));
      setColor(d.color || ACCENT_META[data.settings.accent].color);
      setLocation(d.location || '');
      setReminder(d.reminder === undefined ? 15 : d.reminder);
      setGoalId(d.goalId || '');
      setNotes(d.notes || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal.open, modal.eventId]);

  const overlap = !allDay && data.events.find(e => e.id !== modal.eventId && e.date === date && !e.allDay &&
    e.startTime && e.endTime && startTime < e.endTime && endTime > e.startTime);
  const invalidTime = !allDay && timeToMinutes(endTime) <= timeToMinutes(startTime);
  const goalOptions = data.goals.filter((g) => g.status === 'active' || g.id === goalId);

  const handleSave = () => {
    if (!title.trim() || !date || invalidTime) return;
    const payload = {
      title: title.trim(),
      date,
      allDay,
      startTime: allDay ? null : startTime,
      endTime: allDay ? null : endTime,
      color,
      location: location.trim(),
      reminder,
      goalId: goalId || null,
      notes: notes.trim(),
    };
    if (editing) {
      updateEvent(editing.id, payload);
      addToast({ type: 'success', title: '日程已更新' });
    } else {
      addEvent(payload);
      addToast({ type: 'success', title: '日程已创建', message: `${payload.title} · ${date} ${allDay ? '全天' : `${startTime} – ${endTime}`}` });
    }
    close();
  };

  const handleDelete = () => {
    if (!editing) return;
    askConfirm({
      title: '删除这个日程？',
      message: `「${editing.title}」将从日历中移除，无法恢复。`,
      confirmLabel: '删除日程',
      tone: 'danger',
      onConfirm: () => {
        deleteEvent(editing.id);
        addToast({ type: 'info', title: '日程已删除' });
      },
    });
    close();
  };

  return (
    <Modal
      open={modal.open}
      onClose={close}
      title={editing ? '编辑日程' : '新建日程'}
      subtitle="给重要的事，留出一段不被打扰的时间。"
      size="md"
      footer={
        <>
          {editing && (
            <button className="btn btn-danger foot-left" onClick={handleDelete}>
              <Trash2 size={15} /> 删除日程
            </button>
          )}
          <button className="btn btn-secondary" onClick={close}>
            取消
          </button>
          <button className="btn btn-primary" onClick={handleSave} disabled={!title.trim() || !date || invalidTime}>
            <Check size={16} /> {editing ? '保存修改' : '创建日程'}
          </button>
        </>
      }
    >
      <div className="form-stack">
        <input
          className="title-input"
          autoFocus
          value={title}
          placeholder="日程主题，例如：产品评审会"
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleSave();
          }}
        />

        <div className="switch-row">
          <div className="sr-text">
            <strong>全天日程</strong>
            <span>适合纪念日、出行或持续一整天的事项</span>
          </div>
          <button type="button" className={`switch ${allDay ? 'on' : ''}`} onClick={() => setAllDay((v) => !v)} aria-label="切换全天日程" />
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field-label">
              <CalendarDays size={13} /> 日期
            </label>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="field">
            <label className="field-label">
              <Clock size={13} /> 时间
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                className="input"
                type="time"
                value={startTime}
                disabled={allDay}
                onChange={(e) => {
                  const next = e.target.value;
                  setStartTime(next);
                  if (next && timeToMinutes(endTime) <= timeToMinutes(next)) {
                    setEndTime(minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(next) + 60)));
                  }
                }}
              />
              <span className="muted">至</span>
              <input className="input" type="time" value={endTime} disabled={allDay} onChange={(e) => setEndTime(e.target.value)} />
            </div>
            {!invalidTime && overlap && <span role="status" className="field-hint text-danger">与「{overlap.title}」时间重叠，仍可保存</span>}
            {invalidTime && <span className="field-hint text-danger">结束时间需要晚于开始时间</span>}
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field-label">日程颜色</label>
            <ColorPicker value={color} onChange={setColor} />
          </div>
          <div className="field">
            <label className="field-label">
              <Bell size={13} /> 提醒
            </label>
            <select
              className="select"
              value={reminder === null ? 'none' : String(reminder)}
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

        <div className="field-row">
          <div className="field">
            <label className="field-label">
              <MapPin size={13} /> 地点
            </label>
            <input
              className="input"
              value={location}
              placeholder="会议室、线上链接或地址"
              onChange={(e) => setLocation(e.target.value)}
            />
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

        <div className="field">
          <label className="field-label">备注</label>
          <textarea className="textarea" value={notes} placeholder="会议议程、需要准备的材料…" onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}
