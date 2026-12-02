import { test } from "node:test";
import assert from "node:assert/strict";
import { createPinnedDims } from "../src/pinneddimwire.ts";

const entry = { id: 3, kind: "distance", value: 40, intact: true, points: [[20, 0, 0], [-20, 0, 0]] };

function wired(hidden = false) {
  const sent = [];
  let extra = [];
  const pins = createPinnedDims({ overlay: { setExtra: (dims) => (extra = dims) }, request: (kind, args) => sent.push({ kind, args }), selection: () => ({ edges: [7] }), hidden: () => hidden });
  return { pins, sent, extra: () => extra };
}

test("unpinning names the dimension as pin_id, never as id or type, which belong to the request itself", () => {
  const { pins, sent, extra } = wired();
  pins.onPinned([entry]);
  extra()[0].pin.toggle();
  assert.deepEqual(sent, [{ kind: "pin_remove", args: { pin_id: 3 } }]);
});

test("pinning a measured dimension sends the selection", () => {
  const { pins, sent } = wired();
  const [dim] = pins.decorateMeasured([{ kind: "linear", text: "30", points: [], pinnable: true, edit: { kind: "edge_length", value: 30, canFlip: true } }]);
  dim.pin.toggle();
  assert.deepEqual(sent, [{ kind: "pin_add", args: { selection: { edges: [7] } } }]);
});

test("a pinned dimension whose face is gone is not drawn", () => {
  const { pins, extra } = wired();
  pins.onPinned([entry, { ...entry, id: 4, intact: false }]);
  assert.deepEqual(extra().map((d) => d.pinned), [3]);
});

test("no pinned dimension is drawn while they are hidden", () => {
  const { pins, extra } = wired(true);
  pins.onPinned([entry]);
  assert.deepEqual(extra(), []);
});
