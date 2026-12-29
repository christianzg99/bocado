// Permite abrir Bocado sin internet. La versión y la lista las escribe herramientas/construir.js.
// Una versión nueva se descarga entera y espera: solo entra cuando la app lo pide.
const VERSION = 'bocado-sin-publicar', ARCHIVOS = ['./'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(L => Promise.all(L.filter(k => k.startsWith('bocado-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'actualizar') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), sitio = self.registration.scope;
  // Los temas no pasan por aquí: la app los guarda en el dispositivo y necesita ver siempre la lista real.
  if (e.request.method !== 'GET' || !u.href.startsWith(sitio) || u.href.startsWith(sitio + 'temas/')) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
