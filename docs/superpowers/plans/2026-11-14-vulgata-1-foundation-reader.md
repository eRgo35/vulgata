# Vulgata Plan 1: Foundation and Clementine Reader

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Tauri/React prototype with an Ecclesia-style static PWA that serves all 73 books of the Clementine Vulgate, one page per chapter. The result is installable, works offline, and has the thumb-first mobile navigation from the spec.

**Architecture:**

- A Node build step reads a book registry (`content/books.yaml`) and per-book JSON text files imported once from the public-domain Clementine Vulgate Project. It writes static HTML to `dist/<book>/<chapter>/index.html` from string templates.
- Browser code is a few vanilla ES modules: theme/type, navigation (Libri sheet and swipe), and service-worker update.
- Book and chapter selection uses native `<dialog>` and exclusive `<details name>` accordions, so almost no JS is needed.

**Tech Stack:**

- Node.js 24.18.0, npm 11.16.0
- Biome 2.5.15, markdownlint-cli 0.49.1, `node:test`
- js-yaml 4.3.2, sharp 0.35.5 (icons only)
- Vanilla JS, HTML, CSS

**Spec:** `docs/superpowers/specs/2026-11-14-vulgata-design.md`

**Reference project:** `eRgo35/ecclesia` (read it with `gh api repos/eRgo35/ecclesia/contents/<path> --jq .content | base64 -d`). Where this plan says "as in Ecclesia", copy that file's structure and adapt the names (`ecclesia` → `vulgata`).

## Plan series

| Plan | Scope | Depends on |
| --- | --- | --- |
| **1 (this)** | Toolchain, canon registry, Clementine import, reference/Psalm mapping, static chapter pages, styles and fonts, theme, Libri sheet and swipe, Ecclesia switcher, `Fontes`, PWA shell and offline | — |
| 2 | Wujek 1923 import from Wikisource (`deest` gaps), `Textus` selector, `?t=`, parallel two-text view, Wujek layer data (Clementina↔Wujek alignment) | 1 |
| 3 | Offline search: exact, phrase, reference jump, filters, canon distribution strip, results page `/quaere/`. Latin lemma mode is **blocked on a Latin lemma source** (NuBerea is CC BY 4.0 but gated), which must be decided before Plan 3. | 1 |
| 4 | Greek: SBLGNT + MACULA and LXX (Rahlfs/Wong) import, transliteration, `tools/align` (eflomal + PROIEL seed + `corrections.yaml`), stacked overlays, LXX verse blocks, word card, `Ελ` cycling, optional downloadable packs, Greek lemma and Strong's search | 1, 2, 3 |
| 5 | IndexedDB bookmarks, notes and history, verse-selection action bar (`Signa / Exscribe / Communica / Compara`), JSON export/import | 1 |

## Global Constraints

