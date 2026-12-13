function normalize(value) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("ł", "l")
    .replaceAll("æ", "ae")
    .replaceAll("œ", "oe")
    .replace(/\s+/g, "");
}

export function psalmVulgateToHebrew(n) {
  if (n === 9) return "9–10";
  if (n === 113) return "114–115";
  if (n === 114 || n === 115) return "116";
  if (n === 146 || n === 147) return "147";
  return String(n < 9 || n > 147 ? n : n + 1);
}

export function psalmHebrewToVulgate(n) {
  if (n <= 9 || n >= 148) return n;
  if (n === 115) return 113;
  if (n === 116) return 114;
  return n - 1;
}

// Moves a Hebrew-numbered verse to its place where the Vulgate joins or splits Psalms.
function hebrewPsalmPlace(hebrew, verse = 1) {
  if (hebrew === 10) return { chapter: 9, shift: 21 };
  if (hebrew === 115) return { chapter: 113, shift: 8 };
  if (hebrew === 116 && verse >= 10) return { chapter: 115, shift: -9 };
  if (hebrew === 147 && verse >= 12) return { chapter: 147, shift: -11 };
  return { chapter: psalmHebrewToVulgate(hebrew), shift: 0 };
}

function findBook(name, canon) {
  return canon.find((book) =>
    [book.abbr, book.abbrPl, book.name].some((form) => normalize(form) === name),
  );
}

export function parseReference(input, canon, counts) {
  const match = normalize(input).match(/^(\d?[a-z]+?)(v?)(\d+)(?:[,:](\d+)(?:[-–](\d+))?)?$/);
  if (!match) return null;
  const book = findBook(match[1], canon);
  if (!book) return null;

  const vulgateNumber = match[2] === "v";
  if (vulgateNumber && book.id !== "ps") return null;
  let chapter = Number(match[3]);
  let verse = match[4] && Number(match[4]);
  let verseEnd = match[5] && Number(match[5]);
  if (verse === 0 || verseEnd < verse) return null;
  if (book.id === "ps" && !vulgateNumber) {
    const place = hebrewPsalmPlace(chapter, verse);
    chapter = place.chapter;
    if (verse) verse += place.shift;
    if (verseEnd) verseEnd += place.shift;
  }
  if (chapter < 1 || chapter > counts[book.id]) return null;

  const reference = { book: book.id, chapter };
  if (verse) reference.verse = verse;
  if (verseEnd) reference.verseEnd = verseEnd;
  return reference;
}
