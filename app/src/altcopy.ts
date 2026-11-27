/** Alt-drag copy on the Move/Rotate/Scale gizmo: holding Alt as a drag of one of its handles starts makes the operation a Copy (the same as "Apply to: Copy").
 *  The rule only; manipulatordrag.ts reads Alt at the press, toolformmove.ts shows the Copy button lit, hints.ts says "Alt: copy". */
import type { HandleInfo } from "./tools.ts";

/** The parameters of the handles of Move/Rotate/Scale: the arrows, the turn arcs, the scale cubes, the uniform cube (and the pair grip, which carries a cube's parameter). */
export const GIZMO_PARAMS: readonly string[] = ["dx", "dy", "dz", "rx", "ry", "rz", "sx", "sy", "sz", "su"];

export const ALT_COPY_HINT = { keys: "Alt", text: "copy" };

/** Whether an Alt press on `handle` makes a copy: the open tool is Move/Rotate/Scale, the handle is one of its own, and the Apply to row is showing
 *  (whole-body selections or the whole one-body model: never edges, vertices or kept sketches). */
export function altCopyApplies(handle: Pick<HandleInfo, "param"> | null | undefined, openToolId: string | null, applyToShown: boolean): boolean {
  return !!handle && openToolId === "move_body" && applyToShown && GIZMO_PARAMS.includes(handle.param);
}

/** What Alt does at the start of a drag: copy, or nothing. It is read once, at the press: Alt pressed or let go later changes nothing. */
export function altAtPress(altKey: boolean, applies: boolean): boolean {
  return altKey && applies;
}
