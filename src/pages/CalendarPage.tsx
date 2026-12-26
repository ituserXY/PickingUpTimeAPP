import { CalendarTools } from '../components/CalendarTools';
import { useMemo, type MouseEvent } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ListTodo,
  MapPin,
  Plus,
} from 'lucide-react';
import { addDays, addMonths, getISOWeek, isSameDay, isSameMonth, isToday, startOfMonth } from 'date-fns';
import { useAppStore } from '../store/useAppStore';
import { getEventsForDate, getTasksForDate } from '../lib/analytics';
import {
  MONTH_NAMES_EN,
  WEEKDAY_SHORT,
  formatDateShort,
  formatTimeRange,
  getLunarInfo,
  getMonthGrid,
  getWeekDays,
  getWeekdayHeaders,
  getWeekdayLong,
  isWeekendDate,
  minutesToTime,
  parseDateStr,
  timeToMinutes,
  toDateStr,
  todayStr,
} from '../lib/date';
import type { CalendarEvent, Task } from '../types';
import { EmptyState } from '../components/EmptyState';

let touchDrag: {timer:number;active:boolean;x:number;y:number}|null=null;
function cancelDrag(){
  if(touchDrag) window.clearTimeout(touchDrag.timer);
  touchDrag=null;
  document.querySelectorAll('.drop-target,.touch-dragging').forEach(el=>el.classList.remove('drop-target','touch-dragging'));
}
function dragItem(kind:'task'|'event',id:string) {
  return {draggable:true,
    onTouchStart:(e:React.TouchEvent)=>{
      cancelDrag();
      if(e.touches.length!==1)return;
      const el=e.currentTarget;
      const point=e.touches[0];
      touchDrag={x:point.clientX,y:point.clientY,active:false,timer:window.setTimeout(()=>{
        if(!touchDrag)return;
        touchDrag.active=true;
        el.classList.add('touch-dragging');
      },380)};
    },
    onTouchCancel:cancelDrag,
    onTouchMove:(e:React.TouchEvent)=>{
      if(!touchDrag)return;
      const p=e.touches[0];
      if(!touchDrag.active){
        if(Math.hypot(p.clientX-touchDrag.x,p.clientY-touchDrag.y)>10)cancelDrag();
        return;
      }
      document.querySelector('.drop-target')?.classList.remove('drop-target');
      document.elementFromPoint(p.clientX,p.clientY)?.closest('[data-drop-date]')?.classList.add('drop-target');
    },
    onTouchEnd:(e:React.TouchEvent)=>{
      const p=e.changedTouches[0];
      const el=document.elementFromPoint(p.clientX,p.clientY)?.closest<HTMLElement>('[data-drop-date]');
      if(touchDrag?.active && el?.dataset.dropDate && Math.hypot(touchDrag.x-p.clientX,touchDrag.y-p.clientY)>10){
        moveItem(kind,id,el.dataset.dropDate,el.dataset.grid==='true',p.clientY-el.getBoundingClientRect().top);
      }
      cancelDrag();
    },
    onDragStart:(e:React.DragEvent)=>{
    e.dataTransfer.setData('application/x-shiguang',kind+'|'+id);
    e.dataTransfer.effectAllowed='move';
  }};
}
function destination(date:string,grid=false) {
  return {'data-drop-date':date,'data-grid':String(grid),onDragOver:(e:React.DragEvent)=>{if(e.dataTransfer.types.includes('application/x-shiguang')) e.preventDefault();},
    onDrop:(e:React.DragEvent)=>{
      e.preventDefault();
      const [kind,id]=e.dataTransfer.getData('application/x-shiguang').split('|');
      moveItem(kind,id,date,grid,e.clientY-e.currentTarget.getBoundingClientRect().top);
    }};
}
function moveItem(kind:string,id:string,date:string,grid:boolean,top:number){
      const s=useAppStore.getState();
      if(kind==='task' && s.data.tasks.some(t=>t.id===id)) s.rescheduleTask(id,date);
      else if(kind==='event'){
        const ev=s.data.events.find(v=>v.id===id);
        if(!ev) return;
        const patch:Partial<CalendarEvent>={date};
        if(grid && ev.startTime && ev.endTime && !ev.allDay){
          const length=timeToMinutes(ev.endTime)-timeToMinutes(ev.startTime);
          const start=Math.max(0,Math.min(1439-length,DAY_START_MIN+Math.round(top/HOUR_H*4)*15));
          patch.startTime=minutesToTime(start);
          patch.endTime=minutesToTime(start+length);
        }
        s.updateEvent(id,patch);
      }else return;
      s.setCalendarDate(date);
      s.addToast({type:'success',title:'已调整至 '+date});
}

