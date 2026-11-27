/** The one arrow primitive of the gizmos: a cone head with its dark outline and a thin line, and the role table for how long
 *  each kind of arrow is. The manipulator's arrows (manipulatorbuild.ts, manipulator.ts) and the push/pull red arrow
 *  (pushpullarrows.ts) are built and laid out here. Lengths are in handle lengths (ARM_PX pixels). */
import * as THREE from "three";
import type { HandleInfo } from "./tools.ts";
import { isPushPullArrow } from "./handlemath.ts";
import { ARM_PX, ARROW_TIP_OFFSET, HANDLE_OUTLINE, MOVE_ARM_PX, OUTLINE_OPACITY, OUTLINE_SCALE, PUSH_PULL_ARM_RATIO } from "./gizmostyle.ts";

/** How long each role's arrow is, in handle lengths: the colored move arrows, the long push/pull arrow (and its red twin), every other arrow. */
export const ARROW_LENGTHS = { move: MOVE_ARM_PX / ARM_PX, pushPull: PUSH_PULL_ARM_RATIO, plain: 1 } as const;

/** The length (handle lengths) of the arrow a handle draws. */
export function arrowLength(info: Pick<HandleInfo, "kind" | "param" | "label">): number {
  return info.kind === "move" ? ARROW_LENGTHS.move : isPushPullArrow(info) ? ARROW_LENGTHS.pushPull : ARROW_LENGTHS.plain;
}

/** The cone of an arrow head. */
export const arrowHeadGeometry = () => new THREE.ConeGeometry(0.16, 0.42, 16);

/** A grip mesh with the dark outline under it (a slightly larger back-facing copy, so the grip stays visible against light surfaces). */
export function outlinedGrip(geometry: THREE.BufferGeometry, color: number): THREE.Mesh {
  const tip = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }));
  tip.renderOrder = 11;
  const outline = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: HANDLE_OUTLINE, side: THREE.BackSide, depthTest: false, transparent: true, opacity: OUTLINE_OPACITY }));
  outline.scale.setScalar(OUTLINE_SCALE);
  outline.renderOrder = 10;
  tip.add(outline);
  return tip;
}

/** The thin line of an arrow, from `from` to `to` (handle lengths), in `color`. */
export function arrowLine(from: THREE.Vector3, to: THREE.Vector3, color: number): THREE.Line {
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }));
  line.renderOrder = 10;
  return line;
}

/** Lay a long arrow out along `dir`: the line stretched to `length` handle lengths and the head at its end (the cone's point on the end of the line). */
export function layOutArrow(tip: THREE.Object3D, arm: THREE.Object3D, dir: THREE.Vector3, length: number) {
  arm.scale.setScalar(length);
  tip.position.copy(dir).multiplyScalar(length - ARROW_TIP_OFFSET);
}
