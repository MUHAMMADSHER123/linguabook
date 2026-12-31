/* LinguaBook Mini — service worker: ilova qobig'ini keshlaydi, oflayn ochilishni ta'minlaydi. */
const CACHE = "linguabook-mini-v17";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/style.css",
  "./js/data.js",
  "./js/store.js",
  "./js/telegram.js",
  "./js/ai-providers.js",
  "./js/main.js",
  "./js/app.js",
  "./curriculum.json",
  "./js/screens/home.js",
  "./js/screens/lesson.js",
  "./js/screens/library.js",
  "./js/screens/settings.js",
  "./js/screens/tutor.js",
  "./js/screens/vocabulary.js",
  "./js/screens/media.js",
  "./js/screens/review.js",
    "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(SHELL); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf("linguabook-") === 0 && k !== CACHE;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/api/") === 0) return; // API so'rovlari keshga olinmaydi
  if (url.pathname.indexOf("/admin") >= 0) return; // Admin panel har doim yangisini yuklaydi

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then(function (response) {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put("./index.html", clone); });
        }
        return response;
      }).catch(function () {
        return caches.match("./index.html").then(function (r) {
          return r || new Response("<h1>LinguaBook</h1><p>Internetga ulanib ilovani bir marta oching.</p>", { headers: { "Content-Type": "text/html; charset=utf-8" } });
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, clone); });
        }
        return response;
      });
    })
  );
});
