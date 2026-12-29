/** Orbit of the camera about its target in two styles. A trackball turns about the screen's vertical axis (so the horizon rolls when the view is tilted) and has no stop at the poles: the camera may pass over the top and turn upside down. A turntable turns about the world Z axis, keeps the horizon level and stops just short of straight up and straight down. Tilting is about the screen's right axis. Pure functions on three.js vectors, so they run without a browser. */
import * as THREE from "three";

export type OrbitStyle = "turntable" | "trackball";

export const WORLD_Z = new THREE.Vector3(0, 0, 1);
const POLE_MARGIN = 1e-4; // how close to straight up or down a turntable gets (radians)

/** The new camera position (relative to the target) and up direction after turning `theta` and tilting `phi` away from the up direction (positive phi moves the camera down, as the spherical angle does). The turntable starts from an upright view and clamps the tilt before the poles. */
export function orbitStep(offset: THREE.Vector3, up: THREE.Vector3, theta: number, phi: number, style: OrbitStyle = "turntable"): { offset: THREE.Vector3; up: THREE.Vector3 } {
  const o = offset.clone();
  const u = style === "turntable" ? WORLD_Z.clone() : up.clone().normalize(); // a turntable view is always upright
  if (style === "turntable" && phi !== 0 && o.lengthSq() > 0) {
    const polar = Math.acos(Math.min(1, Math.max(-1, o.z / o.length())));
    phi = Math.min(Math.PI - POLE_MARGIN, Math.max(POLE_MARGIN, polar + phi)) - polar;
  }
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
    o.applyAxisAngle(WORLD_Z, theta);
  }
  return { offset: o, up: u.normalize() };
}
