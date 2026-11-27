/**
 * Where tools appear in the "All tools" list: groups in display order, each with tool ids in order.
 * This is the single place to rearrange the tool GUI. Tools missing here are listed under "Other"
 * automatically, so a new tool shows up without touching this file.
 */
export const TOOL_GROUPS: { title: string; tools: string[] }[] = [
  { title: "Edit faces", tools: ["push_pull", "delete_face", "align_face", "draft"] },
  { title: "Edges", tools: ["fillet_modes", "resize_fillet", "resize_chamfer", "extrude_edge"] },
  { title: "Holes", tools: ["hole_editor", "boss_editor", "add_slot", "add_boss", "edit_void", "center_between"] },
  { title: "Solids", tools: ["add_box", "add_cylinder", "add_sphere", "add_cone", "add_torus", "add_prism", "linear_array", "circular_array", "concentric_array", "path_array", "revolve_face", "loft_faces", "sweep_face", "helical_sweep", "body_boolean", "shell", "mirror", "unify", "patch_fill", "bridge", "offset_body", "cut_plane"] },
  { title: "Move, rotate, scale", tools: ["move_body"] },
];

/** Tools that only the Hole Editor and Boss Editor cards run (and that arrays and other code still use): they stay registered in the core, but have no button in the drawer or the strip, and no search entry of their own; the editors are found by the old names (see search.ts). */
export const HOLE_EDITOR_HELPERS: ReadonlySet<string> = new Set(["add_hole", "add_counterbore", "add_countersink", "convert_to_counterbore", "convert_to_countersink", "edit_hole", "hole_to_slot", "thread_hole", "hole_features", "align_holes", "distribute_holes", "resize_hole", "move_hole", "fill_hole", "edit_boss", "remove_feature"]);

/** Tools that a combined tool took over (Scale body is now part of Move/Rotate/Scale): still registered in the core, but no button, no drawer entry and no search entry; search finds the combined tool for their words (see search.ts). */
export const COMBINED_TOOL_HELPERS: ReadonlySet<string> = new Set(["scale_body"]);

/** The tools that have a button or a list entry: everything except the editors' helper tools and the tools a combined tool took over. */
export function withoutHelpers<T extends { id: string }>(tools: T[]): T[] {
  return tools.filter((t) => !HOLE_EDITOR_HELPERS.has(t.id) && !COMBINED_TOOL_HELPERS.has(t.id));
}

/** World planes offered for starting a sketch (besides the selected flat face). */
export const SKETCH_PLANES = ["XY", "XZ", "YZ"];

/** The global axes that become the sketch's X (along the bottom of the button) and Y (up its left edge) on each plane;
 * the buttons draw them in the axis colors (the --axis-x, --axis-y and --axis-z tokens in index.html). */
export const SKETCH_PLANE_AXES: Record<string, { bottom: "x" | "y" | "z"; left: "x" | "y" | "z" }> = {
  XY: { bottom: "x", left: "y" },
  XZ: { bottom: "x", left: "z" },
  YZ: { bottom: "y", left: "z" },
};
