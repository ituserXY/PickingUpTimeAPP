import { Report } from '../components/Insights';
import { useMemo, useState } from 'react';
import {
  CircleCheck,
  Flame,
  FolderKanban,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { addDays, startOfWeek, subDays } from 'date-fns';
import { useAppStore } from '../store/useAppStore';
import {
  getActiveStreak,
  getCompletedOn,
  getDaySeries,
  getFocusMinutesOn,
  getGoalSummary,
} from '../lib/analytics';
import {
  daysLeftLabel,
  formatDateShort,
  getRecentDays,
  humanDuration,
  humanDurationShort,
  todayStr,
  toDateStr,
} from '../lib/date';
import { PRIORITY_META, PRIORITY_OPTIONS } from '../lib/constants';
import { getGoalProgress } from '../lib/seed';
import { AreaChart, BarChart, DonutChart, Heatmap } from '../components/charts';
import { EmptyState } from '../components/EmptyState';

const WEEKDAY_CHAR = ['日', '一', '二', '三', '四', '五', '六'];
const HEATMAP_WEEKS = 16;

export function StatsPage() {
  const data = useAppStore((s) => s.data);
  const openGoalDetail = useAppStore((s) => s.openGoalDetail);
  const [period, setPeriod] = useState<7 | 14>(7);
  const today = todayStr();
  const now = new Date();

  const dates = useMemo(() => getRecentDays(period, now), [period]);
  const series = useMemo(() => getDaySeries(data, dates, today), [data, dates, today]);

  const totalCompleted = series.reduce((s, p) => s + p.completed, 0);
  const totalFocus = series.reduce((s, p) => s + p.focusMinutes, 0);
  const avgCompleted = period > 0 ? Math.round((totalCompleted / period) * 10) / 10 : 0;
  const avgFocus = Math.round(totalFocus / period);
  const streak = getActiveStreak(data, today);
  const goalSummary = getGoalSummary(data.goals);

  const barData = series.map((p) => ({
    label: period === 7 ? `周${WEEKDAY_CHAR[new Date(p.date.replace(/-/g, '/')).getDay()]}` : p.label,
    value: p.completed,
    highlight: p.isToday,
  }));
  const areaData = series.map((p) => ({
    label: period === 7 ? `周${WEEKDAY_CHAR[new Date(p.date.replace(/-/g, '/')).getDay()]}` : p.label,
    value: p.focusMinutes,
  }));

  // Priority distribution of pending tasks
  const pendingTasks = useMemo(() => data.tasks.filter((t) => !t.completed), [data.tasks]);
  const donutData = useMemo(
    () =>
      PRIORITY_OPTIONS.map((p) => ({
        label: p === 'none' ? '无优先级' : `${PRIORITY_META[p].label}优先级`,
        value: pendingTasks.filter((t) => t.priority === p).length,
        color: PRIORITY_META[p].color,
      })).filter((d) => d.value > 0),
    [pendingTasks],
  );

  // Active goals
  const activeGoals = useMemo(
    () => data.goals.filter((g) => g.status === 'active').sort((a, b) => getGoalProgress(b) - getGoalProgress(a)).slice(0, 5),
    [data.goals],
  );

  // Heatmap
  const heatmap = useMemo(() => {
    const currentWeekStart = startOfWeek(now, { weekStartsOn: 1 });
    const gridStart = subDays(currentWeekStart, (HEATMAP_WEEKS - 1) * 7);
    const cells: { date: string; level: 0 | 1 | 2 | 3 | 4; detail: string }[] = [];
    const monthLabels: string[] = [];
    let prevMonth = -1;
    for (let w = 0; w < HEATMAP_WEEKS; w++) {
      const monday = addDays(gridStart, w * 7);
      const month = monday.getMonth();
      monthLabels.push(month !== prevMonth ? `${month + 1}月` : '');
      prevMonth = month;
      for (let d = 0; d < 7; d++) {
        const date = addDays(monday, d);
        const ds = toDateStr(date);
        if (ds > today) {
          cells.push({ date: ds, level: 0, detail: `${formatDateShort(ds)} · 尚未到来` });
          continue;
        }
        const completed = getCompletedOn(data.tasks, ds).length;
        const focus = getFocusMinutesOn(data.focusSessions, ds);
        const score = completed * 2 + focus / 30;
        const level: 0 | 1 | 2 | 3 | 4 = score === 0 ? 0 : score <= 1.5 ? 1 : score <= 3 ? 2 : score <= 5 ? 3 : 4;
        cells.push({
          date: ds,
          level,
          detail: `${formatDateShort(ds)} 周${WEEKDAY_CHAR[date.getDay()]} · 完成 ${completed} 项 · 专注 ${focus} 分钟`,
        });
      }
    }
    return { cells, monthLabels };
  }, [data.tasks, data.focusSessions, now, today]);

  // Insights
  const insights = useMemo(() => {
    const bestFocus = [...series].sort((a, b) => b.focusMinutes - a.focusMinutes)[0];
    const bestDone = [...series].sort((a, b) => b.completed - a.completed)[0];
    const periodStart = toDateStr(dates[0]);

    // Top list by completed tasks in period
    const listCounts = new Map<string, number>();
    let onTime = 0;
    let withDue = 0;
    for (const t of data.tasks) {
      if (!t.completed || !t.completedAt) continue;
      const doneDate = toDateStr(new Date(t.completedAt));
      if (doneDate < periodStart || doneDate > today) continue;
      listCounts.set(t.listId, (listCounts.get(t.listId) || 0) + 1);
      if (t.dueDate) {
        withDue += 1;
        if (doneDate <= t.dueDate) onTime += 1;
      }
    }
    let topListId = '';
    let topListCount = 0;
    for (const [id, count] of listCounts.entries()) {
      if (count > topListCount) {
        topListId = id;
        topListCount = count;
      }
    }
    const topList = data.lists.find((l) => l.id === topListId);
    const onTimeRate = withDue > 0 ? Math.round((onTime / withDue) * 100) : null;

    return {
      bestFocusDay: bestFocus && bestFocus.focusMinutes > 0 ? `周${WEEKDAY_CHAR[new Date(bestFocus.date.replace(/-/g, '/')).getDay()]}` : '—',
      bestFocusValue: bestFocus && bestFocus.focusMinutes > 0 ? `${bestFocus.focusMinutes} 分钟` : '暂无专注记录',
      bestDoneDay: bestDone && bestDone.completed > 0 ? `周${WEEKDAY_CHAR[new Date(bestDone.date.replace(/-/g, '/')).getDay()]}` : '—',
      bestDoneValue: bestDone && bestDone.completed > 0 ? `完成 ${bestDone.completed} 项` : '暂无完成记录',
      topListName: topList ? topList.name : '—',
      topListColor: topList?.color || 'var(--ink-4)',
      topListValue: topList ? `${topListCount} 项已完成` : '暂无完成记录',
      onTimeRate,
      onTimeValue: onTimeRate === null ? '—' : `${onTimeRate}%`,
      onTimeSub: withDue > 0 ? `${onTime} / ${withDue} 项带截止日期` : '暂无带截止日期的完成项',
    };
  }, [series, data.tasks, data.lists, dates, today]);

  return (
    <div className="page stats-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">INSIGHTS &amp; REVIEW</div>
          <h1>数据统计</h1>
          <p className="page-sub">看见自己的节奏，比盲目努力更重要。所有数据都来自你在拾光里的真实记录。</p>
        </div>
        <div className="page-head-actions">
          <div className="segmented period-seg">
            <button className={period === 7 ? 'active' : ''} onClick={() => setPeriod(7)}>
              近 7 天
            </button>
            <button className={period === 14 ? 'active' : ''} onClick={() => setPeriod(14)}>
              近 14 天
            </button>
          </div>
        </div>
      </div>

      <Report days={period}/>
      <div className="today-stats-row">
        <div className="stat-card static">
          <span className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
            <CircleCheck size={20} />
          </span>
          <span className="stat-info">
            <span className="stat-label">完成任务</span>
            <span className="stat-value num">
              {totalCompleted}
              <small>项</small>
            </span>
            <span className="stat-foot">日均 {avgCompleted} 项</span>
          </span>
        </div>
        <div className="stat-card static">
          <span className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
            <Timer size={20} />
          </span>
          <span className="stat-info">
            <span className="stat-label">专注时长</span>
            <span className="stat-value num">
              {totalFocus}
              <small>分钟</small>
            </span>
            <span className="stat-foot">日均 {humanDurationShort(avgFocus)} · {humanDuration(totalFocus)}</span>
          </span>
        </div>
        <div className="stat-card static">
          <span className="stat-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)' }}>
            <Flame size={20} />
          </span>
          <span className="stat-info">
            <span className="stat-label">连续记录</span>
            <span className="stat-value num">
              {streak}
              <small>天</small>
            </span>
            <span className="stat-foot">{streak > 0 ? '每天一点点，复利很惊人' : '今天完成一件小事即可点亮'}</span>
          </span>
        </div>
        <div className="stat-card static">
          <span className="stat-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
            <Target size={20} />
          </span>
          <span className="stat-info">
            <span className="stat-label">目标平均进度</span>
            <span className="stat-value num">
              {goalSummary.avgProgress}
              <small>%</small>
            </span>
            <span className="stat-foot">
              {goalSummary.activeLong + goalSummary.activeShort} 个进行中 · {goalSummary.completed} 个已达成
            </span>
          </span>
        </div>
      </div>

      <div className="stats-grid">
        <section className="card card-pad chart-card">
          <div className="chart-head">
            <div>
              <h3>完成任务趋势</h3>
              <p>每天实际完成的待办数量</p>
            </div>
            <span className="chip accent">合计 {totalCompleted} 项</span>
          </div>
          <BarChart data={barData} unit=" 项" />
        </section>

        <section className="card card-pad chart-card">
          <div className="chart-head">
            <div>
              <h3>专注时长趋势</h3>
              <p>每天累计的深度专注分钟数</p>
            </div>
            <span className="chip info">日均 {avgFocus} 分钟</span>
          </div>
          <AreaChart data={areaData} color="#4472a3" unit=" 分钟" />
        </section>

        <section className="card card-pad chart-card heatmap-card">
          <div className="chart-head">
            <div>
              <h3>行动热力图</h3>
              <p>过去 {HEATMAP_WEEKS} 周，每格代表一天的完成与专注活跃度</p>
            </div>
            <span className="chip">持续积累</span>
          </div>
          <Heatmap cells={heatmap.cells} weeks={HEATMAP_WEEKS} monthLabels={heatmap.monthLabels} />
        </section>

        <section className="card card-pad chart-card">
          <div className="chart-head">
            <div>
              <h3>待办优先级分布</h3>
              <p>当前未完成待办的优先级构成</p>
            </div>
          </div>
          {pendingTasks.length > 0 ? (
            <div className="donut-layout">
              <DonutChart data={donutData} centerLabel={String(pendingTasks.length)} centerSub="项待进行" />
              <div className="donut-legend">
                {donutData.map((d) => (
                  <div key={d.label} className="donut-legend-row">
                    <span className="dl-dot" style={{ background: d.color }} />
                    <span className="dl-label">{d.label}</span>
                    <span className="dl-count num">{d.value}</span>
                    <span className="dl-pct num">{Math.round((d.value / pendingTasks.length) * 100)}%</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState compact icon={<CircleCheck size={22} />} title="没有待完成的待办" description="所有待办都已完成，去享受一段休息吧。" />
          )}
        </section>

        <section className="card card-pad chart-card">
          <div className="chart-head">
            <div>
              <h3>目标推进进度</h3>
              <p>进行中的目标完成度一览</p>
            </div>
          </div>
          {activeGoals.length > 0 ? (
            <div className="stats-goals">
              {activeGoals.map((g) => {
                const p = getGoalProgress(g);
                const days = daysLeftLabel(g.targetDate, today);
                return (
                  <button key={g.id} className="stats-goal-row" onClick={() => openGoalDetail(g.id)}>
                    <span className="sgr-dot" style={{ background: g.color }} />
                    <span className="sgr-main">
                      <span className="sgr-top">
                        <span className="sgr-title">{g.title}</span>
                        <span className="sgr-type">{g.type === 'long' ? '长期' : '阶段'}</span>
                      </span>
                      <span className="sgr-bar">
                        <i style={{ width: `${p}%`, background: g.color }} />
                      </span>
                    </span>
                    <span className="sgr-right">
                      <strong className="num" style={{ color: g.color }}>
                        {p}%
                      </strong>
                      <em className={days.tone}>{days.tone === 'danger' ? '已逾期' : days.tone === 'warning' && days.text === '今天截止' ? '今天' : `剩 ${Math.max(0, parseInt(days.text.replace(/\D/g, ''), 10) || 0)} 天`}</em>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <EmptyState compact icon={<Target size={22} />} title="暂无进行中的目标" description="在目标规划页创建一个目标，这里会展示它的推进情况。" />
          )}
        </section>

        <section className="card card-pad chart-card insights-card">
          <div className="chart-head">
            <div>
              <h3>
                <Sparkles size={17} style={{ color: 'var(--accent)' }} /> 效率洞察
              </h3>
              <p>根据最近 {period} 天的记录自动总结</p>
            </div>
          </div>
          <div className="insights-grid">
            <div className="insight-tile">
              <span className="it-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
                <Timer size={18} />
              </span>
              <div className="it-body">
                <span className="it-label">最专注的一天</span>
                <strong className="it-value">{insights.bestFocusDay}</strong>
                <span className="it-sub">{insights.bestFocusValue}</span>
              </div>
            </div>
            <div className="insight-tile">
              <span className="it-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
                <TrendingUp size={18} />
              </span>
              <div className="it-body">
                <span className="it-label">最高效的一天</span>
                <strong className="it-value">{insights.bestDoneDay}</strong>
                <span className="it-sub">{insights.bestDoneValue}</span>
              </div>
            </div>
            <div className="insight-tile">
              <span className="it-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)' }}>
                <FolderKanban size={18} />
              </span>
              <div className="it-body">
                <span className="it-label">最常完成的清单</span>
                <strong className="it-value">
                  {insights.topListName !== '—' && <span className="chip-dot" style={{ background: insights.topListColor, display: 'inline-block', marginRight: 6 }} />}
                  {insights.topListName}
                </strong>
                <span className="it-sub">{insights.topListValue}</span>
              </div>
            </div>
            <div className="insight-tile">
              <span className="it-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
                <CircleCheck size={18} />
              </span>
              <div className="it-body">
                <span className="it-label">按时完成率</span>
                <strong className="it-value num">{insights.onTimeValue}</strong>
                <span className="it-sub">{insights.onTimeSub}</span>
              </div>
            </div>
          </div>
          <div className="insights-note">
            {totalCompleted === 0 && totalFocus === 0
              ? '这段时间还没有记录。完成一项待办或开始一轮专注，这里就会生成属于你的洞察。'
              : `最近 ${period} 天你完成了 ${totalCompleted} 项待办、专注了 ${totalFocus} 分钟。${streak >= 3 ? `已经连续 ${streak} 天保持进展，节奏很稳。` : '继续保持每天完成一件小事的节奏。'}`}
          </div>
        </section>
      </div>
    </div>
  );
}
