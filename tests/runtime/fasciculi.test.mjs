import assert from "node:assert/strict";
import { test } from "node:test";
import { downloadPack } from "../../src/runtime/fasciculi.mjs";

test("an interrupted download resumes with the files still missing", async () => {
  const saved = new Map();
  const cache = {
    match: async (path) => saved.get(path),
    put: async (path, response) => void saved.set(path, response),
  };
  const paths = ["/a", "/b", "/c"];
  let asked = [];
  let failing = "/b";
  const fetch = async (path) => {
    asked.push(path);
    return new Response("", { status: path === failing ? 503 : 200 });
  };
  await assert.rejects(downloadPack({ cache, fetch, paths, onProgress() {} }));
  failing = null;
  asked = [];
  const progress = [];
  await downloadPack({ cache, fetch, paths, onProgress: (done) => progress.push(done) });
  assert.deepEqual(asked, ["/b", "/c"]);
  assert.deepEqual([...saved.keys()], paths);
  assert.equal(progress.at(-1), 3);
});
