# Repository Policy

## Scope

- The approved design contract is `docs/superpowers/specs/2026-11-14-vulgata-design.md`.
- The production site is generated static HTML/CSS with vanilla JavaScript ES modules; no UI framework or backend runtime.
- `content/books.yaml` is the canon registry, `content/texts/<text>/<book>.json` holds the generated Bible texts, and `content/sources.yaml` records every source with its license and attribution.
- Latin is the interface language. Use `la` for Latin text, `pl` for Wujek and `grc` for Greek in `lang` attributes.
- Keep `.superpowers/`, `node_modules/`, `dist/` and coverage output out of the tracked product.

## Runtime and modules

- Use Node.js `24.18.0` and npm `11.16.0`, as pinned by `.node-version` and `package.json`.
- Use ECMAScript modules. Pin dependencies exactly and commit `package-lock.json`. Add no dependency without the maintainer's approval.
- Keep browser code framework-free: theme, navigation, text and layer display, search, the reader's notes, service-worker registration and the storage wrapper.
- Use Biome for formatting and lint; warnings are fatal. Lint excludes `templates/`, which contain build-time placeholders.
- Use Node's built-in `node:test` against real content.

## Local commands

- `npm ci` installs the locked dependencies.
- `npm run format:check`, `npm run lint`, `npm run docs:check` and `npm run test` run the individual gates.
- `npm run build` validates content and generates the site in `dist/`.
- `npm start` serves the existing `dist/` on `http://127.0.0.1:8080/`; use `PORT` for another port. Build first.
- `npm run build:icons` regenerates the PWA launcher icons from `static/icons/source.svg`.
- `npm run import:clementine -- <directory>` regenerates `content/texts/vulgata/` from VulSearch `.lat` files.
- `npm run import:wujek -- <directory>` regenerates `content/texts/wujek/` from Wikisource page sources, and `npm run import:greek -- <tsv> <directory>` regenerates `sblgnt/` and `swete/`.
- `tools/align/align.py` regenerates `data/alignments/` and is run by hand (see `README.md`). The build stays Node-only.
- `npm run audit` runs `npm audit --audit-level=high`.
- `npm run deploy` runs the check and publishes `dist/` to vulgata.c2yz.com on apex (asks for sudo there). Deploy only when the maintainer asks.
- `npm run check` runs format:check, lint, docs:check, test, build and audit in that order. CI, if added, must call this same gate.

## Content conventions

- Do not hand-edit generated files in `content/texts/`; fix the import script or the source.
- The Clementine text keeps its source orthography (`æ`, `œ`, `j`, spaced punctuation).
- Psalms use Vulgate numbering, with the Hebrew number in parentheses.
- Do not hand-edit `data/alignments/*.json`; put corrections in `data/alignments/corrections.yaml`.
- Never invent missing text. A gap is shown as a gap.

## Change conventions

- Use Conventional Commits.
- Use focused changes, preserve existing user data, and smoke the changed surface before claiming completion.
