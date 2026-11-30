import test from "node:test";
import assert from "node:assert/strict";
import { offsetIds, offsetShapes, offsetStep } from "../src/sketchoffset.ts";

const plane = { origin: [0, 0, 0], normal: [0, 0, 1], xdir: [1, 0, 0] };
const curve = (id) => ({ kind: "entity", id });

test("a click on a curve adds it to the curves to offset, and a second click takes it out", () => {
  const first = offsetStep([], curve(10));
  assert.deepEqual(first, { selection: [curve(10)], commit: false });
  const second = offsetStep(first.selection, curve(11));
  assert.deepEqual(offsetIds(second.selection), [10, 11]);
  const dropped = offsetStep(second.selection, curve(10));
  assert.deepEqual(offsetIds(dropped.selection), [11]);
  assert.equal(dropped.commit, false);
});

test("a click beside the selected curves places the copy, also when it lands on a point", () => {
  assert.equal(offsetStep([curve(10)], null).commit, true);
  assert.equal(offsetStep([curve(10)], { kind: "point", id: 3 }).commit, true);
});

test("a click beside nothing only asks for curves, and selected points alone do not count", () => {
  for (const selection of [[], [{ kind: "point", id: 1 }]]) {
    const step = offsetStep(selection, null);
    assert.equal(step.commit, false);
    assert.match(step.message, /to offset first/);
    assert.deepEqual(step.selection, selection);
  }
});

test("the preview outlines come from the copy's own points, not the sketch's", () => {
  const s = { plane, points: [{ id: 1, u: 0, v: 0 }, { id: 2, u: 10, v: 0 }], entities: [{ id: 10, type: "line", a: 1, b: 2 }], constraints: [] };
  const made = {
    points: [{ id: 11, u: 0, v: 2 }, { id: 12, u: 10, v: 2 }, { id: 13, u: 5, v: 5 }],
    entities: [{ id: 14, type: "line", a: 11, b: 12 }, { id: 15, type: "circle", center: 13, radius: 1 }],
    constraints: [],
  };
  const [line, circle] = offsetShapes(s, made);
  assert.deepEqual(line, [[0, 2], [10, 2]]);
  assert.ok(circle.length > 8);
  for (const [u, v] of circle) assert.ok(Math.abs(Math.hypot(u - 5, v - 5) - 1) < 1e-9);
});
