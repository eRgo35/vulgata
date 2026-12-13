import assert from "node:assert/strict";
import { test } from "node:test";
import { describeParsing, transliterate } from "../../src/shared/greek.mjs";

test("transliteration marks long vowels, breathings and diphthongs", () => {
  assert.equal(transliterate("Χαῖρε, κεχαριτωμένη·"), "Chaire, kecharitōmenē·");
  assert.equal(transliterate("ὁ υἱὸς τοῦ ἀγγέλου"), "ho hyios tou angelou");
  assert.equal(transliterate("ῥῆμα Ἡρῴδου ᾠδή"), "rhēma Hērōdou ōdē");
  assert.equal(transliterate("ηὐλόγησεν ἅγιος εὑρίσκω"), "ēulogēsen hagios heuriskō");
});

test("parsing codes are spelled out in Latin", () => {
  assert.equal(describeParsing("N-NSF"), "nomen · nominativus singularis femininum");
  assert.equal(
    describeParsing("V-RPP-VSF"),
    "verbum · perfectum passivum participium · vocativus singularis femininum",
  );
  assert.equal(
    describeParsing("V-2AAI-3S"),
    "verbum · aoristus activum indicativus · 3. singularis",
  );
  assert.equal(describeParsing("P-2GS"), "pronomen personale · 2. genitivus singularis");
  assert.equal(describeParsing("PREP"), "præpositio");
  assert.equal(describeParsing("N-PRI"), "nomen indeclinabile");
  assert.equal(describeParsing("??"), "??");
});
