import type {
  AppData,
  CalendarEvent,
  FocusSession,
  Goal,
  Settings,
  Subtask,
  Tag,
  Task,
  TaskList,
} from '../types';
import { addDaysStr, addMonthsStr, addYearsStr, parseDateStr, toDateStr, todayStr } from './date';

export const DEFAULT_SETTINGS: Settings = {
  userName: '知夏',
  theme: 'light',
  accent: 'coral',
  weekStart: 1,
  notifications: true,
  minimizeToTray: false,
  showLunar: true,
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  dailyGoalMinutes: 180,
  autoStartBreak: false,
  soundEnabled: true,
};

function makeSub(items: [string, boolean][]): Subtask[] {
  return items.map(([title, done], i) => ({ id: `sub-${i}-${Math.random().toString(36).slice(2, 7)}`, title, done }));
}

export function createSeedData(now: Date = new Date()): AppData {
  const today = toDateStr(now);
  const year = now.getFullYear();
  const at = (offset: number, hour = 9, minute = 0): string => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour, minute, 0, 0);
    return d.toISOString();
  };
  const day = (offset: number): string => addDaysStr(today, offset);

  const lists: TaskList[] = [
    { id: 'list-inbox', name: '收件箱', color: '#6B7A88', order: 0 },
    { id: 'list-work', name: '工作', color: '#E26345', order: 1 },
    { id: 'list-personal', name: '个人', color: '#3E7C68', order: 2 },
    { id: 'list-study', name: '学习', color: '#D29A3A', order: 3 },
    { id: 'list-life', name: '生活', color: '#4A78A8', order: 4 },
  ];

  const tags: Tag[] = [
    { id: 'tag-deep', name: '深度工作', color: '#8066B3' },
    { id: 'tag-meeting', name: '会议', color: '#4A78A8' },
    { id: 'tag-reading', name: '阅读', color: '#D29A3A' },
    { id: 'tag-health', name: '健康', color: '#3E7C68' },
    { id: 'tag-family', name: '家人', color: '#7C8A4D' },
    { id: 'tag-idea', name: '灵感', color: '#C45D7A' },
  ];

  const goals: Goal[] = [
    {
      id: 'goal-long-career',
      title: '成为独当一面的产品负责人',
      description: '在 2027 年上半年独立负责一条产品线，从用户洞察、方案设计到商业结果形成完整闭环。',
      type: 'long',
      parentId: null,
      category: '事业',
      color: '#E26345',
      startDate: day(-90),
      targetDate: day(180),
      status: 'active',
      milestones: [
        { id: 'm-career-1', title: '独立主导一次完整版本迭代', done: true, dueDate: day(-35) },
        { id: 'm-career-2', title: '完成用户研究方法论学习并实践 3 次', done: true, dueDate: day(-18) },
        { id: 'm-career-3', title: '建立跨团队项目推进机制', done: true, dueDate: day(-5) },
        { id: 'm-career-4', title: '独立完成季度产品规划与复盘', done: false, dueDate: day(14) },
        { id: 'm-career-5', title: '带教一位新同事并完成知识沉淀', done: false, dueDate: day(120) },
      ],
      createdAt: at(-90),
      updatedAt: at(-5),
    },
    {
      id: 'goal-long-health',
      title: '建立可持续的健康生活方式',
      description: '不追求短期极限，而是让运动、饮食和睡眠成为稳定的日常节奏。',
      type: 'long',
      parentId: null,
      category: '健康',
      color: '#3E7C68',
      startDate: day(-60),
      targetDate: day(120),
      status: 'active',
      milestones: [
        { id: 'm-health-1', title: '连续 4 周每周运动 3 次', done: true, dueDate: day(-28) },
        { id: 'm-health-2', title: '体脂率降到 20% 以下', done: true, dueDate: day(-8) },
        { id: 'm-health-3', title: '23:30 前入睡成为习惯', done: false, dueDate: day(45) },
        { id: 'm-health-4', title: '完成一次 10 公里路跑', done: false, dueDate: day(100) },
      ],
      createdAt: at(-60),
      updatedAt: at(-8),
    },
    {
      id: 'goal-long-reading',
      title: `全年阅读 24 本书`,
      description: `${year} 年读完 24 本书，重质不重量：每读完一本都留下一页自己的思考。`,
      type: 'long',
      parentId: null,
      category: '学习',
      color: '#D29A3A',
      startDate: `${year}-01-01`,
      targetDate: `${year}-12-31`,
      status: 'active',
      milestones: [
        { id: 'm-read-1', title: '第一季度读完 6 本', done: true, dueDate: `${year}-03-31` },
        { id: 'm-read-2', title: '第二季度读完 6 本', done: true, dueDate: `${year}-06-30` },
        { id: 'm-read-3', title: '第三季度读完 6 本', done: true, dueDate: `${year}-09-30` },
        { id: 'm-read-4', title: '第四季度读完 6 本', done: false, dueDate: `${year}-12-31` },
      ],
      createdAt: `${year}-01-01T00:00:00.000Z`,
      updatedAt: at(-10),
    },
    {
      id: 'goal-short-review',
      title: '完成 Q4 产品复盘与新年规划',
      description: '用数据和用户声音说话，把这一年的经验变成下一年的起点。',
      type: 'short',
      parentId: 'goal-long-career',
      category: '事业',
      color: '#E26345',
      startDate: day(-10),
      targetDate: day(12),
      status: 'active',
      milestones: [
        { id: 'm-review-1', title: '收集季度数据与用户反馈', done: true, dueDate: day(-4) },
        { id: 'm-review-2', title: '完成团队复盘工作坊', done: true, dueDate: day(-1) },
        { id: 'm-review-3', title: '输出复盘文档并通过评审', done: false, dueDate: day(9) },
        { id: 'm-review-4', title: '制定 Q1 产品路线图', done: false, dueDate: day(12) },
      ],
      createdAt: at(-10),
      updatedAt: at(-1),
    },
    {
      id: 'goal-short-exercise',
      title: '12 月保持每周 3 次运动',
      description: '把运动排进日程，而不是等有空才去。',
      type: 'short',
      parentId: 'goal-long-health',
      category: '健康',
      color: '#3E7C68',
      startDate: day(-21),
      targetDate: day(10),
      status: 'active',
      milestones: [
        { id: 'm-ex-1', title: '第 1 周完成 3 次运动', done: true, dueDate: day(-14) },
        { id: 'm-ex-2', title: '第 2 周完成 3 次运动', done: true, dueDate: day(-7) },
        { id: 'm-ex-3', title: '第 3 周完成 3 次运动', done: false, dueDate: day(0) },
        { id: 'm-ex-4', title: '第 4 周完成 3 次运动', done: false, dueDate: day(7) },
      ],
      createdAt: at(-21),
      updatedAt: at(-7),
    },
    {
      id: 'goal-short-book',
      title: '读完《深度工作》并输出笔记',
      description: '每天读一章，用输出倒逼输入。',
      type: 'short',
      parentId: 'goal-long-reading',
      category: '学习',
      color: '#D29A3A',
      startDate: day(-14),
      targetDate: day(7),
      status: 'active',
      milestones: [
        { id: 'm-book-1', title: '读完前两章并做摘录', done: true, dueDate: day(-6) },
        { id: 'm-book-2', title: '读完剩余章节', done: false, dueDate: day(2) },
        { id: 'm-book-3', title: '输出一篇 800 字读书笔记', done: false, dueDate: day(7) },
      ],
      createdAt: at(-14),
      updatedAt: at(-6),
    },
    {
      id: 'goal-short-km',
      title: '搭建个人知识管理系统',
      description: '让收集、整理、回顾形成闭环，知识真正能被再次调用。',
      type: 'short',
      parentId: null,
      category: '学习',
      color: '#8066B3',
      startDate: day(-7),
      targetDate: day(25),
      status: 'active',
      milestones: [
        { id: 'm-km-1', title: '确定分类与标签体系', done: true, dueDate: day(-2) },
        { id: 'm-km-2', title: '建立收集与整理流程', done: false, dueDate: day(8) },
        { id: 'm-km-3', title: '迁移历史笔记', done: false, dueDate: day(18) },
        { id: 'm-km-4', title: '连续使用 21 天', done: false, dueDate: day(25) },
      ],
      createdAt: at(-7),
      updatedAt: at(-2),
    },
    {
      id: 'goal-short-done',
      title: '完成双十一大促复盘',
      description: '沉淀大促期间的投放与转化数据，为下一次活动提供参考。',
      type: 'short',
      parentId: 'goal-long-career',
      category: '事业',
      color: '#6B7A88',
      startDate: day(-45),
      targetDate: day(-10),
      status: 'completed',
      milestones: [
        { id: 'm-done-1', title: '汇总投放与转化数据', done: true, dueDate: day(-25) },
        { id: 'm-done-2', title: '输出复盘报告并分享', done: true, dueDate: day(-10) },
      ],
      createdAt: at(-45),
      updatedAt: at(-10),
    },
  ];

  const taskBase = (
    id: string,
    title: string,
    listId: string,
    opts: Partial<Task> = {},
  ): Task => ({
    id,
    title,
    notes: '',
    listId,
    tags: [],
    priority: 'none',
    dueDate: null,
    dueTime: null,
    reminder: null,
    completed: false,
    completedAt: null,
    createdAt: at(-3),
    updatedAt: at(-1),
    subtasks: [],
    recurrence: { type: 'none' },
    goalId: null,
    order: 0,
    ...opts,
  });

  const tasks: Task[] = [
    taskBase('task-review-doc', '完成第四季度产品复盘文档', 'list-work', {
      notes: '重点回答三个问题：做对了什么、错过了什么、下一季度最重要的一件事是什么。',
      tags: ['tag-deep'],
      priority: 'high',
      dueDate: today,
      dueTime: '17:00',
      reminder: 30,
      goalId: 'goal-short-review',
      order: 0,
      subtasks: makeSub([
        ['汇总核心指标与达成率', true],
        ['整理用户反馈 Top 5', false],
        ['撰写下季度改进计划', false],
      ]),
    }),
    taskBase('task-sync-home', '和设计团队同步新版首页方案', 'list-work', {
      notes: '确认信息层级、核心转化路径与首屏视觉方向。',
      tags: ['tag-meeting'],
      priority: 'medium',
      dueDate: today,
      dueTime: '10:30',
      reminder: 15,
      completed: true,
      completedAt: at(0, 10, 45),
      order: 1,
    }),
    taskBase('task-reading-note', '整理《深度工作》第三章读书笔记', 'list-study', {
      notes: '把「注意力残留」和「心智带宽」两个概念联系到自己的工作场景。',
      tags: ['tag-reading'],
      priority: 'medium',
      dueDate: today,
      dueTime: '20:00',
      reminder: 15,
      goalId: 'goal-short-book',
      order: 2,
      subtasks: makeSub([
        ['摘录 3 个核心观点', false],
        ['写 200 字个人思考', false],
      ]),
    }),
    taskBase('task-morning-run', '晨间跑步 5 公里', 'list-personal', {
      notes: '沿河堤慢跑，配速控制在 6′30″ 左右。',
      tags: ['tag-health'],
      priority: 'low',
      dueDate: today,
      dueTime: '07:30',
      completed: true,
      completedAt: at(0, 8, 10),
      goalId: 'goal-short-exercise',
      order: 3,
    }),
    taskBase('task-client-email', '回复客户关于交付时间的邮件', 'list-work', {
      notes: '先和研发确认排期，再回复客户新的交付节点与风险说明。',
      priority: 'urgent',
      dueDate: today,
      dueTime: '15:30',
      reminder: 15,
      order: 4,
    }),
    taskBase('task-call-parents', '给爸妈打个电话', 'list-life', {
      tags: ['tag-family'],
      dueDate: today,
      dueTime: '21:00',
      reminder: 0,
      order: 5,
    }),
    taskBase('task-book-checkup', '预约年度体检', 'list-life', {
      tags: ['tag-health'],
      priority: 'low',
      dueDate: today,
      dueTime: '09:00',
      completed: true,
      completedAt: at(0, 9, 20),
      order: 6,
    }),
    taskBase('task-weekly-report', '准备项目周会汇报材料', 'list-work', {
      notes: '包含本周进展、风险与需要协调的资源。',
      tags: ['tag-deep', 'tag-meeting'],
      priority: 'high',
      dueDate: day(1),
      dueTime: '09:30',
      reminder: 30,
      order: 7,
      subtasks: makeSub([
        ['更新项目进度看板', false],
        ['列出需要决策的 2 个问题', false],
      ]),
    }),
    taskBase('task-read-ch45', '读完《深度工作》第四、五章', 'list-study', {
      tags: ['tag-reading'],
      priority: 'medium',
      dueDate: day(1),
      dueTime: '21:30',
      goalId: 'goal-short-book',
      order: 8,
    }),
    taskBase('task-tax', '完成年度个税专项附加扣除确认', 'list-life', {
      notes: '打开个人所得税 App，确认赡养老人与住房租金两项。',
      priority: 'medium',
      dueDate: day(2),
      dueTime: '18:00',
      reminder: 60,
      order: 9,
    }),
    taskBase('task-mom-gift', '给妈妈挑生日礼物', 'list-life', {
      tags: ['tag-family'],
      priority: 'high',
      dueDate: day(2),
      dueTime: '20:00',
      reminder: 60,
      order: 10,
    }),
    taskBase('task-ledger', '整理 12 月家庭账本', 'list-life', {
      priority: 'low',
      dueDate: day(2),
      order: 11,
    }),
    taskBase('task-ts-practice', '完成 TypeScript 类型体操 3 题', 'list-study', {
      tags: ['tag-deep'],
      priority: 'low',
      dueDate: day(3),
      dueTime: '22:00',
      order: 12,
    }),
    taskBase('task-workshop', '主持季度复盘工作坊', 'list-work', {
      notes: '提前准备白板模板和讨论提纲，控制每个环节的时间。',
      tags: ['tag-meeting'],
      priority: 'high',
      dueDate: day(4),
      dueTime: '15:00',
      reminder: 30,
      goalId: 'goal-short-review',
      order: 13,
    }),
    taskBase('task-exercise-plan', '制定下周运动计划', 'list-personal', {
      tags: ['tag-health'],
      priority: 'low',
      dueDate: day(5),
      dueTime: '10:00',
      goalId: 'goal-short-exercise',
      order: 14,
    }),
    taskBase('task-trip-plan', '确认元旦出行路线与住宿', 'list-life', {
      priority: 'low',
      dueDate: day(6),
      dueTime: '12:00',
      order: 15,
      subtasks: makeSub([
        ['比较 2 条自驾路线', false],
        ['确认民宿可免费取消', false],
      ]),
    }),
    taskBase('task-km-list', '整理个人知识库分类清单', 'list-study', {
      tags: ['tag-deep'],
      priority: 'medium',
      dueDate: day(8),
      dueTime: '20:00',
      goalId: 'goal-short-km',
      order: 16,
    }),
    taskBase('task-monthly-review', '完成 12 月复盘与 1 月计划', 'list-personal', {
      notes: '每月固定动作：回顾目标进度、整理财务、写下下个月的三件大事。',
      tags: ['tag-deep'],
      priority: 'medium',
      dueDate: day(10),
      dueTime: '20:00',
      recurrence: { type: 'monthly' },
      order: 17,
    }),
    taskBase('task-inbox-ai', '研究一下 AI 日程助手的实现方案', 'list-inbox', {
      tags: ['tag-idea'],
      priority: 'low',
      order: 18,
    }),
    taskBase('task-inbox-book', '挑选一本 1 月要读的新书', 'list-inbox', {
      tags: ['tag-reading'],
      order: 19,
    }),
    taskBase('task-overdue-expense', '提交差旅报销单', 'list-work', {
      priority: 'medium',
      dueDate: day(-1),
      dueTime: '18:00',
      order: 20,
    }),
    // Completed tasks in recent days for statistics
    taskBase('task-c1', '完成用户访谈纪要整理', 'list-work', {
      tags: ['tag-deep'],
      priority: 'high',
      dueDate: day(-1),
      completed: true,
      completedAt: at(-1, 17, 20),
      goalId: 'goal-short-review',
      order: 21,
    }),
    taskBase('task-c2', '更新产品需求文档 v2.3', 'list-work', {
      priority: 'medium',
      dueDate: day(-1),
      completed: true,
      completedAt: at(-1, 11, 5),
      order: 22,
    }),
    taskBase('task-c3', '力量训练 40 分钟', 'list-personal', {
      tags: ['tag-health'],
      priority: 'low',
      dueDate: day(-2),
      completed: true,
      completedAt: at(-2, 19, 30),
      goalId: 'goal-short-exercise',
      order: 23,
    }),
    taskBase('task-c4', '阅读《深度工作》第二章', 'list-study', {
      tags: ['tag-reading'],
      priority: 'medium',
      dueDate: day(-2),
      completed: true,
      completedAt: at(-2, 21, 40),
      goalId: 'goal-short-book',
      order: 24,
    }),
    taskBase('task-c5', '缴纳水电燃气费', 'list-life', {
      priority: 'low',
      dueDate: day(-3),
      completed: true,
      completedAt: at(-3, 9, 15),
      order: 25,
    }),
    taskBase('task-c6', '完成竞品分析报告', 'list-work', {
      tags: ['tag-deep'],
      priority: 'high',
      dueDate: day(-4),
      completed: true,
      completedAt: at(-4, 16, 45),
      goalId: 'goal-short-review',
      order: 26,
    }),
    taskBase('task-c7', '整理本周菜单与采购清单', 'list-life', {
      dueDate: day(-4),
      completed: true,
      completedAt: at(-4, 20, 10),
      order: 27,
    }),
    taskBase('task-c8', '完成产品经理进阶课程第 6 节', 'list-study', {
      priority: 'medium',
      dueDate: day(-5),
      completed: true,
      completedAt: at(-5, 20, 30),
      order: 28,
    }),
    taskBase('task-c9', '晨间拉伸 20 分钟', 'list-personal', {
      tags: ['tag-health'],
      priority: 'low',
      dueDate: day(-6),
      completed: true,
      completedAt: at(-6, 7, 40),
      goalId: 'goal-short-exercise',
      order: 29,
    }),
    taskBase('task-c10', '参加行业分享会', 'list-work', {
      tags: ['tag-meeting'],
      priority: 'medium',
      dueDate: day(-6),
      completed: true,
      completedAt: at(-6, 17, 0),
      order: 30,
    }),
    taskBase('task-c11', '撰写 11 月复盘', 'list-personal', {
      priority: 'medium',
      dueDate: day(-8),
      completed: true,
      completedAt: at(-8, 21, 0),
      order: 31,
    }),
    taskBase('task-c12', '完成设计规范走查', 'list-work', {
      priority: 'low',
      dueDate: day(-9),
      completed: true,
      completedAt: at(-9, 15, 30),
      order: 32,
    }),
  ];

  const eventBase = (
    id: string,
    title: string,
    date: string,
    startTime: string | null,
    endTime: string | null,
    color: string,
    opts: Partial<CalendarEvent> = {},
  ): CalendarEvent => ({
    id,
    title,
    notes: '',
    date,
    startTime,
    endTime,
    allDay: false,
    color,
    location: '',
    reminder: 15,
    goalId: null,
    createdAt: at(-7),
    updatedAt: at(-2),
    ...opts,
  });

  const events: CalendarEvent[] = [
    eventBase('ev-design-review', '设计评审会 · 新版首页', today, '10:00', '11:00', '#E26345', {
      location: '线上 · 腾讯会议',
      notes: '确认首页信息层级与核心交互，带上上周的用户反馈。',
      goalId: 'goal-short-review',
      reminder: 15,
    }),
    eventBase('ev-weekly', '产品周会', today, '14:00', '15:00', '#D29A3A', {
      location: '3F 梧桐会议室',
      reminder: 10,
    }),
    eventBase('ev-yoga', '瑜伽课', today, '19:30', '20:30', '#3E7C68', {
      location: '青禾瑜伽馆',
      notes: '带上瑜伽垫和换洗衣物。',
      reminder: 30,
      goalId: 'goal-short-exercise',
    }),
    eventBase('ev-client', '客户需求沟通会', day(1), '10:00', '11:30', '#4A78A8', {
      location: '线上 · 飞书会议',
      notes: '重点确认二期交付范围与验收标准。',
      reminder: 15,
    }),
    eventBase('ev-reading-club', '《深度工作》共读', day(1), '21:00', '21:45', '#8066B3', {
      location: '书房',
      goalId: 'goal-short-book',
      reminder: 15,
    }),
    eventBase('ev-checkup', '年度体检', day(2), '08:30', '10:00', '#3E7C68', {
      location: '市第一医院健康管理中心',
      notes: '前一晚 22:00 后禁食，记得带身份证。',
      reminder: 60,
    }),
    eventBase('ev-mom-birthday', '妈妈生日', day(3), null, null, '#C45D7A', {
      allDay: true,
      reminder: 1440,
      notes: '订一束花，晚上一起吃饭。',
    }),
    eventBase('ev-workshop', '季度复盘工作坊', day(4), '15:00', '16:30', '#E26345', {
      location: '3F 梧桐会议室',
      notes: '带上复盘文档初稿，准备白板笔。',
      goalId: 'goal-short-review',
      reminder: 15,
    }),
    eventBase('ev-trip', '元旦短途旅行', day(6), null, null, '#4A78A8', {
      allDay: true,
      location: '莫干山',
      notes: '三天两夜，放慢节奏。',
      reminder: 60,
    }),
    eventBase('ev-review-deadline', '提交 Q4 复盘文档', day(9), '17:00', '18:00', '#D29A3A', {
      goalId: 'goal-short-review',
      reminder: 30,
      notes: '提交给部门负责人并同步评审时间。',
    }),
    eventBase('ev-friends', '老友聚餐', day(12), '18:30', '20:30', '#7C8A4D', {
      location: '城南小馆',
      reminder: 30,
    }),
    eventBase('ev-jan-plan', '新年计划复盘', day(15), '10:00', '11:00', '#8066B3', {
      location: '线上',
      reminder: 15,
    }),
    // Past events
    eventBase('ev-past-1', '用户访谈 · 林女士', day(-1), '16:00', '17:00', '#4A78A8', {
      location: '线上 · 腾讯会议',
      goalId: 'goal-short-review',
      reminder: null,
    }),
    eventBase('ev-past-2', '设计系统同步会', day(-2), '14:00', '15:00', '#E26345', {
      location: '3F 梧桐会议室',
      reminder: null,
    }),
    eventBase('ev-past-3', '季度目标对齐会', day(-3), '09:30', '10:30', '#D29A3A', {
      location: '5F 雪松会议室',
      reminder: null,
    }),
    eventBase('ev-past-4', '夜跑 5 公里', day(-5), '20:00', '21:00', '#3E7C68', {
      location: '滨江步道',
      reminder: null,
      goalId: 'goal-short-exercise',
    }),
    eventBase('ev-past-5', '月度经营分析会', day(-7), '10:00', '11:00', '#E26345', {
      location: '5F 雪松会议室',
      reminder: null,
    }),
    eventBase('ev-past-6', '读书会 · 分享《纳瓦尔宝典》', day(-10), '19:30', '21:00', '#8066B3', {
      location: '城市书房',
      reminder: null,
    }),
    eventBase('ev-past-7', '年度规划启动会', day(-14), '14:00', '16:00', '#D29A3A', {
      location: '3F 梧桐会议室',
      reminder: null,
    }),
    eventBase('ev-past-8', '冬至前家庭聚餐', day(-4), '18:30', '20:30', '#C45D7A', {
      location: '外婆家',
      reminder: null,
    }),
  ];

  const focusSessions: FocusSession[] = [];
  const addFocus = (offset: number, startHour: number, startMin: number, minutes: number, taskId: string, taskTitle: string) => {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, startHour, startMin, 0, 0);
    const end = new Date(start.getTime() + minutes * 60000);
    focusSessions.push({
      id: `focus-${offset}-${startHour}-${startMin}`,
      taskId,
      taskTitle,
      startedAt: start.toISOString(),
      endedAt: end.toISOString(),
      minutes,
      mode: 'focus',
    });
  };

  addFocus(0, 9, 0, 50, 'task-review-doc', '完成第四季度产品复盘文档');
  addFocus(0, 11, 0, 25, 'task-review-doc', '完成第四季度产品复盘文档');
  addFocus(-1, 9, 30, 50, 'task-c1', '完成用户访谈纪要整理');
  addFocus(-1, 14, 0, 50, 'task-c2', '更新产品需求文档 v2.3');
  addFocus(-2, 10, 0, 25, 'task-c4', '阅读《深度工作》第二章');
  addFocus(-2, 15, 0, 50, 'task-c6', '完成竞品分析报告');
  addFocus(-3, 9, 0, 50, 'task-c6', '完成竞品分析报告');
  addFocus(-4, 14, 0, 75, 'task-c6', '完成竞品分析报告');
  addFocus(-4, 20, 0, 50, 'task-c8', '完成产品经理进阶课程第 6 节');
  addFocus(-5, 10, 0, 50, 'task-c8', '完成产品经理进阶课程第 6 节');
  addFocus(-5, 15, 0, 25, 'task-review-doc', '完成第四季度产品复盘文档');
  addFocus(-6, 9, 0, 25, 'task-c10', '参加行业分享会');
  addFocus(-6, 14, 0, 50, 'task-c10', '参加行业分享会');
  addFocus(-8, 10, 0, 50, 'task-c11', '撰写 11 月复盘');
  addFocus(-9, 14, 0, 50, 'task-c12', '完成设计规范走查');
  addFocus(-10, 9, 30, 50, 'task-review-doc', '完成第四季度产品复盘文档');
  addFocus(-11, 10, 0, 75, 'task-c6', '完成竞品分析报告');
  addFocus(-12, 15, 0, 25, 'task-c2', '更新产品需求文档 v2.3');
  addFocus(-13, 9, 0, 50, 'task-c1', '完成用户访谈纪要整理');

  return {
    version: 1,
    habits: [], trash: [], dailyPicks: [],
    tasks,
    lists,
    tags,
    events,
    goals,
    focusSessions,
    settings: { ...DEFAULT_SETTINGS },
    meta: {
      createdAt: now.toISOString(),
      lastOpenedAt: now.toISOString(),
    },
  };
}

