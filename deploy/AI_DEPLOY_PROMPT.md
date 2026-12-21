# 给服务器 AI 的部署指令 · 拾光 Shiguang v1.2.0

> 把本文件整段发给服务器上的 AI（或让它直接读取 `AI_DEPLOY_PROMPT.md`），即可让它自主完成部署与验收。
> 当前工作目录：部署工具包解压后的 `shiguang-deploy-v1.2.0/`。

## 你的任务

在这台 Linux 服务器（腾讯云 4H4G + 宝塔面板，或任意带 Nginx 的 Linux）上，部署拾光 v1.2.0 的线上环境：官网静态站、网页版 `/app/`、安装包下载 `/download/`、应用内更新源 `/updates/`、账号与同步服务（Node.js 20+，零依赖，无数据库）。部署完成后必须逐项验收并输出报告。

## 第零步：认识文件并拼装官网包（重要）

用户上传了 12 个文件（应在同一个目录，例如 `/root/shiguang/`）：

```
shiguang-deploy-v1.2.0.zip        部署工具包（约 0.1 MB），解压得到本目录 shiguang-deploy-v1.2.0/
shiguang-web-part01.zip           官网包分卷 1/11（40 MB）
shiguang-web-part02.zip           官网包分卷 2/11（40 MB）
shiguang-web-part03.zip           官网包分卷 3/11（40 MB）
shiguang-web-part04.zip           官网包分卷 4/11（40 MB）
shiguang-web-part05.zip           官网包分卷 5/11（40 MB）
shiguang-web-part06.zip           官网包分卷 6/11（40 MB）
shiguang-web-part07.zip           官网包分卷 7/11（40 MB）
shiguang-web-part08.zip           官网包分卷 8/11（40 MB）
shiguang-web-part09.zip           官网包分卷 9/11（40 MB）
shiguang-web-part10.zip           官网包分卷 10/11（40 MB）
shiguang-web-part11.zip           官网包分卷 11/11（约 28 MB）
SHA256SUMS-parts.txt              分卷校验值清单（可选，用于排查损坏的分卷）
```

官网包因超过单文件 100 MB 限制被切成 11 个二进制分卷（每个约 40 MB，统一 `.zip` 后缀，方便平台按扩展名接收），必须按 part01 → part11 的顺序拼回一个 zip 才能使用。**注意：这些分卷虽然叫 `.zip`，但单个分卷并不是有效的 zip，不要单独 `unzip` 它，也不要用文本编辑器打开或改文件名。** 两种做法任选其一：

- **推荐**：直接运行 `deploy.sh`，它会自动在 `packages/`、本目录、上层目录、当前目录寻找 `shiguang-web-part*.zip`（也兼容旧命名 `shiguang-website.zip.partNN`），按文件名排序拼装成 `packages/shiguang-website.zip` 并校验 SHA-256；
- **手动**（或脚本提示找不到分卷时）：

```bash
cd /root/shiguang                          # 存放 12 个文件的目录
ls -l shiguang-web-part*.zip               # 确认 part01 ~ part11 十一个都在，每个 41943040 字节（part11 为 29731964）
sha256sum -c SHA256SUMS-parts.txt          # 可选：全部 OK 说明分卷完整
unzip -q -o shiguang-deploy-v1.2.0.zip     # 如已解压可跳过
cd shiguang-deploy-v1.2.0
cat ../shiguang-web-part*.zip > packages/shiguang-website.zip
sha256sum packages/shiguang-website.zip
# 必须等于：521caa80ba96f525884050aa0dc1a66c04efa6e2191bf84e237c57084aab7dd9
```

分卷是二进制切片：**不要**改文件名、不要用文本编辑器打开、不要用 `unzip` 解压分卷本身、不要只传其中几个。校验值不一致说明分卷缺失或传输损坏，需要重新上传对应分卷（可用 `sha256sum -c SHA256SUMS-parts.txt` 定位是哪一个）并删除 `packages/shiguang-website.zip` 后重来。

