import test from "node:test";
import assert from "node:assert/strict";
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
