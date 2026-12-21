# 给服务器 AI 的部署指令 · 从 GitHub 直接部署拾光 Shiguang v1.2.0

> 适用场景：服务器上**不需要**再上传 12 个部署包文件，只需要能访问 GitHub。
> 把本文件整段发给服务器上的 AI（或让它读取仓库里的 `deploy/AI_DEPLOY_FROM_GIT.md`），即可自主完成「拉代码 → 构建 → 组装 → 部署 → 验收」。

## 你的任务

在这台 Linux 服务器（腾讯云 4H4G + 宝塔面板，或任意带 Nginx 的 Linux，需能访问 `github.com` 与 npm）上，从 GitHub 仓库 `https://github.com/ituserXY/shiguang.git` 部署拾光 v1.2.0 的线上环境：官网静态站、网页版 `/app/`、安装包下载 `/download/`、应用内更新源 `/updates/`、账号与同步服务（Node.js ≥ 20.19，零依赖，无数据库）。部署完成后必须逐项验收并输出报告。

## 第零步：认识仓库结构（重要）

GitHub 仓库里**有**：

```
website/index.html styles.css main.js assets/ fonts/   官网静态站源文件
server/index.mjs app.mjs store.mjs package.json        账号与同步服务（零依赖，Node 直接跑）
src/ electron/ public/ scripts/                        桌面端 / 网页版源码与构建、打包脚本
deploy/deploy.sh                                       一键部署脚本（Nginx / systemd / 证书 / 10 项验收）
deploy/deploy-from-git.sh                              本流程入口：拉代码 → 构建 → 组装 → 调用 deploy.sh
deploy/feed/desktop/latest.yml + *.blockmap            桌面端更新清单与差分包（小文件，已入库）
deploy/feed/RELEASE_NOTES.txt                          本版本更新说明（写入更新清单）
deploy/AI_DEPLOY_FROM_GIT.md                           本文件
docs/                                                  部署文档与截图
```

GitHub 仓库里**没有**（二进制产物，已用 `.gitignore` 排除）：

```
Shiguang-Setup-1.2.0-x64.exe       146 MB   桌面安装版
Shiguang-Portable-1.2.0-x64.exe    123 MB   桌面便携版
shiguang-android-1.2.0.apk          15 MB   安卓安装包
```

这三个安装包放在 **GitHub Releases**（标签 `v1.2.0`）：`https://github.com/ituserXY/shiguang/releases/tag/v1.2.0`，`deploy-from-git.sh` 会自动下载到 `/opt/shiguang-src/release/`，不需要你手动处理。网页版 `/app/`（`dist/`）由脚本在服务器上现场 `npm run build` 构建，官网目录（`website/app`、`website/download`、`website/updates`）与两个 zip 由 `scripts/pack-site.mjs` 组装。

## 第一步：确认参数

开始前确认两个参数（用户消息里通常已给出；没给就先问用户，不要自己编）：

- `DOMAIN`：已解析到本机公网 IP 并完成备案的域名（如 `shiguang.example.com`）；用户只想用 IP 访问时，直接填服务器公网 IP 并加 `--ssl none`（如 `--domain 1.2.3.4 --ssl none`）
- `EMAIL`：申请 Let's Encrypt 证书用的邮箱（可选）

如果用户已有证书文件，记录 `--cert <fullchain.pem>` 与 `--key <privkey.pem>`。

## 第二步：一条命令部署（首选）

```bash
# 1) 取仓库（公开仓库，无需任何凭据；只取部署需要的文件也可以整仓克隆）
git clone --depth 1 https://github.com/ituserXY/shiguang.git /opt/shiguang-src
cd /opt/shiguang-src

# 2) 一键部署（把域名/邮箱换成实际值）
sudo bash deploy/deploy-from-git.sh --domain <DOMAIN> --email <EMAIL>

# 只有 IP 或暂时不配证书
sudo bash deploy/deploy-from-git.sh --domain 1.2.3.4 --ssl none

# 已有证书
sudo bash deploy/deploy-from-git.sh --domain <DOMAIN> --cert /path/fullchain.pem --key /path/privkey.pem

# 国内服务器建议加 npm 镜像；GitHub 下载慢时见第四步
sudo bash deploy/deploy-from-git.sh --domain <DOMAIN> --email <EMAIL> --npm-registry https://registry.npmmirror.com
```

脚本会依次完成（幂等，可重复执行用于升级）：

