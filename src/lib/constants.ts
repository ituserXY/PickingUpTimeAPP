import type { AccentKey, Priority } from '../types';

export const PRIORITY_META: Record<Priority, { label: string; short: string; color: string; weight: number }> = {
  urgent: { label: '紧急', short: '紧急', color: '#D9534F', weight: 4 },
  high: { label: '高', short: '高', color: '#E07A3F', weight: 3 },
  medium: { label: '中', short: '中', color: '#D2A13D', weight: 2 },
  low: { label: '低', short: '低', color: '#4B8B7B', weight: 1 },
  none: { label: '无优先级', short: '无', color: '#A3A097', weight: 0 },
};

export const PRIORITY_OPTIONS: Priority[] = ['none', 'low', 'medium', 'high', 'urgent'];

export const COLOR_PALETTE = [
  { name: '陶土橙', value: '#E26345' },
  { name: '松石绿', value: '#3E7C68' },
  { name: '雾霭蓝', value: '#4A78A8' },
  { name: '琥珀黄', value: '#D29A3A' },
  { name: '暮山紫', value: '#8066B3' },
  { name: '玫瑰粉', value: '#C45D7A' },
  { name: '石板灰', value: '#6B7A88' },
  { name: '橄榄绿', value: '#7C8A4D' },
];

export const GOAL_CATEGORIES = ['事业', '健康', '学习', '财务', '生活', '关系', '兴趣', '其他'];

export const EVENT_CATEGORIES = ['工作', '个人', '学习', '健康', '生活', '纪念日'];

export const REMINDER_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: '不提醒' },
  { value: 0, label: '准时提醒' },
  { value: 5, label: '提前 5 分钟' },
  { value: 15, label: '提前 15 分钟' },
  { value: 30, label: '提前 30 分钟' },
  { value: 60, label: '提前 1 小时' },
  { value: 120, label: '提前 2 小时' },
  { value: 1440, label: '提前 1 天' },
];

export const RECURRENCE_OPTIONS: { value: 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly'; label: string }[] = [
  { value: 'none', label: '不重复' },
  { value: 'daily', label: '每天' },
  { value: 'weekdays', label: '每个工作日' },
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
  { value: 'yearly', label: '每年' },
];

export const ACCENT_META: Record<AccentKey, { label: string; color: string; soft: string }> = {
  coral: { label: '陶土橙', color: '#E26345', soft: '#F7E3DA' },
  forest: { label: '松林绿', color: '#3E7C68', soft: '#DDEBE4' },
  ocean: { label: '远山蓝', color: '#4472A3', soft: '#DCE7F2' },
  violet: { label: '暮山紫', color: '#7A5EA8', soft: '#E8E0F3' },
  amber: { label: '琥珀金', color: '#C68A2C', soft: '#F5E8CF' },
};

export const QUOTES: { text: string; author: string }[] = [
  { text: '种一棵树最好的时间是十年前，其次是现在。', author: '丹比萨·莫约' },
  { text: '把时间花在哪里，人生的花就开在哪里。', author: '佚名' },
  { text: '重要的事，不能被紧急的事绑架。', author: '史蒂芬·柯维' },
  { text: '慢慢来，比较快。', author: '佚名' },
  { text: '你如何度过今天，就如何度过一生。', author: '安妮·迪拉德' },
  { text: '完成比完美更重要。', author: '雪莉·桑德伯格' },
  { text: '专注不是做更多，而是做更少但更重要的事。', author: '佚名' },
  { text: '日日行，不怕千万里；常常做，不怕千万事。', author: '《格言联璧》' },
  { text: '生活的理想，就是为了理想的生活。', author: '张闻天' },
  { text: '不要等待机会，而要创造机会。', author: '佚名' },
];

export const TASK_REMINDER_OPTIONS = REMINDER_OPTIONS;

export const APP_NAME = '拾光';
export const APP_TAGLINE = '把今天，过成想要的样子';

export const FOCUS_MODES = {
  focus: { label: '专注', color: 'var(--accent)' },
  shortBreak: { label: '小憩', color: '#3E7C68' },
  longBreak: { label: '长休', color: '#4A78A8' },
} as const;