- Node `24.18.0` and npm `11.16.0`, pinned in `.node-version` and `package.json` `engines` / `packageManager`. ES modules only. Exact dependency versions, with a committed `package-lock.json`.
- Dependencies are limited to those already used by Ecclesia (approved in Q13): `@biomejs/biome@2.5.15`, `markdownlint-cli@0.49.1` (with Ecclesia's `overrides` block), `js-yaml@4.3.2`, `sharp@0.35.5`. Add nothing else without asking the maintainer.
- No UI framework and no backend. Tests use `node:test`.
- Interface copy is Latin. Labels used in this plan:
  - `Libri`, `Vetus`, `Novum`, `Caput`
  - `Thema: Systema|Clarum|Obscurum`, `Modus: Classicus|Clarus`
  - `Fontes`, `Nova versio parata est` / `Recarica paginam`
  - `Caput praecedens` / `Caput sequens`
- `lang="la"` on the document.
- Default type mode is **Clarus**. localStorage keys: `vulgata.thema`, `vulgata.modus`. Cache-name prefix: `vulgata-`.
- URLs:
  - chapter: `/<book-id>/<chapter>/`
  - verse anchor: `#<verse>` (element `id="<verse>"`)
  - other pages: `/`, `/fontes/`
- Touch targets are at least 44px everywhere and at least 56px in the mobile thumb bar. Mobile breakpoint: below `48rem`. Desktop: `72rem` and wider.
- Psalms: the heading shows the Vulgate number first and the Hebrew number in parentheses, e.g. `Psalmus 50 (51)`.
- Conventional Commits. Every task ends with `npm run check` passing.

## Review Focus

1. **Poetry markers.** VulSearch text uses `/` for line breaks and `[`, `]` for poetry blocks. A reader must never see a literal `/` or bracket. Pinned in Task 3 and Task 5.
2. **First and last chapters.** Gn 1 has no previous link and Apc 22 has no next link. A book boundary (Mc 16 → Lc 1) links across books. No `href` may point to a non-existent page. Pinned in Task 5.
3. **Psalm split edges.** Hebrew Ps 10 → Vulgate 9. Hebrew 116 → Vulgate 114–115. Hebrew 147 → Vulgate 146–147. Pinned in Task 4.
4. **Latin-1 source encoding.** æ/œ must not become mojibake (`Ã¦`). Pinned in Task 3.
5. **Storage denied (private mode).** Theme and type controls still work in-page and nothing throws. Pinned in Task 6.

---

### Task 1: Replace the prototype with the Ecclesia toolchain

**Files:**

- Delete:
  - `src/` (all), `src-tauri/`, `public/`
  - `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `pnpm-lock.yaml`
  - `.vscode/extensions.json`
- Create:
  - `package.json`, `package-lock.json`, `.node-version`
  - `biome.json`, `.markdownlint.json`, `.editorconfig`
  - `AGENTS.md`, `README.md` (rewrite)
  - `tests/smoke.test.mjs`
- Modify: `.gitignore` (add `node_modules/`, `dist/`, `.superpowers/`, `tools/align/.venv/`)

**Interfaces:**

- Produces npm scripts: `format:check`, `lint`, `docs:check`, `test` (`node --test`), `build` (`node src/build/build.mjs`), `start` (`node scripts/serve.mjs`), `build:icons`, `import:clementine`, `audit`, `check`. `check` runs, in order: format:check, lint, docs:check, test, build, audit.

- [ ] **Step 1: Delete the prototype files listed above**

Keep `docs/` and `.gitignore`. `src/assets/vul.tsv` is deleted too. It is superseded by the Clementine import in Task 3, because it lacks Tb, Jdt, Sap, Sir and Bar.

- [ ] **Step 2: Write the config files**

- `package.json`: `"name": "vulgata"`, `"private": true`, `"type": "module"`, plus the engines, packageManager, dependencies, devDependencies and overrides exactly as in Ecclesia.
- Scripts: as listed above. Path lists for format and lint cover `package.json biome.json .markdownlint.json scripts src styles templates tests`, with lint excluding `templates`, as in Ecclesia.
- `biome.json`, `.markdownlint.json`, `.editorconfig`: copied from Ecclesia.
- `AGENTS.md`: adapt Ecclesia's AGENTS.md.
  - Contract: `docs/superpowers/specs/2026-11-14-vulgata-design.md`.
  - Content: `content/books.yaml`, `content/texts/<text>/<book>.json`, `content/sources.yaml`.
  - Browser modules: theme, navigation, service-worker registration, storage wrapper.
  - Keep the same Local commands and Change conventions sections.

- [ ] **Step 3: Write the smoke test**

```js
// tests/smoke.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("package pins the Ecclesia toolchain", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
  assert.equal(pkg.engines.node, "24.18.0");
  assert.equal(pkg.packageManager, "npm@11.16.0");
  assert.equal(pkg.type, "module");
});
```

- [ ] **Step 4: Install and run the gates that exist so far**

Run: `npm install && npm run format:check && npm run lint && npm run docs:check && npm test`
Expected: all pass. `build` does not exist yet, so do not run `check` in this task.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "chore: replace Tauri prototype with static PWA toolchain"
```

---

### Task 2: Canon registry

**Files:**

- Create: `content/books.yaml`, `src/shared/canon.mjs`
- Test: `tests/shared/canon.test.mjs`

**Interfaces:**

- Produces `loadCanon(): Book[]`, in canonical order, where:

  ```ts
  Book = {
    id: string; abbr: string; name: string; namePl: string; abbrPl: string;
    testament: "vetus" | "novum"; section: string; vulsearch: string;
  }
  ```

- Produces `bookById(canon: Book[], id: string): Book | undefined` and `validateCanon(rows: object[]): Book[]`, which `loadCanon` calls on the parsed YAML.

The `books.yaml` row shape is `- { id, abbr, name, namePl, abbrPl, testament, section, vulsearch }`.

**Fields:**

