/* Deixa o diário abrir sem internet. Ao publicar uma versão nova, troque o número abaixo. */
const CACHE = 'diario-2', ARQS = ['./', 'index.html', 'config.js', 'dados.js', 'servidor.js', 'acesso.js', 'pdf.js', 'app.js', 'jspdf.umd.min.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), fonte = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !fonte)) return;
  const rede = () => fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; });
  e.respondWith(fonte ? caches.match(e.request).then(c => c || rede()) : rede().catch(() => caches.match(e.request, { ignoreSearch: true }).then(c => c || caches.match('index.html'))));
});
