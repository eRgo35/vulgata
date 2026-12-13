import assert from "node:assert/strict";
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { build } from "../../src/build/build.mjs";

let dist;
before(() => {
  dist = mkdtempSync(join(tmpdir(), "vulgata-build-"));
  build({ dist });
});
after(() => rmSync(dist, { recursive: true, force: true }));

const page = (path) => readFileSync(join(dist, path, "index.html"), "utf8");

test("build writes one page per chapter with no dangling internal links", () => {
  const chapters = globSync("*/*/index.html", { cwd: dist });
  assert.equal(chapters.length, 1334);
  const links = new Set();
  for (const file of globSync("**/index.html", { cwd: dist })) {
    const html = readFileSync(join(dist, file), "utf8");
    for (const [, href] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) links.add(href);
  }
  for (const href of links) {
    const target = join(dist, href, href.endsWith("/") ? "index.html" : "");
    assert.ok(existsSync(target), href);
  }
});

test("chapter pages link to Ecclesia and carry the thumb bar", () => {
  const html = page("lc/1");
  assert.match(html, /href="https:\/\/ecclesia\.c2yz\.com\/"/);
  assert.match(html, /<html lang="la" data-type="clarus">/);
  assert.match(html, /class="thumb-prev" href="\/mc\/16\/" aria-label="Caput praecedens"/);
  assert.match(html, /class="thumb-next" href="\/lc\/2\/" aria-label="Caput sequens"/);
  assert.doesNotMatch(page("gn/1"), /thumb-prev/);
  assert.doesNotMatch(page("apc/22"), /thumb-next/);
});

test("the root page opens Genesis and Fontes lists sources", () => {
  assert.match(page(""), /http-equiv="refresh" content="0; ?url=\/gn\/1\/"/);
  assert.match(page("fontes"), /Public domain/);
});

test("the service worker precaches every page", () => {
  const worker = readFileSync(join(dist, "service-worker.js"), "utf8");
  const urls = JSON.parse(worker.match(/const PRECACHE_URLS = (.*);/)[1]);
  for (const url of ["/", "/fontes/", "/lc/1/", "/manifest.webmanifest", "/runtime/entry.mjs"])
    assert.ok(urls.includes(url), url);
  assert.ok(urls.length >= 1336);
  assert.match(worker, /const VERSION = "vulgata-[0-9a-f]{64}";/);
});
