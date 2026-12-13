import assert from "node:assert/strict";
import { test } from "node:test";
import { loadText } from "../../src/build/clementine.mjs";
import { loadCanon } from "../../src/shared/canon.mjs";
import {
  parseReference,
  psalmHebrewToVulgate,
  psalmVulgateToHebrew,
} from "../../src/shared/reference.mjs";

const c = loadCanon();
const n = Object.fromEntries(c.map((b) => [b.id, loadText("vulgata", b.id).length]));

test("parses Latin and Polish forms", () => {
  assert.deepEqual(parseReference("Lc 1,28", c, n), { book: "lc", chapter: 1, verse: 28 });
  assert.deepEqual(parseReference("Łk 1:28", c, n), { book: "lc", chapter: 1, verse: 28 });
  assert.deepEqual(parseReference("io 3,16–18", c, n), {
    book: "io",
    chapter: 3,
    verse: 16,
    verseEnd: 18,
  });
  assert.deepEqual(parseReference("1 cor 13", c, n), { book: "1cor", chapter: 13 });
  assert.deepEqual(parseReference("1Sm 3", c, n), { book: "1rg", chapter: 3 });
  assert.deepEqual(parseReference("Matthaeus 5, 3", c, n), { book: "mt", chapter: 5, verse: 3 });
  assert.deepEqual(parseReference("Lv 3", c, n), { book: "lv", chapter: 3 });
  assert.deepEqual(parseReference("ad Romanos 8", c, n), { book: "rm", chapter: 8 });
});

test("rejects what is not a valid reference", () => {
  for (const input of ["gratia plena", "", "Lc", "Lc 99", "Lc 0", "Xx 1", "Lc 1,0", "Lc 1,5-3"])
    assert.equal(parseReference(input, c, n), null, input);
});

test("bare Psalm numbers are Hebrew, V-prefixed are Vulgate", () => {
  assert.deepEqual(parseReference("Ps 51", c, n), { book: "ps", chapter: 50 });
  assert.deepEqual(parseReference("Ps V51", c, n), { book: "ps", chapter: 51 });
  assert.deepEqual(parseReference("Ps 10", c, n), { book: "ps", chapter: 9 });
  assert.equal(parseReference("Ps 151", c, n), null);
  assert.equal(parseReference("Lc V1", c, n), null);
});

test("verses follow their half of a joined or split Psalm", () => {
  const at = (input) => {
    const { chapter, verse } = parseReference(input, c, n);
    return `${chapter},${verse}`;
  };
  assert.equal(at("Ps 10,1"), "9,22");
  assert.equal(at("Ps 115,1"), "113,9");
  assert.equal(at("Ps 116,9"), "114,9");
  assert.equal(at("Ps 116,10"), "115,1");
  assert.equal(at("Ps 147,12"), "147,1");
});

test("psalm mapping edges", () => {
  const vulgateToHebrew = {
    8: "8",
    9: "9–10",
    10: "11",
    50: "51",
    112: "113",
    113: "114–115",
    114: "116",
    115: "116",
    116: "117",
    145: "146",
    146: "147",
    147: "147",
    148: "148",
    150: "150",
  };
  for (const [vulgate, hebrew] of Object.entries(vulgateToHebrew))
    assert.equal(psalmVulgateToHebrew(Number(vulgate)), hebrew);
  const hebrewToVulgate = {
    8: 8,
    9: 9,
    10: 9,
    11: 10,
    23: 22,
    113: 112,
    114: 113,
    115: 113,
    116: 114,
    117: 116,
    146: 145,
    147: 146,
    148: 148,
  };
  for (const [hebrew, vulgate] of Object.entries(hebrewToVulgate))
    assert.equal(psalmHebrewToVulgate(Number(hebrew)), vulgate);
});
