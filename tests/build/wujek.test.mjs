import assert from "node:assert/strict";
import { test } from "node:test";
import { loadText } from "../../src/build/clementine.mjs";
import { parseWikitext } from "../../src/build/wujek.mjs";
import { loadCanon } from "../../src/shared/canon.mjs";

test("parseWikitext keeps verse text and drops editorial markup", () => {
  const pages = [
    "<section begin=\"tytuł\"/>KSIĘGA<section begin=\"Psalm 1\"/><noinclude><pagequality level=\"4\" /></noinclude>{{c|'''{{Roz|PSALM}} I.'''|po=.5em}}\n{{BW streszczenie|Mówi tu {{korekta|o|O}} mocy.}}\n{{WersetBW|1|1|notext=}}{{f*|w=130%|'''N'''}}a początku.&nbsp;<ref>[[X|Wyż. 1.]]</ref>\n\n{{WersetBW|1|2}}I {{korekta|rzekl|rzekł}} Bóg: {{pp|Rość|cie}}<section end=\"a\"/><noinclude>x</noinclude>",
    '{{pk|Rość|cie}}, i mnóżcie\nsię.\n{{BW podtytuł|U Żydów 34.}}<section begin="Psalm 2"/>',
    '{{WersetBW|9|12}}Alleluja.\n{{WersetBW|2|13}}Koniec.<section begin="tytuł"/>{{c|KSIĘGA}}<section begin="Rozdział 1"/>Druga.\n{{WersetBW|1|2.}}Dalej.',
  ];
  assert.deepEqual(parseWikitext(pages), [
    [
      [{ lines: ["Na początku."] }, { lines: ["I rzekł Bóg: Rośćcie, i mnóżcie się."] }],
      [{ lines: ["Alleluja."] }, { lines: ["Koniec."] }],
    ],
    [[{ lines: ["Druga."] }, { lines: ["Dalej."] }]],
  ]);
});

test("parseWikitext refuses markup it does not know", () => {
  assert.throws(() => parseWikitext(["{{WersetBW|1|1}}{{Nieznany|x}}"]), /Nieznany/);
});

test("the 1923 edition lacks the deuterocanonical books", () => {
  for (const id of ["tb", "idt", "sap", "sir", "bar", "1mcc", "2mcc"])
    assert.equal(loadText("wujek", id), null, id);
  assert.equal(loadText("wujek", "est").length, 10);
  assert.equal(loadText("wujek", "dn").length, 12);
});

test("Wujek follows Vulgate numbering", () => {
  assert.match(loadText("wujek", "lc")[0][27].lines[0], /Bądź pozdrowiona łaski pełna, Pan z tobą/);
  assert.equal(loadText("wujek", "ps").length, 150);
  assert.match(loadText("wujek", "ps")[50 - 1][2].lines[0], /^Zmiłuj się nademną, Boże/);
  assert.match(loadText("wujek", "ps")[113 - 1][8].lines[0], /^Nie nam, Panie/);
  assert.match(loadText("wujek", "ps")[147 - 1][0].lines[0], /^Alleluja\. Chwal, Jeruzalem/);
});

test("Daniel 3 and 4 are moved to Vulgate numbering around the missing canticle", () => {
  const daniel = loadText("wujek", "dn");
  assert.equal(daniel[2].length, 100);
  assert.equal(daniel[2][22] !== null, true);
  assert.equal(daniel[2][23], null);
  assert.equal(daniel[2][89], null);
  assert.match(daniel[2][90].lines[0], /Nabuchodonozor/);
  assert.equal(daniel[3].length, 34);
  assert.match(daniel[3][0].lines[0], /^Ja,? Nabuchodonozor/);
});

test("no Wujek verse contains markup", () => {
  for (const { id } of loadCanon())
    for (const chapter of loadText("wujek", id) ?? [])
      for (const verse of chapter)
        if (verse) assert.match(verse.lines[0], /^[^{}<>|=&]{2,}$/, id);
});
