/*
 * Keeps the app shell and product photos available on a weak connection.
 * API answers and pages are never stored: prices, stock and account data must
 * always come from the server.
 */
const SHELL = "shell-v1";
const PHOTOS = "photos-v1";
const PHOTO_LIMIT = 150;

/** Lives here and not in a file: Cloudflare Pages redirects *.html addresses, and a redirect cannot answer a page load. */
const OFFLINE_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>You are offline</title>
<style>
  :root { color-scheme: light dark; --bg: #f4f1ea; --ink: #15171c; --muted: #5d5a52; --brand: #b23a08; --on: #fffdf8; }
  @media (prefers-color-scheme: dark) { :root { --bg: #101215; --ink: #ece8dd; --muted: #a09b8e; --brand: #ff7a3d; --on: #1a0d05; } }
  body { margin: 0; min-height: 100dvh; display: grid; place-content: center; justify-items: start; padding: 1.5rem; box-sizing: border-box; background: var(--bg); color: var(--ink); font: 1rem/1.55 system-ui, sans-serif; }
  h1 { font-family: "Space Grotesk", system-ui, sans-serif; }
  main { max-width: 26rem; }
  svg { width: 3rem; height: 3rem; }
  h1 { margin: 1rem 0 .35rem; font-size: 1.6rem; line-height: 1.2; }
  p { margin: 0 0 1.25rem; color: var(--muted); }
  a { display: inline-block; padding: .6rem 1.1rem; border-radius: 6px; background: var(--brand); color: var(--on); font-weight: 600; text-decoration: none; }
</style>
</head>
<body>
<main>
  <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round"><path d="M12 2.5v5M16 2.5v5M20 2.5v5M12 24.5v5M16 24.5v5M20 24.5v5M2.5 12h5M2.5 16h5M2.5 20h5M24.5 12h5M24.5 16h5M24.5 20h5"/></g><rect x="7" y="7" width="18" height="18" rx="1.5" fill="var(--ink)"/><circle cx="11.5" cy="11.5" r="1.9" fill="var(--brand)"/></svg>
  <h1>You are offline</h1>
  <p>Prices and stock change, so the shop needs a connection. Your cart is saved.</p>
  <a href="">Try again</a>
</main>
</body>
</html>`;

self.addEventListener("install", () => { self.skipWaiting(); });

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== SHELL && name !== PHOTOS) await caches.delete(name);
    await self.clients.claim();
  })());
});

async function trim(name, limit) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)));
}

/** File names carry a content hash or a random ID, so a stored copy never goes stale. */
async function fromCache(request, name, limit) {
  const cache = await caches.open(name);
  const stored = await cache.match(request);
  if (stored) return stored;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
    await trim(name, limit);
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => new Response(OFFLINE_PAGE, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } })));
  } else if (url.pathname.startsWith("/assets/")) {
    event.respondWith(fromCache(request, SHELL, 200));
  } else if (url.pathname.startsWith("/media/")) {
    event.respondWith(fromCache(request, PHOTOS, PHOTO_LIMIT));
  }
});
