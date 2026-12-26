import {mkdirSync} from 'node:fs';
mkdirSync('.tmp',{recursive:true});
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import assert from 'node:assert/strict';
const server = await preview({preview:{host:'127.0.0.1',port:4817,strictPort:true}});
const browser = await chromium.launch({executablePath:process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const url='http://127.0.0.1:4817/';
try {
for (const width of [1380,390,320]) {
 const ctx=await browser.newContext({viewport:{width,height:880},hasTouch:width<500});
 const p=await ctx.newPage(); p.setDefaultTimeout(10000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message); console.log(e.message)});
 await p.goto(url);
 await p.getByPlaceholder('新习惯，例如睡前阅读').fill('阅读');
 await p.locator('.daily-grid form button').click();
 await p.locator('.week-dots button').last().click();
 await p.getByLabel('选择重要待办').selectOption({index:1});
 await p.waitForTimeout(650);
 await p.screenshot({path:'.tmp/'+width+'.png'});
 assert(await p.locator('.daily-grid').evaluate(el=>el.scrollWidth<=el.clientWidth));
 await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
 await ctx.setOffline(true);
 await p.reload();
 await p.waitForTimeout(900);
 await p.getByText('连续 1 天').waitFor();
 await p.locator('.plan-mark').waitFor();
 console.log('offline persistence OK', width);
 if(width===1380){
 await p.goto(url+'?view=tasks');
 await p.getByText('批量操作').click();
 await p.locator('.task-row input[type=checkbox]').first().check();
 await p.getByText('安排到明天',{exact:true}).click();
 await p.locator('.tr-del-btn').first().click({force:true});
 await p.locator('.confirm-actions button').last().click();
 await p.waitForTimeout(450);
 await p.goto(url+'?view=settings');
 await p.getByText('待办回收站',{exact:false}).first().click();
 await p.getByText('还原',{exact:true}).first().click();
 await p.locator('.plan summary').last().click();
 await p.getByText('立即备份',{exact:true}).click();
 await p.locator('.plan-line').filter({hasText:'手动备份'}).waitFor();
 console.log('batch, restore, backup OK');
 for(const view of ['calendar','goals','focus','stats']){
 await p.goto(url+'?view='+view); await p.locator('.page').first().waitFor(); }
 }
 assert.deepEqual(errors,[]);await ctx.close();
}
}finally{await browser.close();server.httpServer.close()}
