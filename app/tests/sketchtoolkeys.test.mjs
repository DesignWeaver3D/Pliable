import test from "node:test";
import assert from "node:assert/strict";
import { SKETCH_TOOL_KEYS, nextToolForKey } from "../src/sketchtoolkeys.ts";

const arc = SKETCH_TOOL_KEYS.find((k) => k.id === "sketch.tool.arc");

test("the arc key starts with the three-point arc and steps through the arc tools", () => {
  assert.equal(nextToolForKey(arc, "select"), "arc3");
  assert.equal(nextToolForKey(arc, "line"), "arc3");
  const seen = ["arc3"];
  for (let i = 0; i < arc.tools.length; i++) seen.push(nextToolForKey(arc, seen[seen.length - 1]));
  assert.deepEqual(seen.slice(0, arc.tools.length), arc.tools);
  assert.equal(seen[arc.tools.length], "arc3"); // wraps around
});

test("the line key arms the line tool", () => {
  const line = SKETCH_TOOL_KEYS.find((k) => k.id === "sketch.tool.line");
  assert.equal(nextToolForKey(line, "select"), "line");
});
