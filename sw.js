/* Huguenot OS service worker.
   - Same-origin GET only. Supabase (API, auth, storage, functions) and every other origin go straight to
     the network and are never cached, so data and sign-in are always live.
   - Pages: always from the network, so every deploy is live on the next load. With no network the
     person gets offline.html, which reloads by itself when the connection is back. (A cached copy of
     the app would only show stale or empty data: the OS needs Supabase to work.)
   - App code (app/, modules/): not touched, so the browser and Vercel's must-revalidate rules apply.
   - Fonts, icons and the versioned vendor bundle: cache first (their contents never change in place).
   Bump VERSION whenever this file or the PRECACHE list changes. The page then shows "New version ready". */
const VERSION = 'v1-2026-12-09';
const SHELL = 'hhos-shell-' + VERSION;
const STATIC = 'hhos-static-' + VERSION;
const PRECACHE = [
  '/offline.html', '/favicon.svg', '/icons/icon-192.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the HTTP cache so the precache holds what is deployed now.
  e.waitUntil(caches.open(SHELL).then((c) => Promise.all(PRECACHE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))));
  // First install takes over at once. An update waits until the person accepts it in the page (see app/pwa.js).
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = [SHELL, STATIC];
    for (const k of await caches.keys()) if (k.startsWith('hhos-') && !keep.includes(k)) await caches.delete(k);
    if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.enable(); } catch {} }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

const isStatic = (p) => /^\/(app\/fonts|icons|app\/vendor)\//.test(p) || /\.(woff2?|png|svg|ico)$/.test(p);
const cacheable = (res) => res && res.ok && res.type === 'basic' && !/no-store/.test(res.headers.get('Cache-Control') || '');

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, Google and the rest: untouched.
  if (url.pathname === '/sw.js') return;

  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try { return (await e.preloadResponse) || (await fetch(req)); }
      catch { return (await caches.match('/offline.html')) || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } }); }
    })());
    return;
  }

  if (isStatic(url.pathname)) {
    e.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (cacheable(res)) { const copy = res.clone(); caches.open(STATIC).then((c) => c.put(req, copy)); }
      return res;
    })());
    return;
  }
  // Everything else on this origin (app code, manifest, config): straight to the network.
});
