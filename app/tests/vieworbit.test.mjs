import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { FreeOrbitControls } from "../src/vieworbit.ts";

const element = () => ({ addEventListener() {}, removeEventListener() {}, style: {}, getRootNode: () => ({ addEventListener() {}, removeEventListener() {} }), ownerDocument: { addEventListener() {}, removeEventListener() {} }, clientHeight: 600, clientWidth: 800, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) });

test("the controls start with a finite camera (OrbitControls updates inside its constructor)", () => {
  const camera = new THREE.PerspectiveCamera();
  camera.up.set(0, 0, 1);
  camera.position.set(10, 10, 10);
  const controls = new FreeOrbitControls(camera, element());
  controls.update();
  assert.ok(Number.isFinite(camera.position.x + camera.position.y + camera.position.z));
  assert.ok(Math.abs(camera.position.length() - Math.hypot(10, 10, 10)) < 1e-6);
});

test("a tilt past the pole leaves the camera finite and upside down", () => {
  const camera = new THREE.PerspectiveCamera();
  camera.up.set(0, 0, 1);
  camera.position.set(10, 0, 1);
  const controls = new FreeOrbitControls(camera, element());
  controls.enableDamping = false;
  controls._sphericalDelta.phi = -2.2; // up over the top
  controls.update();
  assert.ok(Number.isFinite(camera.position.x + camera.position.y + camera.position.z));
  assert.ok(camera.up.z < 0);
  controls.update();
  assert.ok(Number.isFinite(camera.position.x));
});
