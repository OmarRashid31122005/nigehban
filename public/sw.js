// Service worker: makes NIGEHBAN installable and lets the app shell open offline. Live data (/api) is never cached here.
const CACHE = 'nigehban-v302';
const SHELL = ['/', '/index.html', '/css/app.css', '/js/main.js', '/js/core.js', '/js/layers.js', '/js/globe.js', '/js/sky.js', '/js/panels.js', '/js/tools.js', '/js/fast.js', '/js/science.js', '/js/intent.js', '/js/nlu.js', '/js/langid.js', '/data/nlu.bin', '/data/scores.json', '/js/brain.js', '/js/places.js', '/js/now.js', '/js/lab.js', '/js/charts.js', '/js/dock.js', '/data/guard.bin', '/vendor/astronomy.min.js', ...['ui', 'map', 'index', 'home', 'guide', 'farm', 'energy', 'sea', 'work', 'business', 'proof', 'faith', 'connect'].map(f => `/js/solve/${f}.js`), ...['guard', 'sun', 'heat', 'farm', 'ships', 'almanac', 'news', 'metar', 'text'].map(f => `/js/calc/${f}.js`),
  '/vendor/leaflet/leaflet.js', '/vendor/leaflet/leaflet.css', '/vendor/satellite.min.js', '/icon.svg', '/manifest.webmanifest'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (u.pathname.startsWith('/vendor/')) {
    // cache-first for big, versioned libraries and textures
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; })));
    return;
  }
  // network-first for the app itself so updates show immediately
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request).then(hit => hit || caches.match('/index.html'))));
});
