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
