/** The maths and constants of the on-screen manipulators that need no camera or scene: pick scores, handle colors, value
 *  and typed-entry arithmetic, and the turn arc and ring helpers. Moved out of manipulator.ts unchanged (that file re-exports
 *  all of it); exported for tests (`node --test app/tests`). */
import * as THREE from "three";
import { AXIS_COLORS } from "./axes.ts";
import type { HandleInfo } from "./tools.ts";
import { roundValue, showNumber } from "./precision.ts";
import { decimalChar } from "./numberformat.ts";
import { parseExpression } from "./formula.ts";
import { ARM_PX, MOVE_ARM_PX, ARROW_TIP_OFFSET, COLOR, COLOR_HOT, COLOR_TOGGLE, COLOR_RESIZE, COLOR_RESIZE_HOT, SNAP_DEGREES, SNAPPED_DEGREES } from "./gizmostyle.ts";
export * from "./gizmostyle.ts"; // the constants live in gizmostyle.ts; importers keep using handlemath.ts (or manipulator.ts)

/** Whether a handle is the push/pull arrow (the one the direction gizmo sits on). */
export function isPushPullArrow(info: Pick<HandleInfo, "param" | "label">): boolean {
  return info.param === "distance" && info.label === "Push/pull";
}

/** How close a handle counts for picking: its pixel distance, lowered when it should win a tie. `t` is the position
 *  along the handle from its tail (the anchor of a resize grip, the start of a move arrow) to its head (0..1). The head
 *  half of a move arrow beats a resize grip under the same pixel; the tail of a move arrow, where it starts on the
 *  object's origin, does not, so the grip stays reachable; a pull handle's tip wins over its own arm. */
export function pickScore(distPx: number, kind: string | undefined, t: number): number {
  if (kind === "move") return t >= 0.5 ? distPx - 6 : distPx;
  return t === 0 ? distPx - 2 : distPx;
}

/** Where along a handle (0 at its tail, 1 at its head) the grabbable end shape sits, or null when the whole arm can be
 *  grabbed. A resize grip is grabbed by its cube and a move arrow by its arrowhead, never by the line between them. */
export function grabFraction(kind: string | undefined, toggle: boolean | undefined): number | null {
  if (toggle) return null;
  if (kind === "resize" || kind === "scale") return 0;
  if (kind === "move") return (MOVE_ARM_PX / ARM_PX - ARROW_TIP_OFFSET) / (MOVE_ARM_PX / ARM_PX);
  return null;
}

/** The origin-axis color of a direction (its largest component), or white-ish for none. */
export function axisColorOf(d: readonly number[]): number {
  const a = d.map(Math.abs);
  const k = a.indexOf(Math.max(...a));
  return [AXIS_COLORS.x, AXIS_COLORS.y, AXIS_COLORS.z][k];
}

/** The look of a handle: its resting and hover color. */
export function handleColors(info: Pick<HandleInfo, "kind" | "toggle" | "direction"> & { axis?: readonly number[] | null; radial?: readonly number[] | null; together?: readonly string[] }): { rest: number; hot: number } {
  if (info.toggle || info.kind === "toggle") return { rest: COLOR_TOGGLE, hot: COLOR_HOT };
  if (info.axis) return { rest: axisColorOf(info.axis), hot: COLOR_HOT }; // a rotation handle wears the color of its axis
  if (info.kind === "move") return { rest: axisColorOf(info.direction), hot: COLOR_HOT };
  if (info.kind === "scale" && !info.together && !(info.radial && info.radial[3] === 0)) return { rest: axisColorOf(info.direction), hot: COLOR_HOT }; // the only cubes with axis colors; the uniform cube is neutral like the other grips
  if (info.kind === "resize" || info.kind === "scale") return { rest: COLOR_RESIZE, hot: COLOR_RESIZE_HOT };
  return { rest: COLOR, hot: COLOR_HOT };
}

/** The parameter value a handle shows after traveling `travel` (model units along the handle line). */
export function handleValue(h: Pick<HandleInfo, "value" | "scale" | "min"> & { max?: number | null }, travel: number): number {
  const v = h.value + h.scale * travel;
  if (h.min !== null && v < h.min) return h.min;
  if (h.max != null && v > h.max) return h.max;
  return v;
}