- `id`: lowercase URL id.
- `abbr`: display abbreviation (`Lc`, `1 Cor`).
- `name`: Latin name (`Lucas`, `ad Corinthios I`).
- `namePl` / `abbrPl`: used by reference parsing.
- `section`: `pentateuchus`, `historici`, `sapientiales`, `prophetae`, `evangelia`, `acta`, `epistolae`, `apocalypsis`.
- `vulsearch`: the filename stem of the book in the VulSearch archive (`Gn` for `Gn.lat`). Fill it from the archive listing in Task 3, Step 1.

**Ids in canonical order:**

- Vetus (46): `gn ex lv nm dt ios idc rt 1rg 2rg 3rg 4rg 1par 2par esr neh tb idt est iob ps prv eccl ct sap sir is ier lam bar ez dn os ioel am abd ion mi na hab so agg za mal 1mcc 2mcc`
- Novum (27): `mt mc lc io act rm 1cor 2cor gal eph phil col 1th 2th 1tim 2tim tit phlm hbr iac 1pt 2pt 1io 2io 3io iud apc`

**Polish abbreviations, in the same order:**

- Vetus: `Rdz Wj Kpł Lb Pwt Joz Sdz Rt 1Sm 2Sm 1Krl 2Krl 1Krn 2Krn Ezd Ne Tb Jdt Est Hi Ps Prz Koh Pnp Mdr Syr Iz Jr Lm Ba Ez Dn Oz Jl Am Ab Jon Mi Na Ha So Ag Za Ml 1Mch 2Mch`
- Novum: `Mt Mk Łk J Dz Rz 1Kor 2Kor Ga Ef Flp Kol 1Tes 2Tes 1Tm 2Tm Tt Flm Hbr Jk 1P 2P 1J 2J 3J Jud Ap`

- [ ] **Step 1: Write the failing test**

```js
test("canon has 73 books in Vulgate order", () => {
  const canon = loadCanon();
  assert.equal(canon.length, 73);
  assert.equal(canon.filter((b) => b.testament === "vetus").length, 46);
  assert.deepEqual(canon.slice(0, 3).map((b) => b.id), ["gn", "ex", "lv"]);
  assert.equal(canon.at(-1).id, "apc");
  for (const id of ["tb", "idt", "sap", "sir", "bar", "1mcc", "2mcc"]) assert.ok(bookById(canon, id));
  assert.equal(new Set(canon.map((b) => b.id)).size, 73);
  assert.equal(bookById(canon, "lc").abbrPl, "Łk");
  assert.equal(bookById(canon, "1rg").abbrPl, "1Sm");
});
test("validateCanon rejects a duplicate id", () => {
  const gn = bookById(loadCanon(), "gn");
  assert.throws(() => validateCanon([gn, { ...gn }]), /duplicate book id gn/);
});
```

- [ ] **Step 2: Run** `node --test tests/shared/canon.test.mjs`. Expected: FAIL (module not found).

- [ ] **Step 3: Write `content/books.yaml` and implement `loadCanon` / `bookById` in `src/shared/canon.mjs`**

Parse the file with js-yaml. Validate that ids are unique, that each `testament` is one of the two values, and that every field except `vulsearch` is non-empty. `vulsearch` may be empty until Task 3, whose import script fails on an empty value.

- [ ] **Step 4: Run the test.** Expected: PASS.

- [ ] **Step 5: Commit** with message `feat: add Vulgate canon registry`.

---

### Task 3: Clementine import

**Files:**

- Create: `scripts/import-clementine.mjs`, `src/build/clementine.mjs`, `content/texts/vulgata/<id>.json` (73 files, generated and committed)
- Test: `tests/build/clementine.test.mjs`

**Interfaces:**

- Consumes: `loadCanon()` from Task 2.
- Produces:
  - `parseLat(buffer: Buffer): Chapter[]`, where `Chapter = Verse[]` (index 0 = verse 1) and `Verse = { lines: string[] }`. `lines` holds the poetic lines of the verse, split on `/`, with `[`/`]` removed and whitespace trimmed. Prose verses have one line.
  - `loadText(textId: "vulgata", bookId: string): Chapter[]`, which reads `content/texts/vulgata/<id>.json`.
- On-disk JSON: `{"book":"lc","source":"vulsearch","chapters":[[{"lines":["…"]}, …], …]}`

- [ ] **Step 1: Fetch the source and map the file names**

