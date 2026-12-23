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
