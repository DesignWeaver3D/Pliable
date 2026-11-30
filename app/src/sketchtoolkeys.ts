/** Sketch-only keys that arm a drawing tool. Like the constraint keys they exist only while a sketch is being edited and can be redefined.
 *  A key with several tools (the arc, circle and rectangle keys) steps to the next tool of its list on every press while one of them is active. */
import type { Tool } from "./sketchtypes.ts";

export interface SketchToolKey {
  id: string;
  label: string;
  /** The tools the key arms, in the order repeated presses step through them. */
  tools: Tool[];
  defaults: string[];
}

export const SKETCH_TOOL_KEYS: SketchToolKey[] = [
  { id: "sketch.tool.line", label: "Sketch: line tool", tools: ["line"], defaults: ["L"] },
  { id: "sketch.tool.arc", label: "Sketch: arc tools (arms the last used one; repeat the key to step through them)", tools: ["arc3", "arc", "arctan", "tanarc"], defaults: ["A"] },
  { id: "sketch.tool.circle", label: "Sketch: circle tools (arms the last used one; repeat the key to step through them)", tools: ["circle", "circle3", "tancircle"], defaults: ["C"] },
  { id: "sketch.tool.rectangle", label: "Sketch: rectangle tools (arms the last used one; repeat the key to step through them)", tools: ["rectangle", "rectcentre"], defaults: ["R"] },
];

/** The tool a press of the key arms: the last used one of its tools (else the first), or the next one when the current tool is already one of them. */
export function nextToolForKey(key: SketchToolKey, current: Tool, last?: Tool): Tool {
  const at = key.tools.indexOf(current);
  if (at < 0) return last && key.tools.includes(last) ? last : key.tools[0];
  return key.tools[(at + 1) % key.tools.length];
}
