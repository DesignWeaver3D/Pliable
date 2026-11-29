/** The scale cubes of the Move/Rotate/Scale gizmo: where each sits on screen, and which of them a drag scales together.
 *  An axis cube (in its axis color) scales that axis; the cube on the center scales all three. Shift or Ctrl+click adds a cube
 *  to the selection, so dragging one of the selected cubes scales all the selected axes by the same ratio. */
import type { HandleInfo } from "./tools.ts";
import { SCALE_REF_PX } from "./gizmostyle.ts";

/** Whether a handle is a scale cube. */
export const isScaleCube = (info: Pick<HandleInfo, "kind">): boolean => info.kind === "scale";

/** Whether it is the cube on the center, which scales in every direction (it sits on its point, 0 pixels away). */
export function isUniformCube(info: Pick<HandleInfo, "kind" | "radial">): boolean {
  return info.kind === "scale" && !!info.radial && info.radial[3] === 0;
}

/** A scale cube kept at its fixed screen distance from its center (an axis cube, or the grip of two) and its factor per unit of travel set so that the cube follows the pointer:
 *  `info` is the handle as declared; the result has the new anchor and scale. */
export function fitScaleCube(info: Pick<HandleInfo, "anchor" | "direction" | "scale" | "radial">, pixelSize: number): { anchor: [number, number, number]; scale: number } {
  const [cx, cy, cz, px] = info.radial!;
  const unit = Math.hypot(...info.direction) || 1;
  const reach = pixelSize * px;
  return {
    anchor: [cx + (info.direction[0] / unit) * reach, cy + (info.direction[1] / unit) * reach, cz + (info.direction[2] / unit) * reach],
    scale: 1 / (pixelSize * (px > 0 ? px : SCALE_REF_PX)),
  };
}

/** The parameters of the scale cubes picked with Shift or Ctrl (or the first click); a drag of one of them scales them all. */
export class ScaleSelection {
  private params = new Set<string>();

  has(param: string): boolean {
    return this.params.has(param);
  }

  get size(): number {
    return this.params.size;
  }

  /** A click on a cube: with Shift or Ctrl it joins or leaves the selection, plain it becomes the only one. */
  click(param: string, additive: boolean) {
    if (!additive) {
      this.params = new Set([param]);
      return;
    }
    if (this.params.has(param)) this.params.delete(param);
    else this.params.add(param);
  }

  /** A plain press on a cube outside the selection starts over with that cube alone. */
  press(param: string, additive: boolean) {
    if (additive || this.params.has(param)) return;
    this.params = new Set([param]);
  }

  clear() {
    this.params.clear();
  }

  /** Forget the cubes that are no longer shown. */
  keepOnly(shown: readonly string[]) {
    for (const p of [...this.params]) if (!shown.includes(p)) this.params.delete(p);
  }
}

/** The picked axis cubes' parameters, in the order of the cubes given. */
export function pickedAxisCubes<T extends Pick<HandleInfo, "param" | "kind" | "radial" | "together">>(cubes: readonly T[], selection: ScaleSelection): T[] {
  return cubes.filter((c) => isScaleCube(c) && !isUniformCube(c) && !c.together && selection.has(c.param));
}

/** The grip that scales two picked axis cubes together: at the midpoint between the two cubes (on the diagonal of the plane their axes span), neutral, and dragged
 *  along that diagonal; it sets the first cube's parameter and the second follows by the same ratio. */
export function gripInfo(a: HandleInfo, b: HandleInfo): HandleInfo {
  const d = a.direction.map((v, i) => v + b.direction[i]);
  const length = Math.hypot(...d) || 1;
  const direction = d.map((v) => v / length) as [number, number, number];
  const radial = a.radial!;
  const at = (k: number) => radial[k] + direction[k] * radial[3] * (length / 2);
  return {
    ...a,
    label: `${a.label} + ${b.label.replace(/^Scale /, "")}`,
    anchor: [at(0), at(1), at(2)],
    direction,
    radial: [radial[0], radial[1], radial[2], (radial[3] * length) / 2],
    together: [a.param, b.param],
    links: [],
  };
}

/** The value of each other cube of a grip's pair while the grip is dragged to `value`: its own factor times the grip's change. Empty for a handle that is not a grip. */
export function togetherValues(dragged: Pick<HandleInfo, "param" | "value" | "together">, value: number, cubes: readonly Pick<HandleInfo, "param" | "value" | "min" | "max">[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (!dragged.together || !dragged.value) return out;
  const ratio = value / dragged.value;
  for (const cube of cubes) {
    if (cube.param === dragged.param || !dragged.together.includes(cube.param)) continue;
    out[cube.param] = Math.min(cube.max ?? Infinity, Math.max(cube.min ?? -Infinity, cube.value * ratio));
  }
  return out;
}
