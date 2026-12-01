/** Pinned dimensions in the 3D view: the pin beside a dimension that can be pinned (an outline) or is pinned (filled). */
import type { Dimension } from "./dimensions.ts";
import { showNumber } from "./precision.ts";

/** A pinned dimension as the core lists it in every mesh reply (`pinned`). */
export interface PinnedEntry {
  id: number;
  value: number;
  /** False when a face it measures is gone from the model. */
  intact: boolean;
  /** The two points to draw it between. */
  points: number[][];
}

/** The measured dimensions that can be pinned: the distance between two flat faces, and the length of a straight edge. */
const PINNABLE = new Set(["face_distance", "edge_length"]);

/** The drawn dimension of a pinned entry: its value with a filled pin that unpins it. */
export function pinnedDimension(entry: PinnedEntry, unpin: (id: number) => void): Dimension {
  return { kind: "linear", text: showNumber(entry.value), points: entry.points, pinned: entry.id, pin: { on: true, toggle: () => unpin(entry.id) } };
}

/** The measured dimensions with a pin on the ones that can be pinned: an outline on one that is not pinned, filled on one that is (`pinned`: its id). */
export function withPins(measured: Dimension[], pin: () => void, unpin: (id: number) => void): Dimension[] {
  return measured.map((d) => {
    if (!d.edit || !PINNABLE.has(d.edit.kind)) return d;
    const id = d.pinned ?? null;
    return { ...d, pin: id === null ? { on: false, toggle: pin } : { on: true, toggle: () => unpin(id) } };
  });
}
