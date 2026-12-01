// 我的日曆：Service Worker
// 1. 推送通知：顯示由同步伺服器發出的加密通知，點選後開啟相關日期或每週回顧。
// 2. 離線開啟：每次都先從網絡載入最新版本，只在離線時才使用上次的版本。
const CACHE = 'mycal-shell-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || r.mode !== 'navigate' || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(r.url, { cache: 'no-store', credentials: 'same-origin' });
      if (res.ok) await cache.put(self.registration.scope, res.clone());
      return res;
    } catch (err) {
      return (await cache.match(self.registration.scope)) || Response.error();
    }
  })());
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || '我的日曆', {
    body: d.body || '',
    tag: d.tag || undefined,
    data: { url: d.url || self.registration.scope },
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '.', self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) {
        await w.focus();
        w.postMessage({ type: 'open', url });
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
