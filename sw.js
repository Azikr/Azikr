const CACHE_NAME = 'sld-cad-pwa-v247';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './js/core.js',
  './js/abb_catalog.js',
  './js/floorplan.js',
  './js/checks.js',
  './js/boq.js',
  './js/ev.js',
  './js/sld.js',
  './js/wiring.js',
  './js/panel.js',
  './js/table.js',
  './js/inspector.js',
  './js/app.js',
  './js/cadpro.js',
  './js/simulate.js',
  './js/panel3d.js',
  './js/vendor/three/three.module.min.js',
  './js/vendor/three/OrbitControls.js',
  './js/vendor/three/GLTFLoader.js',
  './js/vendor/three/RoomEnvironment.js',
  './js/vendor/three/BufferGeometryUtils.js',
  './assets/models/abb_s200_1p.glb',
  './assets/models/abb_f202.glb',
  './assets/models/abb_busbar_12m.glb',
  './assets/models/abb_ot63_f3.glb'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        ASSETS.map((url) =>
          fetch(new Request(url, { cache: 'reload' }))
            .then((res) => (res && res.status === 200 ? cache.put(url, res) : null))
            .catch(() => cache.add(url).catch(() => {}))
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first (revalidating HTTP cache) for HTML/CSS so mobile installs auto-update immediately when online, with offline fallback
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const isDocOrStyle = event.request.mode === 'navigate' || event.request.url.endsWith('.html') || event.request.url.endsWith('.css');
  if (isDocOrStyle) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match('./index.html')))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      });
    })
  );
});