Download `Quasimodo.zip` from <https://sourceforge.net/projects/vulsearch/files/clemtext/source/> into the scratch directory. Before using it, check for a newer export (the text was corrected until 2020). If one exists, use it and record which in `content/sources.yaml` (Task 7).

List the `.lat` files and fill `vulsearch` in `content/books.yaml` for all 73 books. Do not commit the archive.

- [ ] **Step 2: Write the failing tests**

```js
test("parseLat decodes Latin-1 and splits poetry", () => {
  const buf = Buffer.from("1:1 Beatus vir / qui non abiit\n1:2 Sed in lege Domini\n2:1 Cæli enarrant [gloriam Dei]\n", "latin1");
  const ch = parseLat(buf);
  assert.deepEqual(ch[0][0].lines, ["Beatus vir", "qui non abiit"]);
  assert.equal(ch[1][0].lines[0], "Cæli enarrant gloriam Dei");
});
test("imported Clementine has Vulgate chapter counts", () => {
  const counts = { gn: 50, ps: 150, est: 16, dn: 14, ioel: 3, mal: 4, bar: 6, tb: 14, idt: 16, sap: 19, sir: 51, "1mcc": 16, "2mcc": 15, lc: 24, apc: 22 };
  for (const [id, n] of Object.entries(counts)) assert.equal(loadText("vulgata", id).length, n, id);
});
test("Lc 1,28 and Ps 9 match the source", () => {
  assert.match(loadText("vulgata", "lc")[0][27].lines.join(" "), /^Et ingressus angelus ad eam dixit : Ave gratia plena/);
  assert.equal(loadText("vulgata", "ps")[8].length, 39);
});
test("no verse line contains a raw marker or mojibake", () => {
  for (const b of loadCanon()) for (const ch of loadText("vulgata", b.id)) for (const v of ch)
    for (const l of v.lines) assert.doesNotMatch(l, /[\/\[\]]|Ã/, `${b.id}`);
});
```

- [ ] **Step 3: Run the tests.** Expected: FAIL.

- [ ] **Step 4: Implement `parseLat` and `loadText`**

- `parseLat`: decode the buffer with `new TextDecoder("latin1")`. Match each line against `^(\d+):(\d+)\s+(.*)$`. If a line does not match, throw an error that names the line number. Also throw on a verse gap within a chapter.
- `loadText`: read and parse `content/texts/vulgata/<id>.json`.

- [ ] **Step 5: Implement `scripts/import-clementine.mjs <dir-with-lat-files>`**

For each book in canon order, read `<vulsearch>.lat`, parse it, and write `content/texts/vulgata/<id>.json` (2-space JSON). Add the npm script `"import:clementine": "node scripts/import-clementine.mjs"`. Run it.

- [ ] **Step 6: Run the tests.** Expected: PASS.

- [ ] **Step 7: Commit** `content/books.yaml`, the scripts, `src/build/clementine.mjs`, the tests and `content/texts/vulgata/`, with message `feat: import Clementine Vulgate (73 books)`.

---

### Task 4: Reference parsing and Psalm numbering

**Files:**

- Create: `src/shared/reference.mjs`
- Test: `tests/shared/reference.test.mjs`

**Interfaces:**

- Produces:
  - `parseReference(input: string, canon: Book[], counts: Record<string, number>): { book: string, chapter: number, verse?: number, verseEnd?: number } | null`. `counts` maps a book id to its chapter count (built from `loadText` by the caller).
  - `psalmVulgateToHebrew(n: number): string`, e.g. `"51"` or `"9–10"`
  - `psalmHebrewToVulgate(n: number): number` (returns the first Vulgate psalm containing it)
- Plan 3 (search) and the chapter heading (Task 5) both use these.

**Accepted reference formats:**

- Latin or Polish abbreviation, or the Latin name, case- and diacritic-insensitive, with an optional space after a leading digit (`1 Cor`, `1Kor`).
- Separator `,` or `:` between chapter and verse. Range with `-` or `–`.
- A bare `Ps N` is read as **Hebrew** numbering and converted to Vulgate, because the spec pins "Ps 51 → Ps 50". `Ps VN` means Vulgate numbering exactly as written. **Open question for the maintainer:** should a bare Latin `Ps N` instead stay Vulgate, with only Polish `Ps` converted? Confirm before Plan 3.

**Psalm mapping, Vulgate → Hebrew (pinned):**

