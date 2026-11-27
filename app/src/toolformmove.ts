/** The scale part of the Move/Rotate/Scale form: a button that hides or shows the scale cubes (remembered in the settings), and no scale fields or button
 *  when the selection cannot be scaled (edges, a sketch). */
import { settings, updateSettings } from "./settings.ts";
import { APPLY_TO_PARAM, APPLY_TO_TEXT, type ApplyTo } from "./applyto.ts";
import { uiIcon } from "./icons.ts";
import type { FormParts } from "./toolformparts.ts";

export const SCALE_FIELDS = ["sx", "sy", "sz", "su"];
/** The pivot fields are filled by Pick base point, never typed. */
export const PIVOT_FIELDS = ["pivot", "px", "py", "pz"];

/** "Apply to: Original | Copy" under the pick buttons, for a whole-body selection (or the whole one-body model). It follows the selection while the form stays open,
 *  keeps the choice while it shows, and starts on Original each time the tool opens. */
function applyTo(f: FormParts) {
  const input = f.inputs[APPLY_TO_PARAM];
  if (!input) return;
  f.rowOf[APPLY_TO_PARAM]?.style.setProperty("display", "none"); // the buttons set the field
  const row = document.createElement("div");
  row.className = "row";
  row.style.cssText = "display:flex;gap:4px;align-items:center";
  const label = document.createElement("span");
  label.textContent = APPLY_TO_TEXT.label;
  row.append(label);
  const buttons = new Map<ApplyTo, HTMLButtonElement>();
  const sync = () => {
    for (const [id, button] of buttons) button.classList.toggle("active", (input.value === "1") === (id === "copy"));
  };
  for (const id of ["original", "copy"] as const) {
    const choice = APPLY_TO_TEXT.choices[id];
    const button = document.createElement("button");
    button.type = "button";
    button.title = choice.title;
    button.style.cssText = "flex:1;text-align:center";
    button.append(uiIcon(choice.icon), ` ${choice.text}`);
    button.addEventListener("click", () => {
      const value = id === "copy" ? "1" : "0";
      if (input.value === value) return;
      input.value = value;
      sync();
      f.preview(0);
    });
    buttons.set(id, button);
    row.append(button);
  }
  input.addEventListener("change", sync);
  sync();
  (f.rowOf.dx ?? f.buttons).before(row); // directly under the pick buttons, above the move fields
  const follow = () => {
    const shown = !!f.host.applyToAvailable?.();
    const was = row.style.display !== "none";
    row.style.display = shown ? "flex" : "none";
    if (!shown && input.value !== "0") {
      input.value = "0"; // a selection that cannot be copied: back to Original
      sync();
      f.preview(0);
    } else if (shown !== was) sync();
  };
  follow();
  f.onSelection(follow);
}

export function scaleCubes(f: FormParts) {
  if (f.tool.id !== "move_body") return;
  applyTo(f);
  for (const name of PIVOT_FIELDS) f.rowOf[name]?.style.setProperty("display", "none");
  if (f.host.scaleAvailable && !f.host.scaleAvailable()) {
    for (const name of SCALE_FIELDS) f.rowOf[name]?.style.setProperty("display", "none");
    return;
  }
  const button = document.createElement("button");
  const show = () => {
    button.textContent = settings.showScaleCubes ? "Hide scale cubes" : "Show scale cubes";
    button.title = "The cubes in the 3D view that scale the body along X, Y and Z (and, the one on the center, in every direction); Shift or Ctrl+click adds a cube to scale several axes together. Remembered between sessions.";
    button.classList.toggle("active", !settings.showScaleCubes);
  };
  button.addEventListener("click", () => {
    updateSettings({ showScaleCubes: !settings.showScaleCubes });
    show();
  });
  show();
  (f.rowOf.sx ?? f.buttons).before(button); // just above the scale fields
}
