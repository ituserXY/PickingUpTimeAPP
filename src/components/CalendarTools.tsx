import {useRef} from 'react';
import {useAppStore,uid} from '../store/useAppStore';
import {isNativeMobile} from '../lib/storage';
import {todayStr} from '../lib/date';
import type {CalendarEvent} from '../types';

export async function download(name:string,text:string,mime:string) {
  if(isNativeMobile()){
    const {Filesystem,Directory,Encoding}=await import('@capacitor/filesystem');
    const {Share}=await import('@capacitor/share');
    const {uri}=await Filesystem.writeFile({path:name,data:text,directory:Directory.Cache,encoding:Encoding.UTF8});
    await Share.share({files:[uri],title:name});
    return;
  }
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([text],{type:mime+';charset=utf-8'}));
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
export function CalendarTools() {
  const input=useRef<HTMLInputElement>(null);
  const s=useAppStore.getState();
  const error=()=>s.addToast({type:'warning',title:'日历操作未完成，请检查文件或分享权限'});
  const load=async(file:File)=>{
    if(file.size>2_000_000) return s.addToast({type:'warning',title:'请使用小于 2 MB 的日历文件'});
    const {readCalendar}=await import('../lib/ics');
    const {result,skipped}=readCalendar(await file.text());
    const signature=(e:Partial<CalendarEvent>)=>JSON.stringify([e.title,e.date,e.startTime,e.endTime,e.location,e.notes]);
    const seen=new Set(s.data.events.map(signature));
    const items=result.filter(e=>{const k=signature(e);if(seen.has(k))return false;seen.add(k);return true;});
    const message='重复 '+(result.length-items.length)+' 项，跳过重复规则、跨天或无法解析的日程 '+skipped+' 项。';
    if(!items.length || items.length>1000) return s.addToast({type:'info',title:items.length?'每次最多导入 1000 项':'没有可导入的新日程',message});
    s.askConfirm({title:'导入 '+items.length+' 项日程？',message,confirmLabel:'导入',onConfirm:()=>{
      const now=new Date().toISOString();
      const current=useAppStore.getState();
      if(current.user?.id!==s.user?.id || current.data.events!==s.data.events) return error();
      const entries=items.map(e=>({...e,id:uid('event'),color:'#D66747',createdAt:now,updatedAt:now,goalId:null} as CalendarEvent));
      useAppStore.setState({data:{...current.data,events:[...current.data.events,...entries]}});
      s.setCalendarDate(entries[0].date);
      s.addToast({type:'success',title:'已导入 '+entries.length+' 项日程'});
    }});
  };
  return <div className="calendar-tools">
    <span>月视图拖动待办或日程改期，周视图拖动日程调整时间</span>
    <input hidden type="file" ref={input} accept=".ics,text/calendar" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void load(f).catch(error);}}/>
    <button className="link-btn" onClick={()=>input.current?.click()}>导入 ICS</button>
    <button className="link-btn" onClick={()=>void import('../lib/ics').then(m=>download('拾光-'+todayStr()+'.ics',m.exportCalendar(useAppStore.getState().data.events),'text/calendar')).catch(error)}>导出 ICS</button>
  </div>;
}
