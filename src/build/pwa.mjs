import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function writeManifest(path) {
  const manifest = {
    name: "Vulgata",
    short_name: "Vulgata",
    description: "Biblia Sacra Vulgatæ editionis.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "la",
    dir: "ltr",
    theme_color: "#17211f",
    background_color: "#e9e2d4",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };

  writeFileSync(path, JSON.stringify(manifest, null, 2), "utf8");
}

export function writeServiceWorker(path, { precacheUrls, version }) {
  if (
    !Array.isArray(precacheUrls) ||
    !precacheUrls.every(
      (url) => typeof url === "string" && url.startsWith("/") && !url.startsWith("//"),
    )
  ) {
    throw new TypeError("precacheUrls must contain root-relative URLs");
  }
  if (typeof version !== "string" || version.length === 0) {
    throw new TypeError("version must be a non-empty string");
  }

  const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const source = readFileSync(resolve(projectRoot, "src/service-worker.mjs"), "utf8")
    .replace('const VERSION = "__VERSION__";', `const VERSION = ${JSON.stringify(version)};`)
    .replace(
      "const PRECACHE_URLS = __PRECACHE_URLS__;",
      `const PRECACHE_URLS = ${JSON.stringify(precacheUrls)};`,
    );
  if (source.includes("__VERSION__") || source.includes("__PRECACHE_URLS__")) {
    throw new Error("service worker template has unresolved build placeholders");
  }

  writeFileSync(path, source, "utf8");
}
