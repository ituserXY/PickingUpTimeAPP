#!/usr/bin/env node
/**
 * 拾光一键发版脚本：
 *   1) 统一版本号（package.json、server、android build.gradle、官网与文档中的版本引用；Android versionCode 自动 +1）
 *   2) 构建网页版 → Windows 安装包/便携版（同时生成 latest.yml 更新清单）→ Android APK
 *   3) 组装官网、下载目录、应用内更新源（website/updates/）并打包 deploy/*.zip
 *
 * 用法：
 *   node scripts/release.mjs                          # 用当前版本号完整发版
 *   node scripts/release.mjs --bump patch --notes "修复若干问题，新增应用内更新"
 *   node scripts/release.mjs --version 1.3.0 --notes-file release/notes.txt
 *   node scripts/release.mjs --bump patch --skip-desktop   # 只发安卓 / 网页
 *   node scripts/release.mjs --skip-build                  # 不重新构建，只重新生成更新源与部署包
 *
 * 说明：
 *   - 首次从 1.1.0 升级到 1.2.0 需要用户手动下载一次安装包；从 1.2.0 起，之后的新版本
 *     桌面端（NSIS 安装版）与安卓端都可以在应用内直接更新，便携版仍需手动下载。
 *   - 发版完成后把 deploy/shiguang-website.zip 上传到宝塔站点根目录解压即可；
 *     更新源位于站点下的 /updates/desktop/latest.yml 与 /updates/android/version.json。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const args = process.argv.slice(2);

function flag(name) {
  return args.includes(`--${name}`);
}
function opt(name, fallback = '') {
  const i = args.indexOf(`--${name}`);
  if (i >= 0 && i + 1 < args.length && !args[i + 1].startsWith('--')) return args[i + 1];
  const pref = args.find((a) => a.startsWith(`--${name}=`));
  return pref ? pref.slice(name.length + 3) : fallback;
}

function log(msg) {
  console.log(`\n[release] ${msg}`);
}
function fail(msg) {
  console.error(`\n[release] ✗ ${msg}`);
  process.exit(1);
}
function run(cmd, cmdArgs, opts = {}) {
  log(`$ ${cmd} ${cmdArgs.join(' ')}`);
  const res = spawnSync(cmd, cmdArgs, { stdio: 'inherit', cwd: ROOT, shell: isWin, ...opts });
  if (res.status !== 0) fail(`命令失败（exit ${res.status}）：${cmd} ${cmdArgs.join(' ')}`);
}
function read(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}
function write(rel, text) {
  writeFileSync(join(ROOT, rel), text, 'utf8');
}

const pkgPath = join(ROOT, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const prevVersion = pkg.version;

function bumpVersion(v, kind) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
  if (!m) fail(`当前版本号不是 x.y.z 格式：${v}`);
  const [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (kind === 'major') return `${major + 1}.0.0`;
  if (kind === 'minor') return `${major}.${minor + 1}.0`;
  if (kind === 'patch') return `${major}.${minor}.${patch + 1}`;
  fail(`未知的 --bump 类型：${kind}（可选 patch / minor / major）`);
  return v;
}

let nextVersion = opt('version') || (opt('bump') ? bumpVersion(prevVersion, opt('bump')) : prevVersion);
if (!/^\d+\.\d+\.\d+$/.test(nextVersion)) fail(`版本号格式不正确：${nextVersion}（应为 x.y.z）`);

// ---------- 1) 版本号同步 ----------
if (nextVersion !== prevVersion) {
  log(`版本号：${prevVersion} → ${nextVersion}`);
  pkg.version = nextVersion;
  write('package.json', `${JSON.stringify(pkg, null, 2)}\n`);

  const serverPkg = JSON.parse(read('server/package.json'));
  serverPkg.version = nextVersion;
  write('server/package.json', `${JSON.stringify(serverPkg, null, 2)}\n`);

  write('server/app.mjs', read('server/app.mjs').replace(/options\.version \?\? '[^']+'/, `options.version ?? '${nextVersion}'`));
  write('server/index.mjs', read('server/index.mjs').replace(/version: '[^']+'/, `version: '${nextVersion}'`));

  const gradle = read('android/app/build.gradle');
  const codeMatch = gradle.match(/versionCode\s+(\d+)/);
  const nextCode = codeMatch ? Number(codeMatch[1]) + 1 : 1;
  write(
    'android/app/build.gradle',
    gradle
      .replace(/versionCode\s+\d+/, `versionCode ${nextCode}`)
      .replace(/versionName\s+"[^"]+"/, `versionName "${nextVersion}"`),
  );
  log(`Android versionCode → ${nextCode}，versionName → ${nextVersion}`);

  for (const rel of ['website/index.html', 'website/main.js', 'README.md', 'docs/宝塔部署指南.md']) {
    if (!existsSync(join(ROOT, rel))) continue;
    const text = read(rel);
    if (text.includes(prevVersion)) {
      write(rel, text.split(prevVersion).join(nextVersion));
      log(`已更新版本引用：${rel}`);
    }
  }
} else {
  log(`版本号保持 ${nextVersion}`);
}

// ---------- 2) 更新说明 ----------
const notesArg = opt('notes');
const notesFile = opt('notes-file');
if (notesArg) {
  mkdirSync(join(ROOT, 'release'), { recursive: true });
  write('release/RELEASE_NOTES.txt', `${notesArg.trim()}\n`);
  log('已写入 release/RELEASE_NOTES.txt');
} else if (notesFile) {
  if (!existsSync(join(ROOT, notesFile))) fail(`找不到更新说明文件：${notesFile}`);
  mkdirSync(join(ROOT, 'release'), { recursive: true });
  write('release/RELEASE_NOTES.txt', `${read(notesFile).trim()}\n`);
  log('已写入 release/RELEASE_NOTES.txt');
}

// ---------- 3) 构建 ----------
const skipBuild = flag('skip-build');
if (!skipBuild) {
  if (!flag('skip-web') || !flag('skip-desktop') || !flag('skip-android')) {
    run('npm', ['run', 'build']);
  }
  if (!flag('skip-desktop')) {
    run('npx', ['electron-builder', '--win', '--x64']);
  }
  if (!flag('skip-android')) {
    // dist/ 已在上一步构建完成，这里只做 cap sync + gradle
    run(process.execPath, ['scripts/build-android.mjs', '--skip-build']);
  }
}

// ---------- 4) 更新源 + 官网 + 部署包 ----------
if (!flag('skip-pack')) {
  run(process.execPath, ['scripts/pack-site.mjs']);
}

log('发版完成。');
console.log(`
下一步：
  1. 把 deploy/shiguang-website.zip 上传到宝塔站点根目录并解压（包含 /app/、/download/、/updates/）；
  2. 如服务端有变更，同时上传 deploy/shiguang-server.zip 到 /www/shiguang-server 并重启 Node 项目；
  3. 已安装 v1.2 及以上版本的用户：桌面端与安卓端会自动检测到新版本并在应用内更新，
     网页版刷新页面即可；便携版用户仍需从官网下载新版。
  4. 验收：https://你的域名/updates/desktop/latest.yml 与 /updates/android/version.json 可访问且版本号正确。
`);
