# PickingUpTimeAPP · 拾光 Shiguang

**拾光 v2.0.0** · [新版使用、构建与 AI 配置](docs/拾光-2.0.md) · [1.3.0 更新记录](docs/升级记录-1.3.0.md)

下文保留早期版本说明。部署 2.0 时以新版文档和本次构建的安装包为准。

> 把今天，过成自己想要的样子。

拾光是一款把 **待办清单 + 日历日程记录提醒 + 长短期目标规划** 融为一体的效率应用，同一套代码提供三种形态：**Windows 桌面端**（Electron）、**Android 移动端**（Capacitor，已签名 APK）与**网页版 / PWA**（可安装到桌面或手机主屏幕、离线可用），并配有可部署到宝塔面板的**官方网站**与**账号同步服务端**（纯 Node 内置模块，零依赖）。界面采用陶土橙与深松绿的暖调设计，支持浅色 / 深色 / 跟随系统三种主题与 5 种强调色。**不登录也能完整使用**（数据只保存在本机）；登录拾光账号后，待办、日程、目标与专注记录会在 Windows、Android、网页三端之间自动同步，**每个账号的数据彼此独立**（本机按账号分命名空间存储，云端按用户分文件存储）。从 **v1.2** 起三端支持**应用内更新**：Windows 安装版自动检查并在后台静默下载、点一下「重启并更新」即可完成升级；Android 端在应用内一键下载新版 APK 并调起系统安装器；网页版检测到新版本时提示「立即刷新」——以后发新版本不再需要用户手动重新下载安装包。

![今日](website/assets/screens/desktop-today.png)

## 功能一览

### 账号与同步 · Account & Sync（v1.1 新增）
- **三端登录 / 注册入口**：桌面端侧边栏底部账号卡片、移动端顶栏头像与「更多」面板账号卡片、设置页顶部「账号与同步」卡片、官网导航与下载区「登录 / 注册」直达 `/app/?auth=login`；弹窗支持邮箱 + 密码注册 / 登录、密码显隐、客户端校验与可折叠的「同步服务器」地址
- **不登录也能用**：游客模式数据写入独立命名空间（`shiguang-data-v1` / `shiguang-data.json`），退出登录后自动回到游客空间，不会残留账号数据
- **按账号隔离**：本机存储 key 为 `shiguang-data-v1:<userId>`（桌面端文件 `shiguang-data-<userId>.json`），云端口令与数据按用户分文件 `data/<userId>.json`；服务端只按 Bearer 令牌解析身份，任何接口都不接受客户端传入的 `userId`
- **多端自动同步**：登录后本地改动 1.2 秒防抖推送（`PUT /api/data` + `baseVersion` 乐观锁），切回前台 / 恢复网络 / 每分钟定时拉取（`GET /api/data`）；侧边栏头像圆点、移动端账号卡片与设置页状态标签实时显示「已同步 / 同步中 / 待同步 / 同步失败 / 数据冲突」
- **冲突可选**：本机与云端版本分叉时弹出冲突对话框，可「保留云端数据」或「用本机数据覆盖云端」，也可先关闭稍后在设置页处理
- **游客数据导入**：首次注册时若本机已有游客数据，会询问「导入本机数据」或「从空白开始」（选择空白时游客数据仍保留在本机）
- **账号管理**：设置页可修改昵称（同步到侧边栏与云端）、修改密码（需验证当前密码，成功后其他设备上的登录立即失效）、立即同步、退出登录、配置同步服务器地址；登录过期（401）时保留本机数据并引导重新登录
- **服务端安全**：密码 `scrypt` 随机盐哈希 + 恒定时间比较、会话令牌仅存 SHA-256 哈希（30 天滑动续期）、按 IP 限流、按 IP + 邮箱登录失败锁定、请求体上限 6 MB、JSON 原子写入

### 应用内更新 · In-App Update（v1.2 新增）
- **三端统一的更新状态**：`idle / checking / available / downloading / downloaded / up-to-date / error / unsupported`，设置页新增「软件更新」卡片（当前版本、最新版本、状态标签、下载进度、更新说明、上次检查时间、「检查更新」与「立即更新 / 重启并更新 / 立即刷新」按钮），有可安装的新版本时界面底部弹出全局提示条（可关闭，同一版本不重复打扰）
- **Windows 桌面端（electron-updater）**：启动约 8 秒后自动检查更新，之后每 4 小时检查一次；发现新版本后在后台静默下载（generic 源 + `.blockmap` 差分下载，`autoDownload` / `autoInstallOnAppQuit` 开启），下载完成提示「重启并更新」，点击后静默安装并重启，待办、设置与登录状态全部保留；便携版（单文件 exe）自动识别并标记为不支持应用内更新，引导去官网下载新版；支持环境变量 `SHIGUANG_UPDATE_URL` 覆盖更新源用于本地联调
- **Android 端（自研 Capacitor 插件 `ShiguangUpdater`）**：`version.json` 检查（比较 `versionCode`），在「设置 → 软件更新」或启动时检查；点「立即更新」后下载 APK 到应用缓存目录并做 SHA-256 校验，再通过 `FileProvider` 调起系统安装器覆盖安装；Android 8+ 未授予「安装未知应用」权限时自动跳转系统设置页并提示；下载进度实时显示在卡片与底部提示条
- **网页版 / PWA**：Service Worker 构建时注入唯一 `BUILD_ID`（`__BUILD_ID__` → `版本号-时间戳`），页面监听 `updatefound` / `waiting` / `controllerchange`，检测到新版本时底部提示「拾光有新版本 · 立即刷新」；每 30 分钟与切回前台时自动检查，设置页也可手动「检查更新」
- **发版工具**：`npm run release` 一条命令完成版本号同步（package.json、服务端、Android `versionCode` / `versionName`、官网与文档）→ 写更新说明 → 构建三端 → 生成更新源（`website/updates/desktop/latest.yml`、`website/updates/android/version.json`）→ 重打官网与服务端部署包

