import assert from "node:assert/strict";
import { test } from "node:test";
import { makeStorage } from "../../src/runtime/storage.mjs";
import { makeTheme } from "../../src/runtime/theme.mjs";

function makePersistence(initial = {}) {
  const values = new Map(Object.entries(initial));
  const denied = new Set();
  const localStorage = {
    getItem(key) {
      if (denied.has("read")) throw new Error("Storage read denied");
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (denied.has("write")) throw new Error("Storage write denied");
      values.set(key, String(value));
    },
    removeItem(key) {
      if (denied.has("delete")) throw new Error("Storage delete denied");
      values.delete(key);
    },
  };
  return { values, denied, window: { localStorage } };
}

test("ordinary persistence loads existing keys and makes changes available to another session", () => {
  const fixture = makePersistence({ "vulgata.thema": "obscurum", unrelated: "untouched" });
  const storage = makeStorage(fixture.window);
  assert.equal(storage.getItem("vulgata.thema"), "obscurum");
  storage.setItem("vulgata.modus", "clarus");
  storage.setItem(7, 42);
  const nextSession = makeStorage(fixture.window);
  assert.equal(nextSession.getItem("vulgata.modus"), "clarus");
  assert.equal(nextSession.getItem("7"), "42");
  storage.removeItem("vulgata.thema");
  assert.equal(nextSession.getItem("vulgata.thema"), null);
  assert.equal(nextSession.getItem("unrelated"), "untouched");
});

test("a denied storage getter leaves a usable session view", () => {
  const window = {
    get localStorage() {
      throw new Error("Storage access denied");
    },
  };
  const storage = makeStorage(window);
  assert.equal(storage.getItem("vulgata.thema"), null);
  storage.setItem("vulgata.thema", "clarum");
  assert.equal(storage.getItem("vulgata.thema"), "clarum");
  storage.removeItem("vulgata.thema");
  assert.equal(storage.getItem("vulgata.thema"), null);
});

test("denied reads retain previously loaded values and allow session changes", () => {
  const fixture = makePersistence({ "vulgata.modus": "clarus" });
  const storage = makeStorage(fixture.window);
  assert.equal(storage.getItem("vulgata.modus"), "clarus");
  fixture.denied.add("read");
  assert.equal(storage.getItem("vulgata.modus"), "clarus");
  assert.equal(storage.getItem("missing"), null);
  storage.setItem("vulgata.modus", "classicus");
  assert.equal(storage.getItem("vulgata.modus"), "classicus");
  storage.removeItem("vulgata.modus");
  assert.equal(storage.getItem("vulgata.modus"), null);
});

test("denied writes and deletions take precedence over readable stale persisted values", () => {
  const fixture = makePersistence({ "vulgata.thema": "clarum", "vulgata.modus": "classicus" });
  const storage = makeStorage(fixture.window);
  fixture.denied.add("write");
  fixture.denied.add("delete");
  storage.setItem("vulgata.modus", "clarus");
  storage.removeItem("vulgata.thema");
  assert.equal(storage.getItem("vulgata.modus"), "clarus");
  assert.equal(storage.getItem("vulgata.thema"), null);
  const nextSession = makeStorage(fixture.window);
  assert.equal(nextSession.getItem("vulgata.modus"), "classicus");
  assert.equal(nextSession.getItem("vulgata.thema"), "clarum");
  fixture.denied.clear();
  storage.setItem("vulgata.modus", "clarus");
  storage.removeItem("vulgata.thema");
  assert.equal(nextSession.getItem("vulgata.modus"), "clarus");
  assert.equal(nextSession.getItem("vulgata.thema"), null);
});

test("theme controls continue cycling chosen values when persistence is denied", () => {
  const fixture = makePersistence({ "vulgata.thema": "clarum", "vulgata.modus": "classicus" });
  fixture.denied.add("write");
  fixture.denied.add("delete");
  const buttons = ["thema", "modus"].map((control) => {
    const listeners = new Map();
    return {
      dataset: { control },
      querySelector() {
        return { textContent: "" };
      },
      setAttribute() {},
      addEventListener(type, listener) {
        listeners.set(type, listener);
      },
      click() {
        listeners.get("click")();
      },
    };
  });
  const root = {
    dataset: {},
    removeAttribute(name) {
      if (name === "data-theme") delete this.dataset.theme;
    },
  };
  const document = {
    documentElement: root,
    querySelectorAll() {
      return buttons;
    },
    querySelector() {
      return null;
    },
  };
  const theme = makeTheme({ document, localStorage: makeStorage(fixture.window) });
  theme.applyInitialTheme();
  theme.wireControls();
  assert.equal(root.dataset.theme, "clarum");
  buttons[0].click();
  assert.equal(root.dataset.theme, "obscurum");
  buttons[0].click();
  assert.equal(root.dataset.theme, undefined);
  buttons[0].click();
  assert.equal(root.dataset.theme, "clarum");
  buttons[1].click();
  assert.equal(root.dataset.type, "clarus");
  buttons[1].click();
  assert.equal(root.dataset.type, "classicus");
});
