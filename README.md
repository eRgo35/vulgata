<!-- markdownlint-disable MD033 MD041 -->
<p align="center">
  <img src="docs/images/readme/hero.png" width="100%" alt="Vulgata: the Clementine Vulgate, with Greek and Wujek's Polish Bible word over word. In principio erat Verbum, John 1, 1, with the Greek and Polish words above the Latin.">
</p>

<p align="center">
  <a href="#toolchain-and-commands"><b>Toolchain</b></a> ·
  <a href="#texts-and-alignments">Texts and alignments</a> ·
  <a href="#deployment">Deployment</a> ·
  <a href="#license">License</a>
</p>

<p align="center">
  <img src="docs/images/readme/showcase.png" width="100%" alt="The reader open at John 1: on a computer with the Greek and Polish layers over the Latin, and on a phone with the Greek layer">
</p>

<p align="center"><sub>Real captures of the reader at John 1, in Chrome at computer and phone widths.</sub></p>

# Vulgata

Vulgata is a personal, Latin-first reader of the Clementine Vulgate: an installable static PWA for `vulgata.c2yz.com` and the sibling of [Ecclesia](https://ecclesia.c2yz.com/). The design contract is in the [design spec](docs/superpowers/specs/2026-11-14-vulgata-design.md).

## How it works

<p align="center">
  <img src="docs/images/readme/how-it-works.svg" width="100%" alt="The source texts are matched word by word across languages, built into one static page per chapter, and read in an offline reader with layers, notes and search">
</p>

## Toolchain and commands

- Node.js `24.18.0` (`.node-version`)
- npm `11.16.0` (`packageManager` in `package.json`)

```sh
npm ci
npm run check
npm run build
npm start
```

`npm run check` runs formatting, lint, documentation checks, tests, the static build and `npm audit --audit-level=high`.

`npm start` serves the existing `dist/` at `http://127.0.0.1:8080/`; run `npm run build` first. Set `PORT` to choose another port.

## Texts and alignments

The generated texts in `content/texts/` and the alignments in `data/alignments/` are committed, so a build needs no downloads. To regenerate them:

```sh
npm run import:clementine -- <directory with VulSearch .lat files>
npm run import:wujek -- <directory with Wikisource page sources>
npm run import:greek -- <macula-greek-SBLGNT.tsv> <lxx-swete data directory>
```

The alignment tool is separate, needs Python 3.12 and a C compiler, and is run by hand:

```sh
uv venv --python 3.12 tools/align/.venv
VIRTUAL_ENV=tools/align/.venv uv pip install -r tools/align/requirements.txt
tools/align/.venv/bin/python tools/align/align.py <directory with Robinson-Pierpont CSV files>
```

Hand corrections belong in `data/alignments/corrections.yaml`; the build applies them. Sources and licenses are in `content/sources.yaml` and on the `Fontes` page.

## Deployment

Build, then serve `dist/` from any static HTTPS server. No backend is needed. Serve `service-worker.js` with `Cache-Control: no-cache`.

`npm run deploy` runs the full check, then publishes `dist/` to `https://vulgata.c2yz.com/` (VPN only): it copies the build to apex and asks for sudo there to move it into the folder the site's nginx container serves.

## License

The code is MIT, see [`LICENSE`](LICENSE). The Bible texts, alignment data and fonts are not covered by it and keep their own licenses: see `content/sources.yaml` for the texts and `static/fonts/` for the fonts.
