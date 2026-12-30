import { readFileSync } from "node:fs";
import * as yaml from "js-yaml";
import { escapeHtml } from "./html.mjs";

const REQUIRED = ["id", "name", "edition", "url", "license", "attribution", "texts"];

export function loadSources() {
  const path = new URL("../../content/sources.yaml", import.meta.url);
  return yaml.load(readFileSync(path, "utf8"));
}

export function validateSources(sources, enabledTexts) {
  for (const source of sources) {
    for (const field of REQUIRED) {
      if (!source[field]) throw new Error(`source ${source.id}: missing ${field}`);
    }
  }
  for (const text of enabledTexts) {
    if (!sources.some((source) => source.texts.includes(text))) {
      throw new Error(`no source for text ${text}`);
    }
  }
}

// packs: the texts that are not precached, with their size in bytes.
export function renderFontes(sources, packs) {
  const entries = sources.map(
    (source) => `<section class="fons">
<h2>${escapeHtml(source.name)}</h2>
<dl>
<dt>Editio</dt><dd lang="en">${escapeHtml(source.edition)}</dd>
<dt>Licentia</dt><dd lang="en">${escapeHtml(source.license)}</dd>
<dt>Attributio</dt><dd lang="en">${escapeHtml(source.attribution)}</dd>
<dt>Locus</dt><dd><a href="${escapeHtml(source.url)}">${escapeHtml(source.url)}</a></dd>
</dl>
</section>`,
  );
  const rows = packs.map(
    ({ id, name, bytes }) =>
      `<li><span>${escapeHtml(name)} <small>${(bytes / 1e6).toFixed(1)} MB</small></span><button class="pill" type="button" data-fasciculus="${id}">Depone</button></li>`,
  );
  return `<article class="fontes"><h1>Fontes</h1>
<section class="fasciculi"><h2>Ad usum sine rete</h2>
<p>Vulgata Clementina iam sine rete legitur. Ceteri textus hic deponi possunt.</p>
<ul>${rows.join("")}</ul></section>
${entries.join("\n")}\n</article>`;
}
