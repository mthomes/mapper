// Service worker: lets the installed app open with no signal, and keeps map tiles you've
// seen so areas you've already viewed still draw offline.
// Bump VERSION when the list of app files changes.
const VERSION = 'v1';
const APP_CACHE = `app-${VERSION}`;
const MAP_CACHE = 'map-tiles';
const MAX_TILES = 4000;            // roughly 50–100 MB of map data at most

const APP_FILES = [
  './', 'index.html', 'style.css', 'app.js', 'manifest.json',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png', 'icons/favicon-32.png',
  'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js',
  'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP_CACHE).then(c => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const key of await caches.keys())
      if (key.startsWith('app-') && key !== APP_CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin) e.respondWith(networkFirst(req));          // app updates show up right away
  else if (url.hostname === 'unpkg.com') e.respondWith(cacheFirst(req, APP_CACHE)); // pinned library version
  else if (url.hostname.endsWith('openfreemap.org')) e.respondWith(staleWhileRevalidate(req));
});

async function networkFirst(req) {
  const cache = await caches.open(APP_CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true })) || (await cache.match('./')) || Response.error();
  }
}

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

let putsSinceTrim = 0;
async function staleWhileRevalidate(req) {
  const cache = await caches.open(MAP_CACHE);
  const hit = await cache.match(req);
  const fresh = fetch(req).then(res => {
    if (res.ok) {
      cache.put(req, res.clone());
      if (++putsSinceTrim >= 200) { putsSinceTrim = 0; trimTiles(cache); }
    }
    return res;
  }).catch(() => hit || Response.error());
  return hit || fresh;
}

// Keep the tile cache bounded: drop the oldest entries past MAX_TILES.
async function trimTiles(cache) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_TILES))) await cache.delete(k);
}
