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
  assert.equal(currentOfGroup(arc, { arc: "arcrad" }), "arc3");
});
