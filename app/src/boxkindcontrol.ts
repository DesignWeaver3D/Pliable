import { onSettingsChange, settings, updateSettings, type Settings } from "./settings.ts";

/** The choices of the top bar's box selection dropdown, in order. */
export const BOX_KIND_OPTIONS: { value: Settings["boxKind"]; label: string }[] = [
  { value: "auto", label: "Box: All" },
  { value: "face", label: "Box: Faces" },
  { value: "edge", label: "Box: Edges" },
  { value: "vertex", label: "Box: Vertices" },
];

export const BOX_KIND_TITLE = "What dragging a box selects. All takes faces, edges and vertices together; holding F, E or V while dragging restricts it to one kind. Kept on this computer.";

/** Fills the top bar's box selection dropdown and keeps it in step with the saved `boxKind` setting. */
export function installBoxKindControl(select: HTMLSelectElement) {
  select.title = BOX_KIND_TITLE;
  for (const o of BOX_KIND_OPTIONS) {
    const option = document.createElement("option");
    option.value = o.value;
    option.textContent = o.label;
    select.append(option);
  }
  const show = () => (select.value = settings.boxKind);
  select.onchange = () => updateSettings({ boxKind: select.value as Settings["boxKind"] });
  show();
  onSettingsChange(show);
}
