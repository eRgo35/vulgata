import assert from "node:assert/strict";
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { cacheVersion } from "../../src/build/build.mjs";
import { writeManifest, writeServiceWorker } from "../../src/build/pwa.mjs";

function temporary(t) {
  const directory = mkdtempSync(join(tmpdir(), "vulgata-pwa-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test("writeManifest emits install metadata and icons", (t) => {
  const path = join(temporary(t), "manifest.webmanifest");
  writeManifest(path);
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  assert.equal(manifest.name, "Vulgata");
  assert.equal(manifest.short_name, "Vulgata");
  assert.equal(manifest.description, "Biblia Sacra Vulgatæ editionis.");
  assert.equal(manifest.lang, "la");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.background_color, "#e9e2d4");
  assert.deepEqual(
    manifest.icons.map((icon) => [icon.sizes, icon.purpose]),
    [
      ["192x192", undefined],
      ["512x512", undefined],
      ["512x512", "maskable"],
    ],
  );
});

test("writeServiceWorker rejects foreign URLs", (t) => {
  const path = join(temporary(t), "sw.js");
  assert.throws(
    () => writeServiceWorker(path, { precacheUrls: ["//evil.com"], version: "vulgata-x" }),
    /root-relative/,
  );
});

test("the cache version follows page content", (t) => {
  const dist = temporary(t);
  writeFileSync(join(dist, "index.html"), "In principio");
  const before = cacheVersion(dist, ["index.html"]);
  assert.equal(cacheVersion(dist, ["index.html"]), before);
  writeFileSync(join(dist, "index.html"), "In principio creavit");
  assert.notEqual(cacheVersion(dist, ["index.html"]), before);
  assert.equal(globSync("*", { cwd: dist }).length, 1);
});