### 今日 · Today
- 个性化问候（按时间变化）与连续记录天数，今日进度环与「今日节奏」一周圆点
- 4 个可点击统计卡：今日待办、今日已完成、今日专注、目标平均进度
- 今日待办清单：行内快速添加、逾期分组、优先级 / 清单 / 标签 / 子任务 / 重复标记、一键「开始专注」
- 今日日程时间轴（进行中高亮、已结束置灰）、阶段目标卡片、每日名言、今日专注小卡片

### 全部待办 · Tasks
- 状态分组：全部 / 今天 / 即将到来 / 已完成，带实时计数
- 关键词搜索、优先级筛选、清单 / 标签 / 目标联动筛选（侧边栏点击清单或标签直接进入）
- 鼠标拖拽排序（仅未完成待办）
- 新建 / 编辑弹窗：标题、优先级、清单、关联目标、截止日期与时间、提醒、重复规则、标签、子任务、备注
- 待办详情抽屉：完成、子任务进度、关联目标、截止日期一键「顺延一天」、直接开始专注
- 重复任务完成后自动生成下一次待办并重置子任务
- 侧边栏清单管理：新建、悬停铅笔重命名与换色、删除（其中的待办自动移入收件箱）；标签悬停可删除（仅从待办上移除标签）

### 日历日程 · Calendar
- 月 / 周 / 日三种视图，支持农历、二十四节气、传统节日与法定节日显示
- 周视图与日视图时间网格（07:00–23:00）、重叠日程自动分列、当前时间红线、双击空白按 30 分钟对齐快速新建
- 日程支持全天、起止时间、颜色、提醒、地点、关联目标、备注
- 右侧迷你月历（带日程 / 待办圆点）与选中日议程面板，可直接勾选当日待办

### 目标规划 · Goals
- 长期目标（3 个月以上的方向）与阶段目标（可推进、可验证的成果）两级结构，阶段目标可归属到长期目标
- 里程碑清单（可设日期、可勾选、可编辑标题与日期、可删除），进度自动计算，全部完成自动标记为已达成
- 目标详情抽屉：进度环、里程碑、支撑的长期目标 / 阶段目标、关联待办（可直接新建或勾选）
- 到期倒计时标签（正常 / 临近 / 已逾期）

### 专注空间 · Focus
- 番茄工作法：专注 / 小憩 / 长休三种模式，4 轮专注后自动进入长休
- 318px 进度环倒计时，支持开始 / 暂停 / 跳过 / 重置，可绑定具体待办或自由专注
- 今日专注目标进度、本周专注柱状图、最近专注记录
- 完成一轮专注时记录专注时长，并弹出应用内提示与系统桌面通知

### 数据统计 · Stats
- 近 7 天 / 近 14 天切换
- 完成任务趋势（柱状图）、专注时长趋势（平滑面积图）、16 周行动热力图、待办优先级分布（环形图）
- 目标推进进度列表与效率洞察（最专注的一天、最高效的一天、最常完成的清单、按时完成率）

### 设置 · Settings
- **账号与同步**（置顶卡片）：登录 / 注册入口或已登录账号信息、同步状态、立即同步、退出登录、冲突 / 导入待处理提示、修改昵称、修改密码、同步服务器地址
- 个人昵称（游客模式下同步到问候语、侧边栏与头像首字；登录后昵称以账号资料为准）
- 外观：浅色 / 深色 / 跟随系统，5 种强调色（陶土橙、松林绿、远山蓝、暮山紫、琥珀金）
- 日期与提醒：每周开始日、农历显示、桌面通知、关闭窗口时最小化到系统托盘
- 专注时长：专注 / 短休息 / 长休息 / 每日目标分钟数，自动开始休息
- 数据管理：导出 JSON 备份、导入备份、重置为示例数据、清空所有数据

