/** The true-angle rotation drag shared by the gizmos that turn about an axis: where a pointer ray meets the plane of the ring,
 *  as an angle round the axis from a starting direction. The pie grip uses it (piegizmo.ts, pieAngleAt); the Move/Rotate turn arcs (those with a span)
 *  use it too (manipulatordrag.ts travelAt); the edge form's arc and the other rings still drag along their tangent line, which this does not replace. */
import * as THREE from "three";

/** The angle (degrees, the nearest turn to `previous`) at which the ray from `origin` along `direction` meets the plane through `centre` square to `axis`,
 *  measured round `axis` from `start` (a vector in that plane, from the centre); null when the ray runs along the plane. */
export function angleAboutAxis(centre: THREE.Vector3, axis: THREE.Vector3, start: THREE.Vector3, origin: THREE.Vector3, direction: THREE.Vector3, previous: number): number | null {
  const point = rayPlanePoint(centre, axis, origin, direction);
  if (!point) return null;
  const hit = point.sub(centre);
  const sin = axis.dot(start.clone().cross(hit));
  const cos = start.dot(hit);
  let degrees = (Math.atan2(sin, cos) * 180) / Math.PI;
  degrees += 360 * Math.round((previous - degrees) / 360);
  return degrees;
}

/** Where the ray from `origin` along `direction` meets the plane through `centre` square to `axis`; null when the ray runs along the plane. */
export function rayPlanePoint(centre: THREE.Vector3, axis: THREE.Vector3, origin: THREE.Vector3, direction: THREE.Vector3): THREE.Vector3 | null {
  const denom = axis.dot(direction);
  if (Math.abs(denom) < 1e-4) return null;
  return origin.clone().addScaledVector(direction, axis.dot(centre.clone().sub(origin)) / denom);
}
