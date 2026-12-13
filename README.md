# Vulgata

Vulgata is a personal, Latin-first reader of the Clementine Vulgate: an installable static PWA for `vulgata.c2yz.com` and the sibling of [Ecclesia](https://ecclesia.c2yz.com/). The design contract is in the [design spec](docs/superpowers/specs/2026-11-14-vulgata-design.md).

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

## Deployment

Build, then serve `dist/` from any static HTTPS server. No backend is needed. Serve `service-worker.js` with `Cache-Control: no-cache`.
