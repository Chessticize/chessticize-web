/**
 * Service worker source (served by app/sw.js/route.ts). Kept as plain JS so it runs as-is.
 *
 * - Static assets (hashed /_next/static, icons, piece sets, Stockfish) are cache-first.
 * - Page navigations are network-first; offline they fall back to the cached page, then /offline.
 * - API, auth and Firebase traffic, non-GET requests and other origins are never touched.
 * - A new worker waits until the page asks it to take over (the "Reload" prompt).
 */
export const SERVICE_WORKER_SOURCE = String.raw`
const VERSION = "__SW_VERSION__";
const SHELL_CACHE = "chessticize-shell-" + VERSION;
const ASSET_CACHE = "chessticize-assets-" + VERSION;
const START_URL = "/puzzle-sprint";
const OFFLINE_URL = "/offline";
const PRECACHE_PAGES = [START_URL, OFFLINE_URL];

function isBypassed(url, request) {
  if (request.method !== "GET") return true;
  if (url.origin !== self.location.origin) return true;
  const path = url.pathname;
  return (
    path.startsWith("/api/") ||
    path.startsWith("/__/") ||
    path === "/sw.js" ||
    /^\/(auth|login|register)(\/|$)/.test(path)
  );
}

function isStaticAsset(path) {
  return (
    path.startsWith("/_next/static/") ||
    path.startsWith("/icons/") ||
    path.startsWith("/pieces/") ||
    path.startsWith("/stockfish/") ||
    path === "/manifest.webmanifest"
  );
}

// Static asset URLs a page references, so a precached page can also start offline.
function referencedAssets(html) {
  const urls = new Set();
  const re = /(?:src|href)="(\/_next\/static\/[^"]+)"/g;
  let match;
  while ((match = re.exec(html))) urls.add(match[1]);
  return [...urls];
}

async function cachePage(url) {
  const response = await fetch(url, { credentials: "same-origin", cache: "no-store" });
  if (!response.ok || response.redirected) return;
  const shell = await caches.open(SHELL_CACHE);
  await shell.put(url, response.clone());
  const assets = await caches.open(ASSET_CACHE);
  const html = await response.text();
  await Promise.all(referencedAssets(html).map((asset) => cacheAsset(assets, asset)));
}

// Stylesheets pull in fonts by url(); cache those too so an offline page keeps its typeface.
async function cacheAsset(assets, url) {
  try {
    if (await assets.match(url)) return;
    const response = await fetch(url);
    if (!response.ok) return;
    await assets.put(url, response.clone());
    if (url.endsWith(".css")) {
      const css = await response.text();
      const re = /url\((\/_next\/static\/[^)"']+)\)/g;
      let match;
      while ((match = re.exec(css))) await cacheAsset(assets, match[1]);
    }
  } catch (error) {
    // Best effort.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(Promise.all(PRECACHE_PAGES.map((url) => cachePage(url).catch(() => undefined))));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("chessticize-") && key !== SHELL_CACHE && key !== ASSET_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Review reminders open (or focus) the Review page.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/review-queue";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          return client.navigate(target).then((c) => (c || client).focus());
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") cache.put(request, response.clone());
  return response;
}

async function networkFirstPage(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && response.type === "basic" && !response.redirected) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = (await cache.match(request, { ignoreSearch: true })) || (await cache.match(OFFLINE_URL));
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (isBypassed(url, request)) return;
  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
  } else if (isStaticAsset(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});
`
