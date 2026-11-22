/** The Offset tool in the sketch mode: the preview that follows the pointer, and the click that picks curves or places the copy. The rules are in sketchoffset.ts; the core makes the copy. */
import { offsetIds, offsetShapes, offsetStep, type OffsetMade } from "./sketchoffset.ts";
import { pushUndo } from "./sketchundo.ts";
import { resolveSketch } from "./sketchrefresh.ts";
import { renderSketch } from "./sketchrender.ts";
import type { SketchMode } from "./sketch.ts";

type Pt = [number, number];

/** Ask the core for the offset of the selected curves; with `side` the copy goes on the side that point lies on. */
export function requestOffset(mode: SketchMode, side?: Pt): Promise<OffsetMade> {
  const distance = side ? Math.abs(mode.offset.distance) : mode.offset.distance;
  return mode.core.request<OffsetMade>("sketch_offset", { sketch: mode.s, entities: offsetIds(mode.selection), distance, join: mode.offset.join, ...(side ? { side } : {}) });
}

export function clearOffsetPreview(mode: SketchMode) {
  mode.offset.aim = null;
  mode.offset.preview = [];
}

/** One request at a time; the newest pointer position waits for the one in flight and replaces any older one waiting. */
async function drainPreview(mode: SketchMode) {
  const o = mode.offset;
  if (o.busy) return;
  o.busy = true;
  try {
    while (o.aim) {
      const side = o.aim;
      o.aim = null;
      let shapes: Pt[][] = [];
      try {
        shapes = offsetShapes(mode.s, await requestOffset(mode, side));
      } catch {
        shapes = []; // nothing can be made on this side at this distance: the click says why
      }
      o.preview = mode.tool === "offset" && offsetIds(mode.selection).length ? shapes : [];
      renderSketch(mode, false);
    }
  } finally {
    o.busy = false;
  }
}

/** The pointer moved with the Offset tool: over a curve it can be picked, beside the selected curves the copy is shown on that side. */
export function offsetHover(mode: SketchMode, e: PointerEvent) {
  const uv = mode.planeUV(e);
  if (mode.hover?.kind === "entity" || !uv || !offsetIds(mode.selection).length) return clearOffsetPreview(mode);
  mode.offset.aim = uv;
  void drainPreview(mode);
}

/** Add the offset of the selected curves to the sketch and select the copy. Returns what to tell the user, or null when the core refused (it has said why). */
async function addOffset(mode: SketchMode, side?: Pt): Promise<string | null> {
  try {
    const made = await requestOffset(mode, side);
    pushUndo(mode);
    mode.s.points.push(...made.points);
    mode.s.entities.push(...made.entities);
    for (const c of made.constraints) mode.addConstraintRaw({ type: c.type, entities: c.entities });
    mode.selection = made.entities.map((x) => ({ kind: "entity" as const, id: x.id }));
    resolveSketch(mode);
    return `Offset ${made.entities.length} curve${made.entities.length === 1 ? "" : "s"} by ${Math.abs(mode.offset.distance)}`;
  } catch (e) {
    mode.host.status((e as Error).message, true);
    return null;
  }
}

/** The sketch card's Offset button: a copy of the selected curves at the typed distance (positive grows a closed outline, negative shrinks it). */
export async function offsetSelection(mode: SketchMode) {
  const done = await addOffset(mode);
  renderSketch(mode);
  if (done) mode.host.status(done);
}

/** A click with the Offset tool: pick or drop a curve, or place the copy on the clicked side and go back to Select. */
export async function offsetClick(mode: SketchMode, e: PointerEvent) {
  const uv = mode.planeUV(e);
  const step = offsetStep(mode.selection, mode.pick(e));
  mode.selection = step.selection;
  clearOffsetPreview(mode);
  if (step.message) mode.host.status(step.message, true);
  const done = step.commit && uv ? await addOffset(mode, uv) : null;
  if (done) {
    mode.setTool("select");
    mode.host.status(done);
  }
  renderSketch(mode);
}
