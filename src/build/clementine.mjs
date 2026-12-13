import { existsSync, readFileSync } from "node:fs";

// Source markers: "/" ends a poetic line, "[" and "]" bound poetry, "\" ends a
// paragraph and "<X>" labels the speaker or acrostic letter of the line it starts.
function parseVerse(text) {
  const verse = { lines: [] };
  const labels = {};
  if (text.trimEnd().endsWith("\\")) verse.par = true;
  for (const part of text.replaceAll("\\", " ").split(/[/[\]]/)) {
    const [, label, rest] = part.trim().match(/^(?:<([^>]+)>)?(.*)$/);
    const line = rest.replace(/\s+/g, " ").trim();
    if (!line) continue;
    if (label) labels[verse.lines.length] = label;
    verse.lines.push(line);
  }
  if (Object.keys(labels).length) verse.labels = labels;
  return verse;
}

export function parseLat(buffer) {
  const chapters = [];
  // "latin1" is windows-1252 in the Encoding standard, which the source needs for œ.
  const rows = new TextDecoder("latin1").decode(buffer).split(/\r?\n/);
  rows.forEach((row, index) => {
    if (!row.trim()) return;
    const match = row.match(/^(\d+):(\d+)\s+(.*)$/);
    if (!match) throw new Error(`line ${index + 1}: not a verse`);
    const chapter = Number(match[1]);
    const verse = Number(match[2]);
    if (chapter === chapters.length + 1) chapters.push([]);
    if (chapter !== chapters.length || verse !== chapters.at(-1).length + 1) {
      throw new Error(`line ${index + 1}: unexpected verse ${chapter}:${verse}`);
    }
    chapters.at(-1).push(parseVerse(match[3]));
  });
  return chapters;
}

// Returns null for a book the edition lacks.
export function loadText(textId, bookId) {
  const path = new URL(`../../content/texts/${textId}/${bookId}.json`, import.meta.url);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf8")).chapters;
}