export function createEmptyData(settings: Settings = DEFAULT_SETTINGS): AppData {
  const now = new Date();
  return {
    version: 1,
    habits: [], trash: [], dailyPicks: [],
    tasks: [],
    lists: [
      { id: 'list-inbox', name: '收件箱', color: '#6B7A88', order: 0 },
      { id: 'list-work', name: '工作', color: '#E26345', order: 1 },
      { id: 'list-personal', name: '个人', color: '#3E7C68', order: 2 },
    ],
    tags: [],
    events: [],
    goals: [],
    focusSessions: [],
    settings: { ...DEFAULT_SETTINGS, ...settings },
    meta: { createdAt: now.toISOString(), lastOpenedAt: now.toISOString() },
  };
}

export function normalizeData(raw: Partial<AppData> | null | undefined): AppData {
  const base = createSeedData();
  if (!raw || typeof raw !== 'object') return base;

  const lists = Array.isArray(raw.lists) && raw.lists.length ? raw.lists : base.lists;
  const hasInbox = lists.some((l) => l.id === 'list-inbox');
  const mergedLists = hasInbox ? lists : [{ id: 'list-inbox', name: '收件箱', color: '#6B7A88', order: 0 }, ...lists];

  return {
    version: 1,
    tasks: (Array.isArray(raw.tasks) ? (raw.tasks as unknown[]) : []).map((t) => ({
      notes: '',
      tags: [],
      priority: 'none',
      dueDate: null,
      dueTime: null,
      reminder: null,
      completed: false,
      completedAt: null,
      subtasks: [],
      recurrence: { type: 'none' },
      goalId: null,
      order: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...(t as object),
    })) as unknown as Task[],
    lists: mergedLists,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    events: (Array.isArray(raw.events) ? (raw.events as unknown[]) : []).map((e) => ({
      notes: '',
      startTime: null,
      endTime: null,
      allDay: false,
      color: '#E26345',
      location: '',
      reminder: null,
      goalId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...(e as object),
    })) as unknown as CalendarEvent[],
    goals: (Array.isArray(raw.goals) ? (raw.goals as unknown[]) : []).map((g) => ({
      description: '',
      parentId: null,
      category: '其他',
      color: '#E26345',
      status: 'active',
      milestones: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...(g as object),
    })) as unknown as Goal[],
    habits: Array.isArray(raw.habits) ? raw.habits.filter(h => h && typeof h.title === 'string' && Array.isArray(h.dates)) : [],
    trash: Array.isArray(raw.trash) ? raw.trash.filter(t => t && typeof t.title === 'string' && typeof t.deletedAt === 'string') : [],
    dailyPicks: Array.isArray(raw.dailyPicks) ? raw.dailyPicks.filter(p => p && Array.isArray(p.taskIds)) : [],
    focusSessions: Array.isArray(raw.focusSessions) ? raw.focusSessions : [],
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
    meta: {
      createdAt: raw.meta?.createdAt || new Date().toISOString(),
      lastOpenedAt: new Date().toISOString(),
    },
  };
}

