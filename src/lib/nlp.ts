import type { Priority, RecurrenceType, TaskList } from '../types';
import { addDaysStr, parseDateStr, toDateStr, todayStr } from './date';

export interface QuickParseResult {
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: Priority;
  listId: string | null;
  listName: string | null;
  tags: string[];
  recurrence: RecurrenceType;
  allDayHint: boolean;
  hasExplicitDate: boolean;
  hasExplicitTime: boolean;
  raw: string;
  reminder: number | null;
}

const CN_NUM: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

function normalizePeriod(raw: string): 'am' | 'pm' | 'noon' | null {
  if (/下午|傍晚|晚上|夜里|今晚|明晚|晚间/.test(raw)) return 'pm';
  if (/中午/.test(raw)) return 'noon';
  if (/上午|早上|早晨|今早|明早|凌晨|清晨/.test(raw)) return 'am';
  return null;
}

function applyPeriod(hour: number, period: 'am' | 'pm' | 'noon' | null): number {
  if (period === 'pm') {
    if (hour < 12) return hour + 12;
    return hour;
  }
  if (period === 'noon') {
    if (hour >= 1 && hour <= 5) return hour + 12;
    return hour;
  }
  if (period === 'am') {
    if (hour === 12) return 0;
    return hour;
  }
  return hour;
}

function weekdayFromChar(ch: string): number {
  if (/^[1-7]$/.test(ch)) return Number(ch) % 7;
  if (ch === '日' || ch === '天') return 0;
  if (CN_NUM[ch] !== undefined) {
    const n = CN_NUM[ch];
    return n === 7 ? 0 : n;
  }
  return -1;
}

function nearestWeekday(today: string, target: number, forceNextWeek: boolean): string {
  const base = parseDateStr(today);
  const cur = base.getDay();
  let delta = (target - cur + 7) % 7;
  if (forceNextWeek) {
    // "下周三" means Wednesday of next week (week starts Monday)
    const toNextMonday = ((8 - cur) % 7) || 7;
    delta = toNextMonday + ((target + 6) % 7);
  } else if (delta === 0) {
    delta = 0;
  }
  return addDaysStr(today, delta);
}

