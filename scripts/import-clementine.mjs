import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseLat } from "../src/build/clementine.mjs";
import { loadCanon } from "../src/shared/canon.mjs";

const source = process.argv[2];
if (!source) throw new Error("usage: import-clementine.mjs <directory with .lat files>");
const output = fileURLToPath(new URL("../content/texts/vulgata/", import.meta.url));
mkdirSync(output, { recursive: true });

for (const { id, vulsearch } of loadCanon()) {
  if (!vulsearch) throw new Error(`book ${id}: missing vulsearch file name`);
  const chapters = parseLat(readFileSync(resolve(source, `${vulsearch}.lat`)));
  const text = { book: id, source: "vulsearch", chapters };
  writeFileSync(resolve(output, `${id}.json`), `${JSON.stringify(text, null, 2)}\n`);
}
