/*
 * GenisOrcPanel Service Worker
 * - 应用外壳预缓存：离线也能打开登录页 / 桌面外壳
 * - 同源静态资源：缓存优先（构建产物带 hash，可长期缓存）
 * - 页面导航：网络优先，失败回退缓存的外壳（index.html）
 * - /api 接口与跨域请求（应用 iframe）不拦截、不缓存，始终走网络
 */
const VERSION = 'v1.8.0';
const SHELL_CACHE = `genisorc-shell-${VERSION}`;
const ASSET_CACHE = `genisorc-assets-${VERSION}`;

const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/favicon-32.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('genisorc-') && k !== SHELL_CACHE && k !== ASSET_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

async function matchCaches(request) {
  const assets = await caches.open(ASSET_CACHE);
  const hit = await assets.match(request);
  if (hit) return hit;
  const shell = await caches.open(SHELL_CACHE);
  return (await shell.match(request)) || null;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 仅处理同源请求；API 与外部应用 iframe 不缓存
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/sw.js') return;

  // 页面导航：网络优先，离线回退到缓存的应用外壳
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res && res.ok) {
            const cache = await caches.open(SHELL_CACHE);
            cache.put('/', res.clone()).catch(() => {});
          }
          return res;
        } catch {
          const shell = await caches.open(SHELL_CACHE);
          const cached = (await shell.match('/')) || (await shell.match('/index.html'));
          if (cached) return cached;
          return new Response(
            '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GenisOrcPanel · 离线</title><body style="margin:0;background:#0b1026;color:#fff;font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh"><div style="text-align:center"><h2 style="margin:0 0 8px">GenisOrcPanel 当前离线</h2><p style="margin:0;opacity:.7">请检查网络连接后重试</p></div></body>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
          );
        }
      })(),
    );
    return;
  }

  // 同源静态资源：缓存优先 + 回源后缓存
  event.respondWith(
    (async () => {
      const hit = await matchCaches(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.ok && res.type === 'basic') {
          const cache = await caches.open(ASSET_CACHE);
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
      } catch {
        return (await matchCaches(req)) || Response.error();
      }
    })(),
  );
});
