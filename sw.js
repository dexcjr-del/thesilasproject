const CACHE_NAME = 'silas-tsv-2026-1-v11';
const CORE_URLS = ['/', '/app/', '/styles.css', '/site.js', '/feedback.js', '/analytics.js', '/gc/count.js', '/manifest.webmanifest', '/og-card.png', '/apple-touch-icon.png', '/favicon.svg', '/favicon.ico', '/how-to-use/', '/about/', '/translation-state/', '/terms/', '/credits/', '/privacy/'];
self.addEventListener('install', function(e) {
  e.waitUntil(caches.open(CACHE_NAME).then(function(c) { return c.addAll(CORE_URLS); }).then(function() { return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e) {
  e.waitUntil(caches.keys().then(function(keys) {
    return Promise.all(keys.filter(function(k) { return k !== CACHE_NAME; }).map(function(k) { return caches.delete(k); }));
  }).then(function() { return self.clients.claim(); }));
});
self.addEventListener('fetch', function(e) {
  if (e.request.method !== 'GET') return;
  var reqUrl = new URL(e.request.url);
  // GoatCounter beacons (and any other cross-origin request) pass straight through, never cached.
  if (reqUrl.origin !== self.location.origin) return;
  if (reqUrl.hostname.indexOf('goatcounter.com') !== -1) return;
  e.respondWith(caches.match(e.request).then(function(hit) {
    return hit || fetch(e.request).then(function(resp) {
      if (resp && resp.status === 200 && resp.type === 'basic') {
        var clone = resp.clone();
        caches.open(CACHE_NAME).then(function(c) { c.put(e.request, clone); });
      }
      return resp;
    }).catch(function() { return caches.match('/app/'); });
  }));
});
