/** The Offset tool's rules that need no DOM: what a click means, and the outline to show for a copy the core made. The pointer wiring is in sketchoffsettool.ts. */
import * as M from "./sketchmodel.ts";

type Pt = [number, number];

export type OffsetJoin = "round" | "sharp";

/** What the core returns for an offset: new points and curves, and the tangent constraints that keep the copy's corners smooth. */
export interface OffsetMade {
  points: M.SketchPoint[];
  entities: M.SketchEntity[];
  constraints: M.SketchConstraint[];
}

export interface OffsetStep {
  selection: M.SketchSel[];
  /** The click was beside the selected curves: make the copy on that side. */
  commit: boolean;
  message?: string;
}

/** The selected curves, the ones an offset is made from. */
export function offsetIds(selection: M.SketchSel[]): number[] {
  return selection.filter((x) => x.kind === "entity").map((x) => x.id);
}

/** A click of the Offset tool: on a curve it adds the curve to the selection (or takes it out), anywhere else it places the copy on that side. */
export function offsetStep(selection: M.SketchSel[], hit: M.SketchSel | null): OffsetStep {
  if (hit?.kind === "entity") {
    const had = selection.some((x) => x.kind === "entity" && x.id === hit.id);
    return { selection: had ? selection.filter((x) => !(x.kind === "entity" && x.id === hit.id)) : [...selection, hit], commit: false };
  }
  if (!offsetIds(selection).length) return { selection, commit: false, message: "Click the lines, arcs or circles to offset first" };
  return { selection, commit: true };
}

/** The copy as outlines to draw before it is placed. */
export function offsetShapes(s: M.SketchData, made: OffsetMade): Pt[][] {
  const probe: M.SketchData = { ...s, points: made.points };
  return made.entities.map((e) => M.polyline(probe, e));
}