## 第一步：确认参数

开始前先确认两个参数（用户消息里通常已给出；没给就先问用户，不要自己编）：

- `DOMAIN`：已解析到本机公网 IP 并完成备案的域名（如 `shiguang.example.com`）；用户只想用 IP 访问时，直接填服务器公网 IP 并加 `--ssl none`（如 `--domain 1.2.3.4 --ssl none`）
- `EMAIL`：申请 Let's Encrypt 证书用的邮箱（可选）

如果用户已有证书文件，记录 `--cert <fullchain.pem>` 与 `--key <privkey.pem>`。

## 第二步：一键部署（首选）

```bash
cd /root/shiguang/shiguang-deploy-v1.2.0

# 有域名（自动复用/申请证书，启用 HTTPS）
sudo bash deploy.sh --domain <DOMAIN> --email <EMAIL>

# 只有 IP（把公网 IP 填在 --domain）或暂时不配证书
sudo bash deploy.sh --domain 1.2.3.4 --ssl none

# 已有证书
sudo bash deploy.sh --domain <DOMAIN> --cert /path/fullchain.pem --key /path/privkey.pem
```

脚本会依次完成：环境检查 → 拼装分卷并校验官网包/服务端包 SHA-256 → 检测/安装 Nginx（优先识别宝塔 Nginx，配置写入 `/www/server/panel/vhost/nginx/`；否则系统 Nginx 写入 `/etc/nginx/conf.d/`）→ 检测/安装 Node ≥ 20 → 解压官网到 `/www/wwwroot/shiguang` → 解压服务端到 `/www/shiguang-server`（保留 `data/`）→ 写入并启动 systemd 服务 `shiguang-api` → 解析/申请证书 → 生成 Nginx 配置并重载 → 执行 10 项自动验收。

脚本可重复执行（幂等）：升级时再次执行同一条命令即可，会覆盖代码与站点文件、保留账号数据、重启服务。

## 第三步：硬约束（必须遵守，脚本已满足，手工排查时也不得违反）

1. 账号服务只监听 `127.0.0.1:3100`，**禁止**把 `HOST` 改为 `0.0.0.0`，**禁止**在防火墙/云安全组放行 3100。
2. `/www/shiguang-server` 及其 `data/` 目录**禁止**放进网站根目录 `/www/wwwroot/shiguang`。
3. 覆盖升级时**不得删除** `/www/shiguang-server/data`（账号、会话与每个账号的数据都在这里）。
4. 不得删除站点下的 `updates/` 目录，且 `/updates/` 必须保持 `Cache-Control: no-store`。
5. 站点必须部署在域名根目录（页面使用 `/download/...`、`/app/` 绝对路径），不能放子目录。
6. Nginx 的 `/api/` 反代必须是 `proxy_pass http://127.0.0.1:3100;`，**末尾不能加斜杠**。
7. 不要修改 `packages/*.zip` 里的内容；不要手动改 `website/updates/*` 的版本号或校验值；不要改动分卷文件。

## 第四步：验收（脚本已自动执行；若脚本失败或手工部署，逐条手动验证）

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

## 第五步：脚本失败时的手工路径

脚本任一步失败都会打印 `[shiguang][error]` 并退出，按提示修复后重新执行即可（幂等）。常见失败与处理：

| 报错 | 处理 |
|------|------|
| `missing bundle file: .../packages/shiguang-website.zip` | 分卷没和工具包放在一起，或解压后没拼装。按第零步把 11 个分卷（`shiguang-web-part01..11.zip`）放到工具包同级父目录（或手动 `cat` 拼装），再执行脚本 |
| `checksum mismatch` | 分卷缺失/损坏。用 `sha256sum -c SHA256SUMS-parts.txt` 找出坏卷并重新上传，`rm -f packages/shiguang-website.zip` 后重跑 |
| `Node.js >= 20 is required` | 在宝塔「Node.js 版本管理器」安装 20/22 LTS，或手动安装后重跑 |
| `nginx -t failed` | 查看输出的报错行；常见是宝塔已有同名 vhost 或证书路径不存在。修好后 `nginx -t && nginx -s reload` 再重跑脚本 |
| `account service is not healthy` | 查看 `journalctl -u shiguang-api -n 50 --no-pager`；常见是 3100 被占用（`ss -lntp | grep 3100`）或 Node 路径不对 |

