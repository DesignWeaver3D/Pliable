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

/** Turns the top bar's box selection button into a drop button (icon, current kind, caret) that edits the saved `boxKind` setting and stays in step with it. */
export function installBoxKindControl(button: HTMLButtonElement) {
  button.title = BOX_KIND_TITLE;
  const name = document.createElement("span");
  const show = () => {
    name.textContent = boxKindLabel(settings.boxKind);
    button.setAttribute("aria-label", `Box selects: ${name.textContent}`);
  };
  const caption = Object.assign(document.createElement("span"), { textContent: "Box Select:" });
  name.className = "boxname"; // takes the spare room, so the label stays beside the icon and the caret stays at the right
  button.append(uiIcon("boxselect", 18), caption, name, uiIcon("caret", 10));
  button.addEventListener("click", async () => {
    const r = button.getBoundingClientRect();
    const picked = await chooseAtCursor({ x: r.left - 8, y: r.bottom - 8 }, BOX_KIND_OPTIONS.map((o) => ({ ...o, label: `${o.value === settings.boxKind ? "✓ " : "   "}${o.label}` })), 12, r.right);
    if (picked) updateSettings({ boxKind: picked.value });
  });
  show();
  onSettingsChange(show);
}
