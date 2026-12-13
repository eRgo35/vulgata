export function normalizeText(value, lang) {
  const plain = value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (lang === "grc") return plain.replaceAll("ς", "σ");
  if (lang === "pl") return plain.replaceAll("ł", "l");
  if (lang !== "la") return plain;
  return plain
    .replaceAll("æ", "ae")
    .replaceAll("œ", "oe")
    .replaceAll("j", "i")
    .replaceAll("v", "u");
}

function splitWords(value, lang) {
  return [...value.matchAll(/\p{L}+/gu)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    key: normalizeText(match[0], lang),
  }));
}

const keys = (value, lang) => splitWords(value, lang).map((word) => word.key);

// A text's verses as " word word " strings, built on first use.
const indexes = new WeakMap();

function indexOf(text) {
  let index = indexes.get(text);
  if (!index) {
    index = [];
    for (const [book, chapters] of Object.entries(text.books)) {
      chapters.forEach((verses, chapter) => {
        verses.forEach((verse, number) => {
          if (!verse) return;
          const line = ` ${keys(verse, text.lang).join(" ")} `;
          index.push({ book, chapter: chapter + 1, verse: number + 1, line });
        });
      });
    }
    indexes.set(text, index);
  }
  return index;
}

// text: { lang, books: { <id>: chapters of verse strings } }; mode: "verba" or "locutio".
export function findVerses(text, query, mode) {
  const words = keys(query, text.lang);
  if (!words.length) return [];
  const needles = mode === "locutio" ? [` ${words.join(" ")} `] : words.map((word) => ` ${word} `);
  return indexOf(text)
    .filter(({ line }) => needles.every((needle) => line.includes(needle)))
    .map(({ book, chapter, verse }) => ({ book, chapter, verse }));
}

// strata: { <book>: chapters of { g: [form, lemma, Strong's number, …] } }.
export function findLemma(strata, query) {
  const isNumber = /^g\d+$/i.test(query);
  const wanted = isNumber ? query.toUpperCase() : normalizeText(query, "grc");
  const hits = [];
  for (const [book, chapters] of Object.entries(strata)) {
    chapters.forEach((verses, chapter) => {
      verses.forEach((entry, verse) => {
        const forms = (entry?.g ?? [])
          .filter(([, lemma = "", strong]) =>
            isNumber ? strong === wanted : normalizeText(lemma, "grc") === wanted,
          )
          .map(([form]) => form);
        if (forms.length) {
          hits.push({ book, chapter: chapter + 1, verse: verse + 1, forms: forms.join(" ") });
        }
      });
    });
  }
  return hits;
}

export function highlight(verse, query, mode, lang) {
  const wanted = keys(query, lang);
  const found = splitWords(verse, lang);
  const spans = [];
  found.forEach((word, index) => {
    if (mode !== "locutio") {
      if (wanted.includes(word.key)) spans.push([word.start, word.end]);
    } else if (wanted.length && wanted.every((key, offset) => found[index + offset]?.key === key)) {
      spans.push([word.start, found[index + wanted.length - 1].end]);
    }
  });
  const parts = [];
  let position = 0;
  for (const [start, end] of spans) {
    if (start < position) continue;
    if (start > position) parts.push({ text: verse.slice(position, start), hit: false });
    parts.push({ text: verse.slice(start, end), hit: true });
    position = end;
  }
  if (position < verse.length) parts.push({ text: verse.slice(position), hit: false });
  return parts;
}
