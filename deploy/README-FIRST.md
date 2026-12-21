# 拾光 Shiguang v1.2.0 · 服务器部署包（先读我）

> 官网静态站 + 网页版 `/app/` + 安装包下载 `/download/` + 应用内更新源 `/updates/` + 账号与同步服务（Node，零依赖，无需数据库）。
> 因单文件不能超过 100 MB，官网包被切成 11 个分卷（每个约 40 MB，均为 `.zip` 后缀），与「部署工具包」一起上传即可。

## 一、需要上传的 12 个文件（全部放在服务器同一个目录，例如 `/root/shiguang/`）

| 文件 | 大小 | 说明 |
|------|------|------|
| `shiguang-deploy-v1.2.0.zip` | 约 0.1 MB | 部署工具包（本文件、`deploy.sh`、`AI_DEPLOY_PROMPT.md`、两份部署文档、Nginx 参考配置、服务端包、清单与校验值） |
| `shiguang-web-part01.zip` | 40 MB | 官网包分卷 1/11 |
| `shiguang-web-part02.zip` | 40 MB | 官网包分卷 2/11 |
| `shiguang-web-part03.zip` | 40 MB | 官网包分卷 3/11 |
| `shiguang-web-part04.zip` | 40 MB | 官网包分卷 4/11 |
| `shiguang-web-part05.zip` | 40 MB | 官网包分卷 5/11 |
| `shiguang-web-part06.zip` | 40 MB | 官网包分卷 6/11 |
| `shiguang-web-part07.zip` | 40 MB | 官网包分卷 7/11 |
| `shiguang-web-part08.zip` | 40 MB | 官网包分卷 8/11 |
| `shiguang-web-part09.zip` | 40 MB | 官网包分卷 9/11 |
| `shiguang-web-part10.zip` | 40 MB | 官网包分卷 10/11 |
| `shiguang-web-part11.zip` | 约 28 MB | 官网包分卷 11/11 |

分卷是同一个 zip 的二进制切片（按 part01 → part11 顺序 `cat` 拼接即可还原），**11 个分卷缺一不可**。文件名不要改；分卷虽然以 `.zip` 结尾，但**不是**独立可解压的 zip，**不要**单独解压、不要用文本编辑器打开，也**不要**重命名或合并错顺序（脚本按文件名排序拼装，`part01..part11` 补零命名保证顺序正确）。

## 二、三步完成部署

```bash
# 1) 进入存放 12 个文件的目录，解压工具包
cd /root/shiguang
unzip -q shiguang-deploy-v1.2.0.zip
cd shiguang-deploy-v1.2.0

# 2) 拼装官网包（也可以跳过这步，直接执行第 3 步，deploy.sh 会自动寻找并拼装分卷）
cat ../shiguang-web-part*.zip > packages/shiguang-website.zip
sha256sum packages/shiguang-website.zip
#   期望：521caa80ba96f525884050aa0dc1a66c04efa6e2191bf84e237c57084aab7dd9

# 3) 一键部署（把域名换成你的；邮箱用于申请 Let's Encrypt 证书）
sudo bash deploy.sh --domain shiguang.example.com --email you@example.com
```

部署完成后访问 `https://你的域名/`。如果暂时没有域名或证书，可以先跑 HTTP 模式：

```bash
sudo bash deploy.sh --domain 服务器公网IP --ssl none            # 仅用 IP + HTTP（把 IP 原样填在 --domain）
sudo bash deploy.sh --domain shiguang.example.com --ssl none    # 有域名、暂不配证书
```

之后在宝塔面板（网站 → SSL → Let's Encrypt）或 certbot 申请好证书，再执行一次
`sudo bash deploy.sh --domain shiguang.example.com`，脚本会自动发现证书并切换为 HTTPS（HTTP 自动 301 跳转）。

## 三、工具包内文件

| 路径 | 说明 |
|------|------|
| `deploy.sh` | 一键部署脚本：自动拼装并校验分卷 → 检测/安装 Nginx 与 Node 20+ → 解压站点与服务 → 写 systemd 服务 → 生成并重载 Nginx 配置 → 处理证书 → 自动验收 10 项 |
| `AI_DEPLOY_PROMPT.md` | 给服务器上的 AI 的部署指令（整段发给它即可让它自动部署并汇报验收结果） |
| `packages/shiguang-server.zip` | 账号与同步服务部署包（约 9.4 KB）：`index.mjs`、`app.mjs`、`store.mjs`、`package.json` |
| `nginx/shiguang.nginx.conf.reference` | Nginx 参考配置（手工合并时对照用；脚本会自动生成等价配置） |
| `docs/Shiguang-v1.2.0-Deployment-Manual.docx` | 《拾光完整部署文档》Word 版（封面 + 目录 + 11 章，含完整 Nginx 配置、验收清单、发版流程、排查表、附录） |
| `docs/Baota-Deploy-Guide.md` | 宝塔面板部署指南（Markdown 版，便于 AI 读取） |
| `manifest.json` | 版本、文件清单、校验值、分卷列表、默认路径与关键接口 |
| `checksums/SHA256SUMS.txt` | 工具包内全部文件的 SHA-256 校验值 |
| `VERSION` | 版本号：1.2.0 |