const START_HOUR = 7;
const END_HOUR = 23;
const HOUR_H = 56;
const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);
const DAY_START_MIN = START_HOUR * 60;
const DAY_END_MIN = END_HOUR * 60;

interface PositionedEvent {
  ev: CalendarEvent;
  start: number;
  end: number;
  col: number;
  cols: number;
}

function clampMinutes(min: number): number {
  return Math.max(DAY_START_MIN, Math.min(DAY_END_MIN, min));
}

function layoutDayEvents(events: CalendarEvent[]): PositionedEvent[] {
  const items: PositionedEvent[] = events
    .filter((e) => !e.allDay && !!e.startTime)
    .map((e) => {
      const start = clampMinutes(timeToMinutes(e.startTime));
      let end = e.endTime ? timeToMinutes(e.endTime) : start + 60;
      if (end <= start) end = start + 30;
      end = clampMinutes(end);
      return { ev: e, start, end, col: 0, cols: 1 };
    })
    .filter((it) => it.end > it.start)
    .sort((a, b) => a.start - b.start || b.end - a.end);

  let cluster: PositionedEvent[] = [];
  let clusterEnd = -1;
  const flush = () => {
    if (!cluster.length) return;
    const colEnds: number[] = [];
    for (const it of cluster) {
      let col = colEnds.findIndex((end) => end <= it.start);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(it.end);
      } else {
        colEnds[col] = it.end;
      }
      it.col = col;
    }
    const total = Math.max(1, colEnds.length);
    for (const it of cluster) it.cols = total;
    cluster = [];
    clusterEnd = -1;
  };
  for (const it of items) {
    if (cluster.length && it.start >= clusterEnd) flush();
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.end);
  }
  flush();
  return items;
}

function eventChipStyle(color: string, solid = false) {
  if (solid) {
    return {
      background: color,
      color: '#fff',
    };
  }
  return {
    background: `color-mix(in srgb, ${color} 16%, transparent)`,
    color: `color-mix(in srgb, ${color} 72%, var(--ink))`,
    borderLeft: `3px solid ${color}`,
  };
}

