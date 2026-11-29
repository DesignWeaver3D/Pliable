import { uiIcon } from "./icons.ts";
import { setDecimals, DEFAULT_DECIMALS, MAX_DECIMALS } from "./precision.ts";
import { setDecimalComma } from "./numberformat.ts";
import { numericField, fieldNumber, fieldText } from "./numberfield.ts";
import { MATERIALS, DEFAULT_MATERIAL_ID, getMaterial } from "./materials.ts";
/** User settings kept in the browser. Read the values through `settings`; they change live. */
export interface Settings {
  /** Pick radius in pixels for edges. */
  edgePickPx: number;
  /** Pick radius in pixels for vertices and hole centers. */
  vertexPickPx: number;
  /** Draw the model translucent and let edges and faces behind it be picked (see-through). */
  seeThrough: boolean;
  /** Face opacity in percent while see-through is on (0 to 60). */
  seeThroughOpacity: number;
  /** Minimum angle in degrees between faces for the Sharp edges selection. */
  sharpAngle: number;
  /** What a box selection picks: "auto" follows the current selection (edges when empty). */
  boxKind: "auto" | "edge" | "face" | "vertex";
  /** Give every body its own muted color in the 3D view and the body list. */
  randomBodyColors: boolean;
  /** Draw bodies as semi-gloss plastic with studio reflections; off gives the previous flat look. */
  glossyLook: boolean;
  /** Id of the default material: the look of the bodies and the mass of bodies that have no material of their own (see materials.ts). */
  material: string;
  /** Decimals shown for lengths and values (zeros after the last digit are never shown). */
  displayDecimals: number;
  /** Type decimals with a comma (12,5) instead of a point (see numberformat.ts). */
  decimalComma: boolean;
  /** Draw the scale cubes of the Move/Rotate/Scale gizmo (the button in its parameters panel; scaling is little used in engineering work). */
  showScaleCubes: boolean;
  /** How tool buttons that show a name are laid out: "inline" puts the icon beside the name, "stacked" puts a larger icon above it. */
  buttonStyle: "inline" | "stacked";
  /** Size of the whole interface in percent (50 to 300, steps of 5). It scales through the desktop window's page zoom, so it does nothing in a browser tab. */
  interfaceScale: number;
}

const KEY = "pliable.settings";
const DEFAULTS: Settings = { edgePickPx: 5, vertexPickPx: 8, seeThrough: false, seeThroughOpacity: 12, sharpAngle: 30, boxKind: "auto", randomBodyColors: true, glossyLook: true, material: DEFAULT_MATERIAL_ID, displayDecimals: DEFAULT_DECIMALS, decimalComma: false, showScaleCubes: true, buttonStyle: "inline", interfaceScale: 100 };

export const settings: Settings = { ...DEFAULTS };
const listeners: Array<() => void> = [];

try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  for (const k of Object.keys(DEFAULTS) as Array<keyof Settings>) {
    if (typeof saved[k] === typeof DEFAULTS[k]) (settings as any)[k] = saved[k];
  }
} catch {
  /* storage can be blocked; defaults apply */
}
if (settings.buttonStyle !== "stacked") settings.buttonStyle = "inline"; // only the two known values
settings.interfaceScale = clampScale(settings.interfaceScale);
setDecimals(settings.displayDecimals);
setDecimalComma(settings.decimalComma);
applyButtonStyle();

/** An interface scale in percent, rounded to a step of 5 and kept within 50 to 300. */
export function clampScale(percent: number): number {
  if (!Number.isFinite(percent)) return DEFAULTS.interfaceScale;
  return Math.min(300, Math.max(50, Math.round(percent / 5) * 5));
}

let appliedScale = 100;
/** Zoom the desktop window's page to the interface scale (the shell lets the page call this one command). A plain browser tab has no shell, so nothing happens. */
function applyInterfaceScale() {
  if (settings.interfaceScale === appliedScale) return;
  const invoke = (globalThis as any).__TAURI_INTERNALS__?.invoke;
  if (typeof invoke !== "function") return;
  appliedScale = settings.interfaceScale;
  try {
    Promise.resolve(invoke("plugin:webview|set_webview_zoom", { value: appliedScale / 100 })).catch(() => {});
  } catch {
    /* the zoom is only a convenience; a failure leaves the page at its current size */
  }
}
applyInterfaceScale(); // at startup, so the saved scale comes back after a restart