0. 预检：root、`git / curl / unzip / zip`（缺失自动安装）、Node ≥ 20.19 或 ≥ 22.12（缺失尝试 NodeSource 22.x；宝塔服务器建议先在「软件商店 → Node.js 版本管理器」装 22 LTS）、npm
1. 拉取/更新仓库到 `/opt/shiguang-src`（默认 `main` 分支，可用 `--ref v1.2.0` 固定标签）
2. `npm ci`（跳过 electron 二进制下载）→ `npm run build`（`tsc --noEmit && vite build`）生成 `dist/` 网页版
3. 从 GitHub Releases 下载 3 个安装包到 `/opt/shiguang-src/release/`，并把仓库里的 `deploy/feed/` 小文件（`latest.yml`、`.blockmap`、`RELEASE_NOTES.txt`）复制进去
4. `node scripts/pack-site.mjs` 组装 `website/app/`、`website/download/`、`website/updates/`，并打包 `deploy/shiguang-website.zip` 与 `deploy/shiguang-server.zip`
5. 把刚打好的两个包交给 `deploy/deploy.sh`：检测/安装 Nginx（优先宝塔 Nginx，配置写入 `/www/server/panel/vhost/nginx/`）→ 解压官网到 `/www/wwwroot/shiguang` → 解压服务端到 `/www/shiguang-server`（保留 `data/`）→ 写入并启动 systemd 服务 `shiguang-api` → 解析/申请证书 → 生成 Nginx 配置并重载 → 执行 10 项自动验收

脚本可重复执行（幂等）：升级时再次执行同一条命令即可，会重新拉代码、重新构建、覆盖代码与站点文件、保留账号数据、重启服务。

### 其它常用参数

| 参数 | 说明 |
|------|------|
| `--build-only` | 只做第 0~4 步（拉代码、构建、组装、打包），不动 Nginx / systemd / 证书。可用于先验证构建是否成功 |
| `--skip-install` / `--skip-build` | 复用已有 `node_modules` / `dist/`，加快重复执行 |
| `--src-dir <dir>` | 代码目录，默认 `/opt/shiguang-src` |
| `--ref <branch\|tag>` | 指定分支或标签，默认 `main`；发版后可用 `--ref v1.2.0` 锁定版本 |
| `--version <x.y.z>` | 指定版本号，默认读取检出代码的 `package.json` |
| `--assets-base <url\|dir>` | 安装包来源：URL 前缀（镜像）或本地目录，默认 `https://github.com/ituserXY/shiguang/releases/download/v<版本>` |
| `--npm-registry <url>` | npm 镜像，如 `https://registry.npmmirror.com` |
| `--site-dir / --server-dir / --port / --ssl / --cert / --key` | 原样传给 `deploy.sh`，含义同部署包版本 |

## 第三步：硬约束（必须遵守，脚本已满足，手工排查时也不得违反）

1. 账号服务只监听 `127.0.0.1:3100`，**禁止**把 `HOST` 改为 `0.0.0.0`，**禁止**在防火墙/云安全组放行 3100。
2. `/www/shiguang-server` 及其 `data/` 目录**禁止**放进网站根目录 `/www/wwwroot/shiguang`。
3. 覆盖升级时**不得删除** `/www/shiguang-server/data`（账号、会话与每个账号的数据都在这里）。
4. 不得删除站点下的 `updates/` 目录，且 `/updates/` 必须保持 `Cache-Control: no-store`。
5. 站点必须部署在域名根目录（页面使用 `/download/...`、`/app/` 绝对路径），不能放子目录。
6. Nginx 的 `/api/` 反代必须是 `proxy_pass http://127.0.0.1:3100;`，**末尾不能加斜杠**。
7. 不要修改 `server/` 源码逻辑、不要手改 `website/updates/*` 的版本号或校验值；`deploy/feed/` 下的文件属于发布元数据，不要改。

## 第四步：国内服务器网络慢时的处理（不要跳过安装包）

- **npm 慢/失败**：加 `--npm-registry https://registry.npmmirror.com`；Node 本身建议用宝塔「Node.js 版本管理器」安装 22 LTS。
- **GitHub 克隆慢**：可改用镜像地址，例如 `git clone --depth 1 https://ghfast.top/https://github.com/ituserXY/shiguang.git /opt/shiguang-src`，或让用户把仓库打包上传后解压到 `/opt/shiguang-src`（只要目录里有 `package.json`、`scripts/`、`deploy/`、`website/`、`server/` 即可，脚本会自动识别已有目录并跳过克隆失败）。
- **Releases 安装包下载慢/失败**：脚本会给出明确报错。任选其一：
  1. 用镜像前缀：`--assets-base https://ghfast.top/https://github.com/ituserXY/shiguang/releases/download/v1.2.0`（把域名换成可用的镜像）；
  2. 让用户在浏览器打开 `https://github.com/ituserXY/shiguang/releases/tag/v1.2.0` 下载 3 个文件，上传到服务器 `/opt/shiguang-src/release/` 目录，再重跑同一条命令（脚本发现文件已存在会直接复用，不再下载）。
- 安装包完整性由 `pack-site.mjs` 重新计算 SHA-256 并写入 `download/SHA256SUMS.txt` 与 `updates/android/version.json`，无需手工校验。

## 第五步：验收（脚本已自动执行；若脚本失败或手工部署，逐条手动验证）

