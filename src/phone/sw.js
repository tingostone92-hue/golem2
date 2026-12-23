// Keeps the app itself on the phone, so it opens when the PC is off, and shows Golem's alerts. It never sees your data.
const BOX = 'golem-1', FILES = ['/', '/app.js', '/link.js', '/lib.js', '/recorder.js', '/app.css', '/manifest.webmanifest', '/icon-180.png', '/icon-512.png'];
const renew = async () => { const got = await Promise.all(FILES.map(f => fetch(f, { cache: 'no-cache' }))); if (!got.every(r => r.ok)) return; const box = await caches.open(BOX); await Promise.all(FILES.map((f, i) => box.put(f, got[i]))); };
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(renew()); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// The saved copy opens at once. A fresh set is fetched behind it and used next time, all files together.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !FILES.includes(u.pathname)) return;
  e.respondWith(caches.match(u.pathname).then(hit => hit || fetch(e.request))); if (e.request.mode === 'navigate') e.waitUntil(renew().catch(() => {}));
});
self.addEventListener('push', e => { let m; try { m = e.data.json(); } catch { m = { title: 'Golem', body: 'Something needs you.' }; } e.waitUntil(self.registration.showNotification(m.title, { body: m.body, icon: '/icon-180.png', data: { open: m.open || 'alerts' } })); });
self.addEventListener('notificationclick', e => { e.notification.close(); const to = e.notification.data?.open || 'alerts'; e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async all => { if (all[0]) { all[0].postMessage({ open: to }); return all[0].focus(); } return self.clients.openWindow('/#' + to); })); });