### 桌面端能力（Electron）
- 无边框窗口 + 自定义标题栏（最小化 / 最大化 / 关闭，可拖拽区域）
- **默认窗口自适应并居中**：启动时按主屏工作区自动取 86% 大小（上限 1280 × 820，下限 1040 × 640），不占满屏幕但完整显示全部信息；退出时记住窗口位置与大小，下次启动还原（若屏幕变化导致窗口跑出可见区域会自动夹回）；设置页提供「恢复默认窗口」一键居中复位
- 系统托盘：打开拾光、快速新建待办、退出拾光；单击托盘图标显示 / 隐藏窗口
- 全局快捷键 `Ctrl + Alt + N`：在任意应用下唤起快速新建待办
- 系统原生通知：待办 / 日程到点提醒、专注结束提醒，点击通知回到应用对应条目
- 单实例锁：重复启动时聚焦已有窗口
- 数据原子写入 `%APPDATA%\拾光\shiguang-data.json`（游客）或 `shiguang-data-<userId>.json`（已登录账号，按账号分文件），退出或切到后台时自动保存
- 侧边栏底部账号卡片：显示头像首字 / 游客图标、同步状态圆点与「立即同步」按钮，点击进入登录或设置页
- **应用内自动更新**：集成 `electron-updater`，自动检查、后台下载、重启并静默安装；IPC 通道 `update:get-state` / `update:check` / `update:install` 与 `update:state` 事件向界面推送状态（详见下文「应用内更新与发版流程」）

### 移动端能力（Android / Capacitor）
- **响应式移动界面**：宽度 ≤ 860px 时自动切换为手机布局 —— 顶部精简栏（Logo、页面标题与农历、搜索、快速添加、头像菜单）+ 底部五栏标签（今日 / 待办 / 日历 / 目标 / 专注），「更多」底部面板收纳数据统计、设置、深浅色切换、清单管理与标签
- 弹窗 / 抽屉 / 搜索面板在手机上全屏或底部弹出；月历变为紧凑点阵 + 当日议程，周视图横向滚动，待办行保留「专注 + 删除」快捷操作
- **系统本地通知**：通过 `@capacitor/local-notifications` 即时提醒 + 预调度未来 30 天最多 50 条待办 / 日程提醒（App 退到后台或锁屏也能收到）；首次使用引导申请通知权限
- **返回键适配**：依次关闭弹窗 / 抽屉 / 搜索 / 登录弹窗 → 回到「今日」→ 最小化应用
- **账号入口**：顶栏头像（未登录显示游客图标 + 圆点，已登录显示首字 + 同步状态圆点），「更多」面板顶部账号卡片提供登录 / 注册或立即同步 / 账号设置；首次使用需在登录弹窗中填写同步服务器地址（如 `https://你的域名`）
- **分享导出备份**：导出 JSON 通过系统分享面板发送或保存（Filesystem + Share）
- 状态栏样式随主题切换、品牌启动图、Android 15+ 全面屏安全区适配、禁止误缩放
- **应用内更新**：`ShiguangUpdaterPlugin` 原生插件（`REQUEST_INSTALL_PACKAGES` 权限 + `FileProvider`）下载并校验新版 APK 后调起系统安装器，安装完成后原有数据与登录状态保留
- 网页版 / PWA：`manifest.webmanifest` + `sw.js` 外壳预缓存，支持添加到主屏幕、离线使用与快捷入口（`?view=today` / `?view=calendar` / `?auth=login`）；网页版与官网同源部署时自动使用 `/api`，无需填写服务器地址；检测到新版本时提示一键刷新

## 快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl + K` | 打开全局搜索面板（待办 / 日程 / 目标） |
| `Ctrl + N` | 新建待办 |
| `Ctrl + Shift + A` | 打开快速添加（待办 / 日程） |
| `Space` | 在专注空间开始 / 暂停计时 |
| `Esc` | 关闭当前弹窗 / 抽屉 / 面板 |
| `Ctrl + Alt + N` | 全局：唤起快速新建待办（桌面端） |

## 智能快速添加

在快速添加框中输入一句话，按 Enter 即可创建，例如：

```
明天下午3点 和设计团队评审新版首页 #工作 @设计 !高
每周一 上午9点 团队周会 @会议
12月25日 全天 圣诞节交换礼物 #生活
下周三 14:30 客户回访 !!
```

- 日期：`今天 / 明天 / 后天 / 今晚 / 明晚 / 下周X / 周X / 12月25日 / 2026-12-25`
- 时间：`15:30 / 8点15分 / 下午3点半 / 中午12点`
- 优先级：`!!!` 或 `!紧急` → 紧急；`!!` 或 `!高` → 高；`!中` → 中；`!` 或 `!低` → 低
- 重复：`每天 / 每个工作日 / 每周 / 每周一 / 每月 / 每年`
- `#清单名` 归属清单（与清单同名时生效，否则视为标签），`@标签` 添加标签；`全天` 标记为全天事项
- 输入框下方会实时解析并预览结果，确认无误后回车即可

## 技术栈