若需完全手工部署（与 `docs/Shiguang-v1.2.0-Deployment-Manual.docx` 第 3~6 章一致）：

1. 按第零步拼装并校验 `packages/shiguang-website.zip`；确认 Nginx 已安装并运行（宝塔：`/www/server/nginx/sbin/nginx -t`、`-s reload`；系统 Nginx：`nginx -t && systemctl reload nginx`）。
2. 确认 Node ≥ 20：`command -v node` 或 `/www/server/nodejs/v*/bin/node -v`。
3. 解压官网包到 `/www/wwwroot/shiguang`，确认 `index.html`、`app/index.html`、`download/SHA256SUMS.txt`、`updates/desktop/latest.yml`、`updates/android/version.json` 都在。
4. 解压 `packages/shiguang-server.zip` 到 `/www/shiguang-server`，确认 `index.mjs`、`app.mjs`、`store.mjs`、`package.json` 存在；`mkdir -p /www/shiguang-server/data/data && chown -R www:www /www/shiguang-server && chmod 700 /www/shiguang-server/data`。
5. 写 `/etc/systemd/system/shiguang-api.service`（`User=www`、`WorkingDirectory=/www/shiguang-server`、`Environment=HOST=127.0.0.1`、`Environment=PORT=3100`、`Environment=DATA_DIR=/www/shiguang-server/data`、`ExecStart=<node 绝对路径> /www/shiguang-server/index.mjs`、`Restart=always`），然后 `systemctl daemon-reload && systemctl enable --now shiguang-api`。
6. Nginx 配置参考 `nginx/shiguang.nginx.conf.reference`（把域名、证书路径替换为实际值，删除重复的 `root`/`server_name` 后合并进站点配置；宝塔服务器写入 `/www/server/panel/vhost/nginx/shiguang-<域名>.conf`）。
7. 证书：宝塔面板「网站 → 设置 → SSL → Let's Encrypt」申请后开启强制 HTTPS，再重新执行 `deploy.sh` 让脚本自动切换 HTTPS 配置；或 `certbot certonly --webroot -w /www/wwwroot/shiguang -d <DOMAIN>`。

## 第六步：向用户汇报（按此格式输出）

```
拾光 v1.2.0 部署报告
- 访问地址：https://<DOMAIN>/ （网页版：/app/）
- 部署模式：HTTPS / HTTP（是否已申请证书）
- 分卷拼装：官网包 SHA-256 校验通过（521caa80…7dd9）
- 站点目录：/www/wwwroot/shiguang
- 账号服务：/www/shiguang-server（systemd 单元 shiguang-api，监听 127.0.0.1:3100）
- Nginx 配置：<生成的配置文件路径>
- 验收结果：10 项逐条 PASS/FAIL（附失败项原因与处理）
- 后续提醒：客户端填写 https://<DOMAIN>；升级时重新上传新版 12 个文件（工具包 + 11 个分卷）并再次执行 deploy.sh（保留 data/）；建议配置每日备份
```

## 附：部署后可选加固（向用户建议，不要擅自修改其安全组/面板设置）

- 云安全组只放行 80、443；确认 3100 未对外。
- 宝塔面板：修改默认端口、开启面板 SSL、设置授权 IP。
- 备份：`tar -czf /www/backup/shiguang-data-$(date +%F).tgz /www/shiguang-server/data`（每日计划任务）。
- 更多运维、发版（`npm run release`）、带宽优化与排查见 `docs/` 内两份文档。
