// Joins the alignments in data/alignments/ with the texts they point into.
// A verse becomes { g: words, w: links }: w has one entry per Latin word (indices into g,
// "·" uncertain, "—" no counterpart) and is absent where only whole verses correspond.
import { existsSync, readFileSync } from "node:fs";
import yaml from "js-yaml";
import { loadText } from "./clementine.mjs";

const FOLDER = new URL("../../data/alignments/", import.meta.url);
const corrections = yaml.load(readFileSync(new URL("corrections.yaml", FOLDER), "utf8"));

function loadAlignment(path) {
  const url = new URL(path, FOLDER);
  return existsSync(url) ? JSON.parse(readFileSync(url, "utf8")).chapters : null;
}

const wordsOf = (text) => text.match(/\p{L}+/gu) ?? [];
const latinWords = (verse) => wordsOf(verse.lines.join(" "));
const bare = (form) => form.replace(/[^\p{L}\p{M}]/gu, "");

export function applyCorrections(chapters, latin, bookId, list) {
  for (const { locus, verbum, graece } of list) {
    const [book, chapter, verse] = locus.split("/");
    if (book !== bookId) continue;
    const entry = chapters[chapter - 1][verse - 1];
    const index = latinWords(latin[chapter - 1][verse - 1]).indexOf(verbum);
    const links = graece.map((word) => entry.g.findIndex(([form]) => bare(form) === word));
    if (index < 0 || links.includes(-1)) throw new Error(`correction does not fit: ${locus}`);
    entry.w[index] = links.length ? links : "—";
  }
  return chapters;
}

export function greekStrata(bookId) {
  const alignment = loadAlignment(`${bookId}.json`);
  if (!alignment) return null;
  const isNew = loadText("sblgnt", bookId) !== null;
  const sources = new Map();
  const source = (id) => {
    if (!sources.has(id)) sources.set(id, loadText(isNew ? "sblgnt" : "swete", id));
    return sources.get(id);
  };
  const resolve = (run) => {
    if (run.startsWith("+")) {
      const [, word, mark] = run.match(/^\+(.*?)([,.;·]*)$/u);
      return [[`[${word}]${mark}`]];
    }
    const [, book = bookId, ...place] = run.match(/^(?:(\w+):)?(\d+)\.(\d+)\.(\d+)-(\d+)$/);
    const [chapter, verse, first, last] = place.map(Number);
    const words = source(book)[chapter - 1][verse - 1].slice(first, last + 1);
    return isNew ? words : words.map((form) => [form]);
  };
  const chapters = alignment.map((verses) =>
    verses.map((entry) => entry && { ...entry, g: entry.g.flatMap(resolve) }),
  );
  return applyCorrections(chapters, loadText("vulgata", bookId), bookId, corrections);
}

export function wujekStrata(bookId) {
  const alignment = loadAlignment(`wujek/${bookId}.json`);
  if (!alignment) return null;
  const polish = loadText("wujek", bookId);
  return alignment.map((verses, chapter) =>
    verses.map(
      (w, verse) =>
        w && { g: wordsOf(polish[chapter][verse].lines.join(" ")).map((form) => [form]), w },
    ),
  );
}
