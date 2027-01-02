// Service worker kecil: hanya halaman shell, ikon, dan skrip PWA.
// Data live (api, ws, tts, overlay, panel, themes) selalu dari jaringan.
const CACHE = 'openstream-shell-v3';
const SHELL = ['/home', '/pwa/app.css', '/pwa/app.js', '/pwa/pwa.js', '/pwa/app-update.js', '/pwa/manifest.webmanifest', '/pwa/icons/icon-192.png', '/pwa/icons/icon-512.png', '/pwa/icons/icon-maskable-512.png'];
const SKIP = ['/api/', '/ws', '/tts/', '/overlay', '/themes/', '/sdk/', '/panel'];

self.addEventListener('install', (event) => {
  // addAll menolak seluruh install bila satu URL gagal (misalnya /home saat server baru bangun).
  // Akibatnya service worker lama terus melayani versi lama dan pembaruan tidak pernah masuk.
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (SKIP.some((p) => url.pathname.startsWith(p))) return;
  if (url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(fetch(req).catch(() => caches.match('/home')));
    return;
  }
  if (req.mode === 'navigate') {
    const shellNav = url.pathname === '/' || url.pathname === '/index.html' || url.pathname === '/home' || url.pathname === '/home/';
    event.respondWith(shellNav ? fetch(req).catch(() => caches.match('/home')) : fetch(req));
    return;
  }
  if (SHELL.includes(url.pathname)) {
    event.respondWith(fetch(req).catch(() => caches.match(req)));
  }
});
