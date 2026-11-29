/** The one "Boss Editor" entry of the tool drawer and the command search. Like the Hole Editor it has no tool in the core: choosing it opens the
 *  Boss Editor card on the selected boss (its diameter and position together, and Remove), or waits for one. */
import type { ToolInfo } from "./tools.ts";

export const BOSS_EDITOR_ID = "boss_editor";

export function bossEditorTool(): ToolInfo {
  return {
    id: BOSS_EDITOR_ID,
    label: "Boss Editor",
    description: "Changes a boss: its diameter and position together, or removes it (cuts it back flush). Select the round wall of a boss.",
    accepts: { faces: [1, null], edges: [0, 0] }, // the ranges say how many of each kind are allowed
    params: [],
    startsFrom: "selection",
    hasHandles: false,
  };
}
