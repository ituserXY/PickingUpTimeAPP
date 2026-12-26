/* 拾光 PWA Service Worker：应用外壳预缓存 + 静态资源缓存优先 + 页面导航使用同版本入口 */
/* __BUILD_ID__ 会在每次构建时被替换为新的版本号，使浏览器感知到 sw.js 已更新 */
const CACHE = 'shiguang-shell-__BUILD_ID__';
const CORE = [/* precache */ './', './index.html', './manifest.webmanifest', './logo.png', './icon-192.png', './icon-512.png', './icon-512-maskable.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('shiguang-shell-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const root = new URL(self.registration.scope);
  if (!url.pathname.startsWith(root.pathname) || req.headers.has('Authorization')) return;
  const path = url.pathname.slice(root.pathname.length);
  if (req.mode === 'navigate') {
    if (path !== '' && path !== 'index.html') return;
    event.respondWith(caches.open(CACHE).then(async cache =>
      (await cache.match('./index.html')) || fetch(req)));
    return;
  }
  if (!path.startsWith('assets/') && !CORE.includes('./' + path)) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') await cache.put(req, res.clone()).catch(() => {});
    return res;
  }));
});
