// Regenerates content/texts/wujek/ from pl.wikisource.org page sources: a directory
// with one text file per scan page, "0009.txt" to "1153.txt", as raw wikitext.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseWikitext } from "../src/build/wujek.mjs";
import { loadCanon } from "../src/shared/canon.mjs";

const MISSING = new Set(["tb", "idt", "sap", "sir", "bar", "1mcc", "2mcc"]);

const source = process.argv[2];
if (!source) throw new Error("usage: import-wujek.mjs <directory with page files>");
const output = fileURLToPath(new URL("../content/texts/wujek/", import.meta.url));
mkdirSync(output, { recursive: true });

const pages = readdirSync(source)
  .sort()
  .map((file) => readFileSync(resolve(source, file), "utf8"))
  .filter((page) => page.includes("{{WersetBW"));
const books = parseWikitext(pages);
const canon = loadCanon().filter((book) => !MISSING.has(book.id));
if (books.length !== canon.length) throw new Error(`expected 66 books, found ${books.length}`);

canon.forEach(({ id }, index) => {
  const chapters = books[index];
  if (id === "dn") {
    // Printed 3,24–30 and 4,1–3 are Vulgate 3,91–100; 3,24–90 is not in this edition.
    const [third, fourth] = chapters.slice(2, 4);
    const gap = new Array(67).fill(null);
    chapters[2] = [...third.slice(0, 23), ...gap, ...third.slice(23), ...fourth.slice(0, 3)];
    chapters[3] = fourth.slice(3);
  }
  const text = { book: id, source: "wujek-1923", chapters };
  writeFileSync(resolve(output, `${id}.json`), `${JSON.stringify(text, null, 2)}\n`);
});
