import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8')) as { version: string };

/**
 * 构建结束后给 dist/sw.js 写入本次构建的版本号：
 * sw.js 内容变化 → 浏览器安装新的 Service Worker → 网页版提示「发现新版本，点击刷新」。
 */
function stampServiceWorker() {
  return {
    name: 'shiguang-stamp-sw',
    apply: 'build' as const,
    closeBundle() {
      const swPath = resolve(rootDir, 'dist', 'sw.js');
      try {
        const src = readFileSync(swPath, 'utf8');
        const stamp = `${pkg.version}-${Date.now().toString(36)}`;
        const assets = readdirSync(resolve(rootDir, 'dist/assets'))
          .filter(name => /\.(js|css)$/.test(name)).map(name => JSON.stringify('./assets/' + name));
        writeFileSync(swPath, src.replace(/__BUILD_ID__/g, stamp)
          .replace('/* precache */', assets.join(',') + ','), 'utf8');
      } catch (err) {
        throw err;
      }
    },
  };
}

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [react(), stampServiceWorker()],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2500,
  },
});
