/** Pinned dimensions in the 3D view: the pin beside a dimension that can be pinned (an outline) or is pinned (filled). */
import type { Dimension } from "./dimensions.ts";
import { showNumber } from "./precision.ts";

/** A pinned dimension as the core lists it in every mesh reply (`pinned`). */
export interface PinnedEntry {
  id: number;
  /** What it measures: "distance", "diameter", "radius", "centres" or "centre_face" (see pinneddims.py). */
  kind: string;
  value: number;
  /** False when a face it measures is gone from the model. */
  intact: boolean;
  /** The two points to draw it between. */
  points: number[][];
}

/** How a pinned diameter and radius are drawn; every other kind is a straight distance. */
const ROUND: Record<string, { kind: "diameter" | "radius"; prefix: string }> = { diameter: { kind: "diameter", prefix: "Ø" }, radius: { kind: "radius", prefix: "R" } };

/** The drawn dimension of a pinned entry: its value with a filled pin that unpins it. */
export function pinnedDimension(entry: PinnedEntry, unpin: (id: number) => void): Dimension {
  const round = ROUND[entry.kind];
  return { kind: round?.kind ?? "linear", text: (round?.prefix ?? "") + showNumber(entry.value), points: entry.points, pinned: entry.id, pin: { on: true, toggle: () => unpin(entry.id) } };
}

/** The measured dimensions with a pin on the ones the core says can be pinned (`pinnable`): an outline on one that is not pinned, filled on one that is (`pinned`: its id). */
export function withPins(measured: Dimension[], pin: () => void, unpin: (id: number) => void): Dimension[] {
  return measured.map((d) => {
    if (!d.pinnable) return d;
    const id = d.pinned ?? null;
    return { ...d, pin: id === null ? { on: false, toggle: pin } : { on: true, toggle: () => unpin(id) } };
  });
}
