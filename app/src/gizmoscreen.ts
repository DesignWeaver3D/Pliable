/** Where a world point lands on the screen, in page pixels: the one projection every gizmo uses for hit tests, labels and drag directions. */
import * as THREE from "three";

export function screenPoint(p: THREE.Vector3, camera: THREE.Camera, dom: HTMLElement): THREE.Vector2 {
  const rect = dom.getBoundingClientRect();
  const n = p.clone().project(camera);
  return new THREE.Vector2(((n.x + 1) / 2) * rect.width + rect.left, ((1 - n.y) / 2) * rect.height + rect.top);
}
