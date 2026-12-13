import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { writeServiceWorker } from "../../src/build/pwa.mjs";

function compiledWorker(t, precacheUrls = [], version = "vulgata-test") {
  const directory = mkdtempSync(join(tmpdir(), "vulgata-worker-runtime-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, "service-worker.js");
  writeServiceWorker(path, { precacheUrls, version });
  return readFileSync(path, "utf8");
}

function cacheStorage(fetchImpl) {
  const stores = new Map();
  const keyFor = (request) =>
    new URL(typeof request === "string" ? request : request.url, "https://vulgata.test").href;
  return {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        async addAll(urls) {
          const responses = await Promise.all(
            urls.map((url) => fetchImpl(new Request(keyFor(url), url.url ? url : undefined))),
          );
          if (responses.some((response) => !response.ok)) throw new Error("Precache failed");
          urls.forEach((url, index) => {
            entries.set(keyFor(url), responses[index].clone());
          });
        },
        async match(request) {
          return entries.get(keyFor(request))?.clone();
        },
        async put(request, response) {
          entries.set(keyFor(request), response.clone());
        },
      };
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name) {
      return stores.delete(name);
    },
  };
}

function workerHarness(script, { fetchImpl, caches = cacheStorage(fetchImpl) }) {
  const listeners = new Map();
  let skippedWaiting = false;
  let claimedClients = false;
  const self = {
    location: { origin: "https://vulgata.test" },
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    skipWaiting() {
      skippedWaiting = true;
    },
    clients: {
      claim() {
        claimedClients = true;
        return Promise.resolve();
      },
    },
  };
  runInNewContext(script, { self, caches, fetch: fetchImpl, URL, Request, Response });
  return {
    listeners,
    caches,
    get skippedWaiting() {
      return skippedWaiting;
    },
    get claimedClients() {
      return claimedClients;
    },
  };
}

function eventRequest(url, method = "GET") {
  let response;
  const pending = [];
  return {
    request: new Request(url, { method }),
    respondWith(value) {
      response = value;
    },
    waitUntil(value) {
      pending.push(value);
    },
    get response() {
      return response;
    },
    pending,
  };
}

async function lifecycle(harness, type) {
  let complete;
  harness.listeners.get(type)({
    waitUntil(promise) {
      complete = promise;
    },
  });
  await complete;
}

async function readResource(harness, path) {
  const event = eventRequest(`https://vulgata.test${path}`);
  harness.listeners.get("fetch")(event);
  assert.notEqual(event.response, undefined, `Worker must serve published resource ${path}`);
  const response = await event.response;
  await Promise.all(event.pending);
  return response.text();
}

test("compiled worker installs its published snapshot and claims clients only on activation", async (t) => {
  const urls = ["/", "/prayers/pater-noster/", "/fonts/serif.woff2"];
  const harness = workerHarness(compiledWorker(t, urls, "vulgata-current"), {
    fetchImpl: async (request) => new Response(`installed ${new URL(request.url).pathname}`),
  });
  await harness.caches.open("vulgata-old");
  await harness.caches.open("other-app-cache");

  await lifecycle(harness, "install");
  for (const url of urls) {
    assert.equal(await readResource(harness, url), `installed ${url}`);
  }
  assert.deepEqual(await harness.caches.keys(), [
    "vulgata-old",
    "other-app-cache",
    "vulgata-current",
  ]);
  assert.equal(harness.claimedClients, false);
  assert.equal(harness.skippedWaiting, false);

  harness.listeners.get("message")({ data: { type: "UNRELATED_MESSAGE" } });
  assert.equal(harness.skippedWaiting, false);
  await lifecycle(harness, "activate");
  assert.deepEqual(await harness.caches.keys(), ["other-app-cache", "vulgata-current"]);
  assert.equal(harness.claimedClients, true);
  assert.equal(harness.skippedWaiting, false);
});

