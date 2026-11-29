// The Move/Rotate/Scale gizmo's scale cubes: axis colors on the negative side, a fixed screen distance, shift or ctrl multi-select, the uniform cube,
// hiding, and the tool listing and search.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { makeView } from "./gizmoharness.mjs";

console.warn = () => {};
const view = makeView();
const { Manipulator } = await import("../src/manipulator.ts");
const { handleColors } = await import("../src/handlemath.ts");
const { ScaleSelection } = await import("../src/gizmoscale.ts");
const { withoutHelpers, TOOL_GROUPS } = await import("../src/layout.ts");
const { searchItems, toolKeywords } = await import("../src/search.ts");
const { AXIS_COLORS } = await import("../src/axes.ts");

const cube = (param, label, dir, over = {}) => ({
  param, label, anchor: [0, 0, 0], direction: dir, scale: 0.1, min: 1e-3, max: 1e3, toggle: false, unit: "x", kind: "scale", value: 1, radial: [0, 0, 0, 115], ...over,
});
const CUBES = [cube("sx", "Scale X", [-1, 0, 0]), cube("sy", "Scale Y", [0, -1, 0]), cube("sz", "Scale Z", [0, 0, -1]), cube("su", "Scale all", [0.577, 0.577, 0.577], { radial: [0, 0, 0, 0] })];

function build(handles = CUBES) {
  const m = new Manipulator(view.scene, () => view.camera, view.dom, view.pixelSizeAt);
  const calls = [];
  m.onDrag = (param, value, phase, _x, _y, linked) => calls.push({ param, value, phase, linked });
  m.setHandles(JSON.parse(JSON.stringify(handles)));
  m.update();
  return { m, calls };
}
const press = (p, extra = {}) => ({ clientX: p.x, clientY: p.y, button: 0, ...extra });
const at = (m, i) => m.screen(new THREE.Vector3(...m.items[i].info.anchor));

test("axis cubes wear their axis colors, the uniform cube stays neutral", () => {
  const colors = CUBES.map((c) => handleColors(c).rest);
  assert.deepEqual(colors.slice(0, 3), [AXIS_COLORS.x, AXIS_COLORS.y, AXIS_COLORS.z]);
  assert.equal(colors[3], 0xc8ccd4);
  assert.equal(handleColors({ kind: "resize", direction: [1, 0, 0] }).rest, 0xc8ccd4); // every other cube stays uncolored
});

test("an axis cube sits a fixed screen distance out on the negative side; the uniform cube sits on the center", () => {
  const { m } = build();
  const centre = new THREE.Vector3();
  const px = (i) => m.screen(new THREE.Vector3(...m.items[i].info.anchor)).distanceTo(m.screen(centre));
  assert.ok(m.items[0].info.anchor[0] < 0 && m.items[1].info.anchor[1] < 0 && m.items[2].info.anchor[2] < 0);
  for (const i of [0, 1, 2]) assert.ok(px(i) > 50 && px(i) < 140, `${i}: ${px(i)}`);
  assert.deepEqual(m.items[3].info.anchor.map((v) => Math.abs(v) < 1e-9), [true, true, true]);
  assert.equal(m.items[3].arm.visible, false);
  assert.ok(m.items[3].tip.scale.x > m.items[0].tip.scale.x);
});

test("dragging an axis cube outward scales only that axis, following the pointer", () => {
  const { m, calls } = build();
  const p = at(m, 0);
  assert.equal(m.hit(press(p)), m.items[0]);
  assert.ok(m.down(press(p)));
  const out = m.screen(new THREE.Vector3(...m.items[0].info.anchor).multiplyScalar(2)); // twice as far from the center
  m.move(press(out));
  const last = calls[calls.length - 1];
  assert.equal(last.param, "sx");
  assert.ok(Math.abs(last.value - 2) < 0.05, String(last.value));
  assert.deepEqual(last.linked, {});
  m.cancel();
});

