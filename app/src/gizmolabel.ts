/** The value label every gizmo shows beside itself, and the rule for the Escape key of typed entry. */
import { LABEL_CSS } from "./gizmostyle.ts";

/** A value label in `layer`: the shared look plus the gizmo's own `extraCss` (its offset from the point it names). */
export function makeLabel(layer: HTMLElement, extraCss: string): HTMLDivElement {
  const label = document.createElement("div");
  label.style.cssText = LABEL_CSS + ";" + extraCss;
  layer.append(label);
  return label;
}

/** What Escape does while a gizmo is held: with a number being typed and the button still down it goes back to the mouse, otherwise it cancels the drag. */
export function escapeAction(typing: boolean, released: boolean): "mouse" | "cancel" {
  return typing && !released ? "mouse" : "cancel";
}
