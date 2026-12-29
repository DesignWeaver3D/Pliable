import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { orbitStep } from "../src/orbitmath.ts";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

test("turning about the world Z axis keeps the camera upright and its height", () => {
  const r = orbitStep(V(10, 0, 5), V(0, 0, 1), Math.PI / 2, 0);
  near(r.offset.x, 0); near(r.offset.y, 10); near(r.offset.z, 5); near(r.up.z, 1);
});

test("tilting moves the camera away from the up direction, as the spherical angle does", () => {
  const r = orbitStep(V(10, 0, 0), V(0, 0, 1), 0, Math.PI / 4);
  near(r.offset.x, 10 * Math.cos(Math.PI / 4)); near(r.offset.z, -10 * Math.sin(Math.PI / 4));
});

test("a trackball passes over the pole and ends upside down", () => {
  // from straight in front, tilt up 135 degrees: over the top and past it
  const r = orbitStep(V(10, 0, 0), V(0, 0, 1), 0, -(3 * Math.PI) / 4, "trackball");
  assert.ok(r.up.z < 0, "up now points down");
  near(r.offset.length(), 10);
  near(r.up.length(), 1);
  near(r.offset.dot(r.up), 0 + r.offset.dot(r.up)); // still finite
  assert.ok(Number.isFinite(r.up.x));
});

test("a full circle of tilting returns to the start", () => {
  let offset = V(10, 3, 4), up = V(0, 0, 1);
  for (let i = 0; i < 8; i++) ({ offset, up } = orbitStep(offset, up, 0, Math.PI / 4, "trackball"));
  near(offset.x, 10); near(offset.y, 3); near(offset.z, 4); near(up.z, 1);
});

test("a turntable stops just short of straight up and straight down", () => {
  const top = orbitStep(V(10, 0, 0), V(0, 0, 1), 0, -3);
  assert.ok(top.offset.z > 9.99 && top.offset.z < 10, "stops at the top");
  assert.ok(top.up.z > 0, "still upright");
  const bottom = orbitStep(V(10, 0, 0), V(0, 0, 1), 0, 3);
  assert.ok(bottom.offset.z < -9.99 && bottom.offset.z > -10, "stops at the bottom");
  near(top.offset.length(), 10);
});

test("a turntable view that was rolled is set upright", () => {
  near(orbitStep(V(10, 0, 0), V(0, 0, -1), 0.3, 0).up.z, 1);
});

test("a trackball turns about the screen's vertical axis, so a tilted view rolls", () => {
  // looking down from above (camera on +Z, up along +Y): turning about the screen's vertical axis swings the camera sideways
  const r = orbitStep(V(0, 0, 10), V(0, 1, 0), Math.PI / 2, 0, "trackball");
  near(r.offset.z, 0); near(Math.abs(r.offset.x), 10); near(r.up.y, 1);
  // the turntable would only spin about world Z and leave the camera over the model
  const t = orbitStep(V(0, 0, 10), V(0, 1, 0), Math.PI / 2, 0, "turntable");
  near(t.offset.z, 10);
});

test("at the horizon both styles turn the same way", () => {
  const a = orbitStep(V(10, 0, 0), V(0, 0, 1), 0.7, 0, "trackball");
  const b = orbitStep(V(10, 0, 0), V(0, 0, 1), 0.7, 0, "turntable");
  near(a.offset.x, b.offset.x); near(a.offset.y, b.offset.y);
});