/** Put the button style on the page: the style sheet lays out every named tool button from this one class. */
function applyButtonStyle() {
  if (typeof document !== "undefined") document.documentElement.classList.toggle("stackedbtns", settings.buttonStyle === "stacked");
}

export function onSettingsChange(fn: () => void) {
  listeners.push(fn);
}

export function updateSettings(patch: Partial<Settings>) {
  Object.assign(settings, patch);
  setDecimals(settings.displayDecimals);
  setDecimalComma(settings.decimalComma);
  applyButtonStyle();
  settings.interfaceScale = clampScale(settings.interfaceScale);
  applyInterfaceScale();
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn());
}

let openKeys: (() => void) | null = null;
/** The keyboard shortcuts dialog is owned by the key router, which is created after the settings window. */
export function setKeysOpener(fn: () => void) {
  openKeys = fn;
}

/** Hints on/off live in the hint module; main.ts connects them so the settings window can show the switch. */
let hintsBinding: { get: () => boolean; set: (on: boolean) => void } | null = null;
export function setHintsBinding(b: { get: () => boolean; set: (on: boolean) => void }) {
  hintsBinding = b;
}

/** Every row of the settings window, for the command search. `id` is the row's data-setting value. */
export const SETTING_ENTRIES: { id: string; label: string; keywords: string[] }[] = [
  { id: "edgePickPx", label: "Edge pick range", keywords: ["select", "radius", "reach", "pixels"] },
  { id: "vertexPickPx", label: "Point pick range", keywords: ["vertex", "hole center", "snap", "radius", "pixels"] },
  { id: "displayDecimals", label: "Display precision", keywords: ["decimals", "rounding", "digits", "places", "numbers", "dimensions"] },
  { id: "decimalComma", label: "Comma as decimal", keywords: ["decimal", "separator", "point", "period", "european", "numbers", "typing", "locale"] },
  { id: "sharpAngle", label: "Sharp edge angle", keywords: ["crease", "select edges", "degrees"] },
  { id: "boxKind", label: "Box selects", keywords: ["marquee", "rubber band", "drag box", "edges", "faces", "vertices"] },
  { id: "seeThrough", label: "See-through", keywords: ["transparent", "x ray", "hidden edges"] },
  { id: "seeThroughOpacity", label: "See-through opacity", keywords: ["transparency", "alpha", "faces"] },
  { id: "randomBodyColors", label: "Random body colors", keywords: ["colour", "color", "muted", "bodies", "solids", "names", "tint"] },
  { id: "glossyLook", label: "Glossy plastic look", keywords: ["material", "shiny", "gloss", "realistic", "reflection", "flat", "graphics", "slow"] },
  { id: "material", label: "Default material", keywords: ["body", "plastic", "pla", "petg", "abs", "asa", "resin", "metal", "steel", "aluminium", "copper", "gold", "silver", "titanium", "cobalt", "look", "density"] },
  { id: "buttonStyle", label: "Button style", keywords: ["tool buttons", "icons", "stacked", "in-line", "inline", "names", "labels", "toolbar", "larger icons"] },
  { id: "interfaceScale", label: "Interface scale", keywords: ["zoom", "size", "bigger", "larger", "text", "icons", "buttons", "ui", "dpi", "percent", "desktop app"] },
  { id: "hints", label: "Hints", keywords: ["tips", "help line", "learning", "turn off"] },
  { id: "keys", label: "Keyboard shortcuts", keywords: ["hotkeys", "bindings", "rebind"] },
];

