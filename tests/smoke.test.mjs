import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("package pins the Ecclesia toolchain", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
  assert.equal(pkg.engines.node, "24.18.0");
  assert.equal(pkg.packageManager, "npm@11.16.0");
  assert.equal(pkg.type, "module");
});
