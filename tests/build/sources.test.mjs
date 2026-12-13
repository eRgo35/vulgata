import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSources, renderFontes, validateSources } from "../../src/build/sources.mjs";

test("every enabled text needs a source", () => {
  assert.doesNotThrow(() => validateSources(loadSources(), ["vulgata"]));
  assert.throws(() => validateSources([], ["vulgata"]), /no source for text vulgata/);
});

test("a source without a license is rejected", () => {
  const [source] = loadSources();
  assert.throws(
    () => validateSources([{ ...source, license: "" }], ["vulgata"]),
    /vulsearch: missing license/,
  );
});

test("Fontes shows license and attribution", () => {
  const html = renderFontes(loadSources(), []);
  assert.match(html, /Public domain/);
  assert.match(html, /Clementine Vulgate Project \(vulsearch\.sourceforge\.net\)/);
});
