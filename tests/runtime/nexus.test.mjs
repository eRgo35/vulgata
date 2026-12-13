import assert from "node:assert/strict";
import { test } from "node:test";
import { counterparts } from "../../src/runtime/nexus.mjs";

test("a word leads to its counterparts and back to every word that shares them", () => {
  const links = [[0, 1], "—", [2], [2], "·"];
  assert.deepEqual(counterparts(links, "latine", 0), { latine: [0], polonice: [0, 1] });
  assert.deepEqual(counterparts(links, "latine", 2), { latine: [2, 3], polonice: [2] });
  assert.deepEqual(counterparts(links, "polonice", 2), { latine: [2, 3], polonice: [2] });
  assert.deepEqual(counterparts(links, "latine", 1), { latine: [], polonice: [] });
  assert.deepEqual(counterparts(links, "polonice", 9), { latine: [], polonice: [] });
});
