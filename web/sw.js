// Service worker: deja la app disponible sin conexión. Nunca guarda en caché las llamadas a la API.
const VERSION = 'finanzas-v32';
const SHELL = ['./', 'index.html', 'styles.css', 'fonts/display.woff2', 'fonts/body.woff2', 'app.js', 'credito.js', 'dashboard.js', 'wizard.js', 'cuenta.js', 'export.js', 'demo-data.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  // cache: 'reload' = bajar siempre la versión nueva de cada archivo, no la del caché del navegador
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api')) return;   // la API siempre va a la red
  // lo guardado primero (abre al instante aunque la señal sea mala) y se renueva por detrás para la próxima vez;
  // si no hay copia, red con tiempo límite
  e.respondWith((async () => {
    const hit = await caches.match(e.request, { ignoreSearch: true });
    const red = fetch(e.request, { cache: 'no-cache' }).then(r => {
      if (r.ok) { const c = r.clone(); caches.open(VERSION).then(ch => ch.put(e.request, c)); }
      return r;
    });
    if (hit) { e.waitUntil(red.catch(() => { })); return hit; }
    try { return await Promise.race([red, new Promise((_, no) => setTimeout(no, 10000))]); }
    catch { return (await caches.match('index.html')) || Response.error(); }
  })());
});
