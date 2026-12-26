const {ipcRenderer}=require('electron');
window.addEventListener('DOMContentLoaded',()=>{
  const [add,close]=document.querySelectorAll('button');
  add.onclick=()=>ipcRenderer.send('board:action','add');
  close.onclick=()=>ipcRenderer.send('board:action','close');
  ipcRenderer.on('rows',(_,rows)=>{
    document.querySelector('small').textContent=rows.length+' 项';
    const main=document.querySelector('main');
    main.textContent=rows.length?'':'今天的待办都完成了';
    for(const row of rows){
      const btn=document.createElement('button');
      btn.textContent=row.title;
      btn.title='标记完成';
      btn.onclick=()=>ipcRenderer.send('board:action','done',row.id);
      main.append(btn);
    }
  });
});
