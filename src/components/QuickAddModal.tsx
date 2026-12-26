import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Clock, Flag, ListTodo, Plus, Repeat, Sparkles, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ACCENT_META, PRIORITY_META, RECURRENCE_OPTIONS } from '../lib/constants';
import { formatDateShort, formatTimeRange, minutesToTime, relativeDayLabel, timeToMinutes, todayStr } from '../lib/date';
import { parseQuickAdd } from '../lib/nlp';
import { Modal } from './Modal';

const TASK_EXAMPLES = [
  '明天下午3点 提交季度复盘报告 #工作 !高',
  '今晚8点 阅读30分钟 @阅读',
  '每周一 9:00 团队周会 #工作',
  '后天 提交差旅报销单 !中',
];

const EVENT_EXAMPLES = [
  '明天下午3点 客户沟通会',
  '下周三 14:30 设计评审 #工作',
  '后天 全天 年度体检',
  '12月31日 20:00 跨年聚会',
];

function datePreview(dateStr: string | null, today: string): string {
  if (!dateStr) return '';
  const rel = relativeDayLabel(dateStr, today);
  if (['今天', '明天', '后天', '昨天', '前天'].includes(rel)) {
    return `${rel} · ${formatDateShort(dateStr)}`;
  }
  return rel;
}

