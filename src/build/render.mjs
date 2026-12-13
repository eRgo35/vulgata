import { readFileSync } from "node:fs";
import { psalmVulgateToHebrew } from "../shared/reference.mjs";
import { escapeHtml } from "./html.mjs";

const baseTemplate = readFileSync(new URL("../../templates/base.html", import.meta.url), "utf8");

const SECTIONS = {
  pentateuchus: "Pentateuchus",
  historici: "Libri historici",
  sapientiales: "Libri sapientiales",
  prophetae: "Prophetæ",
  evangelia: "Evangelia",
  acta: "Actus Apostolorum",
  epistolae: "Epistolæ",
  apocalypsis: "Apocalypsis",
};

const NUMERALS = [
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

export function toRoman(number) {
  let rest = number;
  let roman = "";
  for (const [value, numeral] of NUMERALS) {
    while (rest >= value) {
      roman += numeral;
      rest -= value;
    }
  }
  return roman;
}

function chapterTitle(book, number) {
  return book.id === "ps" ? `Psalmus ${number}` : `Caput ${toRoman(number)}`;
}

function chapterReference(book, number) {
  return book.id === "ps" ? `Psalmus ${number}` : `${book.name} ${toRoman(number)}`;
}

export function chapterNeighbors(canon, counts, bookId, number) {
  const index = canon.findIndex((book) => book.id === bookId);
  const place = (book, chapter) => ({
    href: `/${book.id}/${chapter}/`,
    label: book.id === bookId ? chapterTitle(book, chapter) : chapterReference(book, chapter),
  });
  const before = canon[index - 1];
  const after = canon[index + 1];
  let prev = null;
  let next = null;
  if (number > 1) prev = place(canon[index], number - 1);
  else if (before) prev = place(before, counts[before.id]);
  if (number < counts[bookId]) next = place(canon[index], number + 1);
  else if (after) next = place(after, 1);
  return { prev, next };
}

function withInitial(line, initials) {
  const match = line.match(/^(\p{L})(\p{L}*)(.*)$/u);
  if (!match) return escapeHtml(line);
  const [, letter, ending, rest] = match;
  const initial = initials.has(letter)
    ? `<span class="initial initial--ornamental"><img src="/initials/${letter}.svg" alt=""></span>`
    : `<span class="initial">${letter}</span>`;
  return `<span aria-hidden="true">${initial}${ending}</span><span class="visually-hidden">${letter}${ending}</span>${escapeHtml(rest)}`;
}

function renderVerse(verse, number, initials) {
  const lines = verse.lines.map((line, index) => {
    const label = verse.labels?.[index];
    const text = number === 1 && index === 0 ? withInitial(line, initials) : escapeHtml(line);
    return label ? `<span class="rubrica">${escapeHtml(label)}</span> ${text}` : text;
  });
  const text =
    lines.length === 1
      ? lines[0]
      : lines.map((line) => `<span class="line">${line}</span>`).join(" ");
  return `<span class="verse" id="${number}"><a class="vn" href="#${number}">${number}</a><span class="vt">${text}</span></span>`;
}

function renderParagraphs(verses, initials) {
  const paragraphs = [[]];
  verses.forEach((verse, index) => {
    paragraphs.at(-1).push(renderVerse(verse, index + 1, initials));
    if (verse.par && index < verses.length - 1) paragraphs.push([]);
  });
  return paragraphs.map((paragraph) => `<p>${paragraph.join("\n")}</p>`).join("\n");
}

function renderTurn(link, rel, text) {
  return link ? `<a class="pill" rel="${rel}" href="${link.href}">${text}</a>` : "<span></span>";
}

export function renderChapter({ book, number, verses, initials, prev, next }) {
  const hebrew = book.id === "ps" ? ` (${psalmVulgateToHebrew(number)})` : "";
  const testament = book.testament === "vetus" ? "Vetus Testamentum" : "Novum Testamentum";
  return `<article class="lectio" lang="la" data-book="${book.id}" data-chapter="${number}" data-locus="${book.abbr} ${number}">
<p class="crumb">${testament} · ${SECTIONS[book.section]}</p>
<h1>${escapeHtml(book.name)}</h1><p class="caput">${chapterTitle(book, number)}${hebrew}</p>
<div class="textus">
${renderParagraphs(verses, initials)}
</div>
<nav class="turn" aria-label="Capita vicina">${renderTurn(prev, "prev", `‹ ${prev?.label}`)}${renderTurn(next, "next", `${next?.label} ›`)}</nav>
</article>`;
}

function renderBook(book, count, current) {
  const isCurrent = book.id === current.book;
  const chapters = Array.from({ length: isCurrent ? count : 1 }, (_, index) => {
    const here = isCurrent && index + 1 === current.chapter ? ' aria-current="page"' : "";
    return `<a href="/${book.id}/${index + 1}/"${here}>${index + 1}</a>`;
  });
  return `<details name="libri" data-book="${book.id}" data-chapters="${count}"${isCurrent ? " open" : ""}><summary><b>${book.abbr}</b><span>${escapeHtml(book.name)}</span><small>${count}</small></summary><div class="chapters">${chapters.join("")}</div></details>`;
}

export function renderLibri(canon, counts, current) {
  const shown = canon.find((book) => book.id === current.book)?.testament ?? "vetus";
  const testaments = [
    ["vetus", "Vetus"],
    ["novum", "Novum"],
  ];
  const buttons = testaments.map(
    ([id, label]) =>
      `<button type="button" data-testament="${id}" aria-pressed="${id === shown}">${label}</button>`,
  );
  const lists = testaments.map(([id]) => {
    let section;
    const rows = canon
      .filter((book) => book.testament === id)
      .map((book) => {
        const heading = book.section === section ? "" : `<h2>${SECTIONS[book.section]}</h2>`;
        section = book.section;
        return heading + renderBook(book, counts[book.id], current);
      });
    return `<div class="libri-list" data-testament="${id}"${id === shown ? "" : " hidden"}>${rows.join("\n")}</div>`;
  });
  return `<div class="testaments" role="group" aria-label="Testamentum">${buttons.join("")}</div>
<div class="libri-scroll"><details class="signacula"><summary><span>Signacula</span><small data-signacula-numerus>0</small></summary><ol data-signacula></ol>
<p class="signacula-tabella"><button class="pill" type="button" data-exporta>Exporta</button><label class="pill">Importa<input class="visually-hidden" type="file" accept="application/json,.json" data-importa></label></p><p role="status" data-tabella-nuntius></p></details>
${lists.join("\n")}</div>
<nav class="nuper" aria-label="Nuper lecta" data-nuper hidden></nav>`;
}

const SIGNA = [
  ["burgundy", "Rubrum"],
  ["gold", "Aureum"],
  ["olive", "Olivaceum"],
  ["slate", "Cæruleum"],
  ["plum", "Purpureum"],
];

const LOCUS = `<aside class="locus" aria-label="Versus electus"><p class="locus-invitatio">Elige versum, ut eum signes vel compares.</p>
<div class="locus-corpus" hidden>
<div class="locus-caput"><strong role="status" data-nomen></strong><button type="button" data-actio="claude" aria-label="Claude">✕</button></div>
<div class="locus-pagina" data-pagina="signa" hidden><div class="signa" role="group" aria-label="Color signaculi">${SIGNA.map(([color, label]) => `<button type="button" data-color="${color}" aria-pressed="false" aria-label="${label}"></button>`).join("")}<button type="button" data-color="" aria-pressed="true" aria-label="Sine signaculo">∅</button></div><label>Nota<textarea rows="3"></textarea></label></div>
<div class="locus-pagina" data-pagina="verbum" hidden></div>
<div class="verbum-gressus" hidden><button type="button" data-actio="prius">‹ Verbum</button><button type="button" data-actio="sequens">Verbum ›</button></div>
<div class="locus-pagina" data-pagina="compara" hidden></div>
<p class="locus-nuntius" role="status" data-nuntius></p>
<div class="locus-actiones"><button type="button" data-actio="signa" aria-expanded="false">Signa</button><button type="button" data-actio="exscribe">Exscribe</button><button type="button" data-actio="communica">Communica</button><button type="button" data-actio="compara" aria-expanded="false">Compara</button></div>
</div></aside>`;

function renderThumbbar({ label, prev, next }) {
  const greek =
    prev || next
      ? `<button class="thumb-graece" type="button" data-gradus="0" aria-label="Textus Graecus"><span lang="grc">Ελ</span><i></i></button>`
      : "";
  const arrow = (path) =>
    `<svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"></path></svg>`;
  const previous = prev
    ? `<a class="thumb-prev" href="${prev.href}" aria-label="Caput praecedens">${arrow("M15 5l-7 7 7 7")}</a>`
    : "";
  const following = next
    ? `<a class="thumb-next" href="${next.href}" aria-label="Caput sequens">${arrow("M9 5l7 7-7 7")}</a>`
    : "";
  return `<nav class="thumbbar" aria-label="Navigatio">${greek}<button class="thumb-libri" type="button" popovertarget="libri"><span>${escapeHtml(label)}</span><small class="thumb-label" aria-hidden="true">Vulgata ▴</small></button>${previous}${following}</nav>`;
}

export function renderPage({
  title,
  running,
  label,
  libri,
  body,
  locus = "",
  prev = null,
  next = null,
}) {
  const values = {
    title: escapeHtml(title),
    running: escapeHtml(running),
    libri,
    body,
    locus,
    thumbbar: renderThumbbar({ label, prev, next }),
  };
  return baseTemplate.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
}

export function renderChapterPage({ canon, counts, book, number, verses, initials }) {
  const { prev, next } = chapterNeighbors(canon, counts, book.id, number);
  return renderPage({
    title: `${chapterReference(book, number)} · Vulgata`,
    running: `${book.name} · ${toRoman(number)}`,
    label: `${book.name} ${number}`,
    libri: renderLibri(canon, counts, { book: book.id, chapter: number }),
    body: renderChapter({ book, number, verses, initials, prev, next }),
    locus: LOCUS,
    prev,
    next,
  });
}

function renderChoices(name, type, choices, checked) {
  return choices
    .map(
      ([value, label]) =>
        `<label><input type="${type}" name="${name}" value="${value}"${checked.includes(value) ? " checked" : ""}> ${escapeHtml(label)}</label>`,
    )
    .join("");
}

export function renderQuaere(texts) {
  const modes = renderChoices(
    "modus",
    "radio",
    [
      ["verba", "Verba exacta"],
      ["formae", "Omnes formae (Graece)"],
      ["locutio", "Locutio"],
    ],
    ["verba"],
  );
  const testaments = renderChoices(
    "testamentum",
    "radio",
    [
      ["omnia", "Omnia"],
      ["vetus", "Vetus"],
      ["novum", "Novum"],
    ],
    ["omnia"],
  );
  const versions = renderChoices(
    "textus",
    "checkbox",
    texts.map((text) => [text.id, text.name]),
    ["vulgata"],
  );
  const sections = Object.entries(SECTIONS)
    .map(([id, label]) => `<option value="${id}">${label}</option>`)
    .join("");
  return `<section class="quaere"><h1>Quaere</h1>
<form class="quaere-forma" role="search">
<div class="quaere-linea"><input type="search" name="q" aria-label="Quaere" placeholder="Verba vel locus: Lc 1,28" autocomplete="off" enterkeyhint="search"><button class="pill" type="submit">Quaere</button></div>
<fieldset><legend>Modus</legend>${modes}</fieldset>
<fieldset><legend>Testamentum</legend>${testaments}</fieldset>
<fieldset><legend>Versiones</legend>${versions}</fieldset>
<fieldset><legend>Pars</legend><select name="pars" aria-label="Pars"><option value="omnes">Omnes partes</option>${sections}</select></fieldset>
</form>
<a class="pill" data-locus hidden></a>
<p role="status" data-quaere-status></p>
<div class="distributio" data-distributio aria-hidden="true" hidden></div>
<ol class="eventus-index" data-eventus></ol>
<button class="pill" type="button" data-plura hidden>Plura</button>
</section>`;
}

export function renderRedirect(href) {
  return `<!doctype html>
<html lang="la">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <script>
      let ultimum;
      try {
        ultimum = localStorage.getItem("vulgata.ultimum");
      } catch {}
      location.replace(/^\\/[0-9a-z]+\\/\\d+\\/$/.test(ultimum) ? ultimum : "${href}");
    </script>
    <noscript><meta http-equiv="refresh" content="0; url=${href}"></noscript>
    <title>Vulgata</title>
    <link rel="manifest" href="/manifest.webmanifest">
  </head>
  <body><a href="${href}">Vulgata</a></body>
</html>
`;
}
