# 拾光 2.0.0 三端部署手册

适用于 Linux 服务器、宝塔面板、Nginx 和 Node.js。发布包已编译，服务器无需安装 Electron、Android SDK，也无需执行 npm install 或从 GitHub 拉取代码。

**给部署人员**　先确认正式域名、现有站点根目录、服务进程和真实数据路径。已有拾光服务请先读第 2 节。只把 www 作为公开网站，严禁把整个解压目录、server、配置、账号数据或备份放到可公开访问的站点根目录。请保留原有 HTTPS 证书、域名和其他站点配置。

| 交付内容 | 包内位置 | 部署后用途 |
| --- | --- | --- |
| 官网 | www/index.html、assets、fonts 等 | 域名根路径 / |
| 网页版与 PWA | www/app/ | /app/ |
| Windows 安装版、便携版、安卓 APK | www/download/ | 官网下载及校验 |
| 桌面和安卓更新源 | www/updates/ | 版本清单、差分文件和安装包 |
| 账号、同步、可选 AI | server/ | 本机 Node 服务，经 /api/ 转发 |
| 配置与验证工具 | config/、verify.mjs、SHA256SUMS.txt | 仅供运维使用 |

Windows 和安卓应用由用户下载安装。服务器负责网页、客户端分发、更新服务及账号同步。**当前 Windows 安装版内置示例更新域名**，必须按第 6 节单独处理。服务器上线不会自动改变已安装客户端的地址。

## 1　接收与校验

准备一个指向本机的专用域名和有效 HTTPS 证书。对公网开放 80、443，Node 只使用 127.0.0.1:3100。建议至少留出 2 GB 空间，另计旧版备份和用户数据。使用 Node.js 22 或 24，最低 20。可通过宝塔 Node 版本管理器安装。只使用单个后端进程，不开多实例或集群。

将 Shiguang-2.0.0-Server.zip 上传到非网站目录，例如 /www/packages/。可在宝塔文件管理器原地解压，或在终端依次执行以下命令。如同名目录已存在，请用新的空目录重新解压，避免混入旧文件。

~~~bash
cd /www/packages
unzip -tq Shiguang-2.0.0-Server.zip
unzip -n Shiguang-2.0.0-Server.zip
cd Shiguang-2.0.0
node -v
node verify.mjs
~~~

出现“本地文件校验通过”才继续。若终端找不到 node，请使用宝塔中该版本 node 的绝对路径。校验失败时重新上传完整压缩包。不要在包内修改配置模板，使用时复制出去再修改。

## 2　已有服务升级

首次安装跳到第 3 节。升级时先记录现有站点的根目录、Nginx 配置、原服务启动方式、运行用户、端口及环境变量。检查服务启动日志中的 data dir，确认 **DATA_DIR 实际路径**。原项目常见路径为 /www/shiguang-server/data。目录中可能有 users.json、sessions.json 和 data/ 下的用户文件。

1. 选择维护窗口，暂停写入并停止旧版 Node 服务。使用原来的宝塔项目、PM2 或 systemd 管理方式。不要同时启动两个进程写入同一个目录。
2. 将完整数据目录备份到网站之外，核对备份可读。保留原网站、服务程序和 Nginx 配置。以下命令仅在确认原数据路径相符后执行。

~~~bash
OLD_DATA=/www/shiguang-server/data
BACKUP=/www/backups/shiguang-$(date +%Y%m%d-%H%M%S)
test -d "$OLD_DATA" && mkdir -m 700 -p "$BACKUP" &&
  cp -a "$OLD_DATA" "$BACKUP/data" &&
  diff -qr "$OLD_DATA" "$BACKUP/data"
~~~

3. 请检查命令返回值为 0，且备份中确有原账号和用户数据。旧站点目录中的 .well-known、证书验证文件和自定义资源需按原配置保留。
4. 采用下节的新版目录，**复用原进程管理方式、原 DATA_DIR、原运行用户和端口**。修改原服务的程序路径，保留登录有效期、限流和 AI 配置。旧服务若依赖默认相对数据路径，务必改为原数据目录的绝对路径。不要创建空目录替换原数据。
5. 先验证新服务的本机健康检查，再切换公开网站根目录。旧账号正常登录、同步和更新验证完成后再结束维护。已有服务无需另装第 4 节的 systemd 模板。

