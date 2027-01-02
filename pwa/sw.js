const CACHE_NAME = 'hkmahjong-pwa-v39';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/home-bg.webp',
  './assets/avatars/char1.webp',
  './assets/avatars/char2.webp',
  './assets/avatars/char3.webp',
  './assets/avatars/char4.webp',
  './assets/avatars/char5.webp',
  './assets/tiles.js',
  './assets/fantable.js',
  './assets/groups.js',
  './assets/auth-sync.js',
  './assets/tactile.js',
  './assets/table3d.js',
  './assets/three.vendor.js',
  './assets/table_three.js',
  './assets/net.js',
  './icons/icon-192.png',
  './icons/icon-180.png',
  './icons/icon-512.png',
];

const BYPASS_HOST_SUFFIXES = [
  'googleapis.com',
  'gstatic.com',
  'firebaseapp.com',
  'firebaseio.com',
  'accounts.google.com',
  'apis.google.com',
  'googleusercontent.com',
];

const OAUTH_QUERY_PARAMS = [
  'code',
  'state',
  'error',
  'id_token',
  'access_token',
  'authuser',
  'oobCode',
  'mode',
];

function shouldBypassAuthOrCloud(url) {
  const host = url.hostname.toLowerCase();
  if (BYPASS_HOST_SUFFIXES.some((s) => host === s || host.endsWith('.' + s))) {
    return true;
  }
  // Never intercept Firebase Hosting auth handler / reserved paths (root or subpath deploy)
  if (/\/__(auth|firebase)(\/|$)/i.test(url.pathname)) {
    return true;
  }
  // Never intercept or cache OAuth callback URLs carrying auth query parameters
  if (url.search && OAUTH_QUERY_PARAMS.some((k) => url.searchParams.has(k))) {
    return true;
  }
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (shouldBypassAuthOrCloud(url)) return;
  if (url.origin !== self.location.origin) return;

  const isDoc = event.request.mode === 'navigate' || event.request.destination === 'document';
  const isScript = event.request.destination === 'script' || url.pathname.endsWith('.js');

  // Network-first for HTML & JS so index.html and assets/*.js are ALWAYS version-matched online,
  // with instant offline cache fallback when in airplane mode!
  if (isDoc || isScript) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            const cacheKey = isDoc ? './index.html' : url.pathname;
            caches.open(CACHE_NAME).then((c) => c.put(cacheKey, copy));
          }
          return res;
        })
        .catch(() => caches.match(isDoc ? './index.html' : event.request, { ignoreSearch: true }))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        }
        return res;
      });
    })
  );
});
