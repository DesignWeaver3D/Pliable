/** The per-frame pieces of Manipulator.update(), one function per job: refitting a rotation ring to the view, drawing a hole's axis
 *  line, and writing a handle's label. Each takes only what it needs from the Manipulator. */
import * as THREE from "three";
import { bandLabel } from "./bandslider.ts";
import type { Item, Manipulator } from "./manipulator.ts";
import { formatValue, handleValue, refitRing, typedShown } from "./handlemath.ts";
import { piePoint } from "./piegizmo.ts";
import { gridStart } from "./manipulatorgrid.ts";
import { TURN_ARC_RADIUS_PX, ARC_RADIUS_PX, AXIS_DOT_PX, LABEL_TYPING_OUTLINE, RING_VIEW_FRACTION } from "./gizmostyle.ts";

/** A rotation ring is a fixed share of the view's short side (an arc, a fixed pixel radius), whatever the zoom; the grip stays on it. */
export function refitRotationRing(manip: Pick<Manipulator, "pixelSizeAt">, item: Item, rect: { width: number; height: number }) {
  const declared = item.declared!;
  const [cx, cy, cz] = declared.ring!;
  const centre = new THREE.Vector3(cx, cy, cz);
  const radius = declared.arc ? manip.pixelSizeAt(centre) * (declared.span ? TURN_ARC_RADIUS_PX : ARC_RADIUS_PX) : (manip.pixelSizeAt(centre) * Math.min(rect.width, rect.height) * RING_VIEW_FRACTION) / 2;
  if (radius > 0) {
    const fit = refitRing(declared.ring!, declared.anchor, declared.scale, radius);
    item.info.ring = fit.ring as typeof item.info.ring;
    item.info.anchor = fit.anchor as typeof item.info.anchor;
    item.info.scale = fit.scale;
    item.axis!.scale.setScalar(radius / declared.ring![3]);
  }
}

/** A hole's axis line (and a dimension line's extension lines): from its start point to the grip, with a dot at the start. */
export function placeAxisLine(manip: Pick<Manipulator, "pixelSizeAt">, item: Item, pos: THREE.Vector3) {
  const info = item.info;
  const from = new THREE.Vector3(...info.axisFrom!);
  const line = item.axis!.children[0] as THREE.Line;
  line.geometry.setFromPoints([from, pos]);
  item.axis!.children[1].position.copy(from);
  item.axis!.children[1].scale.setScalar(info.arrowhead ? 0 : manip.pixelSizeAt(from) * AXIS_DOT_PX); // a dimension line has no dot at its start
  if (info.extension) {
    // Extension lines at both ends of a dimension line, each running by the vector `extension` (back in to the measured profile).
    const out = new THREE.Vector3(...info.extension);
    (item.axis!.children[2] as THREE.LineSegments).geometry.setFromPoints([from, from.clone().add(out), pos, pos.clone().add(out)]);
  }
}

/** Put a handle's label beside its point and write its text: name and value, the typed text while typing, a grid's counts, the snap it sits on. */
export function writeLabel(manip: Pick<Manipulator, "active">, item: Item, pos: THREE.Vector3, hot: boolean, snapped: number, camera: THREE.Camera, rect: { width: number; height: number }) {
  const { info } = item;
  const value = handleValue(info, item.travel);
  const p = pos.clone().project(camera);
  const behind = p.z > 1;
  item.label.style.display = behind || (!hot && !info.pie && !info.badge && !info.arrowhead) ? "none" : "block"; // only the handle under the pointer or being dragged names itself (a pie angle and a count always show their value)
  const middle = info.arrowhead && info.axisFrom ? new THREE.Vector3(...info.axisFrom).add(pos).multiplyScalar(0.5).project(camera) : null;
  const at = middle ?? (info.pie && info.ring ? p.clone().copy(piePoint(info, value / 2)).project(camera) : p); // a pie's value sits on its arc
  item.label.style.left = `${((at.x + 1) / 2) * rect.width}px`;
  item.label.style.top = `${((1 - at.y) / 2) * rect.height}px`;
  const unit = info.unit === "°" || !info.unit ? info.unit : " " + info.unit;
  const active = manip.active;
  const typing = item === active?.item && active.typed !== null;
  const symbol = info.symbol ?? "";
  const band = info.rest != null && !typing; // the band length slider reads "Auto" at its Auto length
  const shown = symbol + (typing ? `${typedShown(active!.typed ?? "", active!.negative)}|` : band ? bandLabel(value, info.rest!, formatValue) : formatValue(info.along ? item.travel : value * (info.factor || 1)));
  const fields = item === active?.item ? active.fields : null;
  const grid = info.plane && (item.grid || fields) ? { ...gridStart(manip as Manipulator, info), ...item.grid } : null;
  const gridText = grid ? (fields ? `${fields.shown(0, String(grid.columns))} × ${fields.shown(1, String(grid.rows))}` : `${grid.columns} × ${grid.rows}`) : "";
  const snapText = snapped < 0 ? "" : info.snapNames?.[snapped] === "face" ? " - square to a face" : " - square to the global axes";
  item.label.textContent = info.toggle ? info.label : grid ? `${info.label} ${gridText}` : info.pie ? `${shown}°` : info.badge ? `${info.label} ${shown}` : info.arrowhead ? `${shown}${unit}` : `${info.label} ${shown}${band && shown === "Auto" ? "" : unit}${snapText}`;
  item.label.style.outline = typing || fields ? LABEL_TYPING_OUTLINE : "";
  item.label.style.fontWeight = hot ? "bold" : "normal";
}