```bash
# 1) 服务本机健康检查：期望 {"ok":true,"name":"shiguang-api","version":"1.2.0",...}
curl -s http://127.0.0.1:3100/api/health
# 2) 经 Nginx 的健康检查（HTTPS 已启用时用 https，并确保 Host 头为域名）
curl -s -H 'Host: <DOMAIN>' http://127.0.0.1/api/health
# 3) APK 下载响应头：200 且 Content-Type: application/vnd.android.package-archive
curl -I -H 'Host: <DOMAIN>' http://127.0.0.1/download/shiguang-android-1.2.0.apk
# 4) Service Worker 不缓存：Cache-Control: no-cache / no-store
curl -I -H 'Host: <DOMAIN>' http://127.0.0.1/app/sw.js
# 5) 更新源不缓存：Cache-Control: no-store
curl -I -H 'Host: <DOMAIN>' http://127.0.0.1/updates/desktop/latest.yml
# 6) 桌面端更新清单：首行为 version: 1.2.0，含 path / sha512 / size / releaseNotes
curl -s -H 'Host: <DOMAIN>' http://127.0.0.1/updates/desktop/latest.yml
# 7) 安卓端更新清单：versionName 1.2.0、versionCode 3、url 为 /download/shiguang-android-1.2.0.apk
curl -s -H 'Host: <DOMAIN>' http://127.0.0.1/updates/android/version.json
# 8) 下载文件完整性：三个文件全部 OK
cd /www/wwwroot/shiguang/download && sha256sum -c SHA256SUMS.txt
# 9) 账号数据目录已生成（首次启动后自动创建）
ls -l /www/shiguang-server/data
# 10) 服务与端口状态
systemctl status shiguang-api --no-pager
ss -lntp | grep -E ':3100|:80|:443'
```

（若已启用 HTTPS，把上面命令中的 `http://127.0.0.1` 换成 `https://127.0.0.1 -k`，或直接用真实域名 `https://<DOMAIN>/...` 验证。）

验收通过标准：1~8 全部符合预期，`ss` 显示 3100 只绑定 `127.0.0.1`，`/www/shiguang-server/data` 下出现 `users.json`、`sessions.json` 与 `data/` 目录。

## 第六步：脚本失败时的排查

| 报错 | 处理 |
|------|------|
| `git clone failed` | 服务器访问 GitHub 不通/超时：用镜像 URL 或让用户上传仓库压缩包解压到 `/opt/shiguang-src` 后重跑（已有目录时会跳过克隆） |
| `npm ci failed` | 换镜像 `--npm-registry https://registry.npmmirror.com`；确认磁盘 ≥ 2 GB 可用 |
| `npm run build failed` | 查看输出；常见是 Node 版本过低（需 ≥ 20.19 或 ≥ 22.12）或内存不足（4H4G 一般够用） |
| `Node.js >= 20.19 is required` | 在宝塔「软件商店 → Node.js 版本管理器」安装 22 LTS 后重跑；或手工安装 NodeSource 22.x |
| `failed to download https://github.com/...` | 见第四步：用 `--assets-base` 镜像，或手动把 3 个安装包放到 `/opt/shiguang-src/release/` 后重跑 |
| `missing release/latest.yml` / `missing ...blockmap` | 仓库 `deploy/feed/` 不完整：确认检出的是 `main` 最新提交（`git -C /opt/shiguang-src log -1`） |
| `nginx -t failed` | 查看输出的报错行；常见是宝塔已有同名 vhost 或证书路径不存在。修好后 `nginx -t && nginx -s reload` 再重跑 |
| `account service is not healthy` | `journalctl -u shiguang-api -n 50 --no-pager`；常见是 3100 被占用（`ss -lntp | grep 3100`）或 Node 路径不对 |

完全手工部署路径（与 `docs/宝塔部署指南.md` 一致）：克隆仓库 → `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci && npm run build` → 把 3 个安装包放进 `release/`、把 `deploy/feed/desktop/*` 与 `deploy/feed/RELEASE_NOTES.txt` 复制到 `release/` → `node scripts/pack-site.mjs` → 按部署包版本的手工步骤部署 `deploy/shiguang-website.zip` 与 `deploy/shiguang-server.zip`。

## 第七步：向用户汇报（按此格式输出）

```
拾光 v1.2.0 部署报告（GitHub 方式）
- 访问地址：https://<DOMAIN>/ （网页版：/app/）
- 部署模式：HTTPS / HTTP（是否已申请证书）
- 代码来源：https://github.com/ituserXY/shiguang.git @ <commit 短哈希>（v1.2.0）
- 构建结果：npm ci + npm run build 成功；安装包来自 GitHub Releases（3 个文件已校验）
- 站点目录：/www/wwwroot/shiguang
- 账号服务：/www/shiguang-server（systemd 单元 shiguang-api，监听 127.0.0.1:3100）
- Nginx 配置：<生成的配置文件路径>
- 验收结果：10 项逐条 PASS/FAIL（附失败项原因与处理）
- 后续提醒：客户端填写 https://<DOMAIN>；升级时重新执行同一条 deploy-from-git.sh 命令（保留 data/）；建议配置每日备份
```

## 附：部署后可选加固（向用户建议，不要擅自修改其安全组/面板设置）

- 云安全组只放行 80、443；确认 3100 未对外。
- 宝塔面板：修改默认端口、开启面板 SSL、设置授权 IP。
- 备份：`tar -czf /www/backup/shiguang-data-$(date +%F).tgz /www/shiguang-server/data`（每日计划任务）。
- 更多运维、发版（`npm run release`）、带宽优化与排查见 `docs/宝塔部署指南.md`。
