/** "Apply to: Original | Copy" of Move/Rotate/Scale: the texts in one table (so they can be translated later) and the rule for when the choice shows.
 *  Pure data and logic, no DOM (toolformmove.ts draws it). */
export type ApplyTo = "original" | "copy";

/** Every word of the control: its label, and each button's text and tooltip. */
export const APPLY_TO_TEXT: { label: string; choices: Record<ApplyTo, { text: string; title: string; icon: string }> } = {
  label: "Apply to",
  choices: {
    original: { text: "Original", title: "Original: move, rotate or scale this body.", icon: "applyOriginal" },
    copy: { text: "Copy", title: "Copy: leave this body alone and make a new body with the change.", icon: "applyCopy" },
  },
};

/** The parameter of the tool that carries the choice (0 original, 1 copy). */
export const APPLY_TO_PARAM = "copy";

/** Whether the choice shows: the selection is whole bodies (bodies, or faces that only name a body), not edges or vertices; a kept sketch being moved shows it too.
 *  With nothing selected the tool acts on the whole model, which it does only when the model has one body (with several it waits for a selection). */
export function applyToVisible(selection: readonly { kind: string }[], movingSketch: boolean, bodyCount: number): boolean {
  if (movingSketch) return true; // a kept sketch can be copied too
  if (selection.length === 0) return bodyCount === 1;
  return selection.every((s) => s.kind === "body" || s.kind === "face");
}