/** Current value text for a setting row, shown beside it in the search. */
export function settingValue(id: string): string {
  switch (id) {
    case "edgePickPx":
    case "vertexPickPx":
      return `${settings[id]} px`;
    case "sharpAngle":
      return `${settings.sharpAngle}°`;
    case "displayDecimals":
      return `${settings.displayDecimals} decimals`;
    case "seeThroughOpacity":
      return `${settings.seeThroughOpacity} %`;
    case "decimalComma":
      return settings.decimalComma ? "comma" : "point";
    case "seeThrough":
      return settings.seeThrough ? "on" : "off";
    case "material":
      return getMaterial(settings.material)?.name ?? "";
    case "glossyLook":
      return settings.glossyLook ? "on" : "off";
    case "randomBodyColors":
      return settings.randomBodyColors ? "on" : "off";
    case "boxKind":
      return settings.boxKind;
    case "buttonStyle":
      return settings.buttonStyle === "stacked" ? "stacked" : "in-line";
    case "interfaceScale":
      return `${settings.interfaceScale} %`;
    case "hints":
      return hintsBinding ? (hintsBinding.get() ? "on" : "off") : "";
    default:
      return "";
  }
}

let showSettings: ((id?: string) => void) | null = null;
/** Open the settings window and highlight one row (by SETTING_ENTRIES id). */
export function openSettings(id?: string) {
  showSettings?.(id);
}

