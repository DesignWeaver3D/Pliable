/** Which tools the top strip shows and where. The first row never changes; the second row is one of four fixed groupings chosen by
 *  the kind of the selection, so every button stays where the user last saw it. Tools that do not fit the selection are dimmed, not hidden. */
import type { Sel } from "./viewport.ts";

/** The first row: the most used tools, always in this order. (Revolve and Sweep stay separate: their parameters differ too much to merge.) */
export const TOP_ROW: readonly string[] = ["move_body", "push_pull", "fillet_modes", "body_boolean", "shell", "delete_face", "hole_editor", "array_modes", "mirror", "revolve_face", "sweep_face"];

/** Shorter names on the strip for the two longest first-row buttons, so all eleven fit on one row (the tooltip, drawer and search keep the full names). */
export const STRIP_LABELS: Readonly<Record<string, string>> = { revolve_face: "Revolve", sweep_face: "Sweep" };

export type StripGrouping = "none" | "face" | "edge" | "mixed";

/** The second row of each grouping, in the order of how often the tools are used in solid modeling. A tool may appear in more than one grouping. */
export const SECOND_ROW: Record<StripGrouping, readonly string[]> = {
  none: ["add_modes", "offset_body", "cut_plane"],
  face: ["align_face", "draft", "boss_editor", "add_slot", "add_boss", "edit_void", "center_between", "inset_face", "divide_face", "push_pull_surface", "resize_fillet", "resize_chamfer"],
  edge: ["extrude_edge"],
  mixed: ["helical_sweep", "loft_faces", "stretch", "extrude_edge", "inset_face", "divide_face"],
};

/** The grouping for a selection: nothing or only bodies, only faces, only edges, or a mix of kinds (a vertex counts as a mix). */
export function groupingFor(sels: readonly Sel[]): StripGrouping {
  const kinds = new Set(sels.map((s) => s.kind));
  if (kinds.size === 0) return "none";
  if (kinds.size > 1) return "mixed";
  const kind = [...kinds][0];
  if (kind === "face") return "face";
  if (kind === "edge") return "edge";
  if (kind === "body") return "none";
  return "mixed";
}

/** The tools of a list of ids, in that order; ids the core did not list are skipped. */
export function pickTools<T extends { id: string }>(ids: readonly string[], tools: readonly T[]): T[] {
  return ids.flatMap((id) => tools.find((t) => t.id === id) ?? []);
}