test("active HTML, search, and assets remain one immutable build until approved replacement activates", async (t) => {
  const urls = [
    "/",
    "/prayers/pater-noster/",
    "/ordines/rosarium/",
    "/search-index.json",
    "/styles/base.css",
    "/runtime/entry.mjs",
    "/fonts/serif.woff2",
  ];
  let build = "old";
  let offline = false;
  const fetchImpl = async (request) => {
    if (offline) throw new Error("offline");
    return new Response(`${build}:${new URL(request.url).pathname}`);
  };
  const caches = cacheStorage(fetchImpl);
  const oldWorker = workerHarness(compiledWorker(t, urls, "vulgata-old"), { fetchImpl, caches });
  await lifecycle(oldWorker, "install");
  await lifecycle(oldWorker, "activate");

  build = "new";
  const replacement = workerHarness(compiledWorker(t, urls, "vulgata-new"), { fetchImpl, caches });
  await lifecycle(replacement, "install");
  assert.equal(replacement.skippedWaiting, false);
  assert.equal(replacement.claimedClients, false);
  assert.deepEqual(await caches.keys(), ["vulgata-old", "vulgata-new"]);
  for (const url of urls) {
    assert.equal(await readResource(oldWorker, url), `old:${url}`);
  }
  for (const url of urls) {
    assert.equal(await readResource(oldWorker, `${url}?reading=1`), `old:${url}`);
  }
  const oldCache = await caches.open("vulgata-old");
  for (const url of urls) {
    assert.equal(await (await oldCache.match(url)).text(), `old:${url}`);
  }
  offline = true;
  for (const url of urls) {
    assert.equal(await readResource(oldWorker, url), `old:${url}`);
  }

  replacement.listeners.get("message")({ data: { type: "ACTIVATE_UPDATE" } });
  assert.equal(replacement.skippedWaiting, true);
  assert.deepEqual(await caches.keys(), ["vulgata-old", "vulgata-new"]);
  await lifecycle(replacement, "activate");
  assert.deepEqual(await caches.keys(), ["vulgata-new"]);
  assert.equal(replacement.claimedClients, true);
  for (const url of urls) {
    assert.equal(await readResource(replacement, url), `new:${url}`);
  }
});

test("unknown and removed URLs, non-GET requests, and other origins bypass the worker", async (t) => {
  const fetchImpl = async () => {
    throw new Error("Worker must not fetch unlisted resources");
  };
  const caches = cacheStorage(fetchImpl);
  const oldCache = await caches.open("vulgata-old");
  await oldCache.put("/prayers/removed/", new Response("removed old page"));
  await oldCache.put("/search-index.json", new Response("removed old search"));
  const harness = workerHarness(compiledWorker(t, ["/styles/base.css"], "vulgata-new"), {
    fetchImpl,
    caches,
  });
  const events = [
    eventRequest("https://vulgata.test/prayers/removed/"),
    eventRequest("https://vulgata.test/ordines/removed/"),
    eventRequest("https://vulgata.test/search-index.json"),
    eventRequest("https://vulgata.test/unknown"),
    eventRequest("https://vulgata.test/unknown.css"),
    eventRequest("https://vulgata.test/styles/base.css", "POST"),
    eventRequest("https://example.test/styles/base.css"),
  ];
  for (const event of events) {
    harness.listeners.get("fetch")(event);
    assert.equal(event.response, undefined);
    assert.equal(event.pending.length, 0);
  }
});

test("installing bypasses the browser's HTTP cache", async (t) => {
  const modes = [];
  const fetchImpl = async (request) => {
    modes.push(request.cache);
    return new Response("nova");
  };
  const worker = workerHarness(compiledWorker(t, ["/gn/1/"]), { fetchImpl });
  await lifecycle(worker, "install");
  assert.deepEqual(modes, ["reload"]);
});

test("optional texts are kept per edition, survive updates and replace older editions", async (t) => {
  let online = true;
  const fetchImpl = async () => {
    if (!online) throw new TypeError("offline");
    return new Response("łaska");
  };
  const worker = workerHarness(compiledWorker(t), { fetchImpl });
  assert.equal(await readResource(worker, "/texts/wujek-1a/lc.json"), "łaska");
  await lifecycle(worker, "activate");
  online = false;
  assert.equal(await readResource(worker, "/texts/wujek-1a/lc.json"), "łaska");
  await assert.rejects(readResource(worker, "/texts/wujek-2b/lc.json"), /offline/);
  assert.equal(await readResource(worker, "/texts/wujek-1a/lc.json"), "łaska");
  online = true;
  await readResource(worker, "/texts/graece-9/lc.json");
  await readResource(worker, "/texts/wujek-2b/lc.json");
  assert.deepEqual((await worker.caches.keys()).sort(), ["pack-graece-9", "pack-wujek-2b"]);
});

test("a full or forbidden cache does not stop an optional text that the network delivers", async (t) => {
  const fetchImpl = async () => new Response("łaska");
  const full = {
    ...cacheStorage(fetchImpl),
    open: async () => ({
      match: async () => undefined,
      put: async () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    }),
  };
  const forbidden = {
    open: async () => {
      throw new DOMException("denied", "SecurityError");
    },
  };
  for (const caches of [full, forbidden]) {
    const worker = workerHarness(compiledWorker(t), { fetchImpl, caches });
    assert.equal(await readResource(worker, "/texts/wujek-1a/lc.json"), "łaska");
  }
});