test("picking two cubes with Shift or Ctrl shows one grip between them that scales both; the cubes themselves stay single-axis", () => {
  const { m, calls } = build([CUBES[0], CUBES[1], CUBES[2], CUBES[3]].map((c, i) => (i === 1 ? { ...c, value: 2 } : c)));
  const a = at(m, 0), b = at(m, 1);
  m.down(press(a));
  m.up(press(a)); // a plain click picks the cube
  assert.ok(m.scaleSelection.has("sx"));
  assert.equal(m.items.length, 4); // one picked cube: no grip yet
  m.down(press(b, { shiftKey: true }));
  m.up(press(b, { shiftKey: true }));
  assert.ok(m.scaleSelection.has("sx") && m.scaleSelection.has("sy"));
  assert.equal(calls.length, 0); // clicking changes no value
  m.update();
  const grip = m.items.find((i) => i.info.together);
  assert.ok(grip, "a grip appears");
  assert.equal(m.items.length, 5);
  // it sits at the midpoint between the two cubes, neutral
  const mid = new THREE.Vector3(...m.items[0].info.anchor).add(new THREE.Vector3(...m.items[1].info.anchor)).multiplyScalar(0.5);
  assert.ok(new THREE.Vector3(...grip.info.anchor).distanceTo(mid) < 1e-6);
  assert.equal(handleColors(grip.info).rest, 0xc8ccd4);
  // dragging a picked cube is still a single-axis scale
  m.down(press(a));
  m.move(press(m.screen(new THREE.Vector3(...m.items[0].info.anchor).multiplyScalar(1.5))));
  assert.deepEqual(calls[calls.length - 1].linked, {});
  m.cancel();
  // dragging the grip scales both by the same ratio and the cubes move with it
  const g = m.screen(new THREE.Vector3(...grip.info.anchor));
  assert.equal(m.hit(press(g)), grip);
  m.down(press(g));
  m.move(press(m.screen(new THREE.Vector3(...grip.info.anchor).multiplyScalar(1.5))));
  m.update();
  const last = calls[calls.length - 1];
  assert.equal(last.param, "sx");
  const ratio = last.value / 1;
  assert.ok(ratio > 1.4 && ratio < 1.6, String(ratio));
  assert.ok(Math.abs(last.linked.sy - 2 * ratio) < 1e-9);
  assert.equal(last.linked.sz, undefined);
  assert.ok(m.items[0].travel > 0 && m.items[1].travel > 0, "the picked cubes follow the grip");
  m.cancel();
  m.update();
  assert.equal(m.items[0].travel, 0);
  // Escape lets go of the picks and removes the grip
  assert.equal(m.escape(), true);
  assert.equal(m.scaleSelection.size, 0);
  assert.ok(!m.items.some((i) => i.info.together));
  assert.equal(m.escape(), false);
  // a plain press on a cube outside the picked ones starts over with it alone
  m.down(press(at(m, 2)));
  m.up(press(at(m, 2)));
  assert.ok(m.scaleSelection.has("sz") && m.scaleSelection.size === 1);
});

test("Ctrl+click takes a picked cube out again", () => {
  const sel = new ScaleSelection();
  sel.click("sx", false);
  sel.click("sy", true);
  sel.click("sy", true);
  assert.ok(sel.has("sx") && !sel.has("sy"));
});

test("the uniform cube sets the all-axes factor", () => {
  const { m, calls } = build();
  const p = at(m, 3);
  assert.equal(m.hit(press(p)), m.items[3]);
  m.down(press(p));
  m.move(press({ x: p.x + 40, y: p.y - 40 }));
  assert.equal(calls[calls.length - 1].param, "su");
  assert.notEqual(calls[calls.length - 1].value, 1);
  m.cancel();
});

test("typed factors apply", () => {
  const { m, calls } = build();
  m.down(press(at(m, 1)));
  for (const key of ["2", ".", "5"]) m.key({ key });
  m.key({ key: "Enter" });
  const last = calls[calls.length - 1];
  assert.deepEqual([last.param, last.value, last.phase], ["sy", 2.5, "end"]);
});

test("hiding the cubes removes them and showing brings them back", () => {
  const { m } = build([...CUBES, { param: "dx", label: "Move X", anchor: [10, 0, 0], direction: [1, 0, 0], scale: 1, min: null, max: null, toggle: false, unit: "mm", kind: "move", value: 0 }]);
  assert.equal(m.items.length, 5);
  m.setScaleShown(false);
  assert.deepEqual(m.items.map((i) => i.info.param), ["dx"]);
  m.setScaleShown(true);
  assert.equal(m.items.length, 5);
});

test("Move/Rotate/Scale has the one button and search finds it for scale words", () => {
  const tools = ["move_body", "scale_body", "push_pull"].map((id) => ({ id, label: id === "move_body" ? "Move/Rotate/Scale" : id }));
  assert.deepEqual(withoutHelpers(tools).map((t) => t.id), ["move_body", "push_pull"]);
  assert.ok(!TOOL_GROUPS.flatMap((g) => g.tools).includes("scale_body"));
  const entries = withoutHelpers(tools).map((t) => ({ label: t.label, scope: "tool", keywords: toolKeywords(t.id) }));
  for (const word of ["scale", "resize", "enlarge", "shrink", "rotate", "move"]) assert.ok(searchItems(entries, word).some((e) => e.label === "Move/Rotate/Scale"), word);
});

test("at rest a scale cube keeps a positive gap from every turn arc", async () => {
  const { TURN_ARC_RADIUS_PX, SCALE_REF_PX, ARM_PX } = await import("../src/gizmostyle.ts");
  const half = 0.15 * ARM_PX * 1.3; // half a cube at its largest (dragged) size, in pixels
  const arcSpan = [5, 85]; // degrees from the axis a cube sits on, in the plane of the arc beside it (80 degrees, 5 clear of each axis)
  let gap = Infinity;
  for (let a = arcSpan[0]; a <= arcSpan[1]; a += 0.5) {
    const r = (a * Math.PI) / 180;
    gap = Math.min(gap, Math.hypot(TURN_ARC_RADIUS_PX * Math.cos(r) - SCALE_REF_PX, TURN_ARC_RADIUS_PX * Math.sin(r)) - half);
  }
  assert.ok(gap > 10, `gap ${gap}`);
  assert.ok(SCALE_REF_PX > 80, "the cubes sit past the move arrows' tips");
});