| Vulgate | Hebrew |
| --- | --- |
| 1–8 | same |
| 9 | 9–10 |
| 10–112 | n+1 |
| 113 | 114–115 |
| 114, 115 | 116 |
| 116–145 | n+1 |
| 146, 147 | 147 |
| 148–150 | same |

- [ ] **Step 1: Write the failing tests**

```js
const c = loadCanon();
const n = Object.fromEntries(c.map((b) => [b.id, loadText("vulgata", b.id).length]));
test("parses Latin and Polish forms", () => {
  assert.deepEqual(parseReference("Lc 1,28", c, n), { book: "lc", chapter: 1, verse: 28 });
  assert.deepEqual(parseReference("Łk 1:28", c, n), { book: "lc", chapter: 1, verse: 28 });
  assert.deepEqual(parseReference("io 3,16–18", c, n), { book: "io", chapter: 3, verse: 16, verseEnd: 18 });
  assert.deepEqual(parseReference("1 cor 13", c, n), { book: "1cor", chapter: 13 });
  assert.deepEqual(parseReference("1Sm 3", c, n), { book: "1rg", chapter: 3 });
  assert.equal(parseReference("gratia plena", c, n), null);
  assert.equal(parseReference("Lc 99", c, n), null); // chapter out of range
});
test("bare Psalm numbers are Hebrew, V-prefixed are Vulgate", () => {
  assert.deepEqual(parseReference("Ps 51", c, n), { book: "ps", chapter: 50 });
  assert.deepEqual(parseReference("Ps V51", c, n), { book: "ps", chapter: 51 });
  assert.deepEqual(parseReference("Ps 10", c, n), { book: "ps", chapter: 9 });
});
test("psalm mapping edges", () => {
  assert.equal(psalmVulgateToHebrew(9), "9–10");
  assert.equal(psalmVulgateToHebrew(50), "51");
  assert.equal(psalmVulgateToHebrew(113), "114–115");
  assert.equal(psalmVulgateToHebrew(115), "116");
  assert.equal(psalmVulgateToHebrew(146), "147");
  assert.equal(psalmHebrewToVulgate(10), 9);
  assert.equal(psalmHebrewToVulgate(116), 114);
  assert.equal(psalmHebrewToVulgate(147), 146);
  assert.equal(psalmHebrewToVulgate(23), 22);
});
```

- [ ] **Step 2: Run the tests.** Expected: FAIL.

- [ ] **Step 3: Implement**

Build a lookup map from the normalized `abbr`, `abbrPl` and `name` of each book. Normalize with NFD, strip combining marks, lowercase, map `ł→l`, and remove spaces. Reject any chapter greater than `counts[book]`. The Psalm functions are the table above.

- [ ] **Step 4: Run the tests.** Expected: PASS.

- [ ] **Step 5: Commit** with message `feat: reference parsing and Psalm numbering`.

---

### Task 5: Static chapter pages

**Files:**

- Create:
  - `src/build/build.mjs`, `src/build/render.mjs`, `src/build/html.mjs` (escape helper, as in Ecclesia)
  - `templates/base.html`, `scripts/serve.mjs` (copied from Ecclesia)
- Test: `tests/build/render.test.mjs`, `tests/build/build.test.mjs`

**Interfaces:**

- Consumes: `loadCanon`, `loadText`, `psalmVulgateToHebrew`.
- Produces:
  - `renderChapter({ book, chapterIndex, chapter, canon, prev, next }): string`. `prev` and `next` are `{ href, label } | null`.
  - `chapterNeighbors(canon, counts, bookId, chapterNumber): { prev, next }`
  - `renderLibri(canon, counts, current: { book, chapter }): string`: the shared book/chapter markup used by both the desktop index and the mobile sheet.
  - `build()`: writes `dist/`.

**Markup contract** (Plan 4 overlays and Plan 5 selection depend on it):

- `<article class="lectio" lang="la" data-book="lc" data-chapter="1">`
- Each verse:

  ```html
  <span class="verse" id="28"><a class="vn" href="#28">28</a><span class="vt">…</span></span>
  ```

