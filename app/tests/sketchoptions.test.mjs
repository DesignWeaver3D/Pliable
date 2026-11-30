import test from "node:test";
import assert from "node:assert/strict";
import { loadSketchOptions } from "../src/sketchoptions.ts";

test("automatic sketch constraints are on (snaps and shapes) when nothing is saved", () => {
  assert.equal(loadSketchOptions().auto, "shape");
});

test("a saved automatic-constraints choice still wins", () => {
  globalThis.localStorage = { getItem: () => JSON.stringify({ auto: "none" }) };
  try {
    assert.equal(loadSketchOptions().auto, "none");
  } finally {
    delete globalThis.localStorage;
  }
});

test("tool names: drawing names are off and constraint names on by default, and saved choices win", () => {
  const defaults = loadSketchOptions();
  assert.equal(defaults.drawNames, false);
  assert.equal(defaults.constraintNames, true);
  globalThis.localStorage = { getItem: () => JSON.stringify({ drawNames: true, constraintNames: false }) };
  try {
    const saved = loadSketchOptions();
    assert.equal(saved.drawNames, true);
    assert.equal(saved.constraintNames, false);
  } finally {
    delete globalThis.localStorage;
  }
});

test("the last used tool of a stacked strip slot is kept, and defaults to none", () => {
  assert.deepEqual(loadSketchOptions().stripLast, {});
  globalThis.localStorage = { getItem: () => JSON.stringify({ stripLast: { arc: "arctan" } }) };
  try {
    assert.equal(loadSketchOptions().stripLast.arc, "arctan");
  } finally {
    delete globalThis.localStorage;
  }
});