| 层 | 技术 |
| --- | --- |
| 桌面壳 | Electron 45（无边框窗口、托盘、原生通知、全局快捷键、窗口位置记忆、IPC 安全桥接）+ electron-updater 6（generic 更新源、差分下载、静默安装） |
| 移动壳 | Capacitor 8（Android，本地通知、状态栏、启动图、文件系统与分享、返回键）+ 自研 `ShiguangUpdater` 应用内更新插件 |
| 界面 | React 19 + TypeScript 7 + Vite 8，桌面 / 移动双布局（`useIsMobile` + `mobile.css`） |
| 状态 | Zustand 5（含专注计时、提醒、账号同步、导入导出、更新状态等完整业务逻辑） |
| 账号服务端 | 纯 Node.js 内置模块（`node:http` / `node:crypto` / `node:fs/promises`），零 npm 依赖；JSON 文件存储 + 原子写入 + 串行队列；可独立部署或与官网同机部署 |
| 图标 / 日期 | lucide-react、date-fns、lunar-javascript（农历、节气、干支） |
| 字体 | 本地打包 Noto Sans SC Variable / Noto Serif SC Variable（离线可用） |
| 打包 | electron-builder 26（NSIS 安装包 + 免安装便携版 + `latest.yml` 更新元数据）、Gradle 8.14 + AGP 8.13（签名 APK） |
| 官网 | 纯静态 HTML / CSS / 原生 JS，自托管中文字体子集，无框架、无外部 CDN |

## 快速开始

环境要求：Node.js ≥ 20，Windows 10/11。

```bash
npm install          # 安装依赖

npm run dev          # 开发模式：Vite + Electron 桌面窗口（热更新）
npm run dev:web      # 仅浏览器预览（http://127.0.0.1:5173，数据存 localStorage）
npm run build        # 类型检查 + 生产构建（输出 dist/）
npm run start        # 以桌面应用运行已构建的 dist/
npm run dist         # 打包 Windows 安装包与便携版（输出 release/）
npm run dist:dir     # 只生成免安装目录 release/win-unpacked/

npm run server       # 启动账号与同步服务端（默认 http://127.0.0.1:3100，数据在 server/data/）
npm run test:server  # 服务端接口测试（scripts/test-server.mjs，51 项断言）

npm run android:apk  # 构建已签名的 Android Release APK（详见下文「Android 构建」）
node scripts/pack-site.mjs   # 组装官网发布目录并生成 deploy/shiguang-website.zip 与 deploy/shiguang-server.zip
```

> 本地联调账号同步：先 `npm run server`，再 `npm run dev:web`（或 `npm run dev`）。网页版在 `127.0.0.1:5173` 下与 API 不同源，需在登录弹窗「同步服务器」中填 `http://127.0.0.1:3100`（或用 `VITE_API_BASE=http://127.0.0.1:3100 npm run dev:web`）；桌面端与安卓端同样需要填写服务器地址，部署后填 `https://你的域名`。

> 若在 CI 或特殊环境中 `electron` 命令被环境变量 `ELECTRON_RUN_AS_NODE=1` 影响，可先清除该变量再启动。
> 若 Vite 构建时报 `prepare-out-dir` 无法清空 `dist/`，先手动删除 `dist/` 再重试。

## 打包产物

`npm run dist` 会在 `release/` 下生成：

| 文件 | 说明 |
| --- | --- |
| `release/Shiguang-Setup-1.2.0-x64.exe` | NSIS 安装包（约 147 MB），可选安装目录，自动创建桌面与开始菜单快捷方式「拾光」，支持应用内自动更新 |
| `release/Shiguang-Setup-1.2.0-x64.exe.blockmap` | 差分更新索引，自动更新时只下载有变化的区块 |
| `release/latest.yml` | 桌面端更新元数据（版本号、安装包路径、sha512、大小、更新说明），由 `pack-site.mjs` 复制到更新源 |
| `release/Shiguang-Portable-1.2.0-x64.exe` | 免安装便携版（约 124 MB），双击即用；便携版不支持应用内更新，需手动下载新版 |
| `release/win-unpacked/拾光.exe` | 免安装目录版，可直接运行或整体拷贝（electron-builder 默认输出目录） |
| `release/win-unpacked-1.2.0/拾光.exe` | 最新 1.2.0 免安装目录的副本（若默认输出目录被系统句柄占用，用 `-c.directories.output=release-out3` 输出到新目录后再复制） |
| `release/shiguang-android-1.2.0.apk` | Android 安装包（由 `npm run android:apk` 生成，已签名，约 15 MB） |
| `release/RELEASE_NOTES.txt` | 本次发版的更新说明（由 `npm run release` 写入，展示在桌面端更新提示与安卓更新弹窗） |
| `website/updates/desktop/` | 桌面端更新源目录：`latest.yml` + 安装包 + `.blockmap`，部署后为 `https://你的域名/updates/desktop/` |
| `website/updates/android/version.json` | 安卓端更新源：`versionName`、`versionCode`、APK 地址、大小、SHA-256、更新说明 |
| `deploy/shiguang-server.zip` | 账号与同步服务端部署包（仅 `server/index.mjs`、`app.mjs`、`store.mjs`、`package.json`，不含数据） |
| `deploy/shiguang-website.zip` | 官网静态站部署包（含 `/app/` 网页版、`/download/` 安装包与 `/updates/` 更新源） |

> 历史 1.0.0 / 1.1.0 产物保留在 `release/` 中作为归档；线上请使用当前版本。如果现在安装的是 v1.1 或更早版本，需要手动安装一次 v1.2 及以上的安装包；之后的新版本即可在应用内完成更新。

