const CACHE_VERSION = "bunkbudget-b80f746d5d18";
const APP_SHELL_URLS = [
  "/",
  "/today",
  "/timetable",
  "/settings",
  "/subject",
  "/manifest.webmanifest",
  "/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      await Promise.allSettled(
        APP_SHELL_URLS.map((url) =>
          cache.add(new Request(url, { cache: "reload" }))
        )
      );
      // On first install (no active controller), activate immediately;
      // on subsequent updates, wait for SKIP_WAITING from the Reload toast.
      if (!self.registration.active) {
        await self.skipWaiting();
      }
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("bunkbudget-") && k !== CACHE_VERSION)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (!event.source || !("url" in event.source)) return;
  try {
    const sourceOrigin = new URL(event.source.url).origin;
    if (sourceOrigin !== self.location.origin) return;
  } catch {
    return;
  }

  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function isCacheableResponse(response) {
  return Boolean(
    response && response.status === 200 && response.type === "basic"
  );
}

function isCacheableStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/og-image.png"
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return;
  }

  // Strictly restrict Service Worker caching/interception to same-origin non-analytics paths
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_vercel/")) return;

  // Navigation requests: Network-first with offline cache fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (isCacheableResponse(response)) {
            const copy = response.clone();
            const cacheKey = new URL(url.pathname, self.location.origin).href;
            caches
              .open(CACHE_VERSION)
              .then((cache) => cache.put(cacheKey, copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          const matched =
            (await cache.match(request, { ignoreSearch: true })) ||
            (await cache.match(url.pathname, { ignoreSearch: true })) ||
            (await cache.match("/"));
          return matched || Response.error();
        })
    );
    return;
  }

  // Static assets: Stale-while-revalidate / Cache-first
  if (isCacheableStaticAsset(url)) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (isCacheableResponse(response)) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const net = await networkPromise;
        return net || Response.error();
      })
    );
  }
});
