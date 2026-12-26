const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'shiguang-electron-'));
app.setPath('userData',dir);
app.on('browser-window-created',(_,w)=>{w.on('show',()=>w.hide())});
require('../electron/main.cjs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 try{
 const w=BrowserWindow.getAllWindows()[0];
 await new Promise(r=>w.webContents.once('did-finish-load',r));
 await sleep(1100);
 const run=s=>w.webContents.executeJavaScript(s);
 console.log('loaded',await run('document.querySelector(".daily-grid").innerText'));
 await run('window.shiguang.toggleBoard()');
 await sleep(1500);
 const board=BrowserWindow.getAllWindows().find(other=>other!==w);
 const items=()=>board.webContents.executeJavaScript('document.querySelectorAll("main button").length');
 const before=await items();
 await board.webContents.executeJavaScript('document.querySelector("main button").click()');
 await sleep(650);
 const after=await items();
 console.log('board',before,after);
 if(before-after!==1) throw Error('board completion failed');
 board.close();
 await sleep(350);
 await run('window.shiguang.toggleMini()');
 await sleep(1700);
 const mini=BrowserWindow.getAllWindows().find(other=>other!==w);
 console.log('initial',await mini.webContents.executeJavaScript('document.body.innerText'));
 await run('window.shiguang.miniTime("专注 · 14:32")');
 await sleep(350);
 const value=await mini.webContents.executeJavaScript('document.querySelector("output").textContent');
 console.log(value);
 app.exit(value==='专注 · 14:32'?0:1);
 }catch(e){console.log(e);app.exit(1)}
});
setTimeout(()=>app.exit(2),30000);