/** The value a turn ring drag lands on: the nearest of the handle's snap angles within SNAP_DEGREES (angles repeat every 360), else the value itself. */
export function snapValue(value: number, snaps: readonly number[] | undefined): number {
  let best = value;
  let bestD = SNAP_DEGREES;
  for (const snap of snaps ?? []) {
    const target = snap + 360 * Math.round((value - snap) / 360);
    if (Math.abs(target - value) < bestD) {
      bestD = Math.abs(target - value);
      best = target;
    }
  }
  return best;
}

/** The values of a handle's linked parameters after traveling `travel`. */
export function linkedValues(h: Pick<HandleInfo, "links">, travel: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of h.links ?? []) out[l.param] = roundValue(l.value + l.scale * travel);
  return out;
}

/** The travel that gives `value` (inverse of handleValue; used to keep the handle where the clamp put it). */
export function travelFor(h: Pick<HandleInfo, "value" | "scale">, value: number): number {
  return h.scale === 0 ? 0 : (value - h.value) / h.scale;
}

/** The handle travel that a typed number asks for, or null while nothing usable is typed. A move arrow's number is the
 *  distance along its axis (negative goes backwards); any other handle's number is the parameter value itself (the size
 *  of a resize grip, a radius), with the handle's direction kept and the declared limits applied. */
export function typedTravel(h: Pick<HandleInfo, "value" | "scale" | "min" | "kind"> & { factor?: number } & { max?: number | null }, text: string, negative: boolean): number | null {
  const n = parseExpression(text);
  if (n === null) return null;
  const signed = negative ? -n : n;
  const raw = h.kind === "move" ? signed : travelFor(h, signed / (h.factor || 1));
  return travelFor(h, handleValue(h, raw));
}

/** One key of typed entry: the new text, or null when the key is not part of entry. The text is a formula (digits, the decimal character,
 *  + - * / ^ and brackets) taken as if inside brackets; `negative` is the direction the drag chose and stays outside them, so typing
 *  1/3 keeps the direction and a "-" typed first reverses it. */
export function typedStep(text: string | null, negative: boolean, key: string): { text: string; negative: boolean } | null {
  if (/^[0-9+\-*/^()]$/.test(key)) return { text: (text ?? "") + key, negative };
  if (key === decimalChar() && !(text ?? "").split(/[-+*/^()]/).pop()!.includes(key)) return { text: (text ?? "") + key, negative };
  if (key === "Backspace" && text !== null) return { text: text.slice(0, -1), negative };
  return null;
}

/** The typed text for a label: the direction sign outside the formula, in brackets when the formula has an operator (-(10-3)). */
export function typedShown(text: string, negative: boolean): string {
  if (!negative) return text;
  return /[-+*/^]/.test(text) ? `-(${text})` : `-${text}`;
}

/** Where along the line (point p, unit direction d) the pointer ray passes closest, as a distance from p; null when the
 *  ray is nearly parallel to the line (looking along it), where the position is not defined. */
export function lineParam(p: THREE.Vector3, d: THREE.Vector3, rayOrigin: THREE.Vector3, rayDir: THREE.Vector3): number | null {
  const w = p.clone().sub(rayOrigin);
  const b = d.dot(rayDir);
  const denom = 1 - b * b;
  if (denom < 1e-4) return null;
  return (b * rayDir.dot(w) - d.dot(w)) / denom;
}

/** A value for a label: at most the global number of decimals, no trailing zeros. */
export function formatValue(v: number): string {
  return showNumber(v);
}

/** The index of the snap angle (degrees, repeating every 360) that `value` sits on, or -1. */
export function snappedIndex(value: number, snaps: readonly number[] | undefined): number {
  return (snaps ?? []).findIndex((snap) => Math.abs(value - snap - 360 * Math.round((value - snap) / 360)) < SNAPPED_DEGREES);
}

/** A rotation handle moved onto a ring of another radius about the same center: its grip keeps its angle round the ring,
 *  and its degrees per unit of travel follow the new radius. `ring` is [cx, cy, cz, radius]. */
export function refitRing(
  ring: readonly number[],
  anchor: readonly number[],
  scale: number,
  radius: number,
): { ring: number[]; anchor: number[]; scale: number } {
  const k = radius / ring[3];
  return {
    ring: [ring[0], ring[1], ring[2], radius],
    anchor: [0, 1, 2].map((i) => ring[i] + (anchor[i] - ring[i]) * k),
    scale: scale / k,
  };
}
