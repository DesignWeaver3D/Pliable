import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { orbitStep, WORLD_Z, type OrbitStyle } from "./orbitmath.ts";

/** The view's controls: pan and zoom as in OrbitControls, but orbiting is free all the way around (no stop at the poles; see orbitmath.ts). The right-drag and the damping feel are unchanged: OrbitControls collects the drag as angles, this class applies them. */
export class FreeOrbitControls extends OrbitControls {
  // No initializers: OrbitControls calls update() inside its own constructor, before a subclass's fields are set, so these start undefined and update() reads them as 0.
  private pendingTheta!: number;
  private pendingPhi!: number;
  /** Turntable or trackball (the Orbit style setting); the trackball until it is set. */
  style!: OrbitStyle;

  /** Make `up` the camera's up direction (the standard views and "look from" call it with the world Z axis, so an upside-down view becomes upright). */
  setUp(up: THREE.Vector3) {
    this.object.up.copy(up);
    this.refreshFrame();
  }

  uprightView() {
    this.setUp(WORLD_Z);
  }

  /** OrbitControls keeps a rotation from the up direction to its own Y axis; it has to follow the camera's up. */
  private refreshFrame() {
    const self = this as unknown as { _quat: THREE.Quaternion; _quatInverse: THREE.Quaternion };
    self._quat.setFromUnitVectors(this.object.up, new THREE.Vector3(0, 1, 0));
    self._quatInverse.copy(self._quat).invert();
  }

  override update(deltaTime: number | null = null): boolean {
    const delta = (this as unknown as { _sphericalDelta: THREE.Spherical })._sphericalDelta;
    this.pendingTheta = (this.pendingTheta ?? 0) + delta.theta;
    this.pendingPhi = (this.pendingPhi ?? 0) + delta.phi;
    delta.theta = 0;
    delta.phi = 0;
    const share = this.enableDamping ? this.dampingFactor : 1;
    const theta = this.pendingTheta * share;
    const phi = this.pendingPhi * share;
    this.pendingTheta -= theta;
    this.pendingPhi -= phi;
    if (theta !== 0 || phi !== 0) {
      const step = orbitStep(this.object.position.clone().sub(this.target), this.object.up, theta, phi, this.style ?? "trackball");
      this.object.position.copy(this.target).add(step.offset);
      this.object.up.copy(step.up);
      this.refreshFrame();
    }
    return super.update(deltaTime);
  }
}
