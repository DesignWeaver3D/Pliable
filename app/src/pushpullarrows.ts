/** The mirrored arrow of push/pull: the face-normal arrow (the manipulator's push/pull handle) shows where a drag adds, this one starts at the same anchor and points
 *  the opposite way to show where a drag subtracts, in red. Flip swaps the roles (and so the colors). Pressing it grabs the arrow (see pushpullhit.ts and Manipulator.hit); the drag is the arrow's own, so dragging along the red arrow gives the opposite sign. */
import * as THREE from "three";
import { ARM_PX } from "./gizmostyle.ts";
import { ARROW_LENGTHS, arrowHeadGeometry, arrowLine, layOutArrow, outlinedGrip } from "./gizmoarrow.ts";
import type { Manipulator } from "./manipulator.ts";
import { arrowColors, SUBTRACT_COLOR } from "./pushpullcolors.ts";
import type { PushPullState } from "./pushpullstate.ts";

export class MirrorArrow {
  private readonly group = new THREE.Group();
  /** Set while a point is being picked (see Viewport.setGizmosHidden). */
  hidden = false;
  private readonly tip: THREE.Mesh;
  private readonly arm: THREE.Line;

  private readonly pixelSizeAt: (p: THREE.Vector3) => number;
  private readonly manipulator: Manipulator;
  private readonly state: PushPullState;

  constructor(scene: THREE.Scene, pixelSizeAt: (p: THREE.Vector3) => number, manipulator: Manipulator, state: PushPullState) {
    this.pixelSizeAt = pixelSizeAt;
    this.manipulator = manipulator;
    this.state = state;
    this.tip = outlinedGrip(arrowHeadGeometry(), SUBTRACT_COLOR);
    this.arm = arrowLine(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), SUBTRACT_COLOR);
    this.group.renderOrder = 10;
    this.group.add(this.tip, this.arm);
    this.group.visible = false;
    scene.add(this.group);
  }

  /** Per frame: follow the push/pull arrow, point the other way, and wear the color of the role Flip gives this side; the arrow itself takes its color from the same roles. */
  update() {
    const handle = this.manipulator.pushPullHandle();
    const colors = arrowColors(this.state.flip);
    this.manipulator.pushPullRest = colors.normalSide;
    this.group.visible = handle !== null && !this.hidden;
    if (!handle) return;
    const dir = new THREE.Vector3(...handle.direction).multiplyScalar(-1);
    const anchor = new THREE.Vector3(...handle.anchor);
    this.group.position.copy(anchor);
    this.group.scale.setScalar(this.pixelSizeAt(anchor) * ARM_PX);
    this.arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    this.tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    layOutArrow(this.tip, this.arm, dir, ARROW_LENGTHS.pushPull);
    (this.tip.material as THREE.MeshBasicMaterial).color.setHex(colors.oppositeSide);
    (this.arm.material as THREE.LineBasicMaterial).color.setHex(colors.oppositeSide);
  }
}
