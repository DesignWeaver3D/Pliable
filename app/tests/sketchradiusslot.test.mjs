import test from "node:test";
import assert from "node:assert/strict";
import { chooseConstraint } from "../src/sketchconstrain.ts";

const s = { points: [{ id: 1, u: 0, v: 0 }, { id: 2, u: 5, v: 1 }], entities: [{ id: 10, type: "line", a: 1, b: 2 }], constraints: [], nextId: 20 };

test("choosing Diameter through the real handler makes it the Radius slot's saved button", () => {
  const messages = [];
  let saved = 0;
  let redraws = 0;
  const mode = { s, selection: [{ kind: "entity", id: 10 }], options: { stripLast: {} }, saveOptions: () => saved++, onToolChange: () => redraws++, host: { status: (t) => messages.push(t) } };
  chooseConstraint(mode, "Diameter"); // a line does not fit: a warning, but the slot still remembers the pick
  assert.equal(mode.options.stripLast.radius, "Diameter");
  assert.equal(saved, 1);
  assert.equal(redraws, 1);
  assert.match(messages[0], /Diameter does not fit/);
  chooseConstraint(mode, "Diameter");
  assert.equal(saved, 1); // unchanged: nothing saved again
  chooseConstraint(mode, "Equal");
  assert.equal(mode.options.stripLast.equal, undefined);
});

import { pressSlotKey } from "../src/sketchslotkey.ts";
import { undoStep } from "../src/sketchundo.ts";

function circleMode() {
  const mode = {
    s: { plane: { origin: [0, 0, 0], normal: [0, 0, 1], xdir: [1, 0, 0] }, points: [{ id: 1, u: 0, v: 0 }], entities: [{ id: 10, type: "circle", center: 1, radius: 3 }], constraints: [], nextId: 20 },
    undoStack: [], redoStack: [], selection: [{ kind: "entity", id: 10 }], failed: new Set(), active: false, statuses: [], afterDrawn: 0, trimCandidates: new Set(), chain: [], boxSelection: null, selectedDimensions: new Set(), viewport: { manipulator: { clear() {}, setHandles() {} } }, plane: { setFromNormalAndCoplanarPoint() {} }, grid: null, group: { add() {}, remove() {} },
    options: { stripLast: {} }, saved: 0, saveOptions() { this.saved++; }, onToolChange() {},
    host: { status(text) { mode.statuses.push(text); } },
    solver: { async resolve() { return true; } },
    lastPointer: { x: 0, y: 0 }, planeUV: () => null, pixelAt: () => 1, afterDraw() { mode.afterDrawn++; },
  };
  return mode;
}
const dims = (mode) => mode.s.constraints.map((c) => c.type);

test("the Radius key applies the last used member, and pressed again swaps it as one undo step per press", async () => {
  const mode = circleMode();
  await pressSlotKey(mode, "Radius");
  assert.deepEqual(dims(mode), ["radius"]);
  await pressSlotKey(mode, "Radius"); // nothing else done, nothing selected any more: replaces
  assert.deepEqual(dims(mode), ["diameter"]);
  assert.equal(mode.options.stripLast.radius, "Diameter");
  assert.equal(mode.undoStack.length, 2);
  await pressSlotKey(mode, "Radius");
  assert.deepEqual(dims(mode), ["radius"]);
  assert.equal(mode.options.stripLast.radius, "Radius");
  assert.equal(mode.undoStack.length, 3);
  undoStep(mode, "undo"); // one press undone: back to the diameter
  assert.deepEqual(dims(mode), ["diameter"]);
});

test("after another edit the Radius key makes a fresh dimension instead of swapping", async () => {
  const mode = circleMode();
  await pressSlotKey(mode, "Radius");
  mode.s.points.push({ id: 5, u: 9, v: 9 }); // something else was done in between
  mode.selection = [{ kind: "entity", id: 10 }];
  mode.options.stripLast.radius = "Radius";
  await pressSlotKey(mode, "Radius");
  assert.deepEqual(dims(mode), ["radius", "radius"]);
});

test("the Radius key starts with the remembered Diameter", async () => {
  const mode = circleMode();
  mode.options.stripLast.radius = "Diameter";
  await pressSlotKey(mode, "Radius");
  assert.deepEqual(dims(mode), ["diameter"]);
});
