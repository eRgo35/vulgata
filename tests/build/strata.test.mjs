import assert from "node:assert/strict";
import { test } from "node:test";
import { loadText } from "../../src/build/clementine.mjs";
import { applyCorrections, greekStrata, wujekStrata } from "../../src/build/strata.mjs";
import { loadCanon } from "../../src/shared/canon.mjs";

const at = (book, chapter, verse, strata = greekStrata(book)) => strata[chapter - 1][verse - 1];
const words = (entry, index) => entry.w[index].map((at) => entry.g[at][0]);

test("the Greek of a verse is resolved and Byzantine readings are bracketed", () => {
  const entry = at("lc", 1, 28);
  assert.deepEqual(words(entry, 6), ["Χαῖρε,"]);
  assert.deepEqual(words(entry, 7), ["κεχαριτωμένη,"]);
  assert.deepEqual(words(entry, 8), ["κεχαριτωμένη,"], "corrected by hand");
  assert.deepEqual(words(entry, 11), ["[εὐλογημένη]"]);
  assert.equal(entry.g.find(([form]) => form === "κεχαριτωμένη,")[2], "G5487");
});

test("Old Testament books from the Hebrew carry whole verses", () => {
  const entry = at("is", 7, 14);
  assert.equal(entry.w, undefined);
  assert.match(entry.g.map(([form]) => form).join(" "), /ἡ παρθένος ἐν γαστρὶ ἔξει/);
});

test("Daniel 13 and Baruch 6 come from their own Greek books", () => {
  assert.match(
    at("dn", 13, 1)
      .g.map(([form]) => form)
      .join(" "),
    /ἐν Βαβυλῶνι/,
  );
  assert.match(
    at("bar", 6, 1)
      .g.map(([form]) => form)
      .join(" "),
    /Ναβουχοδονοσὸρ/,
  );
});

test("a book without Greek has no strata", () => {
  assert.equal(greekStrata("eccl"), null);
  assert.equal(wujekStrata("sap"), null);
});

test("Wujek links point at the words of the Polish verse", () => {
  const entry = at("lc", 1, 28, wujekStrata("lc"));
  assert.deepEqual(words(entry, 6), ["Bądź", "pozdrowiona"].slice(-entry.w[6].length));
});

test("a correction that does not fit its verse stops the build", () => {
  const chapters = [[{ g: [["λόγος"]], w: ["—"] }]];
  const latin = [[{ lines: ["Verbum"] }]];
  const fix = (verbum, graece) =>
    applyCorrections(chapters, latin, "io", [{ locus: "io/1/1", verbum, graece }]);
  assert.deepEqual(fix("Verbum", ["λόγος"])[0][0].w, [[0]]);
  assert.deepEqual(fix("Verbum", [])[0][0].w, ["—"]);
  assert.throws(() => fix("Sermo", ["λόγος"]), /io\/1\/1/);
  assert.throws(() => fix("Verbum", ["θεός"]), /io\/1\/1/);
});

const textAt = (strata, chapter, verse) =>
  strata[chapter - 1][verse - 1]?.g.map(([form]) => form).join(" ");

test("Wujek verses stand beside the Latin verse they translate, not the same number", () => {
  const john = wujekStrata("io");
  assert.match(textAt(john, 6, 52), /^Jeźliby|^jeźliby/);
  assert.match(textAt(john, 6, 54), /^Rzekł im tedy Jezus/);
  assert.match(textAt(wujekStrata("hbr"), 3, 19), /^I widzimy, że nie mogli wniść/);
  assert.match(textAt(wujekStrata("phil"), 2, 30), /^Bo dla sprawy Chrystusowéj/);
  assert.match(textAt(wujekStrata("ps"), 13, 1), /Rzekł głupi w sercu swojem/);
  assert.match(textAt(wujekStrata("na"), 3, 19), /złość twoja zawżdy\?$/);
  assert.equal(wujekStrata("dn")[2][23], null, "the canticle is not in this edition");
});

test("Greek verses divided elsewhere than the Latin keep all their words", () => {
  assert.match(textAt(greekStrata("lc"), 1, 33), /βασιλείας/);
  assert.ok(textAt(greekStrata("mc"), 9, 7) && textAt(greekStrata("mc"), 9, 14));
});

test("no word of the Greek New Testament or of Wujek is lost", () => {
  for (const [text, strata] of [
    ["sblgnt", greekStrata],
    ["wujek", wujekStrata],
  ]) {
    for (const { id } of loadCanon()) {
      const source = loadText(text, id);
      if (!source) continue;
      const bare = (words) => words.join("").replace(/[^\p{L}]/gu, "");
      const printed = source.flat().filter(Boolean);
      const expected = printed.flatMap((v) => (v.lines ? v.lines : v.map(([form]) => form)));
      const shown = strata(id)
        .flat()
        .flatMap((entry) => entry?.g ?? [])
        .map(([form]) => form)
        .filter((form) => text === "wujek" || !form.startsWith("["));
      assert.equal(bare(shown).length, bare(expected).length, `${text} ${id}`);
    }
  }
});

test("a Byzantine word that only stands elsewhere in the verse is no variant", () => {
  assert.doesNotMatch(textAt(greekStrata("mt"), 3, 11), /\[βαπτίζω/);
  assert.doesNotMatch(textAt(greekStrata("mt"), 2, 3), /\[/);
  assert.match(textAt(greekStrata("lc"), 1, 28), /\[εὐλογημένη\]/);
});
