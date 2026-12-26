import { useEffect, useState } from 'react';
import { registerPlugin } from '@capacitor/core';
import { isNativeMobile } from '../lib/storage';
import { todayStr } from '../lib/date';
import { useAppStore } from '../store/useAppStore';

const planner = registerPlugin<{
  update(value:{date:string;items:string}):Promise<void>;
  status():Promise<{enabled:boolean;supported:boolean}>;
  setLock(value:{enabled:boolean}):Promise<void>;
}>('Planner');

function refresh() {
  const state=useAppStore.getState();
  if(!state.hydrated) return;
  const date=todayStr();
  const rows=state.data.tasks.filter(t=>!t.completed && t.dueDate===date)
    .sort((a,b)=>(a.dueTime||'99').localeCompare(b.dueTime||'99'))
    .map(t=>({id:t.id,title:(t.dueTime ? t.dueTime+'  ':'')+t.title}));
  window.shiguang?.boardItems?.(rows);
  if(isNativeMobile()) void planner.update({date,items:rows.slice(0,4).map(r=>'○ '+r.title.slice(0,28)).join('\n')||'今日待办已完成'}).catch(console.warn);
}
export function useDevices() {
  const tasks=useAppStore(s=>s.data.tasks);
  useEffect(()=>{
    if(!window.shiguang && !isNativeMobile()) return;
    refresh();
    const timer=setInterval(refresh,60000);
    const off=window.shiguang?.onBoardDone?.(id=>{
      const s=useAppStore.getState();
      if(s.data.tasks.some(t=>t.id===id && !t.completed && t.dueDate===todayStr())) s.toggleTask(id);
    });
    return ()=>{clearInterval(timer);off?.();};
  },[tasks]);
}
interface InstallEvent extends Event {prompt:()=>Promise<void>;}
let available:InstallEvent|null=null;
if(typeof window!=='undefined')window.addEventListener('beforeinstallprompt',e=>{
  e.preventDefault(); available=e as InstallEvent;
  window.dispatchEvent(new Event('install-ready'));
});
function InstallCard(){
  const [can,set]=useState(!!available);
  useEffect(()=>{
    const ready=()=>set(true);
    window.addEventListener('install-ready',ready);
    return ()=>window.removeEventListener('install-ready',ready);
  },[]);
  if(window.matchMedia('(display-mode: standalone)').matches) return null;
  return <section className="card plan"><h3>安装拾光</h3>
    {can?<button className="btn btn-secondary" onClick={()=>{void available?.prompt();available=null;set(false);}}>安装到此设备</button>:
      <p>在支持安装的浏览器菜单中选择「安装应用」或「添加到主屏幕」。首次联网加载完成后可离线使用。</p>}</section>;
}
export function DeviceSettings() {
  const [state,set]=useState<{enabled:boolean;supported:boolean}>();
  useEffect(()=>{if(isNativeMobile()) void planner.status().then(set).catch(console.warn);},[]);
  if(window.shiguang) return <section className="card plan"><h3>桌面组件</h3>
    <button className="btn btn-secondary" onClick={()=>window.shiguang?.toggleBoard?.()}>切换今日待办悬浮窗</button>
    <p>可从托盘打开，点击待办即可完成。</p></section>;
  if(!isNativeMobile()) return <InstallCard/>;
  if(!state) return null;
  return <section className="card plan"><h3>应用锁与桌面组件</h3>
    <p>在安卓桌面长按空白处添加拾光组件。启用锁后隐藏组件内容，回到应用时验证生物识别或系统凭据。系统通知仍可能显示标题。</p>
    <button className="btn btn-secondary" disabled={!state.supported} onClick={async()=>{
      try { await planner.setLock({enabled:!state.enabled}); set(await planner.status());refresh(); }
      catch {useAppStore.getState().addToast({type:'warning',title:'验证未完成，应用锁设置未变更'});}
    }}>{!state.supported?'应用锁需要 Android 11 或以上':state.enabled?'关闭应用锁':'启用应用锁'}</button></section>;
}
