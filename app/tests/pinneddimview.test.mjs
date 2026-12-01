import { test } from "node:test";
import assert from "node:assert/strict";
import { pinnedDimension, withPins } from "../src/pinneddimview.ts";

const entry = { id: 3, value: 40, intact: true, points: [[20, 0, 0], [-20, 0, 0]] };
const width = { kind: "linear", text: "40", points: [], edit: { kind: "face_distance", value: 40, canFlip: true } };

test("a pinned dimension is drawn between its two points with a filled pin that unpins it", () => {
  const unpinned = [];
  const dim = pinnedDimension(entry, (id) => unpinned.push(id));
  assert.equal(dim.kind, "linear");
  assert.deepEqual(dim.points, entry.points);
  assert.equal(dim.text, "40");
  assert.equal(dim.pinned, 3);
  assert.equal(dim.pin.on, true);
  dim.pin.toggle();
  assert.deepEqual(unpinned, [3]);
});

test("a pinned dimension cannot be edited in place: it only shows a value", () => {
  assert.equal(pinnedDimension(entry, () => {}).edit, undefined);
});

test("only a face distance or an edge length gets a pin, and it is off until the dimension is pinned", () => {
  const measured = [
    width,
    { kind: "linear", text: "30", points: [], edit: { kind: "edge_length", value: 30, canFlip: true } },
    { kind: "diameter", text: "Ø6", points: [], edit: { kind: "hole_diameter", value: 6, canFlip: false } },
    { kind: "linear", text: "12", points: [], editNote: "not editable" },
  ];
  const out = withPins(measured, () => {}, () => {});
  assert.deepEqual(out.map((d) => d.pin?.on), [false, false, undefined, undefined]);
  assert.deepEqual(out.map((d) => d.text), ["40", "30", "Ø6", "12"]);
});

test("the pin on a measured dimension pins it", () => {
  let pinned = 0;
  const [dim] = withPins([width], () => pinned++, () => {});
  dim.pin.toggle();
  assert.equal(pinned, 1);
});

test("a measured dimension that is already pinned has a filled pin that unpins that dimension, and stays editable", () => {
  const unpinned = [];
  const [dim] = withPins([{ ...width, pinned: 7 }], () => {}, (id) => unpinned.push(id));
  assert.equal(dim.pin.on, true);
  assert.equal(dim.edit.kind, "face_distance");
  dim.pin.toggle();
  assert.deepEqual(unpinned, [7]);
});
