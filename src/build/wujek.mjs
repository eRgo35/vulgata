// Parses the Wikisource transcription of the Wujek Bible (Warsaw, 1923).

const DROPPED = new Set([
  "c",
  "f",
  "pk",
  "---",
  "tab",
  "tns",
  "bw streszczenie",
  "bw podtytuł",
  "bw problem",
  "bw problem2",
  "przypiswiki",
  "spispozycja",
  "rozstrzelony",
  "roz",
  "roz*",
  "f...",
  "...f",
]);
// Private-use characters stand for markers until the text is tokenised.
const JOIN = "\uE001";

function expandTemplate(body) {
  const [name, ...rest] = body.split("|");
  const key = name.trim().toLowerCase();
  const values = rest.filter((value) => !/^\s*[\p{L}\d-]+=/u.test(value));
  // The marker's chapter is sometimes wrong and its verse may carry a stray "." or "]".
  if (key === "wersetbw" || key === "werset") {
    return `\uE002${Number.parseInt(values[1] ?? "1", 10)}\uE003`;
  }
  if (key === "pp") return values[0] + values[1] + JOIN;
  if (key === "korekta" || key === "kor") return values[1];
  if (key === "f*" || key === "bwd") return values[0];
  if (DROPPED.has(key)) return "";
  throw new Error(`unknown template ${name}`);
}

function plainText(pages) {
  let text = pages
    .map((page) => page.replace(/<(noinclude|includeonly)>.*?<\/\1>/gs, ""))
    .join("\n")
    .replace(/^(\d+)\. (?=\p{Lu})/gmu, "{{WersetBW||$1}}") // a number typed without its marker
    .replace(/<ref[^>]*>.*?<\/ref>/gs, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");
  while (/\{\{[^{}]*\}\}/.test(text)) {
    text = text.replace(/\{\{([^{}]*)\}\}/g, (_, body) => expandTemplate(body));
  }
  return text
    .replace(/<section begin="?([^"/>]+)"? *\/>/g, (_, name) => `\uE004${name}\uE005`)
    .replace(/<[^>]*>/g, " ")
    .replaceAll("'''", "")
    .replaceAll("''", "")
    .replace(/&nbsp;|&#32;/g, " ")
    .replaceAll("&shy;", "")
    .replace(new RegExp(`${JOIN}\\s*`, "g"), "");
}

const TOKENS = /\uE004([^\uE005]*)\uE005|\uE002([^\uE003]*)\uE003|([^\uE002\uE004]+)/g;

// Returns one entry per book, in printed order. A verse the edition lacks is null.
export function parseWikitext(pages) {
  const books = [];
  let title = null;
  let newBook = true;
  let inPsalms = false;
  let verses = [];
  let verse = 0;
  let shift = 0;
  let unmarked = false;

  for (const [, section, marker, raw] of plainText(pages).matchAll(TOKENS)) {
    if (section !== undefined) {
      const numbered = section.match(/^(?:(Rozdział|Psalm) )?(\d+)$/);
      // Canticum also has an outer section, which marks no boundary.
      if (section === title || section === "Pieśń nad Pieśniami") continue;
      if (!numbered) {
        title = section;
        newBook = true;
      }
      const chapter = numbered ? Number(numbered[2]) : 1;
      if (newBook || (chapter === 1 && books.at(-1).length > 1)) {
        if (!books.length || books.at(-1)[0].length) books.push([]);
        newBook = false;
      }
      inPsalms = Boolean(numbered) && numbered[1] !== "Rozdział";
      const book = books.at(-1);
      while (book.length < chapter) book.push([]);
      if (verses !== book[chapter - 1]) {
        verses = book[chapter - 1];
        verse = 0;
        shift = 0;
        unmarked = false;
      }
    } else if (marker !== undefined) {
      const printed = Number(marker);
      // Text before a marked verse 1 is a heading.
      if (unmarked && printed === 1) verses.pop();
      unmarked = false;
      // The edition prints Hebrew verse numbers where the Vulgate joins or splits Psalms.
      if (inPsalms && printed === 1 && verse > 1) shift = verse;
      if (inPsalms && !verse && printed > 1) shift = 1 - printed;
      verse = printed + shift;
      if (verses[verse - 1]) throw new Error(`duplicate verse ${books.length}:${marker}`);
      while (verses.length < verse) verses.push(null);
      verses[verse - 1] = { lines: [""] };
    } else if (raw.trim()) {
      if (!verse) {
        // An opening verse printed without its marker.
        verse = 1;
        unmarked = true;
        verses.push({ lines: [""] });
      }
      const { lines } = verses[verse - 1];
      lines[0] = `${lines[0]} ${raw}`
        .replace(/\s+/g, " ")
        .replace(/ (?=[,.;:!?])/g, "")
        .trim();
    }
  }
  return books;
}
