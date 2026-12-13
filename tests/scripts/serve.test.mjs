import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createStaticServer } from "../../scripts/serve.mjs";

async function fixture(t) {
  const temporary = await mkdtemp(join(tmpdir(), "vulgata-serve-"));
  const directory = join(temporary, "dist");
  await mkdir(join(directory, "prayers", "ave-maria"), { recursive: true });
  await writeFile(join(directory, "index.html"), "<main>Tabula</main>");
  await writeFile(join(directory, "prayers", "ave-maria", "index.html"), "<main>Ave Maria</main>");
  await writeFile(join(directory, "entry.mjs"), "export const name = 'Vulgata';");
  await writeFile(join(directory, "manifest.webmanifest"), '{"name":"Vulgata"}');
  await writeFile(join(temporary, "private.txt"), "Not public");
  await symlink(join(temporary, "private.txt"), join(directory, "private.txt"));
  const server = createStaticServer(directory);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(temporary, { recursive: true, force: true });
  });
  return `http://127.0.0.1:${server.address().port}`;
}

test("static server serves directory pages, modules and manifest with correct media types", async (t) => {
  const origin = await fixture(t);
  const root = await fetch(`${origin}/?query=ignored`);
  assert.equal(root.status, 200);
  assert.match(root.headers.get("content-type"), /^text\/html/);
  assert.equal(await root.text(), "<main>Tabula</main>");

  const redirect = await fetch(`${origin}/prayers/ave-maria?query=kept`, { redirect: "manual" });
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get("location"), "/prayers/ave-maria/?query=kept");
  const prayer = await fetch(`${origin}${redirect.headers.get("location")}`);
  assert.equal(await prayer.text(), "<main>Ave Maria</main>");

  const module = await fetch(`${origin}/entry.mjs`);
  assert.match(module.headers.get("content-type"), /javascript/);
  assert.equal(await module.text(), "export const name = 'Vulgata';");
  const manifest = await fetch(`${origin}/manifest.webmanifest`);
  assert.match(manifest.headers.get("content-type"), /^application\/manifest\+json/);
  assert.deepEqual(await manifest.json(), { name: "Vulgata" });
});

test("static server supports HEAD and does not serve an app-shell fallback or accept writes", async (t) => {
  const origin = await fixture(t);
  const head = await fetch(`${origin}/prayers/ave-maria/`, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  assert.equal(
    Number(head.headers.get("content-length")),
    Buffer.byteLength("<main>Ave Maria</main>"),
  );
  assert.equal((await fetch(`${origin}/prayers/missing/`)).status, 404);
  const post = await fetch(`${origin}/`, { method: "POST", body: "write" });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("allow"), "GET, HEAD");
});

test("static server rejects malformed URLs and paths or symlinks outside its document root", async (t) => {
  const origin = await fixture(t);
  assert.equal((await fetch(`${origin}/bad%ZZ`)).status, 400);
  assert.equal((await fetch(`${origin}/..%2fprivate.txt`)).status, 403);
  const escaped = await fetch(`${origin}/private.txt`);
  assert.equal(escaped.status, 403);
  assert.notEqual(await escaped.text(), "Not public");
});