export function CalendarPage() {
  const data = useAppStore((s) => s.data);
  const calendarDate = useAppStore((s) => s.calendarDate);
  const calendarMode = useAppStore((s) => s.calendarMode);
  const setCalendarDate = useAppStore((s) => s.setCalendarDate);
  const setCalendarMode = useAppStore((s) => s.setCalendarMode);
  const openEventModal = useAppStore((s) => s.openEventModal);
  const openTaskModal = useAppStore((s) => s.openTaskModal);
  const openTaskDetail = useAppStore((s) => s.openTaskDetail);
  const toggleTask = useAppStore((s) => s.toggleTask);

  const today = todayStr();
  const anchor = useMemo(() => parseDateStr(calendarDate), [calendarDate]);
  const weekStartsOn = data.settings.weekStart;
  const showLunar = data.settings.showLunar;

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of data.events) {
      const arr = map.get(ev.date) || [];
      arr.push(ev);
      map.set(ev.date, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => {
        if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
        return (a.startTime || '').localeCompare(b.startTime || '');
      });
    }
    return map;
  }, [data.events]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of data.tasks) {
      if (!t.dueDate) continue;
      const arr = map.get(t.dueDate) || [];
      arr.push(t);
      map.set(t.dueDate, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99') || a.order - b.order;
      });
    }
    return map;
  }, [data.tasks]);

  const weekDays = useMemo(() => getWeekDays(anchor, weekStartsOn), [anchor, weekStartsOn]);
  const monthGrid = useMemo(() => getMonthGrid(anchor.getFullYear(), anchor.getMonth(), weekStartsOn), [anchor, weekStartsOn]);
  const weekdayHeaders = getWeekdayHeaders(weekStartsOn);

  const shift = (dir: number) => {
    if (calendarMode === 'month') setCalendarDate(toDateStr(addMonths(anchor, dir)));
    else if (calendarMode === 'week') setCalendarDate(toDateStr(addDays(anchor, dir * 7)));
    else setCalendarDate(toDateStr(addDays(anchor, dir)));
  };

  const goToday = () => setCalendarDate(todayStr());

  const selectedEvents = getEventsForDate(data.events, calendarDate);
  const selectedTasks = getTasksForDate(data.tasks, calendarDate);
  const selectedLunar = getLunarInfo(anchor);

  const headerTitle = useMemo(() => {
    if (calendarMode === 'month') return `${anchor.getFullYear()}年 ${anchor.getMonth() + 1}月`;
    if (calendarMode === 'week') {
      const s = weekDays[0];
      const e = weekDays[6];
      const sameYear = s.getFullYear() === e.getFullYear();
      return sameYear
        ? `${s.getFullYear()}年 ${s.getMonth() + 1}月${s.getDate()}日 – ${e.getMonth() + 1}月${e.getDate()}日`
        : `${s.getFullYear()}年${s.getMonth() + 1}月${s.getDate()}日 – ${e.getFullYear()}年${e.getMonth() + 1}月${e.getDate()}日`;
    }
    return `${anchor.getMonth() + 1}月${anchor.getDate()}日 ${getWeekdayLong(anchor)}`;
  }, [calendarMode, anchor, weekDays]);

  const headerEyebrow = useMemo(() => {
    if (calendarMode === 'month') {
      const l = getLunarInfo(parseDateStr(`${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}-01`));
      return `${MONTH_NAMES_EN[anchor.getMonth()]} ${anchor.getFullYear()} · ${l.ganzhi}${l.zodiac}年`;
    }
    if (calendarMode === 'week') {
      return `${anchor.getFullYear()}年 · 第 ${getISOWeek(anchor)} 周`;
    }
    const l = getLunarInfo(anchor);
    return `${anchor.getFullYear()}年 · ${l.fullText || `${l.ganzhi}${l.zodiac}年`}`;
  }, [calendarMode, anchor]);

  const openNewEvent = (defaults: Partial<CalendarEvent> = {}) => {
    openEventModal(null, { date: calendarDate, ...defaults });
  };

  return (
    <div className="page calendar-page">
      <div className="cal-header">
        <div className="cal-title-block">
          <div className="eyebrow">{headerEyebrow}</div>
          <h1 className="serif">{headerTitle}</h1>
        </div>
        <div className="cal-controls">
          <div className="cal-nav-group">
            <button className="icon-btn cal-nav-btn" onClick={() => shift(-1)} title="上一页">
              <ChevronLeft size={18} />
            </button>
            <button className="btn btn-secondary btn-sm cal-today-btn" onClick={goToday}>
              今天
            </button>
            <button className="icon-btn cal-nav-btn" onClick={() => shift(1)} title="下一页">
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="segmented cal-view-seg">
            {(['month', 'week', 'day'] as const).map((m) => (
              <button key={m} className={calendarMode === m ? 'active' : ''} onClick={() => setCalendarMode(m)}>
                {m === 'month' ? '月' : m === 'week' ? '周' : '日'}
              </button>
            ))}
          </div>
          <button className="btn btn-primary" onClick={() => openNewEvent({})}>
            <CalendarPlus size={16} /> 新建日程
          </button>
        </div>
      </div>

      <CalendarTools />
      <div className="calendar-layout">
        <div className="calendar-main card">
          {calendarMode === 'month' && (
            <div className="month-view">
              <div className="cal-weekdays">
                {weekdayHeaders.map((h, i) => {
                  const realDay = weekStartsOn === 1 ? (i + 1) % 7 : i;
                  return (
                    <div key={h} className={`cal-weekday ${realDay === 0 || realDay === 6 ? 'weekend' : ''}`}>
                      周{h}
                    </div>
                  );
                })}
              </div>
              <div className="cal-grid">
                {monthGrid.map((d) => {
                  const ds = toDateStr(d);
                  const inMonth = isSameMonth(d, anchor);
                  const todayCell = isToday(d);
                  const selected = ds === calendarDate;
                  const weekend = isWeekendDate(d);
                  const lunar = showLunar ? getLunarInfo(d) : null;
                  const evs = eventsByDate.get(ds) || [];
                  const tks = tasksByDate.get(ds) || [];
                  const items: ({ kind: 'event'; ev: CalendarEvent } | { kind: 'task'; task: Task })[] = [
                    ...evs.map((ev) => ({ kind: 'event' as const, ev })),
                    ...tks.map((task) => ({ kind: 'task' as const, task })),
                  ];
                  const total = items.length;
                  const shown = total > 3 ? items.slice(0, 2) : items;
                  const more = total - shown.length;
                  return (
                    <div
                      key={ds}
                      {...destination(ds)} className={`cal-cell ${inMonth ? '' : 'other-month'} ${todayCell ? 'today' : ''} ${selected ? 'selected' : ''} ${weekend ? 'weekend' : ''}`}
                      onClick={() => setCalendarDate(ds)}
                      onDoubleClick={() => openEventModal(null, { date: ds })}
                    >
                      <div className="cal-cell-head">
                        <span className="cal-day-num num">{d.getDate()}</span>
                        {lunar && <span className={`cal-lunar ${lunar.isFestival ? 'festival' : ''}`}>{lunar.label}</span>}
                        {todayCell && <span className="cal-today-tag">今天</span>}
                      </div>
                      <div className="cal-cell-items">
                        {shown.map((item) =>
                          item.kind === 'event' ? (
                            <button
                              key={item.ev.id}
                              {...dragItem('event',item.ev.id)} className="cal-event-chip"
                              style={eventChipStyle(item.ev.color)}
                              onClick={(e) => {
                                e.stopPropagation();
                                openEventModal(item.ev.id);
                              }}
                              onDoubleClick={(e) => e.stopPropagation()}
                              title={`${formatTimeRange(item.ev.startTime, item.ev.endTime, item.ev.allDay)} ${item.ev.title}`}
                            >
                              {!item.ev.allDay && item.ev.startTime && <em>{item.ev.startTime}</em>}
                              <span>{item.ev.title}</span>
                            </button>
                          ) : (
                            <button
                              key={item.task.id}
                              {...dragItem('task',item.task.id)} className={`cal-task-chip ${item.task.completed ? 'done' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                openTaskDetail(item.task.id);
                              }}
                              onDoubleClick={(e) => e.stopPropagation()}
                              title={`待办：${item.task.title}`}
                            >
                              <i />
                              <span>{item.task.title}</span>
                            </button>
                          ),
                        )}
                        {more > 0 && <div className="cal-more">还有 {more} 项…</div>}
                      </div>
                      <button
                        className="cal-cell-add"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEventModal(null, { date: ds });
                        }}
                        title="在这一天添加日程"
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {calendarMode === 'week' && (
            <WeekView
              weekDays={weekDays}
              eventsByDate={eventsByDate}
              tasksByDate={tasksByDate}
              calendarDate={calendarDate}
              showLunar={showLunar}
              onSelectDate={setCalendarDate}
              onOpenEvent={(id) => openEventModal(id)}
              onOpenTask={(id) => openTaskDetail(id)}
              onNewEvent={(defaults) => openEventModal(null, defaults)}
            />
          )}

          {calendarMode === 'day' && (
            <DayView
              date={anchor}
              dateStr={calendarDate}
              events={eventsByDate.get(calendarDate) || []}
              tasks={tasksByDate.get(calendarDate) || []}
              showLunar={showLunar}
              onOpenEvent={(id) => openEventModal(id)}
              onOpenTask={(id) => openTaskDetail(id)}
              onNewEvent={(defaults) => openEventModal(null, defaults)}
            />
          )}
        </div>

        <aside className="calendar-side">
          <MiniCalendar
            anchor={anchor}
            selected={calendarDate}
            today={today}
            weekStartsOn={weekStartsOn}
            eventsByDate={eventsByDate}
            tasksByDate={tasksByDate}
            onSelect={setCalendarDate}
            onShiftMonth={(dir) => setCalendarDate(toDateStr(addMonths(startOfMonth(anchor), dir)))}
          />

          <div className="card card-pad side-agenda">
            <div className="side-agenda-head">
              <div>
                <div className="sa-date">
                  {anchor.getMonth() + 1}月{anchor.getDate()}日 · {WEEKDAY_SHORT[anchor.getDay()]}
                  {calendarDate === today && <span className="sa-today">今天</span>}
                </div>
                <div className="sa-lunar">{showLunar ? selectedLunar.fullText || selectedLunar.ganzhi : ''}</div>
              </div>
              <button className="icon-btn" onClick={() => openNewEvent({})} title="添加日程">
                <Plus size={18} />
              </button>
            </div>

            <div className="sa-section">
              <div className="sa-section-title">
                <span>
                  <CalendarDays size={13} /> 日程 <em>{selectedEvents.length}</em>
                </span>
                <button className="link-btn" onClick={() => openNewEvent({})}>
                  <Plus size={13} /> 添加
                </button>
              </div>
              {selectedEvents.length > 0 ? (
                <div className="sa-events">
                  {selectedEvents.map((ev) => (
                    <button key={ev.id} className="sa-event" onClick={() => openEventModal(ev.id)}>
                      <span className="sa-event-time">{ev.allDay ? '全天' : ev.startTime || '--:--'}</span>
                      <span className="sa-event-rail" style={{ background: ev.color }} />
                      <span className="sa-event-body">
                        <span className="sa-event-title">{ev.title}</span>
                        {ev.location && (
                          <span className="sa-event-loc">
                            <MapPin size={11} /> {ev.location}
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="sa-empty">这一天没有日程安排</div>
              )}
            </div>

            <div className="sa-section">
              <div className="sa-section-title">
                <span>
                  <ListTodo size={13} /> 待办 <em>{selectedTasks.length}</em>
                </span>
                <button className="link-btn" onClick={() => openTaskModal(null, { dueDate: calendarDate })}>
                  <Plus size={13} /> 添加
                </button>
              </div>
              {selectedTasks.length > 0 ? (
                <div className="sa-tasks">
                  {selectedTasks.map((t) => {
                    const list = data.lists.find((l) => l.id === t.listId);
                    return (
                      <div key={t.id} className={`sa-task ${t.completed ? 'done' : ''}`}>
                        <button
                          className={`t-check square ${t.completed ? 'checked' : ''}`}
                          style={{ ['--check-color' as string]: 'var(--success)' }}
                          onClick={() => toggleTask(t.id)}
                          aria-label="切换待办状态"
                        >
                          <Check size={11} strokeWidth={3} />
                        </button>
                        <button className="sa-task-body" onClick={() => openTaskDetail(t.id)}>
                          <span className="sa-task-title">{t.title}</span>
                          <span className="sa-task-meta">
                            {t.dueTime && <span>{t.dueTime}</span>}
                            {list && (
                              <span>
                                <i style={{ background: list.color }} /> {list.name}
                              </span>
                            )}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="sa-empty">这一天没有截止的待办</div>
              )}
            </div>
          </div>
        </aside>
      </div>

      <div className="cal-hint">
        <span>
          <Clock size={13} /> 小提示：双击月历中的日期，或双击周 / 日视图中的空白时间段，可以快速新建日程；待办会同步显示在日历里。
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------
   Mini calendar
   ------------------------------------------------------------ */
interface MiniCalendarProps {
  anchor: Date;
  selected: string;
  today: string;
  weekStartsOn: 0 | 1;
  eventsByDate: Map<string, CalendarEvent[]>;
  tasksByDate: Map<string, Task[]>;
  onSelect: (ds: string) => void;
  onShiftMonth: (dir: number) => void;
}

function MiniCalendar({ anchor, selected, today, weekStartsOn, eventsByDate, tasksByDate, onSelect, onShiftMonth }: MiniCalendarProps) {
  const grid = getMonthGrid(anchor.getFullYear(), anchor.getMonth(), weekStartsOn);
  const headers = getWeekdayHeaders(weekStartsOn);
  return (
    <div className="card card-pad mini-cal">
      <div className="mini-cal-head">
        <div className="mini-cal-title serif">
          {anchor.getFullYear()}年 {anchor.getMonth() + 1}月
        </div>
        <div className="mini-cal-nav">
          <button className="icon-btn sm" onClick={() => onShiftMonth(-1)} title="上个月">
            <ChevronLeft size={15} />
          </button>
          <button className="icon-btn sm" onClick={() => onShiftMonth(1)} title="下个月">
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
      <div className="mini-cal-grid">
        {headers.map((h) => (
          <div key={h} className="mini-cal-weekday">
            {h}
          </div>
        ))}
        {grid.map((d) => {
          const ds = toDateStr(d);
          const inMonth = isSameMonth(d, anchor);
          const evs = eventsByDate.get(ds) || [];
          const tks = tasksByDate.get(ds) || [];
          return (
            <button
              key={ds}
              className={`mini-cal-cell ${inMonth ? '' : 'other'} ${ds === today ? 'today' : ''} ${ds === selected ? 'selected' : ''}`}
              onClick={() => onSelect(ds)}
              title={`${d.getMonth() + 1}月${d.getDate()}日 · ${evs.length} 个日程 ${tks.length} 项待办`}
            >
              <span className="num">{d.getDate()}</span>
              <span className="mini-dots">
                {evs.slice(0, 2).map((e) => (
                  <i key={e.id} style={{ background: e.color }} />
                ))}
                {evs.length === 0 && tks.length > 0 && <i style={{ background: 'var(--ink-4)' }} />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------
   Week view
   ------------------------------------------------------------ */
interface WeekViewProps {
  weekDays: Date[];
  eventsByDate: Map<string, CalendarEvent[]>;
  tasksByDate: Map<string, Task[]>;
  calendarDate: string;
  showLunar: boolean;
  onSelectDate: (ds: string) => void;
  onOpenEvent: (id: string) => void;
  onOpenTask: (id: string) => void;
  onNewEvent: (defaults: Partial<CalendarEvent>) => void;
}

function WeekView({ weekDays, eventsByDate, tasksByDate, calendarDate, showLunar, onSelectDate, onOpenEvent, onOpenTask, onNewEvent }: WeekViewProps) {
  const today = todayStr();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const handleColumnDoubleClick = (ds: string, e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const raw = DAY_START_MIN + Math.round((y / HOUR_H) * 2) * 30;
    const start = Math.max(DAY_START_MIN, Math.min(DAY_END_MIN - 60, raw));
    onNewEvent({ date: ds, startTime: minutesToTime(start), endTime: minutesToTime(start + 60) });
  };

  return (
    <div className="week-view">
      <div className="week-head">
        <div className="week-gutter-head">GMT+8</div>
        {weekDays.map((d) => {
          const ds = toDateStr(d);
          const lunar = showLunar ? getLunarInfo(d) : null;
          return (
            <button
              key={ds}
              className={`week-day-head ${ds === calendarDate ? 'selected' : ''} ${ds === today ? 'today' : ''}`}
              onClick={() => onSelectDate(ds)}
            >
              <span className="wdh-name">{WEEKDAY_SHORT[d.getDay()]}</span>
              <span className="wdh-num num">{d.getDate()}</span>
              <span className={`wdh-lunar ${lunar?.isFestival ? 'festival' : ''}`}>{lunar?.label || ''}</span>
            </button>
          );
        })}
      </div>

      <div className="week-allday-row">
        <div className="week-gutter-label">全天</div>
        {weekDays.map((d) => {
          const ds = toDateStr(d);
          const allDayEvents = (eventsByDate.get(ds) || []).filter((e) => e.allDay);
          const tks = tasksByDate.get(ds) || [];
          const shownEvents = allDayEvents.slice(0, 2);
          const shownTasks = tks.slice(0, 2);
          const more = allDayEvents.length + tks.length - shownEvents.length - shownTasks.length;
          return (
            <div
              key={ds}
              className="week-allday-cell"
              onDoubleClick={(e) => {
                e.stopPropagation();
                onNewEvent({ date: ds, allDay: true });
              }}
              title="双击添加全天日程"
            >
              {shownEvents.map((ev) => (
                <button
                  key={ev.id}
                  className="week-allday-chip"
                  style={eventChipStyle(ev.color)}
                  onClick={() => onOpenEvent(ev.id)}
                  onDoubleClick={(e) => e.stopPropagation()}
                  title={ev.title}
                >
                  {ev.title}
                </button>
              ))}
              {shownTasks.map((t) => (
                <button
                  key={t.id}
                  className={`week-task-chip ${t.completed ? 'done' : ''}`}
                  onClick={() => onOpenTask(t.id)}
                  onDoubleClick={(e) => e.stopPropagation()}
                  title={`待办：${t.title}`}
                >
                  <i /> {t.title}
                </button>
              ))}
              {more > 0 && <span className="week-more">+{more}</span>}
            </div>
          );
        })}
      </div>

      <div className="week-scroll">
        <div className="week-time-grid" style={{ height: HOURS.length * HOUR_H }}>
          <div className="week-gutter">
            {HOURS.map((h, i) => (
              <span key={h} className="hour-label num" style={{ top: i * HOUR_H }}>
                {String(h).padStart(2, '0')}:00
              </span>
            ))}
          </div>
          <div className="week-cols">
            {weekDays.map((d) => {
              const ds = toDateStr(d);
              const positioned = layoutDayEvents(eventsByDate.get(ds) || []);
              const isTodayCol = ds === today;
              return (
                <div
                  key={ds}
                  {...destination(ds,true)} className={`week-col ${isTodayCol ? 'today' : ''}`}
                  onDoubleClick={(e) => {
                    if ((e.target as HTMLElement).closest('.week-event')) return;
                    handleColumnDoubleClick(ds, e);
                  }}
                >
                  {positioned.map(({ ev, start, end, col, cols }) => {
                    const top = ((start - DAY_START_MIN) / 60) * HOUR_H + 2;
                    const height = Math.max(24, ((end - start) / 60) * HOUR_H - 4);
                    return (
                      <button
                        key={ev.id}
                        {...dragItem('event',ev.id)} className="week-event"
                        style={{
                          top,
                          height,
                          left: `calc(${(col / cols) * 100}% + 3px)`,
                          width: `calc(${100 / cols}% - 6px)`,
                          ...eventChipStyle(ev.color),
                        }}
                        onClick={() => onOpenEvent(ev.id)}
                        onDoubleClick={(e) => e.stopPropagation()}
                        title={`${ev.startTime} – ${ev.endTime} ${ev.title}${ev.location ? ` · ${ev.location}` : ''}`}
                      >
                        <span className="we-title">{ev.title}</span>
                        {height >= 38 && (
                          <span className="we-time">
                            {ev.startTime}
                            {ev.endTime ? ` – ${ev.endTime}` : ''}
                          </span>
                        )}
                        {height >= 64 && ev.location && <span className="we-loc">{ev.location}</span>}
                      </button>
                    );
                  })}
                  {isTodayCol && nowMin >= DAY_START_MIN && nowMin <= DAY_END_MIN && (
                    <div className="now-line" style={{ top: ((nowMin - DAY_START_MIN) / 60) * HOUR_H }}>
                      <i />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------
   Day view
   ------------------------------------------------------------ */
interface DayViewProps {
  date: Date;
  dateStr: string;
  events: CalendarEvent[];
  tasks: Task[];
  showLunar: boolean;
  onOpenEvent: (id: string) => void;
  onOpenTask: (id: string) => void;
  onNewEvent: (defaults: Partial<CalendarEvent>) => void;
}

function DayView({ date, dateStr, events, tasks, showLunar, onOpenEvent, onOpenTask, onNewEvent }: DayViewProps) {
  const today = todayStr();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const lunar = showLunar ? getLunarInfo(date) : null;
  const allDayEvents = events.filter((e) => e.allDay);
  const positioned = layoutDayEvents(events);
  const isTodayCol = dateStr === today;

  const handleDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.week-event')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const raw = DAY_START_MIN + Math.round((y / HOUR_H) * 2) * 30;
    const start = Math.max(DAY_START_MIN, Math.min(DAY_END_MIN - 60, raw));
    onNewEvent({ date: dateStr, startTime: minutesToTime(start), endTime: minutesToTime(start + 60) });
  };

  return (
    <div className="day-view">
      <div className="day-view-head">
        <div className="day-date-block">
          <div className="day-big-num num">{date.getDate()}</div>
          <div>
            <div className="day-weekday">
              {WEEKDAY_SHORT[date.getDay()]} · {date.getMonth() + 1}月
            </div>
            <div className="day-lunar">{lunar?.fullText || lunar?.ganzhi || ''}</div>
          </div>
        </div>
        <div className="day-head-chips">
          <span className="chip">
            <CalendarDays size={12} /> {events.length} 个日程
          </span>
          <span className="chip">
            <ListTodo size={12} /> {tasks.length} 项待办
          </span>
          {isTodayCol && (
            <span className="chip accent">
              <Clock size={12} /> 今天
            </span>
          )}
        </div>
      </div>

      <div className="day-allday-row">
        <div className="week-gutter-label">全天</div>
        <div className="day-allday-cell" onDoubleClick={() => onNewEvent({ date: dateStr, allDay: true })} title="双击添加全天日程">
          {allDayEvents.length === 0 && tasks.length === 0 && <span className="day-allday-placeholder">没有全天日程或待办</span>}
          {allDayEvents.map((ev) => (
            <button key={ev.id} className="week-allday-chip" style={eventChipStyle(ev.color)} onClick={() => onOpenEvent(ev.id)} onDoubleClick={(e) => e.stopPropagation()}>
              {ev.title}
            </button>
          ))}
          {tasks.slice(0, 6).map((t) => (
            <button key={t.id} className={`week-task-chip ${t.completed ? 'done' : ''}`} onClick={() => onOpenTask(t.id)} onDoubleClick={(e) => e.stopPropagation()}>
              <i /> {t.title}
            </button>
          ))}
        </div>
      </div>

      <div className="day-scroll">
        <div className="day-time-grid" style={{ height: HOURS.length * HOUR_H }}>
          <div className="week-gutter">
            {HOURS.map((h, i) => (
              <span key={h} className="hour-label num" style={{ top: i * HOUR_H }}>
                {String(h).padStart(2, '0')}:00
              </span>
            ))}
          </div>
          <div {...destination(dateStr,true)} className={`day-col ${isTodayCol ? 'today' : ''}`} onDoubleClick={handleDoubleClick}>
            {positioned.map(({ ev, start, end, col, cols }) => {
              const top = ((start - DAY_START_MIN) / 60) * HOUR_H + 2;
              const height = Math.max(28, ((end - start) / 60) * HOUR_H - 4);
              return (
                <button
                  key={ev.id}
                  {...dragItem('event',ev.id)} className="week-event day-event"
                  style={{
                    top,
                    height,
                    left: `calc(${(col / cols) * 100}% + 8px)`,
                    width: `calc(${100 / cols}% - 16px)`,
                    ...eventChipStyle(ev.color),
                  }}
                  onClick={() => onOpenEvent(ev.id)}
                  onDoubleClick={(e) => e.stopPropagation()}
                >
                  <span className="we-title">{ev.title}</span>
                  <span className="we-time">
                    {ev.startTime}
                    {ev.endTime ? ` – ${ev.endTime}` : ''}
                    {ev.location ? ` · ${ev.location}` : ''}
                  </span>
                  {height >= 76 && ev.notes && <span className="we-note">{ev.notes}</span>}
                </button>
              );
            })}
            {isTodayCol && nowMin >= DAY_START_MIN && nowMin <= DAY_END_MIN && (
              <div className="now-line" style={{ top: ((nowMin - DAY_START_MIN) / 60) * HOUR_H }}>
                <i />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
