// Regenerates content/texts/sblgnt/ and content/texts/swete/ from macula-greek-SBLGNT.tsv
// and the data directory of github.com/nathans/lxx-swete. Verses keep the numbering of the source.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseMacula, parseSwete } from "../src/build/greek.mjs";

// Swete's file numbers. Daniel, Susanna and Bel follow Theodotion, as Jerome did.
const SWETE_BOOKS = {
  ...{ "01": "gn", "02": "ex", "03": "lv", "04": "nm", "05": "dt", "06": "ios", "08": "idc" },
  ...{ 10: "rt", 11: "1rg", 12: "2rg", 13: "3rg", 14: "4rg", 15: "1par", 16: "2par", 18: "esr" },
  ...{ 19: "est", 20: "idt", 21: "tb", 23: "1mcc", 24: "2mcc", 27: "ps", 29: "prv", 31: "ct" },
  ...{ 32: "iob", 33: "sap", 34: "sir", 36: "os", 37: "am", 38: "mi", 39: "ioel", 40: "abd" },
  ...{ 41: "ion", 42: "na", 43: "hab", 44: "so", 45: "agg", 46: "za", 47: "mal", 48: "is" },
  ...{ 49: "ier", 50: "bar", 51: "lam", 52: "epier", 53: "ez", 55: "sus", 57: "dn", 59: "bel" },
};

const [macula, swete] = process.argv.slice(2);
if (!swete) throw new Error("usage: import-greek.mjs <macula-greek-SBLGNT.tsv> <swete data>");

// One verse per line keeps the files small and their diffs readable.
function write(text, id, source, chapters) {
  const output = fileURLToPath(new URL(`../content/texts/${text}/`, import.meta.url));
  mkdirSync(output, { recursive: true });
  const rows = chapters.map((verses) =>
    verses ? `[\n${verses.map((verse) => JSON.stringify(verse)).join(",\n")}\n]` : "null",
  );
  const head = `"book":${JSON.stringify(id)},"source":${JSON.stringify(source)}`;
  writeFileSync(resolve(output, `${id}.json`), `{${head},"chapters":[${rows.join(",")}]}\n`);
}

for (const [id, chapters] of Object.entries(parseMacula(readFileSync(macula, "utf8")))) {
  write("sblgnt", id, "macula-sblgnt", chapters);
}
for (const file of readdirSync(swete)) {
  const id = SWETE_BOOKS[file.slice(0, 2)];
  if (id) write("swete", id, "swete", parseSwete(readFileSync(resolve(swete, file), "utf8")));
}
