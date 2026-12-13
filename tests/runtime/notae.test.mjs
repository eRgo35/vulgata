import assert from "node:assert/strict";
import { test } from "node:test";
import { openNotae, parseBackup } from "../../src/runtime/notae.mjs";

const loci = [
  { id: "lc/1/28", color: "olive", note: "", time: 10 },
  { id: "ps/50/3", color: null, note: "Miserere\n<b>", time: 20 },
];
const historia = [{ id: "lc/1", time: 30 }];
const deniedStorage = {
  open() {
    throw new DOMException("denied", "SecurityError");
  },
};

test("notes work without IndexedDB for the length of the visit", async () => {
  for (const indexedDB of [undefined, deniedStorage]) {
    const notae = await openNotae(indexedDB);
    await notae.put("loci", loci[0]);
    assert.deepEqual(await notae.all("loci"), [loci[0]]);
    await notae.remove("loci", "lc/1/28");
    assert.deepEqual(await notae.all("loci"), []);
  }
});

test("a backup round-trips", async () => {
  const first = await openNotae();
  for (const locus of loci) await first.put("loci", locus);
  await first.put("historia", historia[0]);
  const second = await openNotae();
  await second.restore(parseBackup(JSON.stringify(await first.backup())));
  assert.deepEqual(await second.all("loci"), loci);
  assert.deepEqual(await second.all("historia"), historia);
});

test("restoring keeps the newer of two records and everything else", async () => {
  const notae = await openNotae();
  await notae.put("loci", { ...loci[0], note: "nova", time: 99 });
  await notae.put("loci", { id: "mt/5/3", color: "gold", note: "", time: 1 });
  await notae.restore({ loci, historia });
  const all = new Map((await notae.all("loci")).map((locus) => [locus.id, locus]));
  assert.equal(all.get("lc/1/28").note, "nova");
  assert.equal(all.get("ps/50/3").note, loci[1].note);
  assert.equal(all.size, 3);
});

test("a file that is not a backup is refused whole", () => {
  const wrap = (locus) =>
    JSON.stringify({ opus: "vulgata", editio: 1, loci: [loci[0], locus], historia: [] });
  for (const text of [
    "",
    "null",
    "{}",
    JSON.stringify({ opus: "vulgata", editio: 2, loci: [], historia: [] }),
    wrap({ ...loci[0], id: "//evil.test/1" }),
    wrap({ ...loci[0], color: "url(x)" }),
    wrap({ ...loci[0], note: 5 }),
    wrap({ ...loci[0], time: "now" }),
    wrap(null),
  ]) {
    assert.throws(() => parseBackup(text), /non est/, text);
  }
});

// The smallest IndexedDB that answers later, as the real one does.
function fakeIndexedDB() {
  const stores = new Map();
  const answer = (work) => {
    const request = {};
    setTimeout(() => {
      request.result = work();
      request.onsuccess?.();
    });
    return request;
  };
  return {
    open() {
      const request = answer(() => {
        const database = {
          createObjectStore: (name) => stores.set(name, new Map()),
          transaction: () => ({
            objectStore: (name) => ({
              getAll: () => answer(() => structuredClone([...stores.get(name).values()])),
              get: (id) => answer(() => structuredClone(stores.get(name).get(id))),
              put: (value) => answer(() => void stores.get(name).set(value.id, value)),
              delete: (id) => answer(() => void stores.get(name).delete(id)),
            }),
          }),
        };
        request.result = database;
        if (!stores.size) request.onupgradeneeded();
        return database;
      });
      return request;
    },
  };
}

test("colouring a verse in one tab keeps the note written in another", async () => {
  const indexedDB = fakeIndexedDB();
  const [first, second] = [await openNotae(indexedDB), await openNotae(indexedDB)];
  await first.all("loci");
  await second.all("loci");
  await first.editLocus("lc/1/28", { note: "longa" });
  const locus = await second.editLocus("lc/1/28", { color: "gold" });
  assert.equal(locus.note, "longa");
  const [saved] = await first.all("loci");
  assert.deepEqual([saved.color, saved.note], ["gold", "longa"]);
});

test("a verse without colour or note is forgotten", async () => {
  for (const notae of [await openNotae(), await openNotae(fakeIndexedDB())]) {
    await notae.editLocus("lc/1/28", { color: "gold" });
    assert.equal(await notae.editLocus("lc/1/28", { color: null }), null);
    assert.deepEqual(await notae.all("loci"), []);
  }
});
