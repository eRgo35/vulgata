import assert from "node:assert/strict";
import { test } from "node:test";
import { loadText } from "../../src/build/clementine.mjs";
import { chapterNeighbors, renderChapter, renderLibri, toRoman } from "../../src/build/render.mjs";
import { bookById, loadCanon } from "../../src/shared/canon.mjs";

const canon = loadCanon();
const counts = Object.fromEntries(canon.map((b) => [b.id, loadText("vulgata", b.id).length]));

function chapterHtml(id, number) {
  return renderChapter({
    book: bookById(canon, id),
    number,
    verses: loadText("vulgata", id)[number - 1],
    initials: new Set(["Q", "B"]),
    ...chapterNeighbors(canon, counts, id, number),
  });
}

test("roman numerals", () => {
  assert.deepEqual([1, 4, 9, 14, 40, 99, 150].map(toRoman), [
    "I",
    "IV",
    "IX",
    "XIV",
    "XL",
    "XCIX",
    "CL",
  ]);
});

test("Lc 1 renders verses, anchors and the initial", () => {
  const html = chapterHtml("lc", 1);
  assert.match(
    html,
    /<article class="lectio" lang="la" data-book="lc" data-chapter="1" data-locus="Lc 1">/,
  );
  assert.match(html, /<span class="verse" id="28"><a class="vn" href="#28">28<\/a>/);
  assert.match(
    html,
    /<span aria-hidden="true"><span class="initial initial--ornamental"><img src="\/initials\/Q.svg" alt=""><\/span>uoniam<\/span><span class="visually-hidden">Quoniam<\/span> quidem/,
  );
  assert.match(html, /<h1>Lucas<\/h1><p class="caput">Caput I<\/p>/);
  assert.doesNotMatch(html.replace(/<[^>]+>/g, ""), /[/[\]\\]/);
});

test("a letter without artwork gets a plain initial", () => {
  assert.match(chapterHtml("gn", 1), /<span class="initial">I<\/span>n<\/span>/);
});

test("poetic verses render lines and source labels", () => {
  assert.match(
    chapterHtml("ps", 1),
    /<span class="line">sed in lege Domini voluntas ejus,<\/span>/,
  );
  assert.match(
    chapterHtml("ps", 118),
    /<span class="line"><span class="rubrica">Beth<\/span> In quo/,
  );
});

test("source paragraphs become paragraphs", () => {
  const html = chapterHtml("lc", 1);
  assert.match(html, /veritatem\.<\/span><\/span>\s*<\/p>\s*<p><span class="verse" id="5">/);
});

test("Psalm heading shows both numbers", () => {
  assert.match(chapterHtml("ps", 50), /<h1>Psalmi<\/h1><p class="caput">Psalmus 50 \(51\)<\/p>/);
  assert.match(chapterHtml("ps", 9), /Psalmus 9 \(9–10\)/);
});

test("neighbors cross book boundaries and stop at the ends", () => {
  assert.equal(chapterNeighbors(canon, counts, "gn", 1).prev, null);
  assert.equal(chapterNeighbors(canon, counts, "apc", 22).next, null);
  assert.deepEqual(chapterNeighbors(canon, counts, "lc", 1).prev, {
    href: "/mc/16/",
    label: "Marcus XVI",
  });
  assert.equal(chapterNeighbors(canon, counts, "mc", 16).next.href, "/lc/1/");
  assert.equal(chapterNeighbors(canon, counts, "lc", 1).next.label, "Caput II");
  assert.equal(chapterNeighbors(canon, counts, "ps", 50).next.label, "Psalmus 51");
});

test("Libri marks the current book and chapter and shows its testament", () => {
  const html = renderLibri(canon, counts, { book: "lc", chapter: 1 });
  assert.match(html, /<details name="libri" data-book="lc" data-chapters="24" open>/);
  assert.match(html, /<a href="\/lc\/1\/" aria-current="page"/);
  assert.match(html, /<a href="\/lc\/24\/"/);
  assert.match(html, /data-testament="novum" aria-pressed="true"/);
  assert.match(html, /<div class="libri-list" data-testament="vetus" hidden>/);
  assert.equal(html.match(/<details name="libri"/g).length, 73);
});