- A poetic verse puts one `<span class="line">` per line inside `.vt`.
- Verse 1 of each chapter wraps its first word as `<span aria-hidden="true"><span class="initial">I</span>n</span><span class="sr-only">In</span>`, followed by the rest of the text. Sighted readers see the initial plus the remainder of the word, and screen readers hear the word once.
- Heading: `<h1>Lucas</h1><p class="caput">Caput I</p>`. For Psalms: `<h1>Psalmi</h1><p class="caput">Psalmus 50 (51)</p>`.
- Mobile thumb bar `<nav class="thumbbar">`:
  - `<button class="thumb-libri" aria-haspopup="dialog">Lucas 1</button>`
  - `<a class="thumb-prev" aria-label="Caput praecedens">` and `<a class="thumb-next" aria-label="Caput sequens">`, each omitted when there is no neighbour.
  - The `Ελ` slot is reserved for Plan 4 and not rendered yet.
- `<dialog class="libri">` contains a Vetus/Novum toggle (two `<button aria-pressed>`) and, for each testament, a list of `<details name="libri" data-book="lc">`.
  - Each `<summary>` shows the abbreviation, the name and the chapter count.
  - Each body is a chapter grid of `<a href="/lc/1/">`, at least 52px tall.
  - The current book's `<details>` has `open`, and the current chapter link has `aria-current="page"`.
- Desktop: the same `renderLibri` markup inside `<nav class="index">`.
- `/` redirects (meta refresh plus a link) to `/gn/1/`. The last-read redirect is a Plan 5 runtime enhancement.

- [ ] **Step 1: Write the failing tests**

```js
test("Lc 1 renders verses, anchors and the initial", () => {
  const html = renderFixtureChapter("lc", 1); // helper builds args from real content
  assert.match(html, /<article class="lectio" lang="la" data-book="lc" data-chapter="1">/);
  assert.match(html, /<span class="verse" id="28"><a class="vn" href="#28">28<\/a>/);
  assert.match(html, /<span aria-hidden="true"><span class="initial">I<\/span>n<\/span><span class="sr-only">In<\/span> mense/);
  assert.doesNotMatch(html, /\/ |\[|\]/);
});
test("poetic verses render lines", () => {
  assert.match(renderFixtureChapter("ps", 1), /<span class="line">Beatus vir/);
});
test("Psalm heading shows both numbers", () => {
  assert.match(renderFixtureChapter("ps", 50), /Psalmus 50 \(51\)/);
  assert.match(renderFixtureChapter("ps", 9), /Psalmus 9 \(9–10\)/);
});
test("neighbors cross book boundaries and stop at the ends", () => {
  const { canon, counts } = fixtureCanon();
  assert.equal(chapterNeighbors(canon, counts, "gn", 1).prev, null);
  assert.equal(chapterNeighbors(canon, counts, "apc", 22).next, null);
  assert.equal(chapterNeighbors(canon, counts, "lc", 1).prev.href, "/mc/16/");
  assert.equal(chapterNeighbors(canon, counts, "mc", 16).next.href, "/lc/1/");
});
test("Libri marks the current book and chapter", () => {
  const html = renderLibri(...fixture("lc", 1));
  assert.match(html, /<details name="libri" data-book="lc" open>/);
  assert.match(html, /<a href="\/lc\/1\/" aria-current="page"/);
});
// tests/build/build.test.mjs: runs build() into a temp dist
test("build writes one page per chapter with no dangling internal links", () => {
  // assert count of dist/*/*/index.html === sum of chapter counts;
  // collect every href="/x/y/" across pages and assert each target file exists
});
```

- [ ] **Step 2: Run the tests.** Expected: FAIL.

- [ ] **Step 3: Implement `render.mjs` and `build.mjs`**

- Escape all text with the `html.mjs` helper.
- `build()` empties `dist/`, copies `static/`, writes the pages, then calls the PWA step (Task 8 adds that; until then it is a no-op). Use the structure of Ecclesia's `build.mjs`.

- [ ] **Step 4: Run the tests and `npm run build && npm start`**

Expected: the tests pass, and `http://127.0.0.1:8080/lc/1/#28` scrolls to verse 28.

- [ ] **Step 5: Commit** with message `feat: static chapter pages and Libri navigation markup`.

---

### Task 6: Styles, fonts, theme and navigation runtime

**Files:**

- Create:
  - `styles/tokens.css`, `styles/base.css`, `styles/ornament.css` (from Ecclesia)
  - `styles/reader.css`
  - `static/fonts/*` (Playfair Display and Source Serif 4 TTFs and OFL files from Ecclesia)
  - `static/initials/*.svg` (from Ecclesia)
  - `src/runtime/theme.mjs`, `src/runtime/storage.mjs`, `src/runtime/nav.mjs`, `src/runtime/entry.mjs`
