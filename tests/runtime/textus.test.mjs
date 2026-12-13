import assert from "node:assert/strict";
import { test } from "node:test";
import { chosenTextus } from "../../src/runtime/textus.mjs";

test("the address wins over the saved choice, and unknown values mean Vulgata", () => {
  assert.equal(chosenTextus("?t=wujek", "vulgata"), "wujek");
  assert.equal(chosenTextus("", "parallelus"), "parallelus");
  assert.equal(chosenTextus("?t=nova", "wujek"), "vulgata");
  assert.equal(chosenTextus("", null), "vulgata");
});
