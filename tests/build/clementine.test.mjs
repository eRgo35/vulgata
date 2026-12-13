import assert from "node:assert/strict";
import { test } from "node:test";
import { loadText, parseLat } from "../../src/build/clementine.mjs";
import { loadCanon } from "../../src/shared/canon.mjs";

test("parseLat decodes the source encoding and splits poetry", () => {
  const buf = Buffer.from(
    "1:1 Beatus vir / qui non abiit\n1:2 Sed in lege Domini\n2:1 Cæli enarrant [gloriam Dei]\r\n2:2 c\x9cpit\n",
    "latin1",
  );
  const ch = parseLat(buf);
  assert.deepEqual(ch[0][0].lines, ["Beatus vir", "qui non abiit"]);
  assert.deepEqual(ch[1][0].lines, ["Cæli enarrant", "gloriam Dei"]);
  assert.deepEqual(ch[1][1].lines, ["cœpit"]);
});

test("parseLat keeps paragraph ends and speaker labels as data, not text", () => {
  const buf = Buffer.from(
    "1:1 Gratia et pax.\\ Gratias agimus.\\\n1:2 loquitur mihi./ <Sponsus>Surge,/ veni :/\n",
    "latin1",
  );
  assert.deepEqual(parseLat(buf)[0], [
    { lines: ["Gratia et pax. Gratias agimus."], par: true },
    { lines: ["loquitur mihi.", "Surge,", "veni :"], labels: { 1: "Sponsus" } },
  ]);
});

test("parseLat reports malformed lines and verse gaps", () => {
  assert.throws(() => parseLat(Buffer.from("1:1 In\nnihil\n")), /line 2/);
  assert.throws(() => parseLat(Buffer.from("1:1 In\n1:3 et\n")), /line 2.*1:3/);
});

test("imported Clementine has Vulgate chapter counts", () => {
  const counts = {
    gn: 50,
    ps: 150,
    est: 16,
    dn: 14,
    ioel: 3,
    mal: 4,
    bar: 6,
    tb: 14,
    idt: 16,
    sap: 19,
    sir: 51,
    "1mcc": 16,
    "2mcc": 15,
    lc: 24,
    apc: 22,
  };
  for (const [id, n] of Object.entries(counts)) assert.equal(loadText("vulgata", id).length, n, id);
});

test("Lc 1,28 and Ps 9 match the source", () => {
  assert.match(
    loadText("vulgata", "lc")[0][27].lines.join(" "),
    /^Et ingressus angelus ad eam dixit : Ave gratia plena/,
  );
  assert.equal(loadText("vulgata", "ps")[8].length, 39);
  assert.match(loadText("vulgata", "gn")[3][25].lines.join(" "), /iste cœpit invocare/);
});

test("no verse line is empty or contains a raw marker or mojibake", () => {
  for (const b of loadCanon())
    for (const ch of loadText("vulgata", b.id))
      for (const v of ch) {
        assert.ok(v.lines.length > 0, b.id);
        for (const l of v.lines) assert.match(l, /^[A-Za-zÆŒæœë .,:;?!()-]+$/, b.id);
      }
});
