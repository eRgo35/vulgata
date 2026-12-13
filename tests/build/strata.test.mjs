import assert from "node:assert/strict";
import { test } from "node:test";
import { applyCorrections, greekStrata, wujekStrata } from "../../src/build/strata.mjs";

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
