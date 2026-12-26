#!/usr/bin/env node
/**
 * 一键构建 Android 安装包（Release，已签名）
 *
 * 步骤：npm run build → cap sync android → gradlew assembleRelease → 复制产物
 *
 * 环境要求（二选一）：
 *   1) 本机已安装 JDK 21 + Android SDK（设置 JAVA_HOME / ANDROID_HOME）；
 *   2) 或把便携工具链放在 .android-build/ 下：
 *        .android-build/jdk/jdk-21.x            （Temurin JDK 21）
 *        .android-build/android-sdk/            （platforms/android-36、build-tools/36.0.0）
 *
 * 用法：
 *   node scripts/build-android.mjs              # 完整构建
 *   node scripts/build-android.mjs --skip-build # 跳过 vite build，只做 cap sync + gradle
 *   node scripts/build-android.mjs --skip-sync  # 跳过 cap sync（已同步过网页资源时用）
 *   node scripts/build-android.mjs --skip-build --skip-sync  # 只跑 gradle（最快，改完原生代码时用）
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const args = new Set(process.argv.slice(2));
const pkg = JSON.parse((await import('node:fs')).readFileSync(join(ROOT, 'package.json'), 'utf8'));
const VERSION = pkg.version;

function log(msg) {
  console.log(`\n[android] ${msg}`);
}

function fail(msg) {
  console.error(`\n[android] ✗ ${msg}`);
  process.exit(1);
}

function run(cmd, cmdArgs, opts = {}) {
  log(`$ ${cmd} ${cmdArgs.join(' ')}`);
  const res = spawnSync(cmd, cmdArgs, { stdio: 'inherit', cwd: ROOT, ...opts });
  if (res.status !== 0) fail(`命令失败（exit ${res.status}）：${cmd} ${cmdArgs.join(' ')}`);
}

/** 定位 JDK：优先 JAVA_HOME，其次 .android-build/jdk 下的第一个目录 */
function resolveJavaHome() {
  const candidates = [];
  if (process.env.JAVA_HOME) candidates.push(process.env.JAVA_HOME);
  const localJdk = join(ROOT, '.android-build', 'jdk');
  if (existsSync(localJdk)) {
    for (const name of readdirSync(localJdk)) candidates.push(join(localJdk, name));
  }
  for (const dir of candidates) {
    const javaBin = join(dir, 'bin', isWin ? 'java.exe' : 'java');
    if (existsSync(javaBin)) return dir;
  }
  return null;
}

/** 定位 Android SDK：优先 ANDROID_HOME / ANDROID_SDK_ROOT，其次 .android-build/android-sdk */
function resolveAndroidHome() {
  const candidates = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(ROOT, '.android-build', 'android-sdk')];
  for (const dir of candidates) {
    if (dir && existsSync(join(dir, 'platforms'))) return dir;
  }
  return null;
}

const javaHome = resolveJavaHome();
const androidHome = resolveAndroidHome();
if (!javaHome) fail('未找到 JDK 21：请设置 JAVA_HOME，或把 JDK 放到 .android-build/jdk/ 下');
if (!androidHome) fail('未找到 Android SDK：请设置 ANDROID_HOME，或把 SDK 放到 .android-build/android-sdk/ 下');
log(`JAVA_HOME    = ${javaHome}`);
log(`ANDROID_HOME = ${androidHome}`);

const env = {
  ...process.env,
  JAVA_HOME: javaHome,
  ANDROID_HOME: androidHome,
  ANDROID_SDK_ROOT: androidHome,
  PATH: [join(javaHome, 'bin'), join(androidHome, 'platform-tools'), process.env.PATH || ''].join(isWin ? ';' : ':'),
};

// 1) 构建 Web 资源
if (!args.has('--skip-build')) {
  run(isWin ? 'npm.cmd' : 'npm', ['run', 'build'], { env, shell: isWin });
}

// 2) 同步 Web 资源与插件到 android/（--skip-build 只跳过 vite build，仍会同步；--skip-sync 才跳过同步）
if (!args.has('--skip-sync')) {
  const capBin = join(ROOT, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor');
  run(process.execPath, [capBin, 'sync', 'android'], { env });
}

// 3) Gradle Release 构建
const gradle = join(ROOT, 'android', isWin ? 'gradlew.bat' : 'gradlew');
const gradleArgs = ['--no-daemon', 'assembleRelease'];
if (isWin && /[^\x00-\x7F]/.test(ROOT)) gradleArgs.push('-Pandroid.overridePathCheck=true');
run(gradle, gradleArgs, { cwd: join(ROOT, 'android'), env, shell: isWin });

// 4) 复制产物到 release/ 与 website/download/
const apk = join(ROOT, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
if (!existsSync(apk)) fail(`未找到构建产物：${apk}`);
const outName = `shiguang-android-${VERSION}.apk`;
const targets = [join(ROOT, 'release', outName), join(ROOT, 'website', 'download', outName)];
for (const target of targets) {
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(apk, target);
  const mb = (statSync(target).size / (1024 * 1024)).toFixed(2);
  log(`✓ ${target.replace(ROOT + (isWin ? '\\' : '/'), '')}  (${mb} MB)`);
}
log('完成。安装包已签名（android/keystore.properties），可直接分发安装。');
