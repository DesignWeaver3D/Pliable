/** The one arc primitive of the gizmos: the points of a 120 degree arc, its pixel distance from the pointer, and its hover look.
 *  The manipulator's turn arcs (manipulatorbuild.ts) and the push/pull tilt arcs (pullgizmo.ts) differ only in the parameters they
 *  pass: radius, colors and grab tolerance. */
import * as THREE from "three";
import { ARC_HALF_SPAN, ARC_REST_OPACITY, ARC_STEPS } from "./gizmostyle.ts";

/** The points of an arc of `radius` about `center`, half of `span` (radians; the usual 120 degrees) either side of `u` toward `v` (u and v are the unit vectors of its plane). */
export function arcPointsOn(center: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, radius: number, span = 2 * ARC_HALF_SPAN): THREE.Vector3[] {
  const half = span / 2;
  return Array.from({ length: ARC_STEPS + 1 }, (_, i) => {
    const a = -half + (span * i) / ARC_STEPS;
    return center.clone().addScaledVector(u, Math.cos(a) * radius).addScaledVector(v, Math.sin(a) * radius);
  });
}

/** Pixels from the pointer to a polyline given in screen coordinates (the nearest point of any segment, ends included). */
export function polylineDistance(points: readonly THREE.Vector2[], pointer: THREE.Vector2): number {
  const at = new THREE.Vector3(pointer.x, pointer.y, 0);
  let best = Infinity;
  for (let i = 0; i + 1 < points.length; i++) {
    const segment = new THREE.Line3(new THREE.Vector3(points[i].x, points[i].y, 0), new THREE.Vector3(points[i + 1].x, points[i + 1].y, 0));
    best = Math.min(best, segment.closestPointToPoint(at, true, new THREE.Vector3()).distanceTo(at));
  }
  return best;
}

/** An arc's color and opacity: full opacity while hovered or dragged, the resting opacity otherwise. */
export function styleArc(arc: THREE.Line, color: number, hot: boolean) {
  const material = arc.material as THREE.LineBasicMaterial;
  material.color.setHex(color);
  material.opacity = hot ? 1 : ARC_REST_OPACITY;
}
