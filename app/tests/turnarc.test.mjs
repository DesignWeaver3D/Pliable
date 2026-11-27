// The Move/Rotate turn arcs: an 80 degree arc grabbed by itself and dragged by the pointer's true angle about its axis.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { makeView } from "./gizmoharness.mjs";

console.warn = () => {};
const view = makeView();
const { Manipulator } = await import("../src/manipulator.ts");

/** The handle the core declares for a rotation about Z (anchor in the negative quadrant, the arc's middle). */
const arc = (over = {}) => ({
  param: "rz", label: "Rotate about Z", anchor: [-8, -8, 0], direction: [0.7071, -0.7071, 0], scale: 3, min: null, max: null, toggle: false,
  unit: "°", ring: [0, 0, 0, 11.3], axis: [0, 0, 1], arc: true, span: 80, value: 0, kind: "arrow", ...over,
});

function build(handles) {
  const m = new Manipulator(view.scene, () => view.camera, view.dom, view.pixelSizeAt);
  const calls = [];
  m.onDrag = (param, value, phase) => calls.push([param, value, phase]);
  m.setHandles(JSON.parse(JSON.stringify(handles)));
  m.update();
  return { m, calls };
}

test("the arc spans 80 degrees about its middle and has no grip or arrow", () => {
  const { m } = build([arc()]);
  const item = m.items[0];
  assert.equal(item.tip.visible, false);
  assert.equal(item.arm.visible, false);
  const points = item.axis.children[0].geometry.getAttribute("position");
  const angle = (i) => (Math.atan2(points.getY(i), points.getX(i)) * 180) / Math.PI;
  assert.ok(Math.abs(angle(points.count - 1) - angle(0) - 80) < 1e-6);
});

test("the arc is grabbed on itself, not off it", () => {
  const { m } = build([arc()]);
  const pts = m.items[0].axis.children[0].geometry.getAttribute("position");
  const mid = new THREE.Vector3().fromBufferAttribute(pts, 12);
  m.items[0].axis.children[0].localToWorld(mid);
  const p = m.screen(mid);
  assert.equal(m.hit({ clientX: p.x, clientY: p.y }), m.items[0]);
});

test("dragging follows the true angle about the axis, not a straight line", () => {
  const { m, calls } = build([arc()]);
  const item = m.items[0];
  const centre = new THREE.Vector3(...item.info.ring.slice(0, 3));
  const radius = view.pixelSizeAt(centre) * 110;
  const at = (deg) => m.screen(new THREE.Vector3(Math.cos((deg * Math.PI) / 180) * radius, Math.sin((deg * Math.PI) / 180) * radius, 0));
  const start = at(225);
  assert.ok(m.down({ clientX: start.x, clientY: start.y, button: 0 }));
  for (const [deg, expect] of [[245, 20], [300, 75], [440, 215], [330, 105]]) {
    const p = at(deg);
    m.move({ clientX: p.x, clientY: p.y, button: 0 });
    const last = calls[calls.length - 1];
    assert.equal(last[0], "rz");
    assert.ok(Math.abs(last[1] - expect) < 0.05, `${deg}: ${last[1]} vs ${expect}`);
  }
  m.cancel();
});

test("typed degrees are applied as the value", () => {
  const { m, calls } = build([arc({ value: 10 })]);
  const item = m.items[0];
  const centre = new THREE.Vector3(...item.info.ring.slice(0, 3));
  const radius = view.pixelSizeAt(centre) * 110;
  const p = m.screen(new THREE.Vector3(Math.cos((225 * Math.PI) / 180) * radius, Math.sin((225 * Math.PI) / 180) * radius, 0));
  m.down({ clientX: p.x, clientY: p.y, button: 0 });
  for (const key of ["4", "5"]) m.key({ key });
  m.key({ key: "Enter" });
  const last = calls[calls.length - 1];
  assert.deepEqual([last[0], last[1], last[2]], ["rz", 45, "end"]);
});

test("hovering lights the arc", () => {
  const { m } = build([arc()]);
  const pts = m.items[0].axis.children[0].geometry.getAttribute("position");
  const mid = new THREE.Vector3().fromBufferAttribute(pts, 12);
  m.items[0].axis.children[0].localToWorld(mid);
  const p = m.screen(mid);
  const rest = m.items[0].axis.children[0].material.color.getHex();
  m.hover({ clientX: p.x, clientY: p.y });
  m.update();
  assert.equal(m.items[0].axis.children[0].material.color.getHex(), 0xffffff);
  assert.equal(m.items[0].axis.children[0].material.opacity, 1);
  assert.notEqual(rest, 0xffffff);
});
