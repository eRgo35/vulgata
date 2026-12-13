import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const iconDirectory = resolve(projectRoot, "static/icons");
const source = readFileSync(resolve(iconDirectory, "source.svg"));
const targets = [
  ["icon-192.png", 192],
  ["icon-512.png", 512],
  ["icon-maskable-512.png", 512],
];

mkdirSync(iconDirectory, { recursive: true });
for (const [name, size] of targets) {
  await sharp(source).resize(size, size).png().toFile(resolve(iconDirectory, name));
}
