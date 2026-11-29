import { chooseAtCursor } from "./sketchmenu.ts";
import { uiIcon } from "./icons.ts";
import { onSettingsChange, settings, updateSettings, type Settings } from "./settings.ts";

/** The choices of the top bar's box selection drop button, in order. */
export const BOX_KIND_OPTIONS: { value: Settings["boxKind"]; label: string }[] = [
  { value: "auto", label: "All" },
  { value: "face", label: "Faces" },
  { value: "edge", label: "Edges" },
  { value: "vertex", label: "Vertices" },
];

export const BOX_KIND_TITLE = "What dragging a box selects: All, Faces, Edges or Vertices. All takes faces, edges and vertices together; holding F, E or V while dragging restricts it to one kind. Kept on this computer.";

/** The short name of a box kind, as shown on the button. */
export function boxKindLabel(kind: Settings["boxKind"]): string {
  return BOX_KIND_OPTIONS.find((o) => o.value === kind)?.label ?? "All";
}

/** Turns the top bar's box selection control into a plain label (icon and "Box Select", not clickable) and a drop button (current kind, caret) that edits the saved `boxKind` setting and stays in step with it. */
export function installBoxKindControl(button: HTMLButtonElement, label?: HTMLElement) {
  button.title = BOX_KIND_TITLE;
  if (label) {
    label.title = BOX_KIND_TITLE;
    label.append(uiIcon("boxselect", 18), Object.assign(document.createElement("span"), { textContent: "Box Select" }));
  }
  const name = document.createElement("span");
  const show = () => {
    name.textContent = boxKindLabel(settings.boxKind);
    button.setAttribute("aria-label", `Box selects: ${name.textContent}`);
  };
  button.append(name, uiIcon("caret", 10));
  button.addEventListener("click", async () => {
    const r = button.getBoundingClientRect();
    const picked = await chooseAtCursor({ x: r.left - 8, y: r.bottom - 8 }, BOX_KIND_OPTIONS.map((o) => ({ ...o, label: `${o.value === settings.boxKind ? "✓ " : "   "}${o.label}` })), 12);
    if (picked) updateSettings({ boxKind: picked.value });
  });
  show();
  onSettingsChange(show);
}
