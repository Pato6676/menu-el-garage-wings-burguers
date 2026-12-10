/* El Garage · Service Worker
   - Precarga la "carcasa" de la app para abrir al instante y funcionar con mala señal.
   - Página, código, estilos y configuración: "red primero", así cualquier cambio se aplica en la
     siguiente visita y nunca se mezclan versiones. Sin conexión se usa la copia guardada.
   - Imágenes: "stale-while-revalidate".
   - Sube VERSION cuando cambies archivos del código para forzar la actualización completa. */
const VERSION = 'garage-v13';
const CACHE = 'menudirecto-' + VERSION;
const SHELL = [
  './', 'index.html', 'config-servicio.js', 'config-menu.js', 'manifest.json', 'css/styles.css',
  'js/util.js', 'js/store.js', 'js/pedidos.js', 'js/qr.js', 'js/ui-menu.js', 'js/ui-cart.js', 'js/ui-owner.js', 'js/app.js',
  'img/logo.png', 'img/vldz-estudio-h.svg', 'icons/favicon-64.png', 'icons/icon-192.png', 'icons/icon-512.png'
];
// Código, estilos y configuración: SIEMPRE red primero (la caché solo se usa sin conexión),
// para que un teléfono nunca mezcle archivos viejos con nuevos.
const NETWORK_FIRST = /\.(js|css|html|json)$/;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('menudirecto-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate' || NETWORK_FIRST.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE).then((cache) =>
        fetch(req, { cache: 'no-cache' }).then((res) => {
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        }).catch(async () => (await cache.match(req, { ignoreSearch: true })) ||
          (req.mode === 'navigate' ? (await cache.match('index.html')) : null) || Response.error())
      )
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      const network = fetch(req).then((res) => {
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      }).catch(() => null);
      if (cached) { event.waitUntil(network); return cached; }
      const res = await network;
      return res || Response.error();
    })
  );
});
