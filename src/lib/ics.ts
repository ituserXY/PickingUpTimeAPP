import ICAL from 'ical.js';
import {addDaysStr, toDateStr} from './date';
import type {CalendarEvent} from '../types';

export function exportCalendar(events: CalendarEvent[]) {
  const calendar = new ICAL.Component('vcalendar');
  calendar.addPropertyWithValue('prodid','-//Shiguang//Planner 2.0//ZH');
  calendar.addPropertyWithValue('version','2.0');
  for(const e of events) {
    const v = new ICAL.Event();
    v.uid=e.id+'@shiguang';
    v.summary=e.title;
    v.description=e.notes;
    v.location=e.location;
    v.startDate=ICAL.Time.fromString(e.allDay ? e.date : e.date+'T'+(e.startTime||'09:00') + ':00',null);
    v.endDate=ICAL.Time.fromString(e.allDay ? addDaysStr(e.date,1) : e.date+'T'+(e.endTime||e.startTime||'10:00') + ':00',null);
    v.component.addPropertyWithValue('dtstamp',ICAL.Time.fromJSDate(new Date(),true));
    calendar.addSubcomponent(v.component);
  }
  return calendar.toString()+'\r\n';
}

export function readCalendar(text:string) {
  const calendar=new ICAL.Component(ICAL.parse(text.replace(/^\uFEFF/,'')));
  if(calendar.name!=='vcalendar') throw Error('不是有效的日历');
  const result:Partial<CalendarEvent>[]=[];
  let skipped=0;
  const time=(d:Date)=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  for(const c of calendar.getAllSubcomponents('vevent')){
    try {
      const ev=new ICAL.Event(c);
      if(ev.isRecurring() || ev.isRecurrenceException() || c.getFirstPropertyValue('status')==='CANCELLED') throw Error();
      for(const key of ['dtstart','dtend']){
        const prop=c.getFirstProperty(key);
        if(!prop) continue;
        const zone=prop.getParameter('tzid');
        if(zone && !calendar.getTimeZoneByID(String(zone)) && zone!==Intl.DateTimeFormat().resolvedOptions().timeZone) throw Error();
      }
      const start=ev.startDate.toJSDate(), end=ev.endDate.toJSDate();
      const date=toDateStr(start),allDay=ev.startDate.isDate;
      if(allDay ? toDateStr(end)!==addDaysStr(date,1) : toDateStr(end)!==date || time(end)<=time(start)) throw Error();
      result.push({title:ev.summary||'未命名日程',notes:ev.description||'',location:ev.location||'',date,allDay,
        startTime:allDay?null:time(start),endTime:allDay?null:time(end),reminder:null});
    } catch {skipped++;}
  }
  return {result,skipped};
}
