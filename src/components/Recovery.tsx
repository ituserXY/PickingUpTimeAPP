import { useEffect, useState } from 'react';
import { backup, historyFor, type Backup } from '../lib/history';
import { normalizeData } from '../lib/seed';
import { useAppStore } from '../store/useAppStore';

export function Recovery() {
  const id = useAppStore(s => s.pendingImport ? 'guest' : s.user?.id || 'guest');
  return <RecoveryPanel key={id} id={id}/>;
}

function RecoveryPanel({id}: {id:string}) {
  const data = useAppStore(s => s.data);
  const [rows, setRows] = useState<Backup[]>([]);
  const [failed, setFailed] = useState(false);
  const refresh = () => historyFor(id).then(items => {setRows(items || []); setFailed(false);}).catch(() => setFailed(true));
  useEffect(() => { void refresh(); }, [id]);
  const trash = data.trash || [];
  const actions = useAppStore.getState();
  return <section className="card plan">
    <h3>数据恢复 <small>按账号隔离</small></h3>
    <details><summary>待办回收站 · {trash.length} 项</summary>
      <p>保留最近删除的 100 项待办。</p>
      {trash.map(({deletedAt,...task}) => <div className="plan-line" key={task.id}>
        <span className="plan-name">{task.title}<small>{new Date(deletedAt).toLocaleString()}</small></span>
        <button className="link-btn" onClick={() => {
          if (data.tasks.some(t => t.id === task.id)) return;
          if (!data.lists.some(l => l.id === task.listId)) task.listId = 'list-inbox';
          if (!data.goals.some(g => g.id === task.goalId)) task.goalId = null;
          useAppStore.setState({data:{...data, tasks:[task,...data.tasks],trash:trash.filter(t => t.id !== task.id)}});
          actions.addToast({type:'success',title:'待办已还原'});
        }}>还原</button>
      </div>)}
    </details>
    <details onToggle={e => { if(e.currentTarget.open) void refresh(); }}><summary>本机历史备份 · {rows.length} 份</summary>
      <p>有改动时每小时最多自动备份一次，保留最近 10 份。清除应用数据会同时清除备份。</p>
      {failed && <p role="alert">本机备份不可用，请手动导出数据。</p>}
      <button className="link-btn" onClick={() => void backup(id,data,'手动备份').then(refresh).catch(() => setFailed(true))}>立即备份</button>
      {rows.map(row => <div className="plan-line" key={row.time}>
        <span className="plan-name">{new Date(row.time).toLocaleString()}<small>{row.reason} · {row.data.tasks.length} 项待办</small></span>
        <button className="link-btn" onClick={() => actions.askConfirm({title:'恢复本机备份',
          message:'恢复前会先备份当前数据。登录后，恢复结果会同步到其他设备。',tone:'danger',confirmLabel:'恢复',
          onConfirm:async () => {
            try {
              await backup(id,data,'恢复前');
              const now = useAppStore.getState();
              if (now.data !== data || (now.user?.id || 'guest') !== id || now.pendingImport) {
                now.addToast({type:'warning',title:'数据已变化，请重新选择备份'}); return;
              }
              useAppStore.setState({data:normalizeData(row.data),taskDetailId:null,goalDetailId:null});
              void refresh();
              actions.addToast({type:'success',title:'已恢复备份'});
            } catch { setFailed(true); }
          }})}>恢复</button>
      </div>)}
    </details>
  </section>;
}
