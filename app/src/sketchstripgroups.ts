/** Strip slots that stack several drawing tools behind one button and a drop list (the arc, rectangle and circle tools).
 *  The slot shows the group's last used tool; imports nothing but the tool ids. */
import type { Tool } from "./sketchtypes.ts";

export interface StripGroup {
  id: string;
  /** The tools in list order; the first is the default current one. */
  tools: Tool[];
}

export const STRIP_GROUPS: StripGroup[] = [
  { id: "arc", tools: ["arc3", "arc", "arctan", "tanarc"] },
  { id: "rectangle", tools: ["rectangle", "rectcentre"] },
  { id: "circle", tools: ["circle", "circle3", "tancircle"] },
];

/** The last used tool of each group (group id to tool id), as saved with the sketch options. */
export type StripLast = Record<string, string>;

export function groupOfTool(tool: Tool): StripGroup | undefined {
  return STRIP_GROUPS.find((g) => g.tools.includes(tool));
}

/** The tool the group's button arms (also used for the constraint row's Radius slot, whose members are constraint labels): the last used one when it is still in the group, else the first. */
export function currentOfGroup<T extends string = Tool>(group: { id: string; tools: T[] }, last: StripLast): T {
  const saved = last[group.id] as T | undefined;
  return saved && group.tools.includes(saved) ? saved : group.tools[0];
}
