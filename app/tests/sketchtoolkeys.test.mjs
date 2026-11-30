import test from "node:test";
import assert from "node:assert/strict";
import { SKETCH_TOOL_KEYS, nextToolForKey } from "../src/sketchtoolkeys.ts";

const arc = SKETCH_TOOL_KEYS.find((k) => k.id === "sketch.tool.arc");

test("the arc key arms the last used arc tool, then steps through the four arc tools", () => {
  assert.deepEqual(arc.tools, ["arc3", "arc", "arctan", "tanarc"]);
  assert.equal(nextToolForKey(arc, "select"), "arc3");
  assert.equal(nextToolForKey(arc, "line", "arctan"), "arctan");
  assert.equal(nextToolForKey(arc, "select", "circle"), "arc3"); // a last tool outside the list is ignored
  const seen = ["arc3"];
  for (let i = 0; i < arc.tools.length; i++) seen.push(nextToolForKey(arc, seen[seen.length - 1], "tanarc"));
  assert.deepEqual(seen.slice(0, arc.tools.length), arc.tools);
  assert.equal(seen[arc.tools.length], "arc3"); // wraps around
});

test("the line key arms the line tool", () => {
  const line = SKETCH_TOOL_KEYS.find((k) => k.id === "sketch.tool.line");
  assert.equal(nextToolForKey(line, "select"), "line");
});

test("the circle and rectangle keys arm the last used tool of their slot and step through its tools", () => {
  const circle = SKETCH_TOOL_KEYS.find((k) => k.id === "sketch.tool.circle");
  const rect = SKETCH_TOOL_KEYS.find((k) => k.id === "sketch.tool.rectangle");
  assert.deepEqual(circle.defaults, ["C"]);
  assert.deepEqual(rect.defaults, ["R"]);
  assert.deepEqual(circle.tools, ["circle", "circle3", "tancircle"]);
  assert.deepEqual(rect.tools, ["rectangle", "rectcentre"]);
  assert.equal(nextToolForKey(circle, "select", "tancircle"), "tancircle");
  assert.equal(nextToolForKey(circle, "circle"), "circle3");
  assert.equal(nextToolForKey(circle, "tancircle"), "circle");
  assert.equal(nextToolForKey(rect, "line", "rectcentre"), "rectcentre");
  assert.equal(nextToolForKey(rect, "rectcentre"), "rectangle");
});
