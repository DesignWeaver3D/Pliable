/** Sketch-only keys that apply a constraint to the selection, like the D key of the smart dimension. They exist only while a sketch is
 *  being edited and can be redefined like every key. */
export interface SketchConstraintKey {
  id: string;
  /** The constraint button this key presses (its label in sketchconstraints.ts). */
  constraint: string;
  defaults: string[];
}

export const SKETCH_CONSTRAINT_KEYS: SketchConstraintKey[] = [
  { id: "sketch.coincident", constraint: "Coincident", defaults: ["Shift+C"] },
  { id: "sketch.equal", constraint: "Equal", defaults: ["E"] },
  { id: "sketch.symmetric", constraint: "Symmetric", defaults: ["S"] },
  { id: "sketch.horizontal", constraint: "Horizontal", defaults: ["H"] },
  { id: "sketch.tangent", constraint: "Tangent / collinear", defaults: ["T"] },
  { id: "sketch.perpendicular", constraint: "Perpendicular", defaults: ["Shift+P"] },
  { id: "sketch.radius", constraint: "Radius", defaults: ["Shift+R"] },
  { id: "sketch.parallel", constraint: "Parallel", defaults: ["P"] },
  { id: "sketch.vertical", constraint: "Vertical", defaults: ["V"] },
];