export function parseQuickAdd(input: string, lists: TaskList[], baseDate: string = todayStr()): QuickParseResult {
  let text = ` ${input.trim()} `;
  const raw = input.trim();

  let dueDate: string | null = null;
  let hasExplicitDate = false;
  let period: 'am' | 'pm' | 'noon' | null = null;
  let presetRecurrence: RecurrenceType = 'none';
  let allDayHint = false;

  const periodFromMatch = (token: string) => {
    const p = normalizePeriod(token);
    if (p) period = p;
  };

  let reminder: number | null = null;
  text = text.replace(/([一二]?十[一二三四五六七八九]?|[一二三四五六七八九])(?=点|天后)/g, (_, n: string) => {
    if (!n.includes('十')) return String(CN_NUM[n]);
    const [a,b] = n.split('十');
    return String((CN_NUM[a] || 1) * 10 + (CN_NUM[b] || 0));
  })
    .replace(/(每天|每工作日|每周[一二三四五六日天])(?=\S)/g, '$1 ');
  text = text.replace(/(?:^|\s)(\d{1,3})天后(?:提醒我)?/, (_, n) => {
    dueDate = addDaysStr(baseDate, Number(n));
    hasExplicitDate = true;
    return ' ';
  });
  text = text.replace(/(?:^|\s)每个?月(\d{1,2})[号日]/, (match, value) => {
    const day = Number(value);
    if (day < 1 || day > 31) return match;
    const start = parseDateStr(baseDate);
    for (let offset = 0; offset < 12; offset++) {
      const candidate = new Date(start.getFullYear(), start.getMonth()+offset, day);
      if (candidate.getDate() === day && candidate >= start) {
        dueDate = toDateStr(candidate);
        hasExplicitDate = true;
        presetRecurrence = 'monthly';
        return ' ';
      }
    }
    return match;
  });
  // 0. All-day hint
  if (/(?:^|\s)全天(?=\s|$)/.test(text)) {
    allDayHint = true;
    text = text.replace(/(?:^|\s)全天(?=\s|$)/, ' ');
  }

  // 0.1 Weekly recurring with weekday: 每周一 / 每星期三
  const everyWeekdayRe = /(?:^|\s)每(?:周|星期|礼拜)([一二三四五六日天1-7])(?=\s|$)/;
  const wm = text.match(everyWeekdayRe);
  if (wm) {
    const target = weekdayFromChar(wm[1]);
    if (target >= 0) {
      dueDate = nearestWeekday(baseDate, target, false);
      hasExplicitDate = true;
      presetRecurrence = 'weekly';
      text = text.replace(wm[0], ' ');
    }
  }

  // 1. Explicit ISO date: 2026-12-25 / 2026/12/25
  const isoDateRe = /(?:^|\s)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?=\s|$)/;
  let m = text.match(isoDateRe);
  if (m) {
    const candidate = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    dueDate = candidate;
    hasExplicitDate = true;
    text = text.replace(m[0], ' ');
  }

  // 2. Chinese month-day: 12月25日 / 12月25号
  if (!dueDate) {
    const mdRe = /(?:^|\s)(\d{1,2})月(\d{1,2})[日号]?/;
    m = text.match(mdRe);
    if (m) {
      const month = Number(m[1]);
      const day = Number(m[2]);
      const baseYear = parseDateStr(baseDate).getFullYear();
      let candidate = `${baseYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (candidate < baseDate) {
        candidate = `${baseYear + 1}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
      dueDate = candidate;
      hasExplicitDate = true;
      text = text.replace(m[0], ' ');
    }
  }

  // 3. Next week + weekday: 下周三 / 下星期一 / 下礼拜天
  if (!dueDate) {
    const nextWeekRe = /(?:^|\s)(下周|下星期|下礼拜)([一二三四五六日天1-7])?/;
    m = text.match(nextWeekRe);
    if (m) {
      periodFromMatch(m[1]);
      const target = m[2] ? weekdayFromChar(m[2]) : 1;
      dueDate = nearestWeekday(baseDate, target >= 0 ? target : 1, true);
      hasExplicitDate = true;
      text = text.replace(m[0], ' ');
    }
  }

  // 4. This week / plain weekday: 周三 / 星期三 / 本周五
  if (!dueDate) {
    const weekRe = /(?:^|\s)(本周|这周|周|星期|礼拜)([一二三四五六日天1-7])/;
    m = text.match(weekRe);
    if (m) {
      const target = weekdayFromChar(m[2]);
      if (target >= 0) {
        dueDate = nearestWeekday(baseDate, target, false);
        hasExplicitDate = true;
        text = text.replace(m[0], ' ');
      }
    }
  }

  // 5. Relative words
  if (!dueDate) {
    const relRe = /(?:^|\s)(大后天|后天|明天|明日|明晚|明早|今天|今日|今晚|今夜|今早)(?=\s|$|\d|[^\w])/;
    m = text.match(relRe);
    if (m) {
      const token = m[1];
      periodFromMatch(token);
      const offset = token.includes('大后天') ? 3 : token.includes('后天') ? 2 : token.includes('明') ? 1 : 0;
      dueDate = addDaysStr(baseDate, offset);
      hasExplicitDate = true;
      text = text.replace(m[0], ' ');
    }
  }

  // If no explicit date, also detect period words like 今晚 / 明晚 still in text
  if (!dueDate) {
    const looseRel = text.match(/(今晚|明晚|今早|明早|今天|明天)/);
    if (looseRel) {
      periodFromMatch(looseRel[1]);
      const offset = looseRel[1].includes('明') ? 1 : 0;
      dueDate = addDaysStr(baseDate, offset);
      hasExplicitDate = true;
      text = text.replace(looseRel[1], ' ');
    }
  }

  // 6. Time: 下午3点半 / 15:30 / 9点15分 / 8点
  let dueTime: string | null = null;
  const timeRe = /(上午|早上|早晨|凌晨|清晨|中午|下午|傍晚|晚上|夜里)?\s*(\d{1,2})(?:[:：](\d{1,2})|点(半|\d{1,2})?分?)/;
  m = text.match(timeRe);
  if (m) {
    const p = normalizePeriod(m[1] || '') || period;
    let hour = Number(m[2]);
    let minute = 0;
    if (m[3] !== undefined) minute = Number(m[3]);
    else if (m[4] === '半') minute = 30;
    else if (m[4] !== undefined) minute = Number(m[4]);
    if (hour <= 24 && minute < 60) {
      hour = applyPeriod(hour, p);
      if (hour >= 24) hour = 23;
      dueTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      text = text.replace(m[0], ' ');
    }
  } else {
    const colonRe = /(?:^|\s)(\d{1,2})[:：](\d{2})(?=\s|$)/;
    m = text.match(colonRe);
    if (m) {
      const hour = applyPeriod(Number(m[1]), period);
      const minute = Number(m[2]);
      if (hour < 24 && minute < 60) {
        dueTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
        text = text.replace(m[0], ' ');
      }
    }
  }

  if (dueTime) text = text.replace(/提前\s*(\d{1,3})\s*(分钟|小时|天)提醒(?:我)?/, (_, n, unit) => {
    reminder = Number(n) * (unit === '天' ? 1440 : unit === '小时' ? 60 : 1);
    return ' ';
  });

  // 7. Priority tokens
  let priority: Priority = 'none';
  const priorityRules: { re: RegExp; value: Priority }[] = [
    { re: /(?:^|\s)(?:!!!|!紧急|!urgent)(?=\s|$)/i, value: 'urgent' },
    { re: /(?:^|\s)(?:!!|!高|!high)(?=\s|$)/i, value: 'high' },
    { re: /(?:^|\s)(?:!中|!medium)(?=\s|$)/i, value: 'medium' },
    { re: /(?:^|\s)(?:!低|!low|!)(?=\s|$)/i, value: 'low' },
  ];
  for (const rule of priorityRules) {
    const hit = text.match(rule.re);
    if (hit) {
      priority = rule.value;
      text = text.replace(hit[0], ' ');
      break;
    }
  }

  // 8. Recurrence words
  let recurrence: RecurrenceType = presetRecurrence;
  const recRules: { re: RegExp; value: RecurrenceType }[] = [
    { re: /(?:^|\s)(?:每个工作日|每工作日|工作日重复)(?=\s|$)/, value: 'weekdays' },
    { re: /(?:^|\s)(?:每天|每日)(?=\s|$)/, value: 'daily' },
    { re: /(?:^|\s)(?:每周|每星期|每礼拜)(?=\s|$)/, value: 'weekly' },
    { re: /(?:^|\s)(?:每月|每个月)(?=\s|$)/, value: 'monthly' },
    { re: /(?:^|\s)(?:每年|每一年)(?=\s|$)/, value: 'yearly' },
  ];
  for (const rule of recRules) {
    const hit = text.match(rule.re);
    if (hit) {
      recurrence = rule.value;
      text = text.replace(hit[0], ' ');
      break;
    }
  }

  // 9. Lists (#name) and tags (@name)
  let listId: string | null = null;
  let listName: string | null = null;
  const tags: string[] = [];

  text = text.replace(/#([^\s#]+)/g, (_all, name: string) => {
    const cleaned = name.replace(/[，。,.;；]$/, '');
    const list = lists.find((l) => l.name === cleaned);
    if (list && !listId) {
      listId = list.id;
      listName = list.name;
    } else if (cleaned) {
      tags.push(cleaned);
    }
    return ' ';
  });

  text = text.replace(/@([^\s@]+)/g, (_all, name: string) => {
    const cleaned = name.replace(/[，。,.;；]$/, '');
    if (cleaned) tags.push(cleaned);
    return ' ';
  });

  // 10. Cleanup title
  let title = text
    .replace(/\s+/g, ' ')
    .replace(/^[\s,，。.、:：\-—]+|[\s,，。.、:：\-—]+$/g, '')
    .trim();

  if (!title) title = raw || '新待办';

  // Time without date implies today
  if (dueTime && !dueDate) {
    dueDate = baseDate;
  }
  if (dueDate && !parseDateStr(dueDate)) {
    dueDate = null;
  }

  return {
    title,
    dueDate,
    dueTime,
    priority,
    listId,
    listName,
    tags: Array.from(new Set(tags)),
    recurrence,
    allDayHint,
    hasExplicitDate,
    hasExplicitTime: !!dueTime,
    reminder,
    raw,
  };
}

export function toDateInputValue(date: Date): string {
  return toDateStr(date);
}