安装包未做代码签名，首次运行时 Windows SmartScreen 可能提示「未知发布者」，选择「更多信息 → 仍要运行」即可。

> 构建提示：`electron-builder` 打包前会清空输出目录中的 `win-unpacked`。如果提示无法删除（被残留的 `拾光.exe` 进程或安全软件占用），先结束占用进程，或用 `npx electron-builder --win --x64 -c.directories.output=release-new` 输出到新目录后再复制产物。

## Android 构建

环境要求（二选一）：

1. 本机已安装 **JDK 21** 与 **Android SDK**（platforms;android-36、build-tools;36.0.0），并设置 `JAVA_HOME` / `ANDROID_HOME`；
2. 或使用便携工具链目录：`.android-build/jdk/jdk-21.x` 与 `.android-build/android-sdk/`（`scripts/build-android.mjs` 会自动发现）。

```bash
npm run android:apk              # = npm run build → cap sync android → gradlew assembleRelease → 复制 APK
node scripts/build-android.mjs --skip-build   # 跳过 vite build
node scripts/build-android.mjs --skip-sync    # 只跑 gradle（改了原生代码时最快）
```

- 应用 ID：`com.shiguang.app`；`minSdk 24`（Android 7.0+），`targetSdk / compileSdk 36`；`versionName` 与 `package.json` 版本一致，`versionCode` 每次发版自动 +1（由 `npm run release` 维护 `android/app/build.gradle`，无需手动改）。
- **明文 HTTP**：安卓端默认允许访问 `https://` 同步服务器；若内网测试需要 `http://`，需在 `android/app/src/main/AndroidManifest.xml` 的 `<application>` 上开启 `usesCleartextTraffic="true"`（正式环境请使用 HTTPS）。
- **签名**：`android/keystore.properties` 指向 `android/shiguang-release.keystore`（alias `shiguang`）。发布正式版请换成你自己的证书并妥善备份 —— 证书丢失后将无法覆盖安装旧版本。
- 图标与启动图由脚本生成：`python scripts/make_pwa_icons.py`（同时生成 `public/` 的 PWA 图标与 Android `mipmap-*/ic_launcher*`）、`python scripts/make_android_splash.py`（生成 11 张深绿品牌启动图覆盖 `android/app/src/main/res/drawable*/splash.png`）。
- 原生能力封装在 `src/lib/native.ts`（全部动态 `import('@capacitor/...')`，在桌面与纯网页环境下自动跳过），存储适配在 `src/lib/storage.ts` 的 `nativeAdapter`。

## 官方网站与上线部署

官网是纯静态站点，位于 `website/`：

```
website/
├── index.html / styles.css / main.js     首页与交互（滚动入场、画廊切换、移动菜单）
├── manifest.webmanifest                  官网 PWA 清单
├── fonts/                                中文字体子集 serif-subset.woff2 / sans-subset.woff2
├── assets/                               Logo、图标、og.png、screens/ 界面截图
├── app/                                  网页版（由 dist/ 复制）→ 访问 /app/
├── download/                             Setup / Portable / APK 与 SHA256SUMS.txt
└── updates/                              应用内更新源
    ├── desktop/                          latest.yml + Setup 安装包 + .blockmap → /updates/desktop/
    └── android/version.json              versionName / versionCode / APK 地址 / sha256 → /updates/android/version.json
```

```bash
python scripts/make_site_fonts.py   # 重新生成官网中文字体子集（需 fonttools、brotli，见脚本注释）
node scripts/pack-site.mjs          # 复制 dist/ → website/app/、release/ 安装包 → website/download/ 与 website/updates/，打包 deploy/shiguang-website.zip 与 deploy/shiguang-server.zip
python -m http.server 4180          # 在 website/ 目录本地预览官网
```

界面截图巡检脚本 `scripts/site-shots.mjs`（官网桌面 + 手机视口）与 `scripts/mobile-shots.mjs`（应用移动端 20 张）依赖 `playwright-core` 与本机 Edge，按需安装：`npm i --no-save playwright-core`。桌面窗口行为测试 `scripts/desktop-window-test.mjs` 无额外依赖（先启动 `拾光.exe --remote-debugging-port=9333`）。

**部署到腾讯云 + 宝塔面板**：完整步骤、Nginx 配置说明、HTTPS、带宽优化与验收清单见 [`docs/宝塔部署指南.md`](docs/宝塔部署指南.md)，Nginx 参考配置见 [`deploy/shiguang.nginx.conf`](deploy/shiguang.nginx.conf)。简要流程：

1. 宝塔安装 Nginx 与 Node.js 版本管理器（Node 20 / 22 LTS）；
2. 新建纯静态站点（根目录 `/www/wwwroot/shiguang`），上传 `deploy/shiguang-website.zip` 解压到根目录；
3. 上传 `deploy/shiguang-server.zip` 到 `/www/shiguang-server` 解压，用宝塔「Node 项目」或 systemd / PM2 启动 `server/index.mjs`（监听 `127.0.0.1:3100`，**不要**在防火墙放行 3100）；
4. 合并 Nginx 配置片段（静态站 + `location ^~ /api/` 反代到 `http://127.0.0.1:3100`），重载 Nginx；
5. 绑定域名并申请 Let's Encrypt 证书 → 开启强制 HTTPS → 按指南验收清单逐项检查（`/api/health`、注册两个账号互不可见、三端登录同步等）。

