const LETTERS = Object.fromEntries(
  "α:a β:b γ:g δ:d ε:e ζ:z η:ē θ:th ι:i κ:k λ:l μ:m ν:n ξ:x ο:o π:p ρ:r σ:s ς:s τ:t υ:y φ:ph χ:ch ψ:ps ω:ō"
    .split(" ")
    .map((pair) => pair.split(":")),
);

function transliterateWord(word) {
  const plain = word.normalize("NFD");
  const isRough = plain.includes("̔");
  // A diaeresis keeps two vowels apart.
  const letters = plain.replace(/υ(?=[̀-̈́]*̈)/g, "y").replace(/\p{M}/gu, "");
  let latin = letters
    .toLowerCase()
    .replace(/γ(?=[γκξχ])/g, "n")
    .replace(/([αεηο])υ/g, "$1u")
    .replace(/[α-ω]/g, (letter) => LETTERS[letter]);
  if (isRough) latin = latin.startsWith("r") ? latin.replace("r", "rh") : `h${latin}`;
  return /^\p{Lu}/u.test(letters) ? latin[0].toUpperCase() + latin.slice(1) : latin;
}

export function transliterate(text) {
  return text.replace(/[\p{Script=Greek}\p{M}]+/gu, transliterateWord);
}

const PARTS = {
  N: "nomen",
  A: "adiectivum",
  T: "articulus",
  V: "verbum",
  P: "pronomen personale",
  R: "pronomen relativum",
  C: "pronomen reciprocum",
  D: "pronomen demonstrativum",
  K: "pronomen correlativum",
  I: "pronomen interrogativum",
  X: "pronomen indefinitum",
  Q: "pronomen interrogativum vel correlativum",
  F: "pronomen reflexivum",
  S: "pronomen possessivum",
  ADV: "adverbium",
  CONJ: "coniunctio",
  COND: "particula condicionalis",
  PRT: "particula",
  PREP: "præpositio",
  INJ: "interiectio",
  ARAM: "vox Aramaica",
  HEB: "vox Hebraica",
};
const CASES = { N: "nominativus", G: "genitivus", D: "dativus", A: "accusativus", V: "vocativus" };
const NUMBERS = { S: "singularis", P: "pluralis" };
const GENDERS = { M: "masculinum", F: "femininum", N: "neutrum" };
const TENSES = {
  P: "præsens",
  I: "imperfectum",
  F: "futurum",
  A: "aoristus",
  R: "perfectum",
  L: "plusquamperfectum",
};
const VOICES = {
  A: "activum",
  M: "medium",
  P: "passivum",
  E: "medium vel passivum",
  D: "medium deponens",
  O: "passivum deponens",
  N: "medium vel passivum deponens",
};
const MOODS = {
  I: "indicativus",
  S: "coniunctivus",
  O: "optativus",
  M: "imperativus",
  N: "infinitivus",
  P: "participium",
};

function describeForm(code) {
  const verb = code.match(/^2?([PIFARL])([AMPEDON])([ISOMNP])$/);
  if (verb) return `${TENSES[verb[1]]} ${VOICES[verb[2]]} ${MOODS[verb[3]]}`;
  const person = code.match(/^([123])([SP])$/);
  if (person) return `${person[1]}. ${NUMBERS[person[2]]}`;
  const declined = code.match(/^([123])?([NGDAV])([SP])([MFN])?$/);
  if (!declined) return null;
  const [, number, grammaticalCase, plurality, gender] = declined;
  return [number && `${number}.`, CASES[grammaticalCase], NUMBERS[plurality], GENDERS[gender]]
    .filter(Boolean)
    .join(" ");
}

// Spells out a Robinson parsing code; what is not understood is shown as it is.
export function describeParsing(code) {
  const [part, ...forms] = code.split("-");
  if (!PARTS[part]) return code;
  if (forms[0] === "PRI" || forms[0] === "NUI") return `${PARTS[part]} indeclinabile`;
  return [PARTS[part], ...forms.map((form) => describeForm(form) ?? form)].join(" · ");
}
