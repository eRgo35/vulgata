import { readFileSync } from "node:fs";
import * as yaml from "js-yaml";

const REQUIRED = ["id", "abbr", "name", "namePl", "abbrPl", "section"];

export function validateCanon(rows) {
  const ids = new Set();
  for (const row of rows) {
    for (const field of REQUIRED) {
      if (!row[field]) throw new Error(`book ${row.id}: missing ${field}`);
    }
    if (!["vetus", "novum"].includes(row.testament)) {
      throw new Error(`book ${row.id}: invalid testament ${row.testament}`);
    }
    if (ids.has(row.id)) throw new Error(`duplicate book id ${row.id}`);
    ids.add(row.id);
  }
  return rows;
}

export function loadCanon() {
  const path = new URL("../../content/books.yaml", import.meta.url);
  return validateCanon(yaml.load(readFileSync(path, "utf8")));
}

export function bookById(canon, id) {
  return canon.find((book) => book.id === id);
}
