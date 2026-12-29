/** Free orbit of the camera about its target, with no stop at the poles (the camera may pass over the top and turn upside down). Two styles: a turntable turns about the world Z axis, a trackball turns about the screen's vertical axis (so the horizon rolls when the view is tilted). Tilting is about the screen's right axis in both. Pure functions on three.js vectors, so they run without a browser. */
import * as THREE from "three";

export type OrbitStyle = "turntable" | "trackball";

export const WORLD_Z = new THREE.Vector3(0, 0, 1);

/** The new camera position (relative to the target) and up direction after turning `theta` about world Z and tilting `phi` away from the up direction (positive phi moves the camera down, as the spherical angle does). With the turntable, when the camera is upside down (up.z < 0) the turn is reversed so a drag to the right still moves the model the same way on screen. */
export function orbitStep(offset: THREE.Vector3, up: THREE.Vector3, theta: number, phi: number, style: OrbitStyle = "turntable"): { offset: THREE.Vector3; up: THREE.Vector3 } {
  const o = offset.clone();
  const u = up.clone().normalize();
  if (phi !== 0 && o.lengthSq() > 0) {
    const right = new THREE.Vector3().crossVectors(o.clone().negate(), u);
    if (right.lengthSq() > 1e-18) {
      right.normalize();
      o.applyAxisAngle(right, phi);
      u.applyAxisAngle(right, phi);
    }
  }
  if (theta !== 0 && style === "trackball") {
    o.applyAxisAngle(u, theta); // about the screen's vertical axis: the up direction stays
  } else if (theta !== 0) {
    const turn = u.z < 0 ? -theta : theta;
    o.applyAxisAngle(WORLD_Z, turn);
    u.applyAxisAngle(WORLD_Z, turn);
  }
  return { offset: o, up: u.normalize() };
}
