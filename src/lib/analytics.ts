import type { AppData, CalendarEvent, FocusSession, Goal, Task, TaskFilters } from '../types';
import { getGoalProgress } from './seed';
import { addDaysStr, parseDateStr, toDateStr, todayStr } from './date';

export function sortTasksForDisplay(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return a.order - b.order;
  });
}

export function filterTasks(tasks: Task[], filters: TaskFilters, today: string = todayStr()): Task[] {
  const q = filters.search.trim().toLowerCase();
  return tasks.filter((t) => {
    if (filters.listId && t.listId !== filters.listId) return false;
    if (filters.tag && !t.tags.includes(filters.tag)) return false;
    if (filters.priority !== 'all' && t.priority !== filters.priority) return false;
    if (filters.goalId && t.goalId !== filters.goalId) return false;
    if (q) {
      const hay = `${t.title} ${t.notes}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    switch (filters.status) {
      case 'today': {
        const completedToday = !!t.completedAt && toDateStr(new Date(t.completedAt)) === today;
        const overdue = !t.completed && !!t.dueDate && t.dueDate < today;
        if (t.dueDate !== today && !completedToday && !overdue) return false;
        break;
      }
      case 'upcoming':
        if (t.completed || !t.dueDate || t.dueDate <= today) return false;
        break;
      case 'completed':
        if (!t.completed) return false;
        break;
      default:
        break;
    }
    return true;
  });
}

export function getTasksForDate(tasks: Task[], dateStr: string): Task[] {
  return tasks.filter((t) => t.dueDate === dateStr);
}

export function getEventsForDate(events: CalendarEvent[], dateStr: string): CalendarEvent[] {
  return events
    .filter((e) => e.date === dateStr)
    .sort((a, b) => {
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      return (a.startTime || '').localeCompare(b.startTime || '');
    });
}

export function getCompletedOn(tasks: Task[], dateStr: string): Task[] {
  return tasks.filter((t) => t.completed && t.completedAt && toDateStr(new Date(t.completedAt)) === dateStr);
}

export function getFocusSessionsOn(sessions: FocusSession[], dateStr: string): FocusSession[] {
  return sessions.filter((s) => s.mode === 'focus' && toDateStr(new Date(s.startedAt)) === dateStr);
}

export function getFocusMinutesOn(sessions: FocusSession[], dateStr: string): number {
  return getFocusSessionsOn(sessions, dateStr).reduce((sum, s) => sum + s.minutes, 0);
}

export interface TodaySummary {
  total: number;
  done: number;
  pending: number;
  overdue: number;
  progress: number;
  focusMinutes: number;
  eventsCount: number;
}

export function getTodaySummary(data: AppData, today: string = todayStr()): TodaySummary {
  const dueToday = data.tasks.filter((t) => t.dueDate === today);
  const completedTodayIds = new Set(getCompletedOn(data.tasks, today).map((t) => t.id));
  const relevant = data.tasks.filter((t) => t.dueDate === today || completedTodayIds.has(t.id));
  const done = relevant.filter((t) => t.completed).length;
  const pending = dueToday.filter((t) => !t.completed).length;
  const overdue = data.tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < today).length;
  return {
    total: relevant.length,
    done,
    pending,
    overdue,
    progress: relevant.length ? Math.round((done / relevant.length) * 100) : 0,
    focusMinutes: getFocusMinutesOn(data.focusSessions, today),
    eventsCount: data.events.filter((e) => e.date === today).length,
  };
}

export function getActiveStreak(data: AppData, today: string = todayStr()): number {
  const active = new Set<string>();
  for (const t of data.tasks) {
    if (t.completed && t.completedAt) active.add(toDateStr(new Date(t.completedAt)));
  }
  for (const s of data.focusSessions) {
    if (s.mode === 'focus') active.add(toDateStr(new Date(s.startedAt)));
  }
  let cursor = active.has(today) ? today : addDaysStr(today, -1);
  let streak = 0;
  while (active.has(cursor) && streak < 3650) {
    streak += 1;
    cursor = addDaysStr(cursor, -1);
  }
  return streak;
}

export interface GoalSummary {
  activeLong: number;
  activeShort: number;
  completed: number;
  avgProgress: number;
}

export function getGoalSummary(goals: Goal[]): GoalSummary {
  const active = goals.filter((g) => g.status === 'active');
  const long = active.filter((g) => g.type === 'long');
  const short = active.filter((g) => g.type === 'short');
  const avg =
    active.length > 0 ? Math.round(active.reduce((sum, g) => sum + getGoalProgress(g), 0) / active.length) : 0;
  return {
    activeLong: long.length,
    activeShort: short.length,
    completed: goals.filter((g) => g.status === 'completed').length,
    avgProgress: avg,
  };
}

export interface DaySeriesPoint {
  date: string;
  label: string;
  weekday: string;
  completed: number;
  focusMinutes: number;
  events: number;
  isToday: boolean;
}

export function getDaySeries(data: AppData, dates: Date[], today: string = todayStr()): DaySeriesPoint[] {
  const weekdayNames = ['日', '一', '二', '三', '四', '五', '六'];
  return dates.map((d) => {
    const date = toDateStr(d);
    return {
      date,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      weekday: weekdayNames[d.getDay()],
      completed: getCompletedOn(data.tasks, date).length,
      focusMinutes: getFocusMinutesOn(data.focusSessions, date),
      events: data.events.filter((e) => e.date === date).length,
      isToday: date === today,
    };
  });
}

export function getGoalLinkedTasks(tasks: Task[], goalId: string): Task[] {
  return tasks.filter((t) => t.goalId === goalId);
}

export function isTaskOverdue(task: Task, today: string = todayStr()): boolean {
  if (task.completed || !task.dueDate) return false;
  if (task.dueDate < today) return true;
  return false;
}

export function taskDueDateTime(task: Task): Date | null {
  if (!task.dueDate) return null;
  const d = parseDateStr(task.dueDate);
  if (task.dueTime) {
    const [h, m] = task.dueTime.split(':').map(Number);
    d.setHours(h || 0, m || 0, 0, 0);
  } else {
    d.setHours(23, 59, 0, 0);
  }
  return d;
}

export function compareTasksByUrgency(a: Task, b: Task): number {
  const da = taskDueDateTime(a);
  const db = taskDueDateTime(b);
  if (da && db && da.getTime() !== db.getTime()) return da.getTime() - db.getTime();
  if (da && !db) return -1;
  if (!da && db) return 1;
  return a.order - b.order;
}

export function getNextSevenDays(today: string = todayStr()): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysStr(today, i));
}
