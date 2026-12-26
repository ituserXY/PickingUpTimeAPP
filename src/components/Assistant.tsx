import {useState} from 'react';
import {Sparkles} from 'lucide-react';
import {uid,useAppStore} from '../store/useAppStore';
import {generatePlan} from '../lib/cloud';
import type {Task} from '../types';

function localSteps(title:string){
  const topic=title.slice(0,45);
  if(/会议|开会|评审/.test(topic)) return ['确定议题和参会人','整理资料并发送邀请','记录决议和待办','会后确认负责人和截止日期'];
  if(/读书|阅读|学习/.test(topic)) return ['选定学习范围','完成第一轮学习并标记疑问','不看资料复述三个要点','安排一次复习'];
  return ['明确「'+topic+'」的交付标准','准备资料，列出需要确认的问题','完成初稿或第一次执行','核对结果，提交并记录反馈'];
}
export function Assistant({task,summary}:{task?:Task;summary?:string}) {
  const token=useAppStore(s=>s.token);
  const [busy,setBusy]=useState(false);
  const [answer,setAnswer]=useState('');
  const [error,setError]=useState('');
  const input=task?.title||summary||'';
  const run=async()=>{
    if(!token) return;
    setBusy(true);setError('');
    try {
      const r=await generatePlan(token,task?'steps':'review',input);
      if(useAppStore.getState().token===token)setAnswer(r.answer);
    } catch(e){setError(e instanceof Error?e.message:'请求失败');}
    finally { setBusy(false); }
  };
  const apply=()=>{
    const s=useAppStore.getState();
    const current=s.data.tasks.find(t=>t.id===task?.id);
    if(!current || current.title!==input) return;
    const existing=new Set(current.subtasks.map(st=>st.title));
    const steps=[...new Set(answer.split('\n').map(t=>t.replace(/^\s*(?:[-*•]|\d+[.、)）])\s*/,'').trim().slice(0,120)))]
      .filter(t=>t&&!existing.has(t)).slice(0,8);
    if(steps.length) s.updateTask(current.id,{subtasks:[...current.subtasks,...steps.map(title=>({title,id:uid('sub'),done:false}))]});
    setAnswer('');
    s.addToast({type:'info',title:'新增 '+steps.length+' 项子任务'});
  };
  return <details className="assistant">
    <summary><Sparkles size={15}/> {task?'智能拆解任务':'AI 复盘建议'}</summary>
    <p>{token?'点击 AI 生成后，仅将'+(task?'任务标题':'本页汇总数字')+'发送给服务器配置的模型。':'登录并配置模型服务后可使用 AI。'}</p>
    <div className="batch-tools">
      {task && <button className="link-btn" disabled={busy} onClick={()=>{setError('');setAnswer(localSteps(input).join('\n'));}}>本地模板</button>}
      <button className="btn btn-secondary btn-sm" disabled={!token||busy} onClick={run}>{busy?'生成中…':'AI 生成'}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {answer && (task ? <><textarea aria-label="待采用的子任务" className="input" rows={5} value={answer} onChange={e=>setAnswer(e.target.value)}/>
      <button className="link-btn" onClick={apply}>按行追加子任务</button></> : <p className="answer">{answer}</p>)}
  </details>;
}
