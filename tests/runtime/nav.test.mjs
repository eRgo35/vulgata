import assert from "node:assert/strict";
import { test } from "node:test";
import { swipeIntent } from "../../src/runtime/nav.mjs";

test("horizontal swipes change chapter", () => {
  assert.equal(swipeIntent({ dx: -80, dy: 10, dt: 300 }), "next");
  assert.equal(swipeIntent({ dx: 80, dy: 10, dt: 300 }), "prev");
  assert.equal(swipeIntent({ dx: -60, dy: 39, dt: 600 }), "next");
});

test("short, slanted or slow movements are ignored", () => {
  assert.equal(swipeIntent({ dx: -59, dy: 0, dt: 300 }), null);
  assert.equal(swipeIntent({ dx: -80, dy: 50, dt: 300 }), null);
  assert.equal(swipeIntent({ dx: -80, dy: -40, dt: 300 }), null);
  assert.equal(swipeIntent({ dx: -80, dy: 10, dt: 900 }), null);
});

test("an upward swipe opens Libri only from the bar", () => {
  assert.equal(swipeIntent({ dx: 0, dy: -90, dt: 300, startedInBar: true }), "libri");
  assert.equal(swipeIntent({ dx: 0, dy: -90, dt: 300 }), null);
});

test("nothing happens while blocked", () => {
  assert.equal(swipeIntent({ dx: -80, dy: 10, dt: 300, blocked: true }), null);
  assert.equal(swipeIntent({ dx: 0, dy: -90, dt: 300, startedInBar: true, blocked: true }), null);
});
