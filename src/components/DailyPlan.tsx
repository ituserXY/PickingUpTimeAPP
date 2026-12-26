import { useState } from 'react';
import { Check, Plus, X, Sparkles, CalendarCheck } from 'lucide-react';
import { uid, useAppStore } from '../store/useAppStore';
import { addDaysStr, parseDateStr } from '../lib/date';
import type { AppData } from '../types';

function change(patch: Partial<AppData>) {
  useAppStore.setState(s => ({data: {...s.data, ...patch}}));
}

export function DailyPlan({today}: {today: string}) {
  const data = useAppStore(s => s.data);
  const actions = useAppStore.getState();
  const [name, setName] = useState('');
  const [adding, setAdding] = useState(false);
  const habits = data.habits || [];
  const picks = data.dailyPicks || [];
  const ids = (picks.find(p => p.id === today)?.taskIds || []).filter(id => data.tasks.some(t => t.id === id));
  const options = data.tasks.filter(t => !t.completed && !ids.includes(t.id))
    .sort((a,b) => Number(b.dueDate === today) - Number(a.dueDate === today));
  const choose = (taskIds: string[]) => change({ dailyPicks: [...picks.filter(p => p.id !== today), {id:today,taskIds}] });
  const days = Array.from({length:7}, (_,i) => addDaysStr(today,i-6));
  return <div className="daily-grid">
    <section className="card plan">
      <h3><Sparkles size={17}/>今日三件事 <small>{ids.length} / 3</small></h3>
      {ids.map(id => {
        const t = data.tasks.find(item => item.id === id)!;
        return <div className="plan-line" key={id}>
          <button className="plan-mark" aria-label={'完成 ' + t.title} aria-pressed={t.completed}
            onClick={() => actions.toggleTask(id)}>{t.completed && <Check size={14}/>}</button>
          <button className="plan-name" style={{textDecoration:t.completed?'line-through':'none'}}
            onClick={() => actions.openTaskDetail(id)}>{t.title}</button>
          <button className="plan-x" aria-label="移出今日三件事" onClick={() => choose(ids.filter(i => i !== id))}><X size={15}/></button>
        </div>;
      })}
      {ids.length < 3 && (options.length ?
        <select className="input" aria-label="选择重要待办" value="" onChange={e => choose([...ids,e.target.value])}>
          <option value="" disabled>＋ 从待办中选择今天的重点</option>
          {options.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select> : <button className="link-btn" onClick={() => actions.openTaskModal(null,{dueDate:today})}>＋ 新建今日待办</button>)}
    </section>
    <section className="card plan">
      <h3><CalendarCheck size={17}/>习惯打卡 <small>近 7 天</small>
        <button className="plan-x" aria-label="新建习惯" onClick={() => setAdding(!adding)}><Plus size={17}/></button>
      </h3>
      {habits.map(h => {
        let streak = 0;
        let day = h.dates.includes(today) ? today : addDaysStr(today,-1);
        const dates = new Set(h.dates);
        while (dates.has(day)) { streak++; day = addDaysStr(day,-1); }
        return <div className="plan-line" key={h.id}>
          <span className="plan-name" title={h.title}>{h.title}<small>连续 {streak} 天</small></span>
          <div className="week-dots">{days.map(d => <button key={d} title={d} aria-label={h.title+' '+d}
            aria-pressed={dates.has(d)} onClick={() => change({ habits:habits.map(item => item.id !== h.id ? item :
              {...h, dates: dates.has(d) ? h.dates.filter(v => v !== d) : [...h.dates,d].sort()}) })}>
            {dates.has(d) ? <Check size={13}/> : '日一二三四五六'[parseDateStr(d).getDay()]}</button>)}</div>
          <button className="plan-x" aria-label={'删除习惯 ' + h.title} onClick={() => actions.askConfirm({
            title:'删除习惯', message:'将删除「'+h.title+'」及打卡记录。',tone:'danger',
            onConfirm:() => change({habits:(useAppStore.getState().data.habits || []).filter(item => item.id !== h.id)})
          })}><X size={14}/></button>
        </div>;
      })}
      {(!habits.length || adding) && <form className="plan-line" onSubmit={e => {
        e.preventDefault();
        if (!name.trim()) return;
        change({habits:[...habits,{id:uid('habit'),title:name.trim(),dates:[]}]});
        setName(''); setAdding(false);
      }}>
        <input className="input" placeholder="新习惯，例如睡前阅读" maxLength={32} value={name} onChange={e => setName(e.target.value)}/>
        <button type="submit" className="btn btn-primary btn-sm" disabled={!name.trim()}>添加</button>
      </form>}
    </section>
  </div>;
}
