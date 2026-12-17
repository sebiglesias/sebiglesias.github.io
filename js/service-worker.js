const CACHE_NAME = 'site-static-v2';
const assetsToCache = [
    '/',
    '/index.html',
    '/es/index.html',
    '/projects/index.html',
    '/es/projects/index.html',
    '/manifest.json',
    '/css/bootstrap-replacement.css',
    '/css/buttons.css',
    '/css/img.css',
    '/css/layout.css',
    '/css/theme.css',
    '/css/hobby.css',
    '/css/projects.css',
    '/js/nav.js',
    '/js/theme.js',
    '/img/favicon.ico',
    '/img/sushi.webp',
    '/img/me-200.webp',
    '/img/me.webp'
];

self.addEventListener('install', event => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => cache.addAll(assetsToCache)).catch(() => {})
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') return;
    event.respondWith(
        fetch(event.request)
            .then(response => {
                if (response && response.ok && event.request.url.startsWith(self.location.origin)) {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)).catch(() => {});
                }
                return response;
            })
            .catch(() => caches.match(event.request))
    );
});
