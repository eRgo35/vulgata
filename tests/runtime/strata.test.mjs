import assert from "node:assert/strict";
import { test } from "node:test";
import { groupWords, nextGreekState, toggleLayer } from "../../src/runtime/strata.mjs";

test("the Greek key cycles through nothing, Greek, and Greek with transliteration", () => {
  assert.deepEqual(nextGreekState([]), ["graece"]);
  assert.deepEqual(nextGreekState(["graece"]), ["graece", "translitteratio"]);
  assert.deepEqual(nextGreekState(["graece", "translitteratio"]), []);
  assert.deepEqual(nextGreekState(["wujek"]), ["graece"]);
});

test("at most two layers are shown, and the oldest gives way", () => {
  assert.deepEqual(toggleLayer([], "wujek"), ["wujek"]);
  assert.deepEqual(toggleLayer(["wujek"], "wujek"), []);
  assert.deepEqual(toggleLayer(["graece", "wujek"], "translitteratio"), [
    "wujek",
    "translitteratio",
  ]);
});

test("neighbouring words with the same counterpart share one stack", () => {
  assert.deepEqual(groupWords([[0], [7], [7], "—", "—", [7]]), [[0], [1, 2], [3], [4], [5]]);
});