export function getGoalProgress(goal: Goal): number {
  if (goal.status === 'completed') return 100;
  if (!goal.milestones.length) return 0;
  const done = goal.milestones.filter((m) => m.done).length;
  return Math.round((done / goal.milestones.length) * 100);
}

export function describeGoalRange(goal: Goal): string {
  const fmt = (d: string) => {
    const date = parseDateStr(d);
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  };
  const sameYear = parseDateStr(goal.startDate).getFullYear() === parseDateStr(goal.targetDate).getFullYear();
  if (sameYear) return `${fmt(goal.startDate)} – ${fmt(goal.targetDate)}`;
  return `${parseDateStr(goal.startDate).getFullYear()}年${fmt(goal.startDate)} – ${parseDateStr(goal.targetDate).getFullYear()}年${fmt(goal.targetDate)}`;
}

export function createGoalDefaults(type: 'long' | 'short'): Partial<Goal> {
  const today = todayStr();
  return {
    type,
    title: '',
    description: '',
    parentId: null,
    category: type === 'long' ? '事业' : '学习',
    color: type === 'long' ? '#E26345' : '#D29A3A',
    startDate: today,
    targetDate: type === 'long' ? addMonthsStr(today, 6) : addMonthsStr(today, 1),
    status: 'active',
    milestones: [],
  };
}

export function nextYearDate(dateStr: string): string {
  return addYearsStr(dateStr, 1);
}