## 3　放置网站与后端

以下参考命令使用有权限的 Linux 管理员账号。新目录必须不存在。若已存在请选择另一组版本目录，并同步调整后面的配置。宝塔用户也可在文件管理器中复制对应目录。

~~~bash
cd /www/packages/Shiguang-2.0.0
mkdir -p /www/wwwroot
mkdir /www/wwwroot/shiguang-2.0.0 &&
  cp -R www/. /www/wwwroot/shiguang-2.0.0/
mkdir /www/shiguang-server-2.0.0 &&
  cp -R server/. /www/shiguang-server-2.0.0/
~~~

确认 /www/wwwroot/shiguang-2.0.0/index.html 和 /www/shiguang-server-2.0.0/index.mjs 均存在。网站文件需允许 Nginx 读取，服务程序需允许运行账号读取。只给实际服务账号授予数据目录写权限。

## 4　启动后端，二选一

### 方案 A　宝塔 Node 项目

首次部署可在宝塔中建立独立 Node 项目，选择运行目录 /www/shiguang-server-2.0.0，入口 index.mjs，启动命令 node index.mjs，单进程，开启守护和开机启动。关闭自动映射到公网域名，统一由第 5 节的静态站点代理。示例环境变量如下。

~~~ini
NODE_ENV=production
HOST=127.0.0.1
PORT=3100
DATA_DIR=/www/shiguang-data
~~~

首次使用请建立 /www/shiguang-data，并把所有者设为宝塔 Node 项目的实际运行用户，权限 700。旧版升级沿用第 2 节确认的目录。启动后查看项目日志。

### 方案 B　systemd，适合全新安装

已由宝塔管理进程时跳过。先检查端口 3100、服务名 shiguang-api 及同名用户没有被其他项目占用。下方模板使用专用系统账号和 /usr/bin/node。若 command -v node 输出不同，请在新服务文件中将 ExecStart 的可执行文件路径改为实际路径，并确认 shiguang 能执行它。

~~~bash
cd /www/packages/Shiguang-2.0.0
command -v node
getent passwd shiguang || useradd --system --user-group --no-create-home --shell /usr/sbin/nologin shiguang
install -d -m 700 -o shiguang -g shiguang /www/shiguang-data
install -m 644 config/shiguang-api.service /etc/systemd/system/shiguang-api.service
~~~

检查上述服务文件中的路径、账号及端口后再执行。

~~~bash
systemctl daemon-reload
systemctl enable --now shiguang-api
systemctl status shiguang-api --no-pager
~~~

两种方案均须完成本机健康检查。

~~~bash
curl -fsS http://127.0.0.1:3100/api/health
~~~

应包含 "ok":true 和 "version":"2.0.0"。失败时检查端口、Node 版本和数据目录权限。systemd 日志可用 journalctl -u shiguang-api -n 60 --no-pager 查看。

## 5　宝塔与 Nginx

1. 宝塔 → 网站 → 新建或选择目标域名的静态站点。根目录设为 /www/wwwroot/shiguang-2.0.0，默认文档为 index.html。原有站点保留域名、证书和验证配置。
2. 打开网站设置中的配置文件，备份原配置。将 config/nginx-locations.conf 中的规则合并到提供 HTTPS 的 server 块里。若已存在同名 location，请合并替换，避免重复。主配置应已加载 mime.types。保留站点已有的静态文件处理规则，但不要让其他反代或重写接管 /app/、/api/、/download/ 和 /updates/。
3. 如修改服务端口，同时修改 proxy_pass。地址末尾不要加斜杠，后端需要收到完整的 /api/ 路径。若原站点有 CDN，禁用 /api/、/updates/、/app/sw.js 和网页入口的强制缓存。
4. 通过宝塔保存并检查配置，成功后重载 Nginx。命令行可使用实际安装的 nginx -t && nginx -s reload。申请或复用正式证书，验证 HTTPS 正常后再启用 HTTP 跳转 HTTPS。
5. 完成第 7 节验收。若站点只显示目录或 404，核对根目录下是否直接有 index.html，避免多套一层 www。

