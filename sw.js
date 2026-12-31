/* Fakka service worker. tools/pwa-build.mjs fills in VERSION and PRECACHE. */
/* eslint-disable no-restricted-globals */
const VERSION = 'cc746a287b15';
const PRECACHE = [
 "./",
 "_expo/static/js/web/index-b9619d26aed920739590321c0142a7f1.js",
 "_expo/static/js/web/ocrReader-33ab3235d80d5ba0aa0e614b37e0080b.js",
 "assets/node_modules/@expo-google-fonts/ibm-plex-sans-arabic/400Regular/IBMPlexSansArabic_400Regular.ba73b8c18f3ecabea995bfe7535607e1.ttf",
 "assets/node_modules/@expo-google-fonts/ibm-plex-sans-arabic/500Medium/IBMPlexSansArabic_500Medium.daa38886b4ccd0f6e51cf6d2f5c6fb92.ttf",
 "assets/node_modules/@expo-google-fonts/ibm-plex-sans-arabic/600SemiBold/IBMPlexSansArabic_600SemiBold.719a0ad23789571b3e5f40f95e50c791.ttf",
 "assets/node_modules/@expo-google-fonts/ibm-plex-sans-arabic/700Bold/IBMPlexSansArabic_700Bold.db14cbdd87f0e4ad48c703f5313038f3.ttf",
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
