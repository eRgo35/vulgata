import { createHash } from "node:crypto";
import { cpSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCanon } from "../shared/canon.mjs";
import { loadText } from "./clementine.mjs";
import { writeManifest, writeServiceWorker } from "./pwa.mjs";
import {
  renderChapterPage,
  renderLibri,
  renderPage,
  renderQuaere,
  renderRedirect,
} from "./render.mjs";
import { loadSources, renderFontes, validateSources } from "./sources.mjs";
import { greekStrata, wujekStrata } from "./strata.mjs";

const TEXTS = [
  { id: "vulgata", name: "Vulgata Clementina", lang: "la" },
  { id: "wujek", name: "Wujek (wyd. 1923)", lang: "pl" },
  { id: "graece", name: "Graece (SBLGNT · LXX)", lang: "grc" },
];

const root = fileURLToPath(new URL("../../", import.meta.url));

function outputFiles(dist) {
  return globSync("**/*", { cwd: dist, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => resolve(entry.parentPath, entry.name).slice(resolve(dist).length + 1))
    .sort();
}

function publicUrl(file) {
  return `/${file.replace(/(^|\/)index\.html$/, "$1")}`;
}

export function cacheVersion(dist, files) {
  const hash = createHash("sha256");
  hash.update(readFileSync(resolve(root, "src/service-worker.mjs")));
  for (const file of files) {
    hash.update(`\0${file}\0`);
    hash.update(readFileSync(resolve(dist, file)));
  }
  return hash.digest("hex");
}

function writePage(dist, path, html) {
  const file = resolve(dist, path, "index.html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

// The Greek has no text files of its own: it follows the Latin verses through the alignment.
function verseStrings(textId, bookId) {
  if (textId !== "graece") {
    return loadText(textId, bookId)?.map((verses) =>
      verses.map((verse) => verse?.lines.join(" ") ?? null),
    );
  }
  return greekStrata(bookId)?.map((verses) =>
    verses.map((entry) => entry?.g.map(([form]) => form).join(" ") ?? null),
  );
}

// Search and the text selector read these; each chapter is an array of verse strings.
// "strata" holds the words that stand over the Latin.
function writeTexts(dist, canon, counts) {
  const strata = { graece: greekStrata, wujek: wujekStrata };
  const texts = TEXTS.map(({ id, name, lang }) => {
    mkdirSync(resolve(dist, "texts", id, "strata"), { recursive: true });
    const books = [];
    let bytes = 0;
    const write = (file, content) => {
      const json = JSON.stringify(content);
      writeFileSync(resolve(dist, "texts", id, file), json);
      bytes += Buffer.byteLength(json);
    };
    for (const book of canon) {
      const verses = verseStrings(id, book.id);
      if (!verses) continue;
      books.push(book.id);
      write(`${book.id}.json`, verses);
      if (strata[id]) write(`strata/${book.id}.json`, strata[id](book.id));
    }
    return { id, name, lang, bytes, books, strata: id in strata };
  });
  const entries = canon.map(({ id, abbr, abbrPl, name, testament, section }) => ({
    id,
    abbr,
    abbrPl,
    name,
    testament,
    section,
    chapters: counts[id],
  }));
  writeFileSync(resolve(dist, "catalog.json"), JSON.stringify({ canon: entries, texts }));
  return texts;
}

export function build({ dist = resolve(root, "dist") } = {}) {
  const sources = loadSources();
  validateSources(
    sources,
    TEXTS.map((text) => text.id),
  );
  const canon = loadCanon();
  const texts = new Map(canon.map((book) => [book.id, loadText("vulgata", book.id)]));
  const counts = Object.fromEntries(canon.map((book) => [book.id, texts.get(book.id).length]));
  const initials = new Set(
    globSync("static/initials/*.svg", { cwd: root }).map((file) => file.at(-5)),
  );

  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  cpSync(resolve(root, "static"), dist, { recursive: true });
  cpSync(resolve(root, "styles"), resolve(dist, "styles"), { recursive: true });
  cpSync(resolve(root, "src/runtime"), resolve(dist, "runtime"), { recursive: true });
  for (const module of ["greek.mjs", "reference.mjs", "search.mjs"]) {
    cpSync(resolve(root, "src/shared", module), resolve(dist, "shared", module));
  }
  const published = writeTexts(dist, canon, counts);

  for (const book of canon) {
    texts.get(book.id).forEach((verses, index) => {
      const html = renderChapterPage({ canon, counts, book, number: index + 1, verses, initials });
      writePage(dist, `${book.id}/${index + 1}`, html);
    });
  }
  writePage(dist, "", renderRedirect("/gn/1/"));
  writePage(
    dist,
    "quaere",
    renderPage({
      title: "Quaere · Vulgata",
      running: "Quaere",
      label: "Libri",
      libri: renderLibri(canon, counts, {}),
      body: renderQuaere(TEXTS),
    }),
  );
  writePage(
    dist,
    "fontes",
    renderPage({
      title: "Fontes · Vulgata",
      running: "Fontes",
      label: "Libri",
      libri: renderLibri(canon, counts, {}),
      body: renderFontes(
        sources,
        published.filter((text) => text.id !== "vulgata"),
      ),
    }),
  );

  writeManifest(resolve(dist, "manifest.webmanifest"));
  const files = outputFiles(dist);
  writeServiceWorker(resolve(dist, "service-worker.js"), {
    precacheUrls: files.filter((file) => !/^texts\/(?!vulgata\/)/.test(file)).map(publicUrl),
    version: `vulgata-${cacheVersion(dist, files)}`,
  });
  return files.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`${build()} files → dist/`);
}
