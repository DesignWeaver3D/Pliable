// Alt-drag copy on the Move/Rotate/Scale gizmo.
import test from "node:test";
import assert from "node:assert/strict";
import { makeView } from "./gizmoharness.mjs";

console.warn = () => {};
const view = makeView();
const { Manipulator } = await import("../src/manipulator.ts");
const { altCopyApplies, altAtPress, GIZMO_PARAMS } = await import("../src/altcopy.ts");
const { hintItems } = await import("../src/hints.ts");

test("Alt copy applies only to Move/Rotate/Scale handles when the Apply to row shows", () => {
  for (const param of GIZMO_PARAMS) assert.equal(altCopyApplies({ param }, "move_body", true), true, param);
  assert.equal(altCopyApplies({ param: "dx" }, "move_body", false), false); // edges, vertices, kept sketches, several bodies and nothing selected
  assert.equal(altCopyApplies({ param: "dx" }, "push_pull", true), false); // another tool
  assert.equal(altCopyApplies({ param: "distance" }, "move_body", true), false); // not one of its handles
  assert.equal(altCopyApplies(null, "move_body", true), false);
  assert.equal(altCopyApplies({ param: "dx" }, null, true), false); // no tool open
});

test("Alt is read at the press only", () => {
  assert.equal(altAtPress(true, true), true);
  assert.equal(altAtPress(false, true), false); // not held as the drag starts
  assert.equal(altAtPress(true, false), false);
});

const arrow = { param: "dx", label: "Move X", anchor: [0, 0, 0], direction: [1, 0, 0], scale: 1, min: null, max: null, toggle: false, unit: "mm", kind: "move", value: 0 };
function build(applies) {
  const m = new Manipulator(view.scene, () => view.camera, view.dom, view.pixelSizeAt);
  m.onDrag = () => {};
  const started = [];
  m.altCopy = { applies: (info) => applies && altCopyApplies(info, "move_body", true), start: () => started.push(1) };
  m.setHandles([arrow]);
  m.update();
  return { m, started };
}
const press = (p, altKey) => ({ clientX: p.x, clientY: p.y, button: 0, altKey });

function grabPoint(m) {
  const item = m.items[0];
  const tip = m.tipPoint(item);
  const far = tip.clone().set(tip.x + m.pixelSizeAt(tip) * 34 * 2.2, tip.y, tip.z); // on the arrowhead, 80 px from the anchor
  return m.screen(far);
}

test("a press with Alt on a gizmo handle starts a copy; a plain press does not", () => {
  let { m, started } = build(true);
  assert.ok(m.down(press(grabPoint(m), true)));
  assert.equal(started.length, 1);
  m.cancel();
  ({ m, started } = build(true));
  assert.ok(m.down(press(grabPoint(m), false)));
  assert.equal(started.length, 0);
  m.cancel();
});

test("Alt does nothing when the rule does not apply, and Alt during a drag changes nothing", () => {
  let { m, started } = build(false);
  assert.ok(m.down(press(grabPoint(m), true)));
  assert.equal(started.length, 0);
  m.cancel();
  ({ m, started } = build(true));
  m.down(press(grabPoint(m), false));
  m.move({ clientX: 10, clientY: 10, button: 0, altKey: true }); // Alt pressed after the drag started
  m.up({ clientX: 10, clientY: 10, button: 0, altKey: false });
  assert.equal(started.length, 0);
});

test("the hint line says Alt: copy while Alt is down over a gizmo handle", () => {
  const ctx = { dragging: false, sketch: false, hasSelection: true, gizmoCopy: true };
  assert.deepEqual(hintItems(ctx, { ctrl: false, alt: true, shift: false }, () => ""), [{ keys: "Alt", text: "copy" }]);
  assert.notDeepEqual(hintItems({ ...ctx, gizmoCopy: false }, { ctrl: false, alt: true, shift: false }, () => ""), [{ keys: "Alt", text: "copy" }]);
  assert.deepEqual(hintItems(ctx, { ctrl: false, alt: false, shift: false }, () => ""), []);
});