> 官网包 `packages/shiguang-website.zip` 不在工具包里，由 11 个分卷在服务器上拼装得到；脚本会校验其 SHA-256 为 `521caa80…7dd9` 后才继续。
> 各分卷的 SHA-256 见上传目录外的 `SHA256SUMS-parts.txt`（随包提供，用于排查传输损坏：`sha256sum -c SHA256SUMS-parts.txt`）。

## 四、脚本做了什么

1. 检查 root、`unzip`、`curl`，识别包管理器（apt / dnf / yum）
2. 自动拼装 `shiguang-web-part01.zip … part11.zip`（如尚未拼装；也兼容旧命名 `shiguang-website.zip.partNN`）并校验官网包、服务端包的 SHA-256
3. 检测 Nginx：优先识别宝塔的 `/www/server/nginx`（配置写入 `/www/server/panel/vhost/nginx/`），否则用系统 Nginx（写入 `/etc/nginx/conf.d/` 或 `sites-enabled/`），都没有则自动安装
4. 查找 Node.js ≥ 20（含宝塔 `/www/server/nodejs/v*/bin/node`），没有则尝试用 NodeSource 安装 20.x
5. 解压官网包到 `/www/wwwroot/shiguang`（若包内多套一层 `website/` 会自动展开），并校验关键文件齐全
6. 解压服务端到 `/www/shiguang-server`，**保留 `data/` 数据目录**，属主设为 `www`、数据目录权限 700
7. 写入并启动 systemd 服务 `shiguang-api`（`HOST=127.0.0.1`、`PORT=3100`、`DATA_DIR=/www/shiguang-server/data`），等待健康检查通过
8. 解析 TLS 证书：`--cert/--key` 指定的证书 → 宝塔证书目录 `/www/server/panel/vhost/cert/<域名>/` → `/etc/letsencrypt/live/<域名>/` → 有 certbot 且给了 `--email` 时自动申请 → 都没有则先跑 HTTP 并提示
9. 生成 Nginx 配置（安全头、`/api/` 反代、APK MIME、`/download/`、`/updates/` 不缓存、`/app/` 单页回退与 `sw.js` 不缓存、静态缓存、gzip、日志），`nginx -t` 通过后重载
10. 自动验收 10 项：本机与经 Nginx 的 `/api/health`、官网首页、`/app/`、APK MIME、`sw.js` 不缓存、更新源 `no-store`、`latest.yml` 版本号、`version.json`、下载文件 SHA-256

脚本是幂等的：升级时把新版 12 个文件上传覆盖，重新解压工具包并执行同一条命令即可，会覆盖代码与站点文件、保留账号数据、重启服务。

## 五、注意事项

- **3100 端口只监听 `127.0.0.1`**，由 Nginx 反代，不要在云安全组 / 防火墙放行 3100。
- `/www/shiguang-server` 及其 `data/` 目录**不能**放进网站根目录。
- 升级时**不要删除** `/www/shiguang-server/data`；覆盖前建议先备份：
  `cp -r /www/wwwroot/shiguang /www/backup/shiguang-$(date +%F)` 与 `tar -czf /www/backup/shiguang-data-$(date +%F).tgz /www/shiguang-server/data`
- 网页版 PWA 安装到主屏幕、桌面端与安卓端登录同步都依赖 HTTPS，正式上线请配置证书。
- 国内服务器使用域名需要完成 ICP 备案，否则 80/443 会被拦截。
- 客户端连接方式：网页版默认同源 `/api` 无需配置；Windows 桌面端与安卓端在登录弹窗的「同步服务器」或「设置 → 账号与同步」里填写 `https://你的域名`。

## 六、常见问题

| 现象 | 处理 |
|------|------|
| 提示 `checksum mismatch` 或 `missing bundle file` | 11 个分卷没传全 / 传错目录 / 传输损坏。把 `shiguang-web-part01..11.zip` 与工具包放在同一父目录，删除 `packages/shiguang-website.zip` 后重新执行 `deploy.sh`；可用 `sha256sum -c SHA256SUMS-parts.txt` 找出损坏的分卷单独重传 |
| 分卷上传后平台提示「不是有效的 zip」 | 分卷是二进制切片，不是独立 zip，属正常现象；只要文件大小与 `SHA256SUMS-parts.txt` 一致即可，拼装后才是完整 zip |
| `deploy.sh` 提示没有 Node ≥ 20 | 在宝塔「软件商店 → Node.js 版本管理器」安装 20 或 22 LTS 后重新执行脚本 |
| 申请证书失败 | 确认域名已解析到本机、已备案、安全组放行 80；也可在宝塔面板申请证书后重新执行脚本 |
| 打开域名是宝塔默认页 | 检查 `nginx -t` 与 `shiguang-<域名>.conf` 是否在宝塔 vhost 目录；确认 `index.html` 位于 `/www/wwwroot/shiguang/` 根下 |
| 登录提示 404 | 检查 Nginx 配置中 `proxy_pass http://127.0.0.1:3100;` 末尾不能带斜杠 |
| 客户端检查更新 404 | 确认 `/www/wwwroot/shiguang/updates/` 存在且 `/updates/` 响应头为 `Cache-Control: no-store` |

更完整的排查表、发版流程（`npm run release`）、备份与安全加固见 `docs/` 下两份文档。
