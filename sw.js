/* Cognisant service worker — makes the web app installable and keeps the shell available offline. */
const CACHE = 'cognisant-pwa-v67';
const CORE = ['index.html', 'privacy.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function offlinePage() {
  return new Response('You are offline. Open Cognisant again when you have a connection.', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase and other services: network only, never cached

  if (req.mode === 'navigate') {
    /* Cache the app shell under index.html; keep other pages (privacy) under their own key. */
    const isApp = /\/$/.test(url.pathname) || /\/index\.html$/.test(url.pathname);
    const key = isApp ? 'index.html' : (url.pathname.slice(-13) === '/privacy.html' || url.pathname === '/privacy.html' ? 'privacy.html' : url.pathname);
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(key, copy));
          return res;
        })
        .catch(() => caches.match(key).then((hit) => hit || (key !== 'index.html' ? caches.match('index.html') : null)).then((hit) => hit || offlinePage()))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
