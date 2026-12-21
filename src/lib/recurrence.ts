import type { Recurrence } from '../types';
import { addDaysStr, addMonthsStr, addYearsStr, parseDateStr, todayStr, toDateStr } from './date';

export function nextOccurrenceDate(baseDate: string | null, recurrence: Recurrence): string {
  const start = baseDate || todayStr();
  switch (recurrence.type) {
    case 'daily':
      return addDaysStr(start, 1);
    case 'weekdays': {
      let next = addDaysStr(start, 1);
      while ([0, 6].includes(parseDateStr(next).getDay())) {
        next = addDaysStr(next, 1);
      }
      return next;
    }
    case 'weekly':
      return addDaysStr(start, 7);
    case 'monthly':
      return addMonthsStr(start, 1);
    case 'yearly':
      return addYearsStr(start, 1);
    default:
      return baseDate || toDateStr(new Date());
  }
}

export function describeRecurrence(recurrence: Recurrence): string {
  switch (recurrence.type) {
    case 'daily':
      return '每天重复';
    case 'weekdays':
      return '每个工作日重复';
    case 'weekly':
      return '每周重复';
    case 'monthly':
      return '每月重复';
    case 'yearly':
      return '每年重复';
    default:
      return '';
  }
}
