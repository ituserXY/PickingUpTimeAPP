#!/usr/bin/env node
/**
 * 拾光账号与同步服务入口。
 *
 * 环境变量：
 *   PORT            监听端口，默认 3100
 *   HOST            监听地址，默认 127.0.0.1（仅本机；由 Nginx 反向代理 /api/ 对外）
 *   DATA_DIR        数据目录，默认 <server>/data（账号、会话、每个用户一个数据文件）
 *   TOKEN_TTL_DAYS  登录有效期（天），默认 30，使用中自动续期
 *   MAX_AUTH_PER_10MIN  每个 IP 10 分钟内最多认证请求数，默认 60
 *
 * 启动：node index.mjs     （生产环境建议用宝塔「Node 项目」或 PM2 守护）
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiServer } from './app.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT || 3100);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const TOKEN_TTL_DAYS = Number(process.env.TOKEN_TTL_DAYS || 30);
const MAX_AUTH = Number(process.env.MAX_AUTH_PER_10MIN || 60);

const server = createApiServer({
  dataDir: DATA_DIR,
  tokenTtlMs: Math.max(1, TOKEN_TTL_DAYS) * 24 * 60 * 60 * 1000,
  version: '2.0.0',
  rateLimit: { max: Math.max(10, MAX_AUTH) },
});

server.listen(PORT, HOST, () => {
  console.log(`[shiguang-api] listening on http://${HOST}:${PORT}`);
  console.log(`[shiguang-api] data dir: ${DATA_DIR}`);
});

function shutdown(signal) {
  console.log(`[shiguang-api] ${signal} received, shutting down...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
