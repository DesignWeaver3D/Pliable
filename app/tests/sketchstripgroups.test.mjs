import test from "node:test";
import assert from "node:assert/strict";
import { SKETCH_TOOLS } from "../src/sketchtypes.ts";
import { STRIP_GROUPS, currentOfGroup, groupOfTool } from "../src/sketchstripgroups.ts";

const arc = STRIP_GROUPS.find((g) => g.id === "arc");

test("the arc slot stacks the four arc tools and defaults to 3P Arc", () => {
  assert.deepEqual(arc.tools, ["arc3", "arc", "arctan", "tanarc"]);
  assert.equal(currentOfGroup(arc, {}), "arc3");
  assert.equal(groupOfTool("arctan"), arc);
  assert.equal(groupOfTool("line"), undefined);
});

test("the slot's current tool is the last used one, ignoring a stale id", () => {
  assert.equal(currentOfGroup(arc, { arc: "tanarc" }), "tanarc");
  assert.equal(currentOfGroup(arc, { arc: "line" }), "arc3");
});

test("the rectangle and circle slots stack their tools and default to the first", () => {
  const rect = STRIP_GROUPS.find((g) => g.id === "rectangle");
  const circle = STRIP_GROUPS.find((g) => g.id === "circle");
  assert.deepEqual(rect.tools, ["rectangle", "rectcentre"]);
  assert.deepEqual(circle.tools, ["circle", "circle3", "tancircle"]);
  assert.equal(currentOfGroup(rect, {}), "rectangle");
  assert.equal(currentOfGroup(circle, { circle: "tancircle", arc: "arc" }), "tancircle");
  assert.equal(groupOfTool("rectcentre"), rect);
  assert.equal(groupOfTool("circle3"), circle);
  assert.equal(groupOfTool("slot"), undefined);
});

test("the strip runs Select, lines and curves, shapes, then editing tools, each slot standing where its first tool is", () => {
  const strip = [];
  for (const t of SKETCH_TOOLS) {
    const g = groupOfTool(t.id);
    if (!g) strip.push(t.id);
    else if (!strip.includes(g.id)) strip.push(g.id);
  }
  assert.deepEqual(strip, ["select", "line", "arc", "ellarc", "spline", "point", "rectangle", "circle", "ellipse", "slot", "polygon", "fillet", "chamfer", "offset", "trim", "extend", "split"]);
});
