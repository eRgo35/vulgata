import assert from "node:assert/strict";
import { test } from "node:test";
import { makeStorage } from "../../src/runtime/storage.mjs";
import { makeTheme } from "../../src/runtime/theme.mjs";

function makeButton(control) {
  const label = { textContent: "" };
  let listener;
  return {
    dataset: { control },
    attributes: {},
    label,
    querySelector: () => label,
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    addEventListener: (_type, value) => {
      listener = value;
    },
    click: () => listener(),
  };
}

function makeDom(localStorage) {
  const dataset = {};
  const buttons = ["thema", "modus", "thema", "modus"].map(makeButton);
  const document = {
    documentElement: { dataset, removeAttribute: () => delete dataset.theme },
    querySelectorAll: () => buttons,
  };
  const theme = makeTheme({ document, localStorage: makeStorage({ localStorage }) });
  theme.applyInitialTheme();
  theme.wireControls();
  return { dataset, buttons };
}

function memoryStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

test("defaults are the system theme and Clarus", () => {
  const { dataset, buttons } = makeDom(memoryStorage());
  assert.equal(dataset.theme, undefined);
  assert.equal(dataset.type, "clarus");
  assert.equal(buttons[0].label.textContent, "Thema: Systema");
  assert.equal(buttons[1].attributes["aria-label"], "Modus: Clarus");
});

test("saved preferences are applied", () => {
  const { dataset } = makeDom(
    memoryStorage({ "vulgata.thema": "obscurum", "vulgata.modus": "classicus" }),
  );
  assert.equal(dataset.theme, "obscurum");
  assert.equal(dataset.type, "classicus");
});

test("header and sheet controls cycle together and persist", () => {
  const storage = memoryStorage();
  const { dataset, buttons } = makeDom(storage);
  buttons[0].click();
  assert.equal(dataset.theme, "clarum");
  assert.equal(storage.map.get("vulgata.thema"), "clarum");
  buttons[2].click();
  assert.equal(dataset.theme, "obscurum");
  assert.equal(buttons[0].label.textContent, "Thema: Obscurum");
  buttons[0].click();
  assert.equal(dataset.theme, undefined);
  assert.equal(storage.map.has("vulgata.thema"), false);
});

test("controls keep working when storage is denied", () => {
  const denied = () => {
    throw new Error("denied");
  };
  const { dataset, buttons } = makeDom({ getItem: denied, setItem: denied, removeItem: denied });
  assert.equal(dataset.type, "clarus");
  buttons[1].click();
  assert.equal(dataset.type, "classicus");
  buttons[3].click();
  assert.equal(dataset.type, "clarus");
});
