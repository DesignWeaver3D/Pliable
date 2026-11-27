/** The scale part of the Move/Rotate/Scale form: a button that hides or shows the scale cubes (remembered in the settings), and no scale fields or button
 *  when the selection cannot be scaled (edges, a sketch). */
import { settings, updateSettings } from "./settings.ts";
import type { FormParts } from "./toolformparts.ts";

export const SCALE_FIELDS = ["sx", "sy", "sz", "su"];
/** The pivot fields are filled by Pick base point, never typed. */
export const PIVOT_FIELDS = ["pivot", "px", "py", "pz"];

export function scaleCubes(f: FormParts) {
  if (f.tool.id !== "move_body") return;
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
