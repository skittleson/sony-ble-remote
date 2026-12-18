const CACHE = 'sony-ble-remote-v8';
const ASSETS = ['./', './index.html', './app.js', './geo.js', './sw-register.js', './tokens.css', './base.css', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './docs.html', './docs/screenshots/bluetooth-rmt-ctrl-on.jpg', './docs/sony-camera-api-openapi.yaml'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).then((res) => {
        if (res.ok && e.request.url.startsWith(self.location.origin)) {
          caches.open(CACHE).then((c) => c.put(e.request, res.clone()));
        }
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok && e.request.url.startsWith(self.location.origin)) {
        caches.open(CACHE).then((c) => c.put(e.request, res.clone()));
      }
      return res;
    }).catch(() => e.request.url.startsWith(self.location.origin) ? caches.match(e.request) : Response.error()))
  );
});