## 6　三端连接与更新

| 平台 | 首次使用 | 后续更新 |
| --- | --- | --- |
| 网页 | 打开 https://你的域名/app/，同步服务器地址可留空 | 刷新页面或使用应用内更新，检查 /app/sw.js |
| Windows | 从官网下载安装版或便携版，在登录框或账号设置填写 https://你的域名 | 安装版读取 /updates/desktop/latest.yml。便携版手动下载 |
| Android | 从官网下载 APK，在登录框或账号设置填写 https://你的域名 | 默认根据同步服务器域名读取 /updates/android/version.json，版本号 2.0.0，versionCode 5 |

同步服务器地址只填 HTTPS 域名，不加 /api、/app 或 /updates。不要给终端用户填写 127.0.0.1。安卓覆盖安装需要保持原签名。Windows 包未使用代码签名证书。

**Windows 自动更新需要客户端配置。** 当前安装包内置 shiguang.example.com 示例地址。指定同步服务器不会改变 Windows 更新源。每台使用安装版的 Windows 电脑可在 PowerShell 运行以下命令，务必先替换成可信的正式域名。然后注销并重新登录 Windows，再启动拾光检查更新。此命令不在 Linux 服务器上执行。

~~~powershell
[Environment]::SetEnvironmentVariable('SHIGUANG_UPDATE_URL','https://你的域名/updates/desktop/','User')
~~~

如果计划公开分发并希望新用户免配置更新地址，需在项目源码 package.json 的 build.publish 中写入正式地址后重新构建 Windows 安装包，重新生成对应 latest.yml、blockmap 和下载校验清单。切勿只改清单或替换安装包其中一项。

## 7　上线验收

将下方域名替换为正式域名，使用最初解压的私有目录运行。

~~~bash
cd /www/packages/Shiguang-2.0.0
node verify.mjs https://你的域名
~~~

脚本先校验本地 SHA-256，再访问官网、网页、Service Worker、健康接口、安卓清单和 Windows 清单，并以 HEAD 检查安装包及差分文件的长度。该步骤不写入账号数据。若 CDN 不返回 Content-Length，请另行下载并用 www/download/SHA256SUMS.txt 校验文件。

- 打开首页和 /app/，确认没有空白页、HTTPS 报错或资源 404。首次完整加载后试一次离线重开。
- 使用获准的测试账号在网页创建一条待办，Windows 与安卓登录同一账号后拉取，在另一台设备完成该任务后返回网页检查状态。升级项目同时检查旧数据。
- 在 Windows 安装版和安卓设置中手动检查更新，应正常显示版本信息。抽验下载链接，确认返回真实安装文件。
- 若 /api/health 返回 502，检查 Node 是否运行及代理端口。若显示旧版本，核对服务工作目录和进程是否已重启。若登录后数据为空，暂停写入并首先核对 DATA_DIR，勿直接覆盖云端。

## 8　可选 AI 服务和回滚

未配置 AI 时，账号同步、待办、日历及本地任务模板仍可用。需要 AI 生成时，在后端私有环境配置 SHIGUANG_AI_URL、SHIGUANG_AI_MODEL 和可选的 SHIGUANG_AI_KEY。URL 使用完整的聊天补全接口地址，返回格式应支持 choices[0].message.content。宝塔在项目环境变量中设置，systemd 可参考 config/ai.env.example 写入 /etc/shiguang-api.env，设为 root 所有、权限 600，取消所需变量前的注释并重启服务。不要把密钥放在 www 或发送到聊天中。

回滚时先暂停写入，单独保留升级后最新数据。停止新版进程，恢复旧程序目录、服务环境及旧站点根目录，恢复原 Nginx 配置并测试重载。默认保留最新数据。仅在确认数据损坏且已评估新写入的损失后，才从备份恢复整套数据。恢复旧进程后重新检查健康接口、旧账号和三端同步。网站回滚不会自动降级已安装的客户端。

请向项目负责人回传正式访问地址、健康接口版本、更新清单检查结果、实际备份路径和三端同步验证情况。请勿回传密码、会话令牌或密钥。