### 从 GitHub 直接部署（无需上传安装包）

仓库里已包含官网源文件、服务端（`server/` 零依赖）、网页版源码与部署脚本；桌面端 / 安卓安装包放在 GitHub Releases（标签 `v1.2.0`），网页版 `/app/` 由服务器现场构建。给服务器上的 AI 的完整指令见 [`deploy/AI_DEPLOY_FROM_GIT.md`](deploy/AI_DEPLOY_FROM_GIT.md)。手动执行只需两条命令：

```bash
git clone --depth 1 https://github.com/ituserXY/PickingUpTimeAPP.git /opt/shiguang-src
cd /opt/shiguang-src
sudo bash deploy/deploy-from-git.sh --domain shiguang.example.com --email you@example.com
# 只有 IP / 暂不配证书： sudo bash deploy/deploy-from-git.sh --domain 1.2.3.4 --ssl none
# 国内服务器建议： --npm-registry https://registry.npmmirror.com
```

脚本依次完成：预检（git / curl / unzip / zip、Node ≥ 20.19 或 ≥ 22.12、npm）→ 拉取/更新代码到 `/opt/shiguang-src` → `npm ci`（跳过 electron 二进制）+ `npm run build` → 从 Releases 下载 3 个安装包到 `release/` 并合入 `deploy/feed/` 的更新清单 → `node scripts/pack-site.mjs` 组装 `website/{app,download,updates}` 与两个部署 zip → 交给 [`deploy/deploy.sh`](deploy/deploy.sh) 完成 Nginx / systemd / 证书 / 10 项验收。幂等，升级时重跑同一条命令即可（保留 `/www/shiguang-server/data`）。

| 参数 | 说明 |
| --- | --- |
| `--build-only` | 只构建与打包，不动 Nginx / systemd |
| `--ref <branch\|tag>` | 指定分支或标签（如 `v1.2.0`），默认 `main` |
| `--assets-base <url\|dir>` | 安装包来源：镜像前缀或本地目录，默认 GitHub Releases 的 `v<版本>` 地址 |
| `--npm-registry <url>` | npm 镜像 |
| `--skip-install` / `--skip-build` | 复用已有 `node_modules` / `dist/` |
| `--domain / --email / --ssl / --cert / --key / --site-dir / --server-dir / --port` | 原样传给 `deploy.sh` |

> 发新版本时：本地 `npm run release` 构建三端并生成 `release/latest.yml`、`release/*.blockmap`、`release/RELEASE_NOTES.txt` → 把这三类小文件复制到 `deploy/feed/desktop/`（与 `deploy/feed/RELEASE_NOTES.txt`）并提交 → 在 GitHub 创建 `v<版本>` Release 并上传 3 个安装包（Setup / Portable / APK）→ 服务器重跑 `deploy-from-git.sh`。

### 账号与同步服务端（`server/`）

纯 Node 零依赖，目录结构：`server/index.mjs`（启动入口）、`server/app.mjs`（路由与业务）、`server/store.mjs`（持久化与索引）、`server/package.json`。运行数据在 `DATA_DIR`（默认 `server/data/`）：

```
server/data/
├── users.json          账号列表（邮箱、昵称、scrypt 盐与哈希、创建时间）
├── sessions.json       会话（令牌 SHA-256 哈希、所属用户、过期时间）
└── data/u_xxxxxxxx.json  每个账号一份独立数据文件（version / updatedAt / data）
```

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3100` | 监听端口（建议只监听 `127.0.0.1`，由 Nginx 反代） |
| `HOST` | `127.0.0.1` | 监听地址 |
| `DATA_DIR` | `server/data` | 数据目录 |
| `TOKEN_TTL_DAYS` | `30` | 会话有效天数（滑动续期） |
| `MAX_AUTH_PER_10MIN` | `60` | 单 IP 每 10 分钟注册 / 登录请求上限 |

接口一览（统一错误格式 `{error:{code,message}}`）：

| 方法与路径 | 说明 |
| --- | --- |
| `GET /api/health` | 健康检查 `{ok,name,version,time}` |
| `POST /api/auth/register` | 注册 `{email,password,nickname?}` → `{token,user}` |
| `POST /api/auth/login` | 登录 `{email,password}` → `{token,user}` |
| `POST /api/auth/logout` | 退出并吊销当前令牌（Bearer） |
| `GET /api/auth/me` | 当前账号资料 |
| `PATCH /api/auth/profile` | 改昵称 / 改密码（改密码会吊销其他设备会话） |
| `GET /api/data` | 拉取当前账号云端数据 `{version,updatedAt,data}` |
| `PUT /api/data` | 推送 `{baseVersion,data}`，版本不匹配返回 409 与云端快照 |

## 应用内更新与发版流程

### 三端更新机制

| 端 | 检查方式 | 下载与安装 | 更新源 |
| --- | --- | --- | --- |
| Windows 安装版 | 启动后约 8 秒首检，之后每 4 小时检查；设置页可手动「检查更新」 | `electron-updater` 后台静默下载（差分），完成后提示「重启并更新」，点击后静默安装并重启 | `https://你的域名/updates/desktop/latest.yml`（generic provider，打包时写在 `package.json` 的 `build.publish`） |
| Android | 启动约 4 秒后检查一次；设置页「软件更新」可随时手动检查 | 应用内下载 APK 到缓存目录 → SHA-256 校验 → `FileProvider` 调起系统安装器覆盖安装 | `https://你的域名/updates/android/version.json`（默认取同步服务器地址的同源 `/updates/android/version.json`，也可用 `VITE_UPDATE_BASE` 或 `localStorage['shiguang-update-base']` 覆盖） |
| 网页版 / PWA | Service Worker 更新检测：每 30 分钟、切回前台时自动检查；设置页可手动检查 | 底部提示「拾光有新版本 · 立即刷新」，点击后刷新页面加载新版本 | 与网页版同源的 `sw.js`（每次构建自动注入新的 `BUILD_ID`） |

