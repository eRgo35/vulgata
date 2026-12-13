const VERSION = "__VERSION__";
const PRECACHE_URLS = __PRECACHE_URLS__;

self.addEventListener("install", (event) => {
  // "reload" skips the browser's HTTP cache, which may still hold the previous build.
  const requests = PRECACHE_URLS.map(
    (url) => new Request(new URL(url, self.location.origin), { cache: "reload" }),
  );
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(requests)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("vulgata-") && key !== VERSION)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "ACTIVATE_UPDATE") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (PRECACHE_URLS.includes(url.pathname)) {
    event.respondWith(cacheFirst(request, url.pathname));
  } else if (/^\/texts\/[a-z]+-[0-9a-f]+\//.test(url.pathname)) {
    event.respondWith(fromPack(request, url.pathname));
  }
});

async function cacheFirst(request, path) {
  const cache = await caches.open(VERSION);
  return (await cache.match(path)) ?? fetch(request);
}

// Optional texts live in "pack-<text>-<hash>" caches, which outlive site versions. A file
// never changes under its address, so a stored copy is always right; a new edition of the
// text gets a new address and replaces the older one.
async function fromPack(request, path) {
  const folder = path.split("/")[2];
  let cache;
  try {
    cache = await caches.open(`pack-${folder}`);
    const saved = await cache.match(path);
    if (saved) return saved;
  } catch {
    // Storage is denied or broken: the network alone will do.
  }
  const response = await fetch(request);
  if (response.ok && cache) {
    try {
      await cache.put(path, response.clone());
      const text = folder.replace(/-[0-9a-f]+$/, "");
      const older = (await caches.keys()).filter(
        (key) => key.startsWith(`pack-${text}-`) && key !== `pack-${folder}`,
      );
      await Promise.all(older.map((key) => caches.delete(key)));
    } catch {
      // A full cache must not cost the reader the text in hand.
    }
  }
  return response;
}
