import assert from "node:assert/strict";
import { test } from "node:test";
import { findVerses, highlight, normalizeText } from "../../src/shared/search.mjs";

const latin = {
  lang: "la",
  books: {
    lc: [["Ave gratia plena : Dominus tecum", "Maria, gratiam invenisti"]],
    ier: [["plena civitas; gratia Dei in Jerusalem, cæli"]],
  },
};
const find = (text, query, mode) =>
  findVerses(text, query, mode).map((hit) => `${hit.book} ${hit.chapter},${hit.verse}`);

test("normalisation follows Latin spelling variants", () => {
  assert.equal(normalizeText("Jesum cæli VÍVIT cœpit", "la"), "iesum caeli uiuit coepit");
  assert.equal(normalizeText("Łaski téj, jéj", "pl"), "laski tej, jej");
});

test("exact mode wants every word whole, in any order", () => {
  assert.deepEqual(find(latin, "plena gratia", "verba"), ["lc 1,1", "ier 1,1"]);
  assert.deepEqual(find(latin, "grati", "verba"), []);
  assert.deepEqual(find(latin, "Ierusalem caeli", "verba"), ["ier 1,1"]);
});

test("phrase mode wants adjacent words and ignores punctuation", () => {
  assert.deepEqual(find(latin, "gratia plena Dominus", "locutio"), ["lc 1,1"]);
  assert.deepEqual(find(latin, "plena gratia", "locutio"), []);
});

test("an empty query or a missing verse finds nothing", () => {
  assert.deepEqual(find(latin, " ,. ", "verba"), []);
  assert.deepEqual(find({ lang: "pl", books: { dn: [[null, "ogień"]] } }, "ogien", "verba"), [
    "dn 1,2",
  ]);
});

test("highlight marks the original spelling", () => {
  assert.deepEqual(highlight("regina cæli, gratia gratiam", "caeli gratia", "verba", "la"), [
    { text: "regina ", hit: false },
    { text: "cæli", hit: true },
    { text: ", ", hit: false },
    { text: "gratia", hit: true },
    { text: " gratiam", hit: false },
  ]);
  assert.deepEqual(highlight("plena, gratia plena :", "gratia plena", "locutio", "la"), [
    { text: "plena, ", hit: false },
    { text: "gratia plena", hit: true },
    { text: " :", hit: false },
  ]);
});
