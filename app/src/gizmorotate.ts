/** The true-angle rotation drag shared by the gizmos that turn about an axis: where a pointer ray meets the plane of the ring,
 *  as an angle round the axis from a starting direction. The pie grip uses it (piegizmo.ts, pieAngleAt); the turn rings and arcs
 *  still drag along their tangent line (manipulatordrag.ts travelAt), which this does not replace. */
import * as THREE from "three";

/** The angle (degrees, the nearest turn to `previous`) at which the ray from `origin` along `direction` meets the plane through `centre` square to `axis`,
 *  measured round `axis` from `start` (a vector in that plane, from the centre); null when the ray runs along the plane. */
export function angleAboutAxis(centre: THREE.Vector3, axis: THREE.Vector3, start: THREE.Vector3, origin: THREE.Vector3, direction: THREE.Vector3, previous: number): number | null {
  const denom = axis.dot(direction);
  if (Math.abs(denom) < 1e-4) return null;
  const t = axis.dot(centre.clone().sub(origin)) / denom;
  const hit = origin.clone().addScaledVector(direction, t).sub(centre);
  const sin = axis.dot(start.clone().cross(hit));
  const cos = start.dot(hit);
  let degrees = (Math.atan2(sin, cos) * 180) / Math.PI;
  degrees += 360 * Math.round((previous - degrees) / 360);
  return degrees;
}
