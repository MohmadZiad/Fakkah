/* Fakka service worker. tools/pwa-build.mjs fills in VERSION and PRECACHE. */
/* eslint-disable no-restricted-globals */
const VERSION = '5e4c676159c1';
const PRECACHE = [
 "./",
 "3d/bills.webp",
 "3d/camera.webp",
 "3d/care.webp",
 "3d/coins.webp",
 "3d/dining.webp",
 "3d/education.webp",
 "3d/family.webp",
 "3d/fuel.webp",
 "3d/groceries.webp",
 "3d/health.webp",
 "3d/home.webp",
 "3d/other.webp",
 "3d/outings.webp",
 "3d/shopping.webp",
 "3d/transport.webp",
 "_expo/static/js/web/index-53c0aa19714decb9820c216386944f8f.js",
 "_expo/static/js/web/ocrReader-e53ad6582af0730d3a718585bbce447b.js",
 "favicon.ico",
 "icons/apple-touch-icon.png",
 "icons/icon-192.png",
 "icons/icon-512.png",
 "icons/maskable-512.png",
 "manifest.webmanifest"
];
const APP_CACHE = `fakka-app-${VERSION}`;
const OCR_CACHE = 'fakka-ocr-v1';
const SHARE_CACHE = 'fakka-share-v1';
const scopeUrl = new URL(self.registration ? self.registration.scope : './', self.location.href);
const INDEX = new URL('./', scopeUrl).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((c) => c.addAll(PRECACHE.map((p) => new URL(p, scopeUrl).href))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('fakka-app-') && k !== APP_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

async function cacheFirst(req, cacheName) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) c.put(req, res.clone());
  return res;
}

async function networkFirstPage(req) {
  const c = await caches.open(APP_CACHE);
  try {
    const res = await Promise.race([
      fetch(req, { cache: 'no-cache' }), // ask the server each time, so an update shows on the next open
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3500)),
    ]);
    if (res.ok) c.put(INDEX, res.clone());
    return res;
  } catch (e) {
    return (await c.match(INDEX)) || (await c.match(req, { ignoreSearch: true })) || Response.error();
  }
}

async function receiveShare(event) {
  const form = await event.request.formData();
  const file = form.get('receipt');
  if (file && typeof file !== 'string') {
    const c = await caches.open(SHARE_CACHE);
    await c.put('shared-image', new Response(file, { headers: { 'content-type': file.type || 'image/jpeg' } }));
  }
  return Response.redirect(new URL('./?shared=1', scopeUrl).href, 303);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Fakka talks to no other server
  if (req.method === 'POST' && url.pathname.endsWith('/share-target')) { event.respondWith(receiveShare(event)); return; }
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') { event.respondWith(networkFirstPage(req)); return; }
  if (url.pathname.includes('/ocr/')) { event.respondWith(cacheFirst(req, OCR_CACHE)); return; }
  event.respondWith(cacheFirst(req, APP_CACHE));
});