/** A gear button that opens a small settings window inside `host`. */
export function createSettingsWindow(host: HTMLElement) {
  const button = document.createElement("button");
  button.id = "gear";
  button.append(uiIcon("gear", 20)); // the drawn gear, the same one the sketch card uses (the text glyph drew dark on some systems)
  button.title = "Settings: how close the pointer must be to pick edges and vertices, and display options";
  const panel = document.createElement("div");
  panel.id = "settingspanel";
  panel.hidden = true;
  const slider = (label: string, key: "edgePickPx" | "vertexPickPx" | "sharpAngle" | "seeThroughOpacity" | "displayDecimals", min: number, max: number, hint: string) => {
    const row = document.createElement("label");
    row.title = hint;
    row.dataset.setting = key;
    const text = document.createElement("span");
    const input = document.createElement("input");
    input.type = "range";
    input.title = hint;
    input.min = String(min);
    input.max = String(max);
    input.step = "1";
    const unit = key === "sharpAngle" ? "°" : key === "seeThroughOpacity" ? " %" : key === "displayDecimals" ? " decimals" : " px";
    const show = () => (text.textContent = `${label}: ${settings[key]}${unit}`);
    input.value = String(settings[key]);
    input.oninput = () => {
      updateSettings({ [key]: Number(input.value) });
      show();
    };
    show();
    row.append(text, input);
    return row;
  };
  const seeThrough = document.createElement("label");
  seeThrough.title = "Draw the model translucent and pick edges and faces hidden behind it (key X)";
  const check = document.createElement("input");
  check.type = "checkbox";
  check.checked = settings.seeThrough;
  check.title = seeThrough.title;
  check.onchange = () => updateSettings({ seeThrough: check.checked });
  seeThrough.append(check, " See-through");
  onSettingsChange(() => (check.checked = settings.seeThrough));
  const boxRow = document.createElement("label");
  boxRow.title = "What dragging a box selects. All takes faces, edges and vertices together; holding F, E or V while dragging restricts it to one kind.";
  const boxText = document.createElement("span");
  boxText.textContent = "Box selects";
  const boxSelect = document.createElement("select");
  for (const [value, name] of [["auto", "All (faces, edges, vertices)"], ["edge", "Edges"], ["face", "Faces"], ["vertex", "Vertices"]]) {
    const o = document.createElement("option");
    o.value = value;
    o.textContent = name;
    boxSelect.append(o);
  }
  boxSelect.title = boxRow.title;
  boxSelect.value = settings.boxKind;
  boxSelect.onchange = () => updateSettings({ boxKind: boxSelect.value as Settings["boxKind"] });
  boxRow.append(boxText, boxSelect);
  const styleRow = document.createElement("label");
  styleRow.title = "How tool buttons that show a name look. In-line puts the icon beside the name. Stacked puts a larger icon above the name, which is easier to see. Applies to the top tool strip and the sketch drawing and constraint buttons";
  const styleText = document.createElement("span");
  styleText.textContent = "Button style";
  const styleSelect = document.createElement("select");
  for (const [value, name] of [["inline", "In-line (icon beside the name)"], ["stacked", "Stacked (icon above the name)"]]) {
    const o = document.createElement("option");
    o.value = value;
    o.textContent = name;
    styleSelect.append(o);
  }
  styleSelect.title = styleRow.title;
  styleSelect.value = settings.buttonStyle;
  styleSelect.onchange = () => updateSettings({ buttonStyle: styleSelect.value as Settings["buttonStyle"] });
  styleRow.append(styleText, styleSelect);
  onSettingsChange(() => (styleSelect.value = settings.buttonStyle));
  const scaleRow = document.createElement("label");
  scaleRow.title = "Make text, icons and buttons larger or smaller, from 50 to 300 percent. Works in the desktop app only; a browser tab uses the browser's own zoom (Ctrl and +)";
  const scaleText = document.createElement("span");
  const scaleRange = document.createElement("input");
  scaleRange.type = "range";
  scaleRange.min = "50";
  scaleRange.max = "300";
  scaleRange.step = "5";
  scaleRange.title = scaleRow.title;
  const scaleBox = numericField(document.createElement("input"));
  scaleBox.size = 4;
  scaleBox.title = scaleRow.title;
  const scaleReset = document.createElement("button");
  scaleReset.textContent = "Reset";
  scaleReset.title = "Put the interface scale back to 100 percent";
  const showScale = () => {
    scaleText.textContent = "Interface scale (%)";
    scaleRange.value = String(settings.interfaceScale);
    if (document.activeElement !== scaleBox) scaleBox.value = fieldText(settings.interfaceScale);
  };
  scaleRange.oninput = () => updateSettings({ interfaceScale: fieldNumber(scaleRange) ?? settings.interfaceScale });
  scaleBox.onchange = () => {
    const n = fieldNumber(scaleBox);
    updateSettings({ interfaceScale: n === null ? settings.interfaceScale : n });
    scaleBox.value = fieldText(settings.interfaceScale);
  };
  scaleReset.onclick = () => updateSettings({ interfaceScale: DEFAULTS.interfaceScale });
  scaleRow.append(scaleText, scaleRange, scaleBox, scaleReset);
  showScale();
  onSettingsChange(showScale);
  const colorsRow = document.createElement("label");
  colorsRow.title = "Give every body its own muted color in the 3D view, with its name in the body list in the same color";
  const colorsCheck = document.createElement("input");
  colorsCheck.type = "checkbox";
  colorsCheck.checked = settings.randomBodyColors;
  colorsCheck.title = colorsRow.title;
  colorsCheck.onchange = () => updateSettings({ randomBodyColors: colorsCheck.checked });
  colorsRow.append(colorsCheck, " Random body colors");
  onSettingsChange(() => (colorsCheck.checked = settings.randomBodyColors));
  const glossRow = document.createElement("label");
  glossRow.title = "Draw bodies as semi-gloss plastic with soft reflections. Turn off for the flat look, which is lighter on slow graphics";
  const glossCheck = document.createElement("input");
  glossCheck.type = "checkbox";
  glossCheck.checked = settings.glossyLook;
  glossCheck.title = glossRow.title;
  glossCheck.onchange = () => updateSettings({ glossyLook: glossCheck.checked });
  glossRow.append(glossCheck, " Glossy plastic look");
  onSettingsChange(() => (glossCheck.checked = settings.glossyLook));
  const matRow = document.createElement("label");
  matRow.title = "The material of every body that has none of its own (right-click a body in the body list to give it one) and what the bodies look like. Plastics and resins keep the random body colors; metals show their own color and ignore them. Needs the glossy plastic look (off gives the flat look for every material)";
  const matText = document.createElement("span");
  matText.textContent = "Default material ";
  const matSelect = document.createElement("select");
  for (const group of ["Plastic", "Resin", "Metal"]) {
    const og = document.createElement("optgroup");
    og.label = group;
    for (const m of MATERIALS.filter((x) => x.group === group)) {
      const o = document.createElement("option");
      o.value = m.id;
      o.textContent = m.name;
      og.append(o);
    }
    matSelect.append(og);
  }
  matSelect.title = matRow.title;
  matSelect.value = settings.material;
  matSelect.onchange = () => updateSettings({ material: matSelect.value });
  matRow.append(matText, matSelect);
  onSettingsChange(() => (matSelect.value = settings.material));
  const commaRow = document.createElement("label");
  commaRow.title = "Type decimals with a comma (12,5) instead of a point (12.5) in every number field. Numbers already shown keep their point until their field is reopened";
  const commaCheck = document.createElement("input");
  commaCheck.type = "checkbox";
  commaCheck.checked = settings.decimalComma;
  commaCheck.title = commaRow.title;
  commaCheck.onchange = () => updateSettings({ decimalComma: commaCheck.checked });
  commaRow.append(commaCheck, " Comma as decimal");
  onSettingsChange(() => (commaCheck.checked = settings.decimalComma));
  const hintsRow = document.createElement("label");
  hintsRow.title = "Show the key hint line and first-use tips at the bottom of the view";
  const hintsCheck = document.createElement("input");
  hintsCheck.type = "checkbox";
  hintsCheck.checked = hintsBinding?.get() ?? true;
  hintsCheck.title = hintsRow.title;
  hintsCheck.onchange = () => hintsBinding?.set(hintsCheck.checked);
  hintsRow.append(hintsCheck, " Hints and tips");
  const heading = document.createElement("b");
  heading.textContent = "Settings";
  const reset = document.createElement("button");
  reset.textContent = "Reset picking";
  reset.title = "Put the edge and point pick ranges back to their default values";
  reset.onclick = () => {
    updateSettings({ edgePickPx: DEFAULTS.edgePickPx, vertexPickPx: DEFAULTS.vertexPickPx });
    panel.replaceChildren(...build());
  };
  const keysButton = document.createElement("button");
  keysButton.textContent = "Keyboard shortcuts...";
  keysButton.title = "See and change the keyboard shortcuts (also: press ? or search for shortcuts)";
  keysButton.onclick = () => {
    panel.hidden = true;
    openKeys?.();
  };
  const build = () => {
    seeThrough.dataset.setting = "seeThrough";
    boxRow.dataset.setting = "boxKind";
    styleRow.dataset.setting = "buttonStyle";
    scaleRow.dataset.setting = "interfaceScale";
    hintsRow.dataset.setting = "hints";
    commaRow.dataset.setting = "decimalComma";
    colorsRow.dataset.setting = "randomBodyColors";
    glossRow.dataset.setting = "glossyLook";
    matRow.dataset.setting = "material";
    keysButton.dataset.setting = "keys";
    check.checked = settings.seeThrough;
    boxSelect.value = settings.boxKind;
    hintsCheck.checked = hintsBinding?.get() ?? true;
    return rows();
  };
  const rows = () => [
    heading,
    slider("Edge pick range", "edgePickPx", 1, 14, "How close the pointer must be to an edge to pick it. Lower it to reach small faces."),
    slider("Point pick range", "vertexPickPx", 1, 16, "How close the pointer must be to a vertex or hole center to pick it."),
    slider("Display precision", "displayDecimals", 1, MAX_DECIMALS, "How many decimals lengths and values show and how finely mouse drags round, up to 8. It covers measurements, dimensions, tool forms and handle labels. Zeros after the last digit are never shown, so 10 stays 10. The core always works at full precision."),
    commaRow,
    slider("Sharp edge angle", "sharpAngle", 5, 90, "Sharp edges selects connected edges whose faces meet at this angle or more."),
    boxRow,
    styleRow,
    scaleRow,
    seeThrough,
    slider("See-through opacity", "seeThroughOpacity", 0, 60, "How visible the faces stay while see-through is on. 0 is fully clear; higher shows the surface more."),
    colorsRow,
    glossRow,
    matRow,
    hintsRow,
    reset,
    keysButton,
  ];
  panel.append(...build());
  button.onclick = () => {
    if (panel.hidden) panel.replaceChildren(...build());
    panel.hidden = !panel.hidden;
  };
  showSettings = (id) => {
    panel.replaceChildren(...build());
    panel.hidden = false;
    const row = id ? panel.querySelector<HTMLElement>(`[data-setting="${id}"]`) : null;
    if (!row) return;
    row.classList.add("found");
    row.scrollIntoView({ block: "nearest" });
    row.querySelector<HTMLElement>("input,select,button")?.focus({ preventScroll: true });
    window.setTimeout(() => row.classList.remove("found"), 4000);
  };
  host.append(button, panel);
  // Close on any press outside the window (capture phase, so the 3D view cannot swallow it).
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!panel.hidden && !panel.contains(e.target as Node) && !button.contains(e.target as Node)) panel.hidden = true;
    },
    true,
  );
}
