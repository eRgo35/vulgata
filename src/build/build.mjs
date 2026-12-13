import { createHash } from "node:crypto";
import { cpSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCanon } from "../shared/canon.mjs";
import { loadText } from "./clementine.mjs";
import { writeManifest, writeServiceWorker } from "./pwa.mjs";
import { renderChapterPage, renderLibri, renderPage, renderRedirect } from "./render.mjs";
import { loadSources, renderFontes, validateSources } from "./sources.mjs";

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

export function build({ dist = resolve(root, "dist") } = {}) {
  const sources = loadSources();
  validateSources(sources, ["vulgata"]);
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

  for (const book of canon) {
    texts.get(book.id).forEach((verses, index) => {
      const html = renderChapterPage({ canon, counts, book, number: index + 1, verses, initials });
      writePage(dist, `${book.id}/${index + 1}`, html);
    });
  }
  writePage(dist, "", renderRedirect("/gn/1/"));
  writePage(
    dist,
    "fontes",
    renderPage({
      title: "Fontes · Vulgata",
      running: "Fontes",
      label: "Libri",
      libri: renderLibri(canon, counts, {}),
      body: renderFontes(sources),
    }),
  );

  writeManifest(resolve(dist, "manifest.webmanifest"));
  const files = outputFiles(dist);
  writeServiceWorker(resolve(dist, "service-worker.js"), {
    precacheUrls: files.map(publicUrl),
    version: `vulgata-${cacheVersion(dist, files)}`,
  });
  return files.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`${build()} files → dist/`);
}