export function QuickAddModal() {
  const open = useAppStore((s) => s.quickAddOpen);
  const setOpen = useAppStore((s) => s.setQuickAddOpen);
  const data = useAppStore((s) => s.data);
  const addTask = useAppStore((s) => s.addTask);
  const addEvent = useAppStore((s) => s.addEvent);
  const addToast = useAppStore((s) => s.addToast);
  const setActiveView = useAppStore((s) => s.setActiveView);

  const [tab, setTab] = useState<'task' | 'event'>('task');
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const today = todayStr();

  useEffect(() => {
    if (open) {
      setInput('');
      setTab('task');
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  const parsed = useMemo(() => parseQuickAdd(input, data.lists, today), [input, data.lists, today]);

  const eventDate = parsed.dueDate || today;
  const eventAllDay = parsed.allDayHint;
  const eventStart = eventAllDay ? null : parsed.dueTime || '09:00';
  const eventEnd = eventAllDay || !eventStart ? null : minutesToTime(Math.min(23 * 60 + 59, timeToMinutes(eventStart) + 60));

  const hasInput = input.trim().length > 0;

  const handleSubmit = () => {
    if (!hasInput) return;
    if (tab === 'task') {
      const list = parsed.listId ? data.lists.find((l) => l.id === parsed.listId) : null;
      addTask({
        title: parsed.title,
        listId: parsed.listId || 'list-inbox',
        tagNames: parsed.tags,
        priority: parsed.priority,
        dueDate: parsed.dueDate,
        dueTime: parsed.dueTime,
        reminder: parsed.dueDate && parsed.dueTime ? (parsed.reminder ?? 15) : null,
        recurrence: { type: parsed.recurrence },
      });
      const when = parsed.dueDate
        ? `${datePreview(parsed.dueDate, today)}${parsed.dueTime ? ` ${parsed.dueTime}` : ''}`
        : '收件箱';
      addToast({
        type: 'success',
        title: '待办已添加',
        message: `${parsed.title} · ${list ? list.name : parsed.listId ? '' : '收件箱'} · ${when}`,
        actionLabel: '查看待办',
        action: () => {
          setActiveView('tasks');
        },
      });
    } else {
      addEvent({
        title: parsed.title,
        date: eventDate,
        startTime: eventStart,
        endTime: eventEnd,
        allDay: eventAllDay,
        color: ACCENT_META[data.settings.accent].color,
        reminder: eventAllDay ? 60 : (parsed.reminder ?? 15),
      });
      addToast({
        type: 'success',
        title: '日程已创建',
        message: `${parsed.title} · ${datePreview(eventDate, today)} ${formatTimeRange(eventStart, eventEnd, eventAllDay)}`,
        actionLabel: '打开日历',
        action: () => {
          useAppStore.getState().setCalendarDate(eventDate);
          setActiveView('calendar');
        },
      });
    }
    setOpen(false);
  };

  const examples = tab === 'task' ? TASK_EXAMPLES : EVENT_EXAMPLES;
  const recurrenceLabel = RECURRENCE_OPTIONS.find((r) => r.value === parsed.recurrence)?.label;

  return (
    <Modal open={open} onClose={() => setOpen(false)} hideHeader className="quick-modal">
      <div className="quick-head">
        <div className="quick-tabs">
          <button className={tab === 'task' ? 'active' : ''} onClick={() => setTab('task')}>
            <ListTodo size={14} /> 待办
          </button>
          <button className={tab === 'event' ? 'active' : ''} onClick={() => setTab('event')}>
            <CalendarDays size={14} /> 日程
          </button>
        </div>
        <button className="icon-btn" onClick={() => setOpen(false)} aria-label="关闭">
          <X size={18} />
        </button>
      </div>

      <div className="quick-input-row">
        <div className="quick-input-icon">
          <Sparkles size={18} />
        </div>
        <input
          ref={inputRef}
          className="quick-input"
          value={input}
          placeholder={tab === 'task' ? '试试输入：明天下午3点 提交报告 #工作 !高' : '试试输入：下周三 14:30 设计评审'}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleSubmit();
          }}
        />
      </div>

      <div className="quick-body">
        <div className="quick-preview">
          <div className="quick-preview-label">
            <Sparkles size={11} /> 智能解析预览
          </div>
          {hasInput ? (
            <>
              <div className="quick-preview-title">{parsed.title || (tab === 'task' ? '未命名待办' : '未命名日程')}</div>
              <div className="quick-preview-chips">
                {tab === 'task' ? (
                  <>
                    <span className="chip accent">
                      <CalendarDays size={12} /> {parsed.dueDate ? datePreview(parsed.dueDate, today) : '收件箱 · 无日期'}
                    </span>
                    {parsed.dueTime && (
                      <span className="chip">
                        <Clock size={12} /> {parsed.dueTime}{parsed.reminder !== null && ' · 提前' + parsed.reminder + '分钟提醒'}
                      </span>
                    )}
                    {parsed.priority !== 'none' && (
                      <span className="chip" style={{ color: PRIORITY_META[parsed.priority].color, background: `${PRIORITY_META[parsed.priority].color}1c` }}>
                        <Flag size={12} /> {PRIORITY_META[parsed.priority].label}优先级
                      </span>
                    )}
                    {parsed.listId && (
                      <span className="chip">
                        <span className="chip-dot" style={{ background: data.lists.find((l) => l.id === parsed.listId)?.color }} />
                        {parsed.listName}
                      </span>
                    )}
                    {parsed.tags.map((tag) => (
                      <span key={tag} className="chip">
                        #{tag}
                      </span>
                    ))}
                    {parsed.recurrence !== 'none' && (
                      <span className="chip info">
                        <Repeat size={12} /> {recurrenceLabel}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <span className="chip accent">
                      <CalendarDays size={12} /> {datePreview(eventDate, today)}
                    </span>
                    <span className="chip">
                      <Clock size={12} /> {formatTimeRange(eventStart, eventEnd, eventAllDay)}
                    </span>
                    {parsed.listName && (
                      <span className="chip">
                        <span className="chip-dot" style={{ background: data.lists.find((l) => l.id === parsed.listId)?.color }} />
                        {parsed.listName}
                      </span>
                    )}
                    {parsed.tags.map((tag) => (
                      <span key={tag} className="chip">
                        #{tag}
                      </span>
                    ))}
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="quick-preview-empty">
              输入一句话，拾光会自动识别其中的<strong>日期、时间、优先级、清单与标签</strong>。
              <br />
              例如「明天下午3点 提交报告 #工作 !高」，也可以切换到「日程」快速安排会议。
            </div>
          )}
        </div>

        <div className="quick-examples">
          <span>试试：</span>
          {examples.map((ex) => (
            <button key={ex} className="example-chip" onClick={() => setInput(ex)}>
              {ex}
            </button>
          ))}
        </div>
      </div>

      <div className="quick-foot">
        <div className="quick-hint">
          <kbd>Enter</kbd> 添加
          <kbd>Esc</kbd> 关闭
          <span style={{ opacity: 0.75 }}>· 支持 今天 / 明天 / 下周三 / 15:30 / #清单 / @标签 / !高 / 每天</span>
        </div>
        <button className="btn btn-primary" onClick={handleSubmit} disabled={!hasInput}>
          <Plus size={15} /> {tab === 'task' ? '添加待办' : '创建日程'}
        </button>
      </div>
    </Modal>
  );
}
