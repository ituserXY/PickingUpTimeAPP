import { useMemo } from 'react';
import { Coffee, ListTodo, Pause, Play, RotateCcw, SkipForward, Timer, Volume2 } from 'lucide-react';
import { useAppStore, focusDuration, type FocusMode } from '../store/useAppStore';
import { compareTasksByUrgency, getFocusMinutesOn, getFocusSessionsOn } from '../lib/analytics';
import { formatDateShort, getWeekDays, relativeTimeFromNow, todayStr, toDateStr } from '../lib/date';
import { PRIORITY_META } from '../lib/constants';
import { ProgressRing } from '../components/ProgressRing';
import { EmptyState } from '../components/EmptyState';
import { useIsMobile } from '../hooks/useIsMobile';

const MODE_META: Record<FocusMode, { label: string; color: string; ready: string; running: string }> = {
  focus: { label: '专注', color: '#F08A62', ready: '准备好，开始专注', running: '专注中 · 保持节奏' },
  shortBreak: { label: '小憩', color: '#7FCDB3', ready: '起身伸展一下', running: '小憩中 · 放松眼睛' },
  longBreak: { label: '长休', color: '#8FB8E8', ready: '好好休息一会儿', running: '长休中 · 恢复能量' },
};

export function FocusPage() {
  const isMobile = useIsMobile();
  const data = useAppStore((s) => s.data);
  const focus = useAppStore((s) => s.focus);
  const startFocus = useAppStore((s) => s.startFocus);
  const pauseFocus = useAppStore((s) => s.pauseFocus);
  const resetFocus = useAppStore((s) => s.resetFocus);
  const setFocusMode = useAppStore((s) => s.setFocusMode);
  const setFocusTask = useAppStore((s) => s.setFocusTask);
  const skipFocus = useAppStore((s) => s.skipFocus);

  const today = todayStr();
  const now = new Date();
  const settings = data.settings;
  const meta = MODE_META[focus.mode];
  const duration = focusDuration(focus.mode, settings);
  const remaining = Math.max(0, focus.remaining);
  const ringValue = Math.max(0, Math.min(100, (remaining / duration) * 100));
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const timeText = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const todayTasks = useMemo(
    () =>
      data.tasks
        .filter((t) => !t.completed && t.dueDate && t.dueDate <= today)
        .sort(compareTasksByUrgency),
    [data.tasks, today],
  );
  const taskOptions = useMemo(() => {
    const list = todayTasks.slice(0, 8);
    if (focus.taskId && !list.some((t) => t.id === focus.taskId)) {
      const current = data.tasks.find((t) => t.id === focus.taskId);
      if (current) return [current, ...list];
    }
    return list;
  }, [todayTasks, focus.taskId, data.tasks]);

  const currentTask = focus.taskId ? data.tasks.find((t) => t.id === focus.taskId) : null;
  const todaySessions = useMemo(() => getFocusSessionsOn(data.focusSessions, today), [data.focusSessions, today]);
  const todayMinutes = getFocusMinutesOn(data.focusSessions, today);
  const goalMinutes = Math.max(1, settings.dailyGoalMinutes);
  const goalPercent = Math.min(100, Math.round((todayMinutes / goalMinutes) * 100));

  const weekDays = useMemo(() => getWeekDays(now, settings.weekStart), [settings.weekStart]);
  const weekSeries = useMemo(
    () =>
      weekDays.map((d) => {
        const ds = toDateStr(d);
        return { date: ds, label: ['日', '一', '二', '三', '四', '五', '六'][d.getDay()], minutes: getFocusMinutesOn(data.focusSessions, ds), isToday: ds === today };
      }),
    [weekDays, data.focusSessions, today],
  );
  const weekTotal = weekSeries.reduce((sum, p) => sum + p.minutes, 0);
  const weekMax = Math.max(30, ...weekSeries.map((p) => p.minutes));

  const recentSessions = useMemo(
    () => data.focusSessions.filter((s) => s.mode === 'focus').sort((a, b) => b.endedAt.localeCompare(a.endedAt)).slice(0, 5),
    [data.focusSessions],
  );

  const cycleFilled = focus.cycle === 0 ? 0 : focus.cycle % 4 === 0 ? 4 : focus.cycle % 4;
  const roundNumber = todaySessions.length + (focus.mode === 'focus' && !focus.running ? 1 : 0);

  return (
    <div className="page focus-page">
      <div className="batch-tools">
        {window.shiguang?.toggleMini && <button className="link-btn" onClick={() => window.shiguang?.toggleMini?.()}>切换迷你悬浮窗</button>}
        {document.fullscreenEnabled && <button className="link-btn" onClick={() => void document.querySelector('.focus-stage')?.requestFullscreen()}>沉浸专注</button>}
      </div>
      <div className="focus-layout">
        <section className="focus-stage">
          <button className="exit-focus" onClick={() => void document.exitFullscreen()}>退出全屏</button>
          <div className="focus-stage-top">
            <div className="focus-modes">
              {(Object.keys(MODE_META) as FocusMode[]).map((m) => (
                <button key={m} className={`focus-mode-btn ${focus.mode === m ? 'active' : ''}`} onClick={() => setFocusMode(m)}>
                  {MODE_META[m].label}
                </button>
              ))}
            </div>
            <div className="focus-round-info">
              <Timer size={14} />
              <span>
                今日已完成 <strong>{todaySessions.length}</strong> 轮专注
              </span>
            </div>
          </div>

          <div className="focus-center">
            <div className="focus-ring-wrap">
              <span className="focus-glow" style={{ background: meta.color }} />
              <ProgressRing value={ringValue} size={isMobile ? 256 : 318} stroke={isMobile ? 8 : 9} color={meta.color} track="rgba(255,255,255,0.11)">
                <div className={`focus-time num ${focus.running ? 'running' : ''}`}>{timeText}</div>
                <div className="focus-mode-label">{focus.running ? meta.running : meta.ready}</div>
                <div className="focus-ring-task" title={currentTask?.title || '自由专注'}>
                  {currentTask ? currentTask.title : '自由专注'}
                </div>
              </ProgressRing>
            </div>

            <div className="focus-controls">
              <button className="focus-side-btn" onClick={resetFocus} title="重置本轮计时" aria-label="重置计时">
                <RotateCcw size={19} />
              </button>
              <button
                className={`focus-main-btn ${focus.running ? 'running' : ''}`}
                onClick={focus.running ? pauseFocus : startFocus}
                title={focus.running ? '暂停 (Space)' : '开始 (Space)'}
                aria-label={focus.running ? '暂停' : '开始'}
              >
                {focus.running ? <Pause size={28} fill="currentColor" /> : <Play size={28} fill="currentColor" style={{ marginLeft: 4 }} />}
              </button>
              <button className="focus-side-btn" onClick={skipFocus} title="跳过当前阶段" aria-label="跳过当前阶段">
                <SkipForward size={19} />
              </button>
            </div>

            <div className="focus-cycle">
              <span className="focus-cycle-label">本轮循环</span>
              {[0, 1, 2, 3].map((i) => (
                <i key={i} className={`focus-cycle-dot ${i < cycleFilled ? 'filled' : ''}`} />
              ))}
              <span className="focus-cycle-text">{cycleFilled} / 4 · 完成后进入长休息</span>
            </div>
          </div>

          <div className="focus-stage-foot">
            <div className="focus-task-select">
              <label htmlFor="focus-task-select">
                <ListTodo size={14} /> 正在专注
              </label>
              <select
                id="focus-task-select"
                value={focus.taskId || ''}
                onChange={(e) => setFocusTask(e.target.value || null)}
                disabled={focus.running && focus.mode === 'focus'}
                title={focus.running ? '专注进行中，暂停后可切换任务' : '选择本轮专注要推进的待办'}
              >
                <option value="">自由专注（不关联待办）</option>
                {taskOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="focus-stage-note">
              <Volume2 size={14} /> 计时结束时将发送桌面通知提醒你
            </div>
          </div>
        </section>

        <aside className="focus-side">
          <div className="card card-pad focus-today-card">
            <div className="section-head">
              <h3>
                <Timer size={17} /> 今日专注
              </h3>
              <span className="chip accent">第 {Math.max(1, roundNumber)} 轮</span>
            </div>
            <div className="focus-today-main">
              <strong className="num">{todayMinutes}</strong>
              <span>
                / {goalMinutes} 分钟
              </span>
            </div>
            <div className="focus-goal-bar">
              <i style={{ width: `${goalPercent}%` }} />
            </div>
            <div className="focus-today-meta">
              {goalPercent >= 100 ? '今日专注目标已达成，太棒了！' : `距离今日目标还差 ${Math.max(0, goalMinutes - todayMinutes)} 分钟`}
            </div>
            <div className="focus-mini-stats">
              <div>
                <strong className="num">{todaySessions.length}</strong>
                <span>完成轮数</span>
              </div>
              <div>
                <strong className="num">{goalPercent}%</strong>
                <span>目标达成</span>
              </div>
              <div>
                <strong className="num">{weekTotal}</strong>
                <span>本周分钟</span>
              </div>
            </div>
            <div className="focus-week-bars">
              {weekSeries.map((p) => (
                <div key={p.date} className={`fwb-col ${p.isToday ? 'today' : ''}`} title={`${formatDateShort(p.date)} · ${p.minutes} 分钟`}>
                  <div className="fwb-track">
                    <i style={{ height: `${p.minutes > 0 ? Math.max(8, Math.round((p.minutes / weekMax) * 100)) : 0}%` }} />
                  </div>
                  <span>{p.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card card-pad focus-tasks-card">
            <div className="section-head">
              <h3>
                <ListTodo size={17} /> 选择要推进的待办
              </h3>
              <span className="count-badge">{todayTasks.length} 项</span>
            </div>
            {todayTasks.length === 0 ? (
              <EmptyState compact icon={<Coffee size={22} />} title="今天没有待推进的待办" description="可以直接开始自由专注，或者先去添加一项今日待办。" />
            ) : (
              <div className="focus-task-list">
                <button className={`focus-task-item ${!focus.taskId ? 'active' : ''}`} onClick={() => setFocusTask(null)}>
                  <span className="fti-radio" />
                  <span className="fti-body">
                    <span className="fti-title">自由专注</span>
                    <span className="fti-meta">不关联具体待办，专注于当下</span>
                  </span>
                </button>
                {todayTasks.slice(0, 7).map((t) => {
                  const p = PRIORITY_META[t.priority];
                  return (
                    <button
                      key={t.id}
                      className={`focus-task-item ${focus.taskId === t.id ? 'active' : ''}`}
                      onClick={() => setFocusTask(t.id)}
                      disabled={focus.running && focus.mode === 'focus'}
                    >
                      <span className="fti-radio" />
                      <span className="fti-body">
                        <span className="fti-title">{t.title}</span>
                        <span className="fti-meta">
                          <span style={{ color: p.color }}>
                            <i className="chip-dot" style={{ background: p.color, display: 'inline-block', marginRight: 4 }} />
                            {p.label}
                          </span>
                          {t.dueTime && <span>{t.dueTime}</span>}
                          {t.dueDate && t.dueDate < today && <span className="text-danger">已逾期</span>}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card card-pad focus-recent-card">
            <div className="section-head">
              <h3>最近专注记录</h3>
            </div>
            {recentSessions.length > 0 ? (
              <div className="focus-recent-list">
                {recentSessions.map((s) => (
                  <div key={s.id} className="focus-recent-item">
                    <span className="fri-icon">
                      <Timer size={14} />
                    </span>
                    <span className="fri-body">
                      <span className="fri-title">{s.taskTitle}</span>
                      <span className="fri-meta">{relativeTimeFromNow(s.endedAt)}</span>
                    </span>
                    <span className="fri-min num">{s.minutes}m</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="sa-empty">完成第一轮专注后，记录会出现在这里。</div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
