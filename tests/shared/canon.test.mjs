import assert from "node:assert/strict";
import { test } from "node:test";
import { bookById, loadCanon, validateCanon } from "../../src/shared/canon.mjs";

test("canon has 73 books in Vulgate order", () => {
  const canon = loadCanon();
  assert.equal(canon.length, 73);
  assert.equal(canon.filter((b) => b.testament === "vetus").length, 46);
  assert.deepEqual(
    canon.slice(0, 3).map((b) => b.id),
    ["gn", "ex", "lv"],
  );
  assert.equal(canon.at(-1).id, "apc");
  for (const id of ["tb", "idt", "sap", "sir", "bar", "1mcc", "2mcc"])
    assert.ok(bookById(canon, id));
  assert.equal(new Set(canon.map((b) => b.id)).size, 73);
  assert.equal(bookById(canon, "lc").abbrPl, "Łk");
  assert.equal(bookById(canon, "1rg").abbrPl, "1Sm");
});

test("validateCanon rejects bad rows", () => {
  const gn = bookById(loadCanon(), "gn");
  assert.throws(() => validateCanon([gn, { ...gn }]), /duplicate book id gn/);
  assert.throws(() => validateCanon([{ ...gn, testament: "tertium" }]), /gn: invalid testament/);
  assert.throws(() => validateCanon([{ ...gn, name: "" }]), /gn: missing name/);
});