- Test: `tests/runtime/theme.test.mjs`, `tests/runtime/nav.test.mjs`

**Interfaces:**

- Produces:
  - `makeTheme({ document, localStorage })`: same shape as in Ecclesia, with keys `vulgata.thema` / `vulgata.modus` and default `clarus`.
  - `safeStorage(storage)`: wraps get/set/remove in try/catch and falls back to an in-memory Map.
  - `swipeIntent({ dx, dy, dt, startedInBar, blocked }): "prev" | "next" | "libri" | null`
  - `wireNav({ document, window })`: opens and closes `dialog.libri` from `.thumb-libri`; Vetus/Novum toggles which list is visible; scrolls the open `<details>` into view; applies swipe intents by following `.thumb-prev` / `.thumb-next` hrefs; closes on `Escape` (native) and on backdrop click.

**Pinned values:**

- `swipeIntent` returns:
  - `"next"` when `dx ≤ -60`, `|dy| < 40` and `dt ≤ 600`;
  - `"prev"` when `dx ≥ 60` under the same conditions;
  - `"libri"` when `startedInBar` and `dy ≤ -60`;
  - `null` whenever `blocked` is true. `blocked` is true while a text selection is non-empty or a dialog is open.
- `reader.css`:
  - reading column `max-width: 45rem`;
  - text 19px / 1.8 (17px below 24rem);
  - thumb bar fixed at the bottom on mobile, hidden at 72rem and wider, buttons at least 56px;
  - the `dialog.libri` sheet is anchored to the bottom, 86vh tall, with double-rule top border;
  - chapter grid `repeat(5, minmax(0, 1fr))` with 52px cells;
  - desktop 17rem index (from Ecclesia's layout);
  - `@media (prefers-reduced-motion: reduce)` removes the sheet transition.
- Visuals follow the mockups (Main and MobileReader artboards).

- [ ] **Step 1: Write the failing tests**

```js
test("swipe thresholds", () => {
  assert.equal(swipeIntent({ dx: -80, dy: 10, dt: 300 }), "next");
  assert.equal(swipeIntent({ dx: 80, dy: 10, dt: 300 }), "prev");
  assert.equal(swipeIntent({ dx: -80, dy: 50, dt: 300 }), null);
  assert.equal(swipeIntent({ dx: -80, dy: 10, dt: 900 }), null);
  assert.equal(swipeIntent({ dx: 0, dy: -90, dt: 300, startedInBar: true }), "libri");
  assert.equal(swipeIntent({ dx: -80, dy: 10, dt: 300, blocked: true }), null);
});
test("theme defaults to clarus and survives denied storage", () => {
  const throwing = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); }, removeItem() { throw new Error("denied"); } };
  const doc = fakeDocument(); // minimal stub like Ecclesia's runtime tests
  const theme = makeTheme({ document: doc, localStorage: safeStorage(throwing) });
  theme.applyInitialTheme();
  assert.equal(doc.documentElement.dataset.type, "clarus");
  assert.doesNotThrow(() => doc.click("modus"));
  assert.equal(doc.documentElement.dataset.type, "classicus");
});
```

- [ ] **Step 2: Run the tests.** Expected: FAIL.

- [ ] **Step 3: Implement the runtime modules and styles**

- `entry.mjs` calls `makeTheme(...).wireControls()`, `wireNav(...)` and the SW registration (Task 8).
- `base.html` links `/styles/*.css` and `<script type="module" src="/runtime/entry.mjs">`.
- The build copies `src/runtime/` to `dist/runtime/` and `styles/` to `dist/styles/`.

- [ ] **Step 4: Run the tests and do a manual smoke test**

In Chromium at 390×844, open the Libri sheet, open the Lucas accordion, tap chapter 2, swipe back, and toggle the theme with storage blocked (DevTools → Application → block storage).

- [ ] **Step 5: Commit** with message `feat: Ecclesia styles, Clarus default, thumb bar and Libri sheet`.

---

### Task 7: Ecclesia switcher and Fontes

**Files:**

- Create: `content/sources.yaml`, `src/build/sources.mjs`
- Modify: `src/build/render.mjs` (header switcher; `/fontes/` page), `src/build/build.mjs`
- Test: `tests/build/sources.test.mjs`

**Interfaces:**

- Produces:
  - `loadSources(): Source[]`, where `Source = { id, name, edition, url, license, attribution, texts: string[] }`
  - `validateSources(sources, enabledTexts: string[])`: throws when an enabled text has no source.
  - `renderFontes(sources): string`

**Requirements:**

- Initial `sources.yaml` entry:
  - `id: vulsearch`
  - `name: "Clementine Vulgate Project"`
  - `license: "Public domain"`
  - `attribution: "Clementine Vulgate Project (vulsearch.sourceforge.net)"`
  - `texts: [vulgata]`
  - `edition`: the archive or export actually used in Task 3
- Header switcher, on every page and in desktop and mobile headers: `<nav class="switcher" aria-label="Opera"><a href="https://ecclesia.c2yz.com/">Ecclesia</a> <span aria-current="page">Vulgata</span></nav>`. On mobile it sits at the top of the Libri sheet, not in a top bar, because the spec allows no top bar.

- [ ] **Step 1: Write the failing tests.** Cover:
  - `validateSources(loadSources(), ["vulgata"])` passes;
  - `validateSources([], ["vulgata"])` throws `/no source for text vulgata/`;
  - `renderFontes` output contains `Public domain` and the attribution;
  - a built Lc 1 page contains `href="https://ecclesia.c2yz.com/"`.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement**, calling validation inside `build()`.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** with message `feat: Fontes page, source registry and Ecclesia switcher`.

---

### Task 8: PWA: manifest, icons, service worker, update notice

**Files:**

- Create:
  - `src/build/pwa.mjs`, `src/service-worker.mjs`, `src/runtime/register-sw.mjs`
  - `scripts/build-icons.mjs`, `static/icons/source.svg` (ornamental **V** from `static/initials/V.svg`, burgundy field, gold frame)
- Test: `tests/build/pwa.test.mjs`, `tests/runtime/register-sw.test.mjs`

**Interfaces:**

- Produces:
  - `writeManifest(path)`
  - `writeServiceWorker(path, { precacheUrls, version })`
  - These match Ecclesia's signatures and validation.

**Pinned values:**

- Manifest:
  - `name: "Vulgata"`, `short_name: "Vulgata"`
  - `description: "Biblia Sacra Vulgatae editionis."`
  - `lang: "la"`, `start_url: "/"`, `display: "standalone"`
  - `background_color: "#e9e2d4"`
  - icons 192, 512 and maskable 512
- SW cache name: `vulgata-<sha256 of the SW source and all dist files>`.
- `PRECACHE_URLS` lists every chapter page URL plus `/`, `/fontes/`, CSS, runtime modules, fonts, icons and the manifest. This satisfies spec §9's "Clementine precached on first load". Optional packs come in Plan 4.
- On activate, delete caches whose names start with `vulgata-` and differ from the current one.
- The update notice uses Ecclesia's flow and copy: `Nova versio parata est` / `Recarica paginam`, and posts `ACTIVATE_UPDATE` on click. Content never reloads automatically.

- [ ] **Step 1: Write the failing tests**, adapted from Ecclesia's `pwa.test.mjs` and `register-sw.test.mjs`:
  - the precache list contains `/lc/1/` and `/fontes/` and has length ≥ chapter count + 2;
  - the version changes when one verse in `content/texts/vulgata/lc.json` changes (do this with a temp copy);
  - `writeServiceWorker` rejects `//evil.com` URLs;
  - the update notice appears only when `registration.waiting` exists.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement**, wiring `build()` to write the manifest and SW after the pages, and running `scripts/build-icons.mjs` the way Ecclesia does.
- [ ] **Step 4: Run `npm run check` and a manual offline smoke test**

Build, start, load `/lc/1/`, set DevTools offline, then open `/apc/22/` and `/ps/50/`. Expected: both render.

- [ ] **Step 5: Commit** with message `feat: installable offline PWA shell`.

---

## Self-review notes

- **Spec coverage for Plan 1:** §2 (Task 1, Task 7), §3 Clementine row (Task 3), §5 URLs, Psalms, desktop/mobile navigation (Tasks 4–6), §7 (Task 6), §9 Clementine precache and update notice (Task 8), §10 lang, targets and reduced motion (Tasks 5–6), §11 criteria 1, 2 and 10 (partially, with only the Clementine source). All other spec sections belong to Plans 2–5, as listed in the Plan series table.
- **Open decisions before Plan 3:** the source for Latin lemmas (spec §6 lemma mode; Q10 "Latin word card if data is good"), and how a bare Latin `Ps N` is read (Task 4).
