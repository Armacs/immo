// Garde la dernière version de l'app pour l'ouvrir sans réseau. Le réseau passe toujours en premier.
const N = 'immo-app', F = ['./', 'index.html', 'base.js', 'vue.js', 'manifest.webmanifest', 'icone-180.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(N).then(c => c.addAll(F))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || /\/comptable\./.test(u.pathname)) return; // la page du comptable passe toujours par le réseau
  e.respondWith((async () => {
    const c = await caches.open(N), cle = e.request.mode === 'navigate' ? 'index.html' : e.request, k = new AbortController(), t = setTimeout(() => k.abort(), 5000);
    try { const r = await fetch(e.request.url, { cache: 'no-cache', signal: k.signal }); if (r.ok) c.put(cle, r.clone()); return r; }
    catch { return (await c.match(cle, { ignoreSearch: true })) || Response.error(); } finally { clearTimeout(t); }
  })());
});
// notification reçue : l'afficher ; au toucher, ouvrir l'app au bon endroit
self.addEventListener('push', e => { let d = {}; try { d = e.data.json(); } catch { /* message vide */ } e.waitUntil(self.registration.showNotification(String(d.t || 'ACS Inova'), { body: String(d.b || ''), tag: String(d.k || 'immo'), icon: 'icone-192.png', data: { u: /^#[\w-]{0,40}$/.test(d.u || '') ? d.u : '' } })); });
self.addEventListener('notificationclick', e => { e.notification.close(); const u = e.notification.data?.u || ''; e.waitUntil((async () => {
  const L = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(c => !/comptable/.test(c.url)); if (L[0]) { await L[0].focus().catch(() => {}); L[0].postMessage({ aller: u }); } else await self.clients.openWindow('./' + u); })()); });