- **不支持的情况**：Windows 便携版（单文件 exe，检测到 `PORTABLE_EXECUTABLE_DIR`）与开发模式（未打包）会在设置页显示「当前版本不支持应用内更新」，请到官网下载新版；首次从 v1.1 或更早版本升级到 v1.2 也需要手动安装一次。
- **数据保留**：三端更新都不会触碰用户数据 —— 桌面端数据在 `%APPDATA%\拾光`，Android 覆盖安装保留应用数据，网页版数据在 `localStorage`。
- **版本比较**：桌面端由 `electron-updater` 比较 `latest.yml` 的 `version` 与 `package.json` 的 `version`；Android 端比较 `version.json` 的 `versionCode` 与 APK 的 `versionCode`（**每次发版必须递增**，`npm run release` 会自动 +1）；网页版比较 `sw.js` 的 `BUILD_ID`。

### 发布一个新版本

```bash
# 最常用：自动把补丁版本号 +1（例如 1.0.0 → 1.0.1），并完成全部构建与更新源生成
npm run release -- --bump patch --notes "修复了若干问题，优化同步速度"

# 指定版本号 / 从文件读取更新说明
npm run release -- --version 1.3.0 --notes-file release-notes.md

# 只重新生成官网部署包与更新源（跳过三端构建）
npm run release -- --skip-build
```

`scripts/release.mjs` 会依次完成：

1. **同步版本号**：`package.json`、`server/package.json`、`server/app.mjs`、`server/index.mjs`、`android/app/build.gradle`（`versionName` 同步、`versionCode` +1）、`website/index.html`、`website/main.js`、`README.md`、`docs/宝塔部署指南.md`；
2. **写入更新说明** `release/RELEASE_NOTES.txt`（`--notes` / `--notes-file`，不传则保留原文）；
3. **构建三端**：`npm run build`（网页版 / PWA，注入新的 `BUILD_ID`）→ `npx electron-builder --win --x64`（生成安装包、便携版、`latest.yml`、`.blockmap`）→ `node scripts/build-android.mjs --skip-build`（`cap sync` + Gradle 签名 APK，自动把 `versionCode` 写进 APK）；
4. **生成更新源**：`node scripts/pack-site.mjs` 把 `latest.yml`、`Shiguang-Setup-<版本>-x64.exe`、`.blockmap` 复制到 `website/updates/desktop/`，计算 APK 的 SHA-256 与大小并写入 `website/updates/android/version.json`，同时复制网页版到 `website/app/`、安装包到 `website/download/` 并重打 `deploy/shiguang-website.zip` 与 `deploy/shiguang-server.zip`；
5. 打印上线步骤：把 `deploy/shiguang-website.zip` 上传到服务器站点根目录解压即可 —— 已安装 1.2.0 的桌面端与安卓端会在下次检查时自动发现新版本，网页版用户刷新即得。

> 也可以分步执行：`npm run build` → `npx electron-builder --win --x64` → `node scripts/build-android.mjs --skip-build` → `node scripts/pack-site.mjs`（修改版本号时记得手动同步上述文件）。

### 本地验证更新链路

```bash
# 模拟桌面端更新源：把更新源指向本地 HTTP 服务
# 1) 在临时目录准备 updates/desktop/latest.yml（version 改为比当前更高的版本，path 指向真实的 Setup exe 与 blockmap，sha512/size 与文件一致）
# 2) 启动静态服务（如 python -m http.server 4190）
# 3) 启动打包后的拾光，并覆盖更新源地址：
SHIGUANG_UPDATE_URL=http://127.0.0.1:4190/updates/desktop/ "release/win-unpacked-1.2.0/拾光.exe"
```

