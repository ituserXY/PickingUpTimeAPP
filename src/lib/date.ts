import {
  addDays,
  addMonths,
  addYears,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  getDay,
  getDaysInMonth,
  isSameMonth,
  isSameDay,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { Solar } from 'lunar-javascript';

export const WEEKDAY_SHORT = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
export const WEEKDAY_LONG = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
export const MONTH_NAMES = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
export const MONTH_NAMES_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateStr(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function todayStr(): string {
  return toDateStr(new Date());
}

export function nowTimeStr(): string {
  const d = new Date();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function addDaysStr(dateStr: string, days: number): string {
  return toDateStr(addDays(parseDateStr(dateStr), days));
}

export function addMonthsStr(dateStr: string, months: number): string {
  return toDateStr(addMonths(parseDateStr(dateStr), months));
}

export function addYearsStr(dateStr: string, years: number): string {
  return toDateStr(addYears(parseDateStr(dateStr), years));
}

export function diffCalendarDays(dateStr: string, fromStr: string = todayStr()): number {
  return differenceInCalendarDays(parseDateStr(dateStr), parseDateStr(fromStr));
}

export function formatDateWithWeek(dateStr: string, withYear = false): string {
  const d = parseDateStr(dateStr);
  const base = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAY_SHORT[d.getDay()]}`;
  return withYear ? `${d.getFullYear()}年${base}` : base;
}

export function formatFullDate(date: Date): string {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAY_LONG[date.getDay()]}`;
}

export function formatDateShort(dateStr: string): string {
  const d = parseDateStr(dateStr);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function relativeDayLabel(dateStr: string, fromStr: string = todayStr()): string {
  const diff = diffCalendarDays(dateStr, fromStr);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === 2) return '后天';
  if (diff === -1) return '昨天';
  if (diff === -2) return '前天';
  const d = parseDateStr(dateStr);
  const from = parseDateStr(fromStr);
  if (d.getFullYear() === from.getFullYear()) {
    return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAY_SHORT[d.getDay()]}`;
  }
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

export function getWeekdayShort(date: Date): string {
  return WEEKDAY_SHORT[date.getDay()];
}

export function getWeekdayLong(date: Date): string {
  return WEEKDAY_LONG[date.getDay()];
}

export function getWeekDays(anchor: Date, weekStartsOn: 0 | 1 = 1): Date[] {
  const start = startOfWeek(anchor, { weekStartsOn });
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getMonthGrid(year: number, month: number, weekStartsOn: 0 | 1 = 1): Date[] {
  const first = new Date(year, month, 1);
  const last = endOfMonth(first);
  const gridStart = startOfWeek(first, { weekStartsOn });
  const gridEnd = endOfWeek(last, { weekStartsOn });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  while (days.length < 42) {
    days.push(addDays(days[days.length - 1], 1));
  }
  return days.slice(0, 42);
}

export function getWeekdayHeaders(weekStartsOn: 0 | 1 = 1): string[] {
  if (weekStartsOn === 1) return ['一', '二', '三', '四', '五', '六', '日'];
  return ['日', '一', '二', '三', '四', '五', '六'];
}

export function isSameMonthDate(a: Date, b: Date): boolean {
  return isSameMonth(a, b);
}

export function isSameDayDate(a: Date, b: Date): boolean {
  return isSameDay(a, b);
}

export function isWeekendDate(d: Date): boolean {
  const day = getDay(d);
  return day === 0 || day === 6;
}

export function daysInMonth(year: number, month: number): number {
  return getDaysInMonth(new Date(year, month, 1));
}

export function timeToMinutes(time: string | null | undefined): number {
  if (!time) return 0;
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(total: number): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(total)));
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

export function combineDateTime(dateStr: string, timeStr: string): Date {
  const d = parseDateStr(dateStr);
  const [h, m] = timeStr.split(':').map(Number);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

export function formatTimeRange(startTime: string | null, endTime: string | null, allDay = false): string {
  if (allDay || !startTime) return '全天';
  if (!endTime) return startTime;
  return `${startTime} – ${endTime}`;
}

export function humanDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${h} 小时` : `${h} 小时 ${rest} 分钟`;
}

export function humanDurationShort(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${h}h` : `${h}h${rest}m`;
}

export function daysLeftLabel(targetDate: string, fromStr: string = todayStr()): { text: string; tone: 'normal' | 'warning' | 'danger' | 'done' } {
  const diff = diffCalendarDays(targetDate, fromStr);
  if (diff < 0) return { text: `已逾期 ${Math.abs(diff)} 天`, tone: 'danger' };
  if (diff === 0) return { text: '今天截止', tone: 'warning' };
  if (diff <= 3) return { text: `还剩 ${diff} 天`, tone: 'warning' };
  return { text: `还剩 ${diff} 天`, tone: 'normal' };
}

export function getGreeting(hour: number): string {
  if (hour < 5) return '夜深了';
  if (hour < 9) return '早上好';
  if (hour < 12) return '上午好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  if (hour < 23) return '晚上好';
  return '夜深了';
}

export function relativeTimeFromNow(iso: string): string {
  const then = new Date(iso).getTime();
  const now = Date.now();
  const diffMin = Math.floor((now - then) / 60000);
  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH} 小时前`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 30) return `${diffD} 天前`;
  return format(new Date(iso), 'M月d日', { locale: zhCN });
}

export interface LunarInfo {
  label: string;
  lunarDay: string;
  lunarMonth: string;
  jieQi: string;
  festival: string;
  isFestival: boolean;
  fullText: string;
  ganzhi: string;
  zodiac: string;
}

const SOLAR_FESTIVALS: Record<string, string> = {
  '01-01': '元旦',
  '02-14': '情人节',
  '03-08': '妇女节',
  '03-12': '植树节',
  '04-01': '愚人节',
  '05-01': '劳动节',
  '05-04': '青年节',
  '06-01': '儿童节',
  '07-01': '建党节',
  '08-01': '建军节',
  '09-10': '教师节',
  '10-01': '国庆节',
  '12-24': '平安夜',
  '12-25': '圣诞节',
};

const lunarCache = new Map<string, LunarInfo>();

export function getLunarInfo(date: Date): LunarInfo {
  const key = toDateStr(date);
  const cached = lunarCache.get(key);
  if (cached) return cached;

  const fallback: LunarInfo = {
    label: '',
    lunarDay: '',
    lunarMonth: '',
    jieQi: '',
    festival: '',
    isFestival: false,
    fullText: '',
    ganzhi: '',
    zodiac: '',
  };

  try {
    const solar = Solar.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate());
    const lunar = solar.getLunar();
    const day = lunar.getDayInChinese();
    const month = lunar.getMonthInChinese();
    const jieQi = lunar.getJieQi();
    const lunarFestivals = lunar.getFestivals();
    const solarFestivals = solar.getFestivals();
    const keyMonthDay = `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    const ownSolar = SOLAR_FESTIVALS[keyMonthDay];

    const festival = lunarFestivals[0] || solarFestivals[0] || ownSolar || '';

    let label = day;
    let isFestival = false;
    if (festival) {
      label = festival;
      isFestival = true;
    } else if (jieQi) {
      label = jieQi;
      isFestival = true;
    } else if (day === '初一') {
      label = `${month}月`;
    }

    const info: LunarInfo = {
      label,
      lunarDay: day,
      lunarMonth: month,
      jieQi,
      festival,
      isFestival,
      fullText: `农历${month}月${day}${jieQi ? ` · ${jieQi}` : ''}`,
      ganzhi: `${lunar.getYearInGanZhi()}年`,
      zodiac: lunar.getYearShengXiao(),
    };
    lunarCache.set(key, info);
    return info;
  } catch {
    return fallback;
  }
}

export function getLunarDayText(date: Date): string {
  return getLunarInfo(date).label;
}

export function daysBetweenStr(start: string, end: string): number {
  return Math.max(0, differenceInCalendarDays(parseDateStr(end), parseDateStr(start)));
}

export function getRecentDays(count: number, endDate: Date = new Date()): Date[] {
  const end = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  const start = subDays(end, count - 1);
  return eachDayOfInterval({ start, end });
}

export function formatISODateTime(date: Date): string {
  return date.toISOString();
}
