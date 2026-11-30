/** Strip slots that stack several drawing tools behind one button and a drop list (the arc tools today; circles and rectangles can join later by adding a group here).
 *  The slot shows the group's last used tool; imports nothing but the tool ids. */
import type { Tool } from "./sketchtypes.ts";

export interface StripGroup {
  id: string;
  /** The tools in list order; the first is the default current one. */
  tools: Tool[];
}

export const STRIP_GROUPS: StripGroup[] = [{ id: "arc", tools: ["arc3", "arc", "arctan", "tanarc"] }];

/** The last used tool of each group (group id to tool id), as saved with the sketch options. */
export type StripLast = Record<string, string>;

export function groupOfTool(tool: Tool): StripGroup | undefined {
  return STRIP_GROUPS.find((g) => g.tools.includes(tool));
}

/** The tool the group's button arms: the last used one when it is still in the group, else the first. */
export function currentOfGroup(group: StripGroup, last: StripLast): Tool {
  const saved = last[group.id] as Tool | undefined;
  return saved && group.tools.includes(saved) ? saved : group.tools[0];
}
