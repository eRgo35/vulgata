const MACULA_BOOKS = {
  MAT: "mt",
  MRK: "mc",
  LUK: "lc",
  JHN: "io",
  ACT: "act",
  ROM: "rm",
  "1CO": "1cor",
  "2CO": "2cor",
  GAL: "gal",
  EPH: "eph",
  PHP: "phil",
  COL: "col",
  "1TH": "1th",
  "2TH": "2th",
  "1TI": "1tim",
  "2TI": "2tim",
  TIT: "tit",
  PHM: "phlm",
  HEB: "hbr",
  JAS: "iac",
  "1PE": "1pt",
  "2PE": "2pt",
  "1JN": "1io",
  "2JN": "2io",
  "3JN": "3io",
  JUD: "iud",
  REV: "apc",
};

// Places a word in chapters[chapter - 1][verse - 1]; numbers without text stay null.
function place(chapters, chapter, verse, word) {
  while (chapters.length < chapter) chapters.push(null);
  chapters[chapter - 1] ??= [];
  const verses = chapters[chapter - 1];
  while (verses.length < verse) verses.push(null);
  verses[verse - 1] ??= [];
  verses[verse - 1].push(word);
}

// Returns chapters of verses of [form, lemma, Strong's number, parsing, gloss] by book id.
export function parseMacula(tsv) {
  const [header, ...rows] = tsv.trimEnd().split("\n");
  const columns = new Map(header.split("\t").map((name, index) => [name, index]));
  const books = {};
  for (const row of rows) {
    const cells = row.split("\t");
    const get = (name) => cells[columns.get(name)].trim();
    const [, code, chapter, verse] = get("ref").match(/^(\S+) (\d+):(\d+)!/);
    const id = MACULA_BOOKS[code];
    if (!id) throw new Error(`unknown book ${code}`);
    books[id] ??= [];
    const gloss = get("gloss").replace(/^-$/, "");
    const form = (get("text") + get("after")).normalize("NFC");
    const word = [form, get("lemma").normalize("NFC"), `G${get("strong")}`, get("morph"), gloss];
    place(books[id], Number(chapter), Number(verse), word);
  }
  return books;
}

const LOOKALIKES = Object.fromEntries(
  [..."ABEZHIKMNOPTYXov"].map((letter, index) => [letter, [..."ΑΒΕΖΗΙΚΜΝΟΡΤΥΧον"][index]]),
);

// Removes verse and chapter numbers and scanning errors from one printed token.
export function cleanSwete(token) {
  let word = token
    .normalize("NFC")
    .replace(/[᾿ʼ']/g, "’")
    .replace(/^(?:[IVXL]{2,}|[VL])(?=\p{Ll}|[ἀ-῿])/u, "")
    .replace(/[^\p{L}\p{M}’,.;·]/gu, "")
    .replace(/^[,.;·]+/, "");
  if (!/\p{Script=Greek}/u.test(word)) return "";
  word = word.replace(/[A-Za-z]/g, (letter) => LOOKALIKES[letter] ?? "");
  // The opening words of a book or chapter are printed in capitals.
  if (/^\p{Lu}{2,}/u.test(word)) {
    word =
      word[0] +
      word
        .slice(1)
        .toLowerCase()
        .replace(/σ(?!\p{L})/gu, "ς");
  }
  return word.normalize("NFC");
}

// One token per line: "book.chapter.verse token". Verse 0 and prologues are headings.
export function parseSwete(text) {
  const chapters = [];
  for (const line of text.trimEnd().split("\n")) {
    const match = line.match(/^\d+\.(\d+)\.(\d+)[a-z]* (.*)$/);
    if (!match || match[2] === "0") continue;
    const word = cleanSwete(match[3]);
    // The Epistle of Jeremiah has verses but no chapter.
    if (word) place(chapters, Number(match[1]) || 1, Number(match[2]), word);
  }
  return chapters;
}
