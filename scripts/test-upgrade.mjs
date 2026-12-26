import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite = await createServer({configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom'});
try {
  const {mergeData} = await vite.ssrLoadModule('/src/lib/merge.ts');
  const {parseQuickAdd} = await vite.ssrLoadModule('/src/lib/nlp.ts');
  const base = {tasks:[{id:'a',listId:'inbox',title:'A'}],lists:[{id:'inbox'}],settings:{theme:'dark'}};
  const left = structuredClone(base);
  left.tasks[0].title = 'B';
  const right = structuredClone(base);
  right.tasks.push({id:'b',listId:'inbox',title:'C'});
  const merged = mergeData(base,left,right);
  assert.deepEqual(merged.tasks.map(t=>t.title),['B','C']);
  assert.equal(mergeData(base,left,{...base,tasks:[]}),null);
  assert.deepEqual(mergeData(base,{...base,tasks:[]},right).tasks.map(t=>t.id),['b']);
  assert.equal(mergeData(base,left,{...base,lists:[]}),null);
  assert.equal(mergeData(base,left,{...base,tasks:[{...left.tasks[0],title:'Z'}]}),null);
  assert.equal(mergeData(base,left,left).tasks.length,1);
  const parse = text => parseQuickAdd(text,[], '2026-12-24');
  const task = parse('明天下午三点开项目会议，提前30分钟提醒 #工作');
  assert.deepEqual([task.title,task.dueDate,task.dueTime,task.reminder,task.tags],['开项目会议','2026-12-25','15:00',30,['工作']]);
  const weekly = parse('每周一上午九点开例会');
  assert.deepEqual([weekly.title,weekly.dueDate,weekly.dueTime,weekly.recurrence],['开例会','2026-12-28','09:00','weekly']);
  assert.equal(parse('每个月15号交房租').dueDate,'2027-01-15');
  assert.equal(parse('三天后提醒我取快递').dueDate,'2026-12-27');
  assert.equal(parse('每天晚上十点读书30分钟').dueTime,'22:00');
  assert.equal(parse('上午十一点出发').dueTime,'11:00');
  const {exportCalendar,readCalendar}=await vite.ssrLoadModule('/src/lib/ics.ts');
  const records=[{id:'meeting',date:'2026-12-25',title:'会议, 计划;目标',notes:'第一行\n第二行',location:'上海',allDay:false,startTime:'10:00',endTime:'11:30'},
    {id:'holiday',date:'2026-12-26',title:'休息',location:'',notes:'',allDay:true,startTime:null,endTime:null}];
  const ics=exportCalendar(records);
  const decoded=readCalendar(ics);
  assert.equal(decoded.skipped,0);
  assert.equal(decoded.result.length,2);
  for(const [i,{id,...event}] of records.entries()) assert.deepEqual(decoded.result[i],{...event,reminder:null});
  assert.equal(readCalendar(ics.replace('BEGIN:VEVENT','BEGIN:VEVENT\r\nRRULE:FREQ=WEEKLY')).skipped,1);
  console.log('合并、中文日期和 ICS 测试通过');
} finally { await vite.close(); }
