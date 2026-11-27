// Pick base point and Pick destination point of Move/Rotate/Scale: one click each, no base marker, no guide line.
import test from "node:test";
import assert from "node:assert/strict";

const made = [];
class El {
  constructor() { this.style = {}; this.listeners = {}; this.textContent = ""; this.title = ""; this.value = ""; made.push(this); }
  addEventListener(n, fn) { this.listeners[n] = fn; }
  before() {}
  append() {}
}
globalThis.document = { createElement: () => new El() };
const { moveVectorPicks } = await import("../src/toolformplace.ts");

function form() {
  const calls = { pick: [], base: [], preview: 0 };
  const inputs = Object.fromEntries(["dx", "dy", "dz", "pivot", "px", "py", "pz"].map((k) => [k, { value: "0", style: {}, classList: { toggle() {}, add() {}, remove() {} }, setCustomValidity() {}, title: "" }]));
  const f = {
    tool: { moveVector: ["dx", "dy", "dz"] }, inputs, rowOf: { dx: new El() }, buttons: new El(), baseNow: null,
    host: { pickPoint: async (options) => (calls.pick.push(options), [10, 20, 30]), showBase: (p) => calls.base.push(p), gizmoCenter: () => [5, 5, 5] },
    isOpen: () => true, preview: () => calls.preview++,
  };
  made.length = 0;
  moveVectorPicks(f);
  const button = (text) => made.find((e) => e.textContent === text);
  return { f, calls, inputs, button };
}

test("Pick base point is one click: it sets the pivot, draws no marker and arms no destination pick", async () => {
  const { f, calls, inputs, button } = form();
  await button("Pick base point").listeners.click();
  assert.equal(calls.pick.length, 1); // one pick, nothing chained
  assert.deepEqual(calls.base, []); // no base marker for this tool
  assert.equal(inputs.pivot.value, "1");
  assert.deepEqual([inputs.px.value, inputs.py.value, inputs.pz.value], ["10", "20", "30"]);
  assert.deepEqual(f.baseNow(), [10, 20, 30]);
  assert.ok(calls.preview >= 1); // the gizmo relocates at once
});

test("Pick destination point asks for a plain pick (no from point, so no marker or guide line) and fills the move", async () => {
  const { calls, inputs, button } = form();
  await button("Pick destination point").listeners.click();
  assert.deepEqual(calls.pick, [undefined]);
  assert.deepEqual(calls.base, []);
  assert.deepEqual([inputs.dx.value, inputs.dy.value, inputs.dz.value], ["5", "15", "25"]); // from the gizmo center (5, 5, 5)
});

test("Clear base point goes back to the body's center", async () => {
  const { f, inputs, button } = form();
  await button("Pick base point").listeners.click();
  button("Clear base point").listeners.click();
  assert.equal(inputs.pivot.value, "0");
  assert.equal(f.baseNow(), null);
});
