// Release metadata is injected after the production build. Scope matters on
// GitHub Pages, where unrelated projects can share this origin and CacheStorage.
const base = self.registration.scope;
const prefix = 'triton:' + base + ':';
const release = prefix + '__REVISION__';
const files = new Set(__ASSETS__.map(path => new URL(path, base).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(release).then(cache =>
    cache.addAll([...files].map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const stale = (await caches.keys()).filter(name => name.startsWith(prefix) && name !== release);
    await Promise.all(stale.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  // The quality selector reloads the app with a query string.
  if (req.mode === 'navigate') url.search = '';
  const key = url.href === base ? base + 'index.html' : url.href;
  if (!files.has(key)) return;
  event.respondWith(caches.match(key, { cacheName: release }).then(hit => hit || fetch(req)));
});
