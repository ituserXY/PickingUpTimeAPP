// Read-only local integrity check. With an HTTPS origin also check public URLs.
import { readFile,stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import path from 'node:path';
const dir=path.dirname(fileURLToPath(import.meta.url));
const version='2.0.0';
assert(Number(process.versions.node.split('.')[0])>=20,'请使用 Node.js 20 或更新版本');
const entries=(await readFile(path.join(dir,'SHA256SUMS.txt'),'utf8')).trim().split(/\r?\n/);
for(const line of entries){
  const hash=createHash('sha256');
  const name=line.slice(66);
  for await (const chunk of createReadStream(path.join(dir,name))) hash.update(chunk);
  assert.equal(hash.digest('hex'),line.slice(0,64),'文件校验失败 '+name);
}
console.log('本地文件校验通过',entries.length);
if(process.argv[2]){
  const url=new URL(process.argv[2]);
  assert(url.protocol==='https:' && url.pathname==='/' && !url.search && !url.hash,'请传入 HTTPS 域名，不要加 /api 或 /app');
  for(const [route,mark] of [
    ['/','拾光'],['/app/','拾光'],['/app/sw.js','shiguang-shell-2.0.0-'],
    ['/api/health','health'],['/updates/android/version.json','android'],
    ['/updates/desktop/latest.yml','Shiguang-Setup-2.0.0-x64.exe']
  ]){
    const res=await fetch(new URL(route,url),{redirect:'error',signal:AbortSignal.timeout(15000)});
    assert.equal(res.status,200,route);
    const text=await res.text();
    if(mark==='health'){const j=JSON.parse(text);assert(j.ok && j.version===version,route);}
    else if(mark==='android'){
      const j=JSON.parse(text);
      const local=JSON.parse(await readFile(path.join(dir,'www',route),'utf8'));
      assert(j.versionName===version && j.versionCode===5 && j.sha256===local.sha256 && j.url===local.url,route);
    }else assert(text.includes(mark),route);
    console.log('OK',route);
  }
  for(const file of ['download/Shiguang-Setup-2.0.0-x64.exe','download/Shiguang-Portable-2.0.0-x64.exe','download/shiguang-android-2.0.0.apk','updates/desktop/Shiguang-Setup-2.0.0-x64.exe','updates/desktop/Shiguang-Setup-2.0.0-x64.exe.blockmap']){
    const r=await fetch(new URL('/'+file,url),{method:'HEAD',redirect:'error',signal:AbortSignal.timeout(15000)});
    assert.equal(r.status,200,file);
    assert.equal(Number(r.headers.get('content-length')),(await stat(path.join(dir,'www',file))).size,'检查文件大小或 CDN 的 Content-Length '+file);
    console.log('OK',file);
  }
}
