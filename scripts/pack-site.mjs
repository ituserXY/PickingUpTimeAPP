#!/usr/bin/env node
/**
 * 组装官网发布目录并打包成可直接上传宝塔的 zip。
 *
 * 产物：
 *   website/app/                 ← dist/ 网页版（PWA，对应 https://域名/app/）
 *   website/download/*.exe|apk   ← release/ 下的安装包
 *   website/download/SHA256SUMS.txt
 *   website/updates/desktop/     ← 桌面端应用内更新源（latest.yml + 安装包 + blockmap）
 *   website/updates/android/version.json ← 安卓端应用内更新清单（versionCode / apk 地址 / sha256 / 说明）
 *   deploy/shiguang-website.zip  ← 上传到宝塔站点根目录并解压即可
 *   deploy/shiguang-server.zip   ← 账号与同步服务（解压到 /www/shiguang-server，无需 npm install）
 *
 * 可选：在 release/RELEASE_NOTES.txt 写入本版本更新说明（多行文本），会同时写入 latest.yml 与安卓 version.json。
 *
 * 用法：node scripts/release.mjs（一键发版）或 npm run dist + node scripts/build-android.mjs + node scripts/pack-site.mjs
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const VERSION = pkg.version;
const releaseRoot = process.env.SHIGUANG_ARTIFACTS || join(ROOT,'release');
const isWin = process.platform === 'win32';

function log(msg) {
  console.log(`[pack-site] ${msg}`);
}
function fail(msg) {
  console.error(`[pack-site] ✗ ${msg}`);
  process.exit(1);
}

const dist = join(ROOT, 'dist');
if (!existsSync(join(dist, 'index.html'))) fail('缺少 dist/index.html，请先执行 npm run build');

// 1) 网页版 → website/app/
const appDir = join(ROOT, 'website', 'app');
rmSync(appDir, { recursive: true, force: true });
mkdirSync(appDir, { recursive: true });
cpSync(dist, appDir, { recursive: true });
log(`已复制网页版 dist → website/app（${readdirSync(appDir).length} 项）`);

// 2) 安装包 → website/download/
const dlDir = join(ROOT, 'website', 'download');
mkdirSync(dlDir, { recursive: true });
const artifacts = [
  `Shiguang-Setup-${VERSION}-x64.exe`,
  `Shiguang-Portable-${VERSION}-x64.exe`,
  `shiguang-android-${VERSION}.apk`,
];
const missing = [];
for (const name of artifacts) {
  const src = join(releaseRoot, name);
  if (!existsSync(src)) {
    missing.push(name);
    continue;
  }
  copyFileSync(src, join(dlDir, name));
  log(`已复制 ${name}（${(statSync(src).size / 1024 / 1024).toFixed(2)} MB）`);
}
if (missing.length) fail(`release/ 中缺少：${missing.join('、')}（请先运行 npm run dist 与 npm run android:apk）`);

// 2.1) 应用内更新源：桌面端（latest.yml + 安装包 + blockmap）→ website/updates/desktop/
const notesFile = join(releaseRoot, 'RELEASE_NOTES.txt');
const releaseNotes = existsSync(notesFile) ? readFileSync(notesFile, 'utf8').trim() : '';
const desktopFeedDir = join(ROOT, 'website', 'updates', 'desktop');
rmSync(desktopFeedDir, { recursive: true, force: true });
mkdirSync(desktopFeedDir, { recursive: true });
const latestYmlSrc = join(releaseRoot, 'latest.yml');
if (!existsSync(latestYmlSrc)) {
  fail('release/ 中缺少 latest.yml（electron-builder 需在 package.json 的 build.publish 中配置更新源并执行打包才会生成）');
}
let latestYml = readFileSync(latestYmlSrc, 'utf8');
if (releaseNotes && !/^releaseNotes:/m.test(latestYml)) {
  const indented = releaseNotes
    .split(/\r?\n/)
    .map((line) => `  ${line}`)
    .join('\n');
  latestYml = `${latestYml.trimEnd()}\nreleaseNotes: |\n${indented}\n`;
}
writeFileSync(join(desktopFeedDir, 'latest.yml'), latestYml, 'utf8');
for (const name of [`Shiguang-Setup-${VERSION}-x64.exe`, `Shiguang-Setup-${VERSION}-x64.exe.blockmap`]) {
  const src = join(releaseRoot, name);
  if (!existsSync(src)) fail(`release/ 中缺少 ${name}（应用内更新源需要安装包与 blockmap）`);
  copyFileSync(src, join(desktopFeedDir, name));
}
log('已生成 website/updates/desktop（latest.yml + 安装包 + blockmap）');

// 2.2) 应用内更新源：安卓端 version.json → website/updates/android/version.json
const gradlePath = join(ROOT, 'android', 'app', 'build.gradle');
const gradleText = existsSync(gradlePath) ? readFileSync(gradlePath, 'utf8') : '';
const codeMatch = gradleText.match(/versionCode\s+(\d+)/);
const versionCode = codeMatch ? Number(codeMatch[1]) : 0;
const apkName = `shiguang-android-${VERSION}.apk`;
const apkBuf = readFileSync(join(dlDir, apkName));
const androidFeed = {
  versionName: VERSION,
  versionCode,
  url: `/download/${apkName}`,
  size: apkBuf.length,
  sha256: createHash('sha256').update(apkBuf).digest('hex'),
  notes: releaseNotes || '问题修复与体验优化',
  publishedAt: new Date().toISOString(),
};
const androidFeedDir = join(ROOT, 'website', 'updates', 'android');
mkdirSync(androidFeedDir, { recursive: true });
writeFileSync(join(androidFeedDir, 'version.json'), `${JSON.stringify(androidFeed, null, 2)}\n`, 'utf8');
log(`已生成 website/updates/android/version.json（versionCode ${versionCode}）`);

// 3) 校验文件
const lines = artifacts.map((name) => {
  const buf = readFileSync(join(dlDir, name));
  const hash = createHash('sha256').update(buf).digest('hex');
  return `${hash}  ${name}`;
});
writeFileSync(join(dlDir, 'SHA256SUMS.txt'), lines.join('\n') + '\n', 'utf8');
log('已生成 website/download/SHA256SUMS.txt');

// 4) 清理运行时不需要的文件
const junk = ['app/sw.js.map', '.DS_Store', 'Thumbs.db'];
for (const rel of junk) rmSync(join(ROOT, 'website', rel), { force: true });

// 5) 打包 zip
const deployDir = join(ROOT, 'deploy');
mkdirSync(deployDir, { recursive: true });
const zipPath = join(deployDir, 'shiguang-website.zip');
rmSync(zipPath, { force: true });

let res;
const tar = isWin ? (existsSync('C:\\Windows\\System32\\tar.exe') ? 'C:\\Windows\\System32\\tar.exe' : 'tar.exe') : 'tar';
if (isWin) {
  res = spawnSync(tar, ['-a', '-c', '-f', zipPath, '-C', join(ROOT, 'website'), '.'], { stdio: 'inherit' });
} else {
  res = spawnSync('zip', ['-rq', zipPath, '.'], { cwd: join(ROOT, 'website'), stdio: 'inherit' });
}
if (res.status !== 0 || !existsSync(zipPath)) fail('压缩失败，请检查系统是否提供 tar/zip');
log(`✓ ${relative(ROOT, zipPath)}（${(statSync(zipPath).size / 1024 / 1024).toFixed(1)} MB）`);

// 5.1) 账号与同步服务部署包（仅源码文件，不含运行数据 data/）
const serverDir = join(ROOT, 'server');
const serverZip = join(deployDir, 'shiguang-server.zip');
const serverFiles = ['index.mjs', 'app.mjs', 'store.mjs', 'package.json'];
for (const name of serverFiles) {
  if (!existsSync(join(serverDir, name))) fail(`server/ 中缺少 ${name}`);
}
rmSync(serverZip, { force: true });
const serverRes = isWin
  ? spawnSync(tar, ['-a', '-c', '-f', serverZip, '-C', serverDir, ...serverFiles], { stdio: 'inherit' })
  : spawnSync('zip', ['-q', serverZip, ...serverFiles], { cwd: serverDir, stdio: 'inherit' });
if (serverRes.status !== 0 || !existsSync(serverZip)) fail('服务端部署包压缩失败');
log(`✓ ${relative(ROOT, serverZip)}（${(statSync(serverZip).size / 1024).toFixed(1)} KB）`);

// 6) 体积清单，方便核对
const total = (dir) =>
  readdirSync(dir, { withFileTypes: true }).reduce((sum, e) => {
    const p = join(dir, e.name);
    return sum + (e.isDirectory() ? total(p) : statSync(p).size);
  }, 0);
log(`website/ 总大小：${(total(join(ROOT, 'website')) / 1024 / 1024).toFixed(1)} MB`);
log('完成。把 deploy/shiguang-website.zip 上传到宝塔站点根目录解压，把 deploy/shiguang-server.zip 解压到 /www/shiguang-server（见 docs/宝塔部署指南.md 第十一节）。');
