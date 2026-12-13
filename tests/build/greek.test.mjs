import assert from "node:assert/strict";
import { test } from "node:test";
import { loadText } from "../../src/build/clementine.mjs";
import { cleanSwete, parseMacula, parseSwete } from "../../src/build/greek.mjs";

test("MACULA rows become words with lemma, Strong's number, parsing and gloss", () => {
  const row = (ref, text, after, lemma, strong, morph, gloss) =>
    ["id", ref, text, after, lemma, strong, morph, gloss].join("\t");
  const books = parseMacula(
    [
      "xml:id\tref\ttext\tafter\tlemma\tstrong\tmorph\tgloss",
      row("LUK 1:27!1", "Μαριάμ", ".", "Μαριάμ", "3137", "N-PRI", "Mary"),
      row("LUK 1:29!1", "ἡ", " ", "ὁ", "3588", "T-NSF", "-"),
    ].join("\n"),
  );
  assert.deepEqual(books.lc[0][26], [["Μαριάμ.", "Μαριάμ", "G3137", "N-PRI", "Mary"]]);
  assert.equal(books.lc[0][27], null);
  assert.deepEqual(books.lc[0][28], [["ἡ", "ὁ", "G3588", "T-NSF", ""]]);
});

test("Swete tokens lose page furniture and stray Latin letters", () => {
  assert.equal(cleanSwete("Xανάαν,"), "Χανάαν,");
  assert.equal(cleanSwete("XIIβορρᾶν"), "βορρᾶν");
  assert.equal(cleanSwete("(⁴)Zήτησον"), "Ζήτησον");
  assert.equal(cleanSwete("om"), "");
  assert.equal(cleanSwete("12"), "");
  assert.equal(cleanSwete("ἀλλ᾿"), "ἀλλ’");
  assert.equal(cleanSwete("ΜΑΚAPΙΟΣ"), "Μακαριος");
});

test("Swete sub-verses join their verse", () => {
  const chapters = parseSwete("11.2.1 Καὶ\n11.2.3 ἓν\n11.2.3a δύο\n11.2.0 τίτλος\n");
  assert.equal(chapters[0], null);
  assert.deepEqual(chapters[1], [["Καὶ"], null, ["ἓν", "δύο"]]);
  assert.deepEqual(parseSwete("52.0.0 τίτλος\n52.0.1 Διὰ\n"), [[["Διὰ"]]]);
});

test("the imported Greek covers the New Testament and the Septuagint", () => {
  const luke = loadText("sblgnt", "lc");
  assert.equal(
    luke[0][27]
      .map(([form]) => form)
      .join(" ")
      .includes("κεχαριτωμένη"),
    true,
  );
  assert.equal(loadText("swete", "eccl"), null);
  assert.equal(loadText("swete", "ps").length, 151);
  assert.deepEqual(loadText("swete", "gn")[0][0].slice(0, 3), ["Εν", "Αρχη", "ἐποίησεν"]);
});
