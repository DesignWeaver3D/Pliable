import test from "node:test";
import assert from "node:assert/strict";
import { stripChoices, CONSTRAINT_GROUPS, CONSTRAINT_ROW_ORDER } from "../src/sketchconstraintgroups.ts";
import { allConstraintOptions } from "../src/sketchsmartdim.ts";
import { SKETCH_CONSTRAINT_KEYS } from "../src/sketchkeys.ts";

const s = { points: [{ id: 1, u: 0, v: 0 }, { id: 2, u: 5, v: 1 }], entities: [{ id: 10, type: "line", a: 1, b: 2 }], constraints: [], nextId: 20 };
const all = allConstraintOptions(s, [{ kind: "entity", id: 10 }]).map((c) => ({ label: c.option.label, enabled: c.enabled }));

test("the strict variants leave the row and become drop lists under Dimension and Horizontal / vertical", () => {
  const row = stripChoices(all);
  const labels = row.map((c) => c.label);
  for (const l of ["Horizontal distance", "Vertical distance", "Horizontal", "Vertical"]) assert.ok(!labels.includes(l), l);
  assert.equal(labels[0], "Dimension");
  assert.deepEqual(row.find((c) => c.label === "Dimension").menu.map((m) => m.label), ["Horizontal distance", "Vertical distance"]);
  assert.deepEqual(row.find((c) => c.label === "Horizontal / vertical").menu.map((m) => m.label), ["Horizontal", "Vertical"]);
  assert.ok(row.find((c) => c.label === "Horizontal / vertical").menu.every((m) => m.enabled));
});

test("every grouped option stays reachable by label and by hotkey", () => {
  const labels = all.map((c) => c.label);
  for (const l of Object.values(CONSTRAINT_GROUPS).flat()) assert.ok(labels.includes(l), l);
  for (const k of SKETCH_CONSTRAINT_KEYS) assert.ok(labels.includes(k.constraint), k.constraint);
});

test("the row runs in the owner's order, with the Radius slot after Dimension and Symmetric in the row", () => {
  const labels = stripChoices(all).map((c) => c.label);
  assert.deepEqual(labels.slice(0, 13), ["Dimension", "Radius", "Angle", "Equal", "Coincident", "Tangent / collinear", "Symmetric", "Parallel", "Perpendicular", "Horizontal / vertical", "Midpoint", "Fixed", "Lock"]);
  assert.deepEqual(labels.slice(0, 13), CONSTRAINT_ROW_ORDER);
  assert.ok(!labels.includes("Diameter"));
});

test("the Radius slot shows the last used of Radius and Diameter and lists both", () => {
  const first = stripChoices(all).find((c) => c.label === "Radius");
  assert.deepEqual(first.menu.map((m) => m.label), ["Radius", "Diameter"]);
  const row = stripChoices(all, { radius: "Diameter" });
  assert.equal(row.find((c) => c.label === "Diameter").menu.length, 2);
  assert.ok(!row.some((c) => c.label === "Radius"));
  assert.equal(row.map((c) => c.label)[1], "Diameter"); // the slot keeps its place
  assert.equal(stripChoices(all, { radius: "Bogus" })[1].label, "Radius"); // a stale choice is ignored
});

test("Point on is no row button: Coincident takes a point and a curve as well as two points", () => {
  const withPoint = { ...s, points: [...s.points, { id: 3, u: 2, v: 2 }, { id: 4, u: 3, v: 3 }] };
  const row = stripChoices(all).map((c) => c.label);
  assert.ok(!row.includes("Point on"));
  assert.ok(all.some((c) => c.label === "Point on")); // still a constraint option
  const coincident = (sel) => allConstraintOptions(withPoint, sel).find((c) => c.option.label === "Coincident");
  const pointLine = coincident([{ kind: "point", id: 3 }, { kind: "entity", id: 10 }]);
  assert.equal(pointLine.enabled, true);
  assert.equal(pointLine.option.build(withPoint, [{ kind: "point", id: 3 }, { kind: "entity", id: 10 }]).type, "point_on");
  const twoPoints = [{ kind: "point", id: 3 }, { kind: "point", id: 4 }];
  assert.equal(coincident(twoPoints).option.build(withPoint, twoPoints).type, "coincident");
  assert.equal(coincident([{ kind: "entity", id: 10 }]).enabled, false);
});
