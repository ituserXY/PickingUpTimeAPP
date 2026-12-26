import { alreadyScheduled } from '../lib/native';
import { useEffect, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';
import { combineDateTime, formatTimeRange, relativeDayLabel, todayStr } from '../lib/date';
import { getDesktop } from '../lib/storage';

const NOTIFIED_KEY = 'shiguang-notified-v1';
const CHECK_INTERVAL = 15000;
const WINDOW_MS = 20 * 60 * 1000;

function loadNotified(): string[] {
  try {
    const raw = localStorage.getItem(NOTIFIED_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveNotified(keys: string[]) {
  try {
    localStorage.setItem(NOTIFIED_KEY, JSON.stringify(keys.slice(-400)));
  } catch {
    // ignore quota errors
  }
}

export function useReminders(hydrated: boolean) {
  const notifiedRef = useRef<Set<string>>(new Set(loadNotified()));

  useEffect(() => {
    if (!hydrated) return;

    const check = () => {
      const state = useAppStore.getState();
      const { data } = state;
      if (!state.hydrated) return;
      const now = Date.now();
      const today = todayStr();
      const desktop = getDesktop();
      let changed = false;

      const notifyOnce = (key: string, title: string, body: string, toastTitle: string, toastMsg: string, actionLabel: string, action: () => void, id: string) => {
        const ownedKey = (state.user?.id || 'guest') + ':' + key;
        if (notifiedRef.current.has(ownedKey)) return;
        notifiedRef.current.add(ownedKey);
        changed = true;
        state.addToast({
          type: 'reminder',
          title: toastTitle,
          message: toastMsg,
          actionLabel,
          action,
        });
        if (data.settings.notifications && !alreadyScheduled(key)) {
          void desktop.notify({ title, body, id });
        }
      };

      // Task reminders
      for (const task of data.tasks) {
        if (task.completed || !task.dueDate || !task.dueTime || task.reminder === null) continue;
        const due = combineDateTime(task.dueDate, task.dueTime);
        const trigger = due.getTime() - task.reminder * 60000;
        if (now < trigger || now > trigger + WINDOW_MS) continue;
        const key = `task:${task.id}:${task.dueDate}:${task.dueTime}:${task.reminder}`;
        const when = `${relativeDayLabel(task.dueDate, today)} ${task.dueTime}`;
        const lead = task.reminder === 0 ? '现在截止' : task.reminder >= 1440 ? '提前 1 天提醒' : `提前 ${task.reminder} 分钟提醒`;
        notifyOnce(
          key,
          '拾光 · 待办提醒',
          `${task.title}（${when} 截止）`,
          `待办提醒 · ${task.title}`,
          `${when} 截止 · ${lead}`,
          '查看待办',
          () => state.openTaskDetail(task.id),
          task.id,
        );
      }

      // Event reminders
      for (const ev of data.events) {
        if (ev.reminder === null) continue;
        let trigger: number;
        let windowMs = WINDOW_MS;
        if (ev.allDay) {
          const base = combineDateTime(ev.date, '09:00');
          trigger = base.getTime() - ev.reminder * 60000;
          windowMs = 4 * 60 * 60 * 1000;
        } else {
          if (!ev.startTime) continue;
          const start = combineDateTime(ev.date, ev.startTime);
          trigger = start.getTime() - ev.reminder * 60000;
        }
        if (now < trigger || now > trigger + windowMs) continue;
        const key = `event:${ev.id}:${ev.date}:${ev.startTime || 'allday'}:${ev.reminder}`;
        const when = `${relativeDayLabel(ev.date, today)} ${formatTimeRange(ev.startTime, ev.endTime, ev.allDay)}`;
        const lead = ev.reminder === 0 ? '即将开始' : ev.reminder >= 1440 ? '提前 1 天提醒' : `提前 ${ev.reminder} 分钟提醒`;
        notifyOnce(
          key,
          '拾光 · 日程提醒',
          `${ev.title}（${when}${ev.location ? ` · ${ev.location}` : ''}）`,
          `日程提醒 · ${ev.title}`,
          `${when}${ev.location ? ` · ${ev.location}` : ''} · ${lead}`,
          '查看日程',
          () => state.openEventModal(ev.id),
          ev.id,
        );
      }

      if (changed) {
        saveNotified(Array.from(notifiedRef.current));
      }
    };

    const resume = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    const initial = window.setTimeout(check, 1800);
    const timer = window.setInterval(check, CHECK_INTERVAL);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [hydrated]);
}
