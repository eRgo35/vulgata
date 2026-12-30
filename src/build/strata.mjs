// Joins the alignments in data/alignments/ with the texts they point into.
// A verse becomes { g: words, w: links }: w has one entry per Latin word (indices into g,
// "·" uncertain, "—" no counterpart) and is absent where only whole verses correspond.
import { existsSync, readFileSync } from "node:fs";
import * as yaml from "js-yaml";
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

// "chapter.verse.first-last", with the book in front where it differs; "+word" is a variant.
function resolveRun(run, bookId, wordsAt) {
  if (run.startsWith("+")) {
    const [, word, mark] = run.match(/^\+(.*?)([,.;·]*)$/u);
    return [[`[${word}]${mark}`]];
  }
  const [, book = bookId, ...place] = run.match(/^(?:(\w+):)?(\d+)\.(\d+)\.(\d+)-(\d+)$/);
  const [chapter, verse, first, last] = place.map(Number);
  return wordsAt(book, chapter, verse).slice(first, last + 1);
}

function resolveStrata(path, bookId, wordsAt) {
  return (
    loadAlignment(path)?.map((verses) =>
      verses.map(
        (entry) =>
          entry && { ...entry, g: entry.g.flatMap((run) => resolveRun(run, bookId, wordsAt)) },
      ),
    ) ?? null
  );
}

export function greekStrata(bookId) {
  const isNew = loadText("sblgnt", bookId) !== null;
  const sources = new Map();
  const wordsAt = (book, chapter, verse) => {
    if (!sources.has(book)) sources.set(book, loadText(isNew ? "sblgnt" : "swete", book));
    const words = sources.get(book)[chapter - 1][verse - 1];
    return isNew ? words : words.map((form) => [form]);
  };
  const chapters = resolveStrata(`${bookId}.json`, bookId, wordsAt);
  return chapters && applyCorrections(chapters, loadText("vulgata", bookId), bookId, corrections);
}

// Split at spaces; a token without letters belongs to the word before it.
function polishWords(text) {
  const words = [];
  for (const token of text.split(/\s+/).filter(Boolean)) {
    if (words.length && !/\p{L}/u.test(token)) words[words.length - 1] += ` ${token}`;
    else words.push(token);
  }
  return words;
}

export function wujekStrata(bookId) {
  const polish = loadText("wujek", bookId);
  return resolveStrata(`wujek/${bookId}.json`, bookId, (_, chapter, verse) =>
    polishWords(polish[chapter - 1][verse - 1].lines.join(" ")).map((form) => [form]),
  );
}
