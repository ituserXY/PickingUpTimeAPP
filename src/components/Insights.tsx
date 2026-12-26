import {useState} from 'react';
import {useAppStore} from '../store/useAppStore';
import {diffCalendarDays,todayStr,addDaysStr,toDateStr} from '../lib/date';
import {getGoalProgress} from '../lib/seed';
import {Assistant} from './Assistant';
import {download} from './CalendarTools';

export function Roadmap(){
  const data=useAppStore(s=>s.data);
  const s=useAppStore.getState();
  const goals=data.goals.filter(g=>g.status==='active').sort((a,b)=>a.targetDate.localeCompare(b.targetDate));
  const [selected,pick]=useState('');
  const g=goals.find(g=>g.id===selected)||goals[0];
  if(!g) return null;
  const todo=data.tasks.filter(t=>t.goalId===g.id);
  const done=todo.filter(t=>t.completed).length;
  const progress=g.milestones.length?getGoalProgress(g):Math.round(100*done/Math.max(1,todo.length));
  const left=diffCalendarDays(g.targetDate);
  const span=Math.max(1,diffCalendarDays(g.targetDate,g.startDate));
  const pace=Math.min(100,Math.max(0,Math.round(100*(span-left)/span)));
  const next=g.milestones.find(m=>!m.done)?.title||todo.find(t=>!t.completed)?.title;
  return <section className="v-panel roadmap">
    <div className="v-head"><h3>目标进度</h3>
      <select aria-label="选择分析目标" className="input" value={g.id} onChange={e=>pick(e.target.value)}>
        {goals.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
      </select></div>
    <div className="v-head"><strong>{progress}% · {g.milestones.length?'里程碑':'关联待办'}</strong>
      <span>{left<0?'逾期 '+(-left)+' 天':'剩余 '+left+' 天'} · {progress<pace?'落后时间进度 '+(pace-progress)+'%':'进度正常'}</span></div>
    <div className="pace"><i style={{width:progress+'%'}}/><b style={{left:pace+'%'}}/></div>
    <p>时间已过 {pace}%　·　关联待办完成 {done}/{todo.length}　·　{next?'下一步 '+next:'可添加新的行动计划'}</p>
    <div className="batch-tools">
      <button className="link-btn" onClick={()=>s.openTaskModal(null,{goalId:g.id,dueDate:todayStr(),title:next||''})}>＋ 安排今日行动</button>
      <button className="link-btn" onClick={()=>s.openGoalDetail(g.id)}>查看里程碑</button>
    </div>
  </section>;
}

export function Report({days}:{days:number}){
  const data=useAppStore(s=>s.data);
  const today=todayStr();
  const [range,setRange]=useState('period');
  const from=range==='year'?today.slice(0,4)+'-01-01':range==='month'?today.slice(0,7)+'-01':addDaysStr(today,1-days);
  const inRange=(date:string)=>date>=from&&date<=today;
  const completed=data.tasks.filter(t=>t.completed&&t.completedAt&&inRange(toDateStr(new Date(t.completedAt))));
  const minutes=data.focusSessions.filter(f=>f.mode==='focus'&&inRange(toDateStr(new Date(f.startedAt)))).reduce((sum,f)=>sum+f.minutes,0);
  const habits=(data.habits||[]).map(h=>({...h,count:h.dates.filter(inRange).length}));
  const hits=habits.reduce((n,h)=>n+h.count,0);
  const behind=data.tasks.filter(t=>!t.completed&&t.dueDate&&t.dueDate<today).length;
  const summary=from+' 至 '+today+'，完成 '+completed.length+' 项待办，专注 '+minutes+' 分钟，习惯打卡 '+hits+' 次，当前逾期 '+behind+' 项。';
  const advice=behind?'先处理逾期待办，为仍需完成的事项重新安排日期。':minutes?'下一次专注前，先选好今日最重要的任务。':'选择一件待办，试着完成一次专注。';
  const file=[summary,advice,...habits.map(h=>h.title+' · '+h.count+' 次'),...completed.map(t=>'✓ '+t.title)].join('\n');
  return <section className="v-panel report">
    <div className="v-head"><h3>复盘报告</h3><select className="input" aria-label="报告范围" value={range} onChange={e=>setRange(e.target.value)}>
      <option value="period">近 {days} 天</option><option value="month">本月</option><option value="year">今年</option></select></div>
    <p>{summary}</p><p>{advice}</p>
    {habits.map(h=><div className="habit-report" key={h.id}><span>{h.title}</span>
      <progress value={h.count} max={diffCalendarDays(today,from)+1}/><small>{h.count} 天</small></div>)}
    <Assistant key={summary} summary={summary}/>
    <button className="link-btn" onClick={()=>void download('拾光复盘-'+from+'.txt',file,'text/plain').catch(()=>useAppStore.getState().addToast({type:'warning',title:'导出未完成'}))}>导出报告和完成清单 ↓</button>
  </section>;
}
