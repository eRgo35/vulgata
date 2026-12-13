import assert from "node:assert/strict";
import { test } from "node:test";
import { copyText } from "../../src/runtime/versus.mjs";

test("a copied verse carries its text and reference", () => {
  assert.equal(
    copyText(["Ave gratia plena :\n Dominus tecum.", "Bądź pozdrowiona"], "Lc 1,28"),
    "Ave gratia plena : Dominus tecum.\nBądź pozdrowiona\n(Lc 1,28)",
  );
});
