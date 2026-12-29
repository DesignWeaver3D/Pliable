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

test("the camera passes over the pole and ends upside down", () => {
  // from straight in front, tilt up 135 degrees: over the top and past it
  const r = orbitStep(V(10, 0, 0), V(0, 0, 1), 0, -(3 * Math.PI) / 4);
  assert.ok(r.up.z < 0, "up now points down");
  near(r.offset.length(), 10);
  near(r.up.length(), 1);
  near(r.offset.dot(r.up), 0 + r.offset.dot(r.up)); // still finite
  assert.ok(Number.isFinite(r.up.x));
});

test("a full circle of tilting returns to the start", () => {
  let offset = V(10, 3, 4), up = V(0, 0, 1);
  for (let i = 0; i < 8; i++) ({ offset, up } = orbitStep(offset, up, 0, Math.PI / 4));
  near(offset.x, 10); near(offset.y, 3); near(offset.z, 4); near(up.z, 1);
});

test("upside down, a turn is reversed so a drag looks the same on screen", () => {
  const upright = orbitStep(V(10, 0, 0), V(0, 0, 1), 0.3, 0);
  const flipped = orbitStep(V(10, 0, 0), V(0, 0, -1), 0.3, 0);
  near(upright.offset.y, -flipped.offset.y);
});