- 打开「设置 → 软件更新」可看到 `checking → available → downloading → downloaded` 的完整状态变化与进度条，底部出现「重启并更新」提示条；点击「重启并更新」会静默安装并重启。
- 安卓端无真机时，可用 `src/lib/updater.ts` 的 `parseAndroidFeed` / 比较逻辑做单元级验证，或通过浏览器注入 `window.Capacitor` 模拟 `version.json` 返回；真机验证时把 `version.json` 的 `versionCode` 改成比当前 APK 大 1、`url` 指向真实 APK 即可看到下载进度与系统安装器。
- 网页版：本地 `python -m http.server 4180` 预览 `website/`（`/app/` 为打包后的网页版），修改 `website/app/sw.js` 中的 `BUILD_ID` 后刷新页面，即可看到「拾光有新版本 · 立即刷新」提示条。

## 数据存储

- **桌面端**：`%APPDATA%\拾光\shiguang-data.json`（游客）或 `shiguang-data-<userId>.json`（已登录账号），按账号分文件保存；设置页「数据管理」可一键打开所在文件夹，也支持导出 / 导入 JSON 备份
- **Android 端**：应用 WebView 本地存储（`localStorage`），游客 key 为 `shiguang-data-v1`，账号 key 为 `shiguang-data-v1:<userId>`；可通过「设置 → 数据管理 → 导出备份」经系统分享面板保存为文件
- **网页版 / 浏览器预览**：`localStorage`，规则同 Android 端；登录态存 `shiguang-auth-v1`，同步元数据存 `shiguang-sync-v1:<userId>`
- **云端（登录后）**：服务端 `DATA_DIR/data/<userId>.json`，按账号独立一份；服务端只通过 Bearer 令牌识别身份，无法读取其他账号数据
- 首次启动会写入一套相对当天日期生成的示例数据（待办、日程、目标、专注记录），可在设置页一键清空或重置
- 未登录时三端数据各自保存在设备本地，互不联网；登录同一账号后自动同步；需要离线迁移时仍可使用导出的 JSON 备份导入
- 退出登录不会删除本机账号缓存，再次登录同一账号可直接恢复；游客空间数据始终独立保留

## 目录结构

```
electron/            主进程 main.cjs（窗口自适应居中、位置记忆、托盘、通知、快捷键、按账号分文件存储、electron-updater 自动更新）与预加载桥接 preload.cjs
server/              账号与同步服务端（零依赖 Node）：index.mjs 启动入口、app.mjs 路由与业务、store.mjs 持久化、package.json
src/
  components/        弹窗、抽屉、侧边栏、顶栏、MobileChrome（移动顶栏/底栏/更多面板）、AuthModal（登录注册）、
                     SyncDialogs（冲突 / 导入确认）、AccountSettingsCard（设置页账号卡片）、UpdateBanner（全局更新提示条）、
                     UpdateSettingsCard（设置页软件更新卡片）、图表、搜索面板、快速添加等
  hooks/             useReminders（到点提醒轮询）、useIsMobile（≤860px 响应式断点）、useSyncView（同步状态文案）
  lib/               日期与农历、自然语言解析、重复规则、统计分析、示例数据、存储适配（web / native，按账号命名空间）、
                     cloud.ts（同步 API 客户端与服务器地址）、syncState.ts（同步状态机文案）、原生能力封装 native.ts、
                     appVersion.ts（构建时注入的版本号）、updater.ts（安卓 version.json 检查与 APK 安装）、pwaUpdate.ts（SW 更新检测）
  pages/             今日 / 待办 / 日历 / 目标 / 专注 / 统计 / 设置
  store/             Zustand 全局状态与全部业务动作（含登录注册、同步引擎、冲突处理、游客数据导入、更新状态）
  styles/            设计系统变量与页面样式（base / layout / components / pages / account.css / update.css / mobile.css）
  types.ts           数据模型与桌面桥接类型
public/              manifest.webmanifest、sw.js（CACHE 名含 __BUILD_ID__ 构建占位）、PWA 图标（随构建复制到 dist/）
android/             Capacitor Android 工程（签名配置、图标、启动图、权限、ShiguangUpdaterPlugin 应用内更新插件）
website/             官方网站静态站（index.html / styles.css / main.js / assets / fonts / updates/ 更新源）
deploy/              部署脚本 deploy.sh / deploy-from-git.sh、AI 部署指令、Nginx 参考配置、feed/ 更新清单与打包输出（*.zip 不入库）
docs/                界面截图 docs/screenshots、宝塔部署指南
build/               应用图标 icon.ico / icon.png / tray.png
scripts/             图标 / 启动图 / PWA 图标 / OG 图 / 官网字体子集 / Android 构建 / 官网打包 / 发版 release.mjs / 服务端测试 / 截图巡检脚本
capacitor.config.ts  Capacitor 配置（appId com.shiguang.app、webDir dist）
```

## 界面预览

| 日历（月视图） | 日历（周视图） |
| --- | --- |
| ![日历](docs/screenshots/calendar.png) | ![周视图](docs/screenshots/calendar-week.png) |

| 目标规划 | 专注空间 |
| --- | --- |
| ![目标](docs/screenshots/goals.png) | ![专注](docs/screenshots/focus.png) |

| 数据统计 | 快速添加 |
| --- | --- |
| ![统计](docs/screenshots/stats.png) | ![快速添加](docs/screenshots/quick-add.png) |

![深色主题](docs/screenshots/today-dark.png)
