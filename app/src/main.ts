/** The composition root of the app: creates the 3D view, the core client, the panels and the sketch mode, and wires them to one another. New behavior goes in its own module, not here. */
import { installTimingLog } from "./devtimingpage.ts";
import { leavePromptDisabled } from "./leaveprompt.ts";
import * as THREE from "three";
import { moveHandlesAt } from "./placepick.ts";
import { applyToVisible } from "./applyto.ts";
import { AltCopyToggle, altCopyApplies } from "./altcopy.ts";
import { bodyCentres, movedBodies } from "./slide.ts";
import { PointPicker, ReferenceView } from "./reference.ts";
import { installAlphaUi, showDiagnostics, showLaunchNotice, showMessage } from "./alpha.ts";
import { installMessageLog } from "./messagelog.ts";
import { installStatusGuard } from "./statusguard.ts";
import type { PlaneData } from "./sketchmodel.ts";
import { CoreClient, type MeshData } from "./client.ts";
import { SketchMode } from "./sketch.ts";
import type { Tool as SketchTool } from "./sketchtypes.ts";
import { SketchBar } from "./sketchbar.ts";
import { ToolPanel, type ParamValue } from "./toolpanel.ts";
import { NavCube, VIEW_KEYS } from "./navcube.ts";
import { SectionView } from "./sectionview.ts";
import { SectionPanel } from "./sectionpanel.ts";
import { DimensionOverlay } from "./dimensions.ts";
import { DimensionEditor } from "./dimedit.ts";
import { KeptSketches } from "./keptsketches.ts";
import { acceptsWithRail } from "./sketchrail.ts";
import { SKETCH_CONSTRAINT_KEYS } from "./sketchkeys.ts";
import { SKETCH_TOOL_KEYS, nextToolForKey } from "./sketchtoolkeys.ts";
import { currentOfGroup, groupOfTool } from "./sketchstripgroups.ts";
import { statefulGroupOf } from "./sketchconstraintgroups.ts";
import { pressSlotKey } from "./sketchslotkey.ts";
import { deleteAction, isTyping, type RowRef } from "./listdelete.ts";
import { IS_MAC } from "./platform.ts";
import { resolvePick } from "./pulldir.ts";
import { edgeMiddle } from "./edgepick.ts";
import { DatumPlanes } from "./datumplanes.ts";
import { ImagePlanes } from "./imageplanes.ts";
import { ImageScaleMode } from "./imagescale.ts";
import { ImageCard } from "./imagecard.ts";
import { ImageMove } from "./imagemove.ts";
import { addImage, chooseImage } from "./imageimport.ts";
import type { ImageEntry } from "./imagemath.ts";
import type { DatumPlane, MirrorMode } from "./datumcorners.ts";
import { connectCore } from "./coreconnect.ts";
import { installHoleCentreMove } from "./holecentremove.ts";
import { installBoxKindControl } from "./boxkindcontrol.ts";
import { SETTING_ENTRIES, createSettingsWindow, onSettingsChange, openSettings, setHintsBinding, setKeysOpener, settingValue, settings } from "./settings.ts";
import { MeasurePanel, type MeasureReply } from "./measure.ts";
import { KeyRouter } from "./keyrouter.ts";
import { HintLine } from "./hints.ts";
import { exportAs as saveModel, installFileOpening } from "./filesave.ts";
import { askUnsaved } from "./closeprompt.ts";
import { takeSavedName } from "./shellsave.ts";
import { installShellMenu, type FileCommandId, type MenuWindow } from "./shellmenu.ts";
import { askApplyOrDiscard, isArrayTool } from "./arrayprompt.ts";
import { askRestore, dismissRestorePrompt } from "./restoreprompt.ts";
import { app, bodyView } from "./appstate.ts";
import { createToolStrip } from "./toolstrip.ts";
import { helperSignature as helperSignatureOf, selectionHelpers as selectionHelpersOf, type HelperDeps } from "./toolhelpers.ts";
import { expand, renderChips as chipsRender } from "./relatedrules.ts";
import { installBodyActions } from "./bodyactions.ts";
import { Palette, type Command } from "./palette.ts";
import { toolKeywords } from "./search.ts";
import { askMeshOptions } from "./meshexportdialog.ts";
import { TOOLS_HANDLE_ICON, uiIcon } from "./icons.ts";
import type { AnchorInfo } from "./placepick.ts";
import { acceptsSelection, describeNeeds, dragParam, toolTooltip, type HandleInfo, type ToolInfo } from "./tools.ts";
import { switchToTwoDistances } from "./twodistances.ts";
import { Viewport, type Sel } from "./viewport.ts";
import { usage, type Surface } from "./usage.ts";
import { interaction } from "./interactionlogic.ts";
import { createWaitingTool, waitingHint } from "./toolwaiting.ts";
import { bodiesOf } from "./visibility.ts";
import { createSelection } from "./selection.ts";
import { SidePanel } from "./sidepanel.ts";
import { createModelView } from "./modelview.ts";
import { createPinnedDims } from "./pinneddimwire.ts";
import { createItemDrag } from "./itemdrag.ts";
import { createPushPullCard } from "./pushpullwire.ts";
import { createHoleEditor, type HoleReply } from "./holeeditorcard.ts";
import { HOLE_EDITOR_ID, holeEditorTool } from "./holeeditortool.ts";
import { BOSS_EDITOR_ID, bossEditorTool } from "./bosseditortool.ts";
import { withoutHelpers } from "./layout.ts";
import { modeGroupOf, modeGroupTools, modeHeader, MODE_MEMBERS } from "./modetools.ts";
import { keyNames } from "./platform.ts";
import { createTestHook } from "./testhook.ts";
import { hasUnsavedWork, pageTitle, projectBaseName } from "./unsaved.ts";
import { type ProjectFile, afterSave, asking, openedFrom, titleName } from "./projectfile.ts";

const $ = (id: string) => document.getElementById(id)!;
const status = $("status");
// A warning (orange) stays only while its own text is showing; any other message replaces it.
let warnedText: string | null = null;
new MutationObserver(() => {
  if (status.classList.contains("warn") && status.textContent !== warnedText) status.classList.remove("warn");
}).observe(status, { childList: true, characterData: true, subtree: true });
const selected = $("selected");
const DEV = new URLSearchParams(location.search).has("dev"); // ?dev=1 shows triangle counts and timings
const latency = $("latency");
if (!DEV) latency.hidden = true;
const undoButton = $("undo") as HTMLButtonElement;
const redoButton = $("redo") as HTMLButtonElement;
const fileInput = $("file") as HTMLInputElement;
const select = $("demo") as HTMLSelectElement;
let loadedSample = [...select.options].find((option) => option.value)!.value; // the sample open now (the first one at start); also names exported files
const viewport = new Viewport($("viewport"));
if (DEV) (window as any).__viewport = viewport; // for timing the view from the console
const core = new CoreClient();
core.deltaMesh = true; // replies that carry only the changed bodies (meshframe.ts); dev mode also compares each with a whole reply
core.compareDeltas = DEV && !new URLSearchParams(location.search).has("nocompare"); // ?nocompare=1 leaves out the extra whole-reply request, which would disturb timings
if (DEV && import.meta.env.DEV) installTimingLog();
core.hiddenBodies = () => [...bodyView.hidden];
core.interactChoice = () => interaction.sent();
core.onInteract = (report) => interaction.setReport(report);
usage.attach(core);
installAlphaUi($("menupanel"), core);
installMessageLog(status, showMessage); // errors and warnings are kept for Copy diagnostics; a click on a cut-short message shows it whole
// An error or warning stays until clicked; plain messages fade after a few seconds unless a tool, sketch or connection attempt is still using them.
installStatusGuard(status, {
  keepInfo: (text) => {
    try {
      return /^connecting/i.test(text) || armedTool !== null || sketch.active || toolPanel.isOpen || pushPullCard.isOpen || !!viewport.interceptor;
    } catch {
      return true; // not everything is set up yet
    }
  },
});

const BUSY_LABELS: Record<string, string> = {
  import_step: "Importing", combine_step: "Combining", export_step: "Exporting", export_cad: "Exporting", save_project: "Saving", open_project: "Opening", open_demo: "Opening",
  restore_session: "Restoring", tool_commit: "Applying", sketch_extrude: "Building", undo: "Undoing", redo: "Redoing",
};
const busyBox = $("busy");
const busyText = $("busytext");
core.onBusy = (busy) => {
  busyBox.hidden = busy === null;
  if (busy) busyText.textContent = `${BUSY_LABELS[busy.type] ?? "Working"}... ${Math.floor(busy.seconds)} s`;
};
const measurePanel = new MeasurePanel($("measure"));
const dimensionOverlay = new DimensionOverlay($("viewport"), () => viewport.camera);
createSettingsWindow(document.body);
installBoxKindControl($("boxkind") as HTMLButtonElement);
const navCube = new NavCube($("navcube"), viewport);
const reference = new ReferenceView(viewport);
const pointPicker = new PointPicker(viewport, reference, (text) => (status.textContent = text));
const seeThroughButton = $("seethrough");
const section = new SectionView(viewport, () => !toolPanel.isOpen && !viewport.interceptor);
const sectionButton = document.createElement("button");
sectionButton.id = "section";
sectionButton.append(uiIcon("section"));
sectionButton.addEventListener("click", () => (section.active ? section.close() : section.open()));
let sectionPanel: SectionPanel | undefined;
let sectionShown = false;
const syncSection = () => {
  sectionButton.classList.toggle("active", section.active);
  sectionButton.setAttribute("aria-pressed", String(section.active));
  sectionButton.title = `Section view ${section.active ? "on" : "off"}: cut the model with a plane in the view, with hatched cut faces; where bodies overlap the cut is red`;
  if (section.active !== sectionShown) {
    sectionShown = section.active;
    sectionPanel?.setOpen(sectionShown);
  }
};
navCube.group.prepend(sectionButton);
navCube.group.append(seeThroughButton, $("axes"));
seeThroughButton.addEventListener("click", () => viewport.toggleSeeThrough());
const syncSeeThrough = () => {
  seeThroughButton.classList.toggle("active", settings.seeThrough);
  seeThroughButton.setAttribute("aria-pressed", String(settings.seeThrough));
  seeThroughButton.title = `See-through ${settings.seeThrough ? "on" : "off"} (${keys.keymap.hint("display.seeThrough") || "X"}): faces transparent, hidden edges and faces can be picked`;
};
viewport.manipulator.setScaleShown(settings.showScaleCubes);
onSettingsChange(() => viewport.manipulator.setScaleShown(settings.showScaleCubes)); // the panel button of Move/Rotate/Scale
onSettingsChange(syncSeeThrough); // first call after the key router exists, below
const axesButton = $("axes");
axesButton.prepend(uiIcon("axes"));
const syncAxes = () => axesButton.classList.toggle("active", reference.visible);
axesButton.addEventListener("click", () => {
  reference.setVisible(!reference.visible);
  syncAxes();
});
syncAxes();
viewport.onFrame = () => {
  // One failing part must not stop the others from updating on later frames.
  for (const part of [() => reference.tick(), () => dimensionOverlay.draw(), () => navCube.update(), () => section.tick()]) {
    try {
      part();
    } catch (e) {
      logOnce("frame", e);
    }
  }
};
core.onMessageArrived = () => viewport.wake();
viewport.onFrameError = (message) => showError(new Error(message));
const loggedErrors = new Set<string>();
/** Console-log an error once per kind, so a failure repeating every frame does not flood the console. */
function logOnce(kind: string, e: unknown) {
  if (loggedErrors.has(kind)) return;
  loggedErrors.add(kind);
  console.error(`Pliable ${kind} update failed (later updates continue):`, e);
}

// Tool registry from the core, the current selection, and which tool a drag runs.
let tools: ToolInfo[] = [];
let armedTool: string | null = null; // tool the user chose in the toolbar or palette
const waitingTool = createWaitingTool(); // a tool chosen from the drawer before its selection exists

/** The tool the chips speak for: the armed tool, else the open form's tool, else none (a choice for all tools). */
function chipTool(): string | null {
  return armedTool ?? toolPanel.openToolId;
}
const chips = $("chips");
// The hint line and the tip stand above the chips instead of on top of them.
new ResizeObserver(() => document.documentElement.style.setProperty("--chips-h", `${chips.offsetHeight}px`)).observe(chips);
function renderChips() {
  toolPanel.selectionChanged();
  chipsRender({
    chips, viewport, tool: chipTool, changed: () => {
      renderToolbar();
      toolPanel.renderList();
    }
  });
  // While Fillet/Chamfer is armed with edges selected, a chip switches to two distances (a chamfer being created).
  if (armedTool === "fillet_chamfer" && app.currentSels.some((s) => s.kind === "edge")) {
    const two = document.createElement("button");
    two.textContent = "Two distances";
    two.title = "Bevel with a different distance on each side: switches to Chamfer (two distances), with the first face beside the edge as the reference";
    two.addEventListener("click", () => twoDistances(1));
    chips.append(two);
  }
}

/** The tools with a button (the Hole Editor's helper tools are run by its card only). */
function listedTools(): ToolInfo[] {
  return withoutHelpers(tools).filter((t) => !MODE_MEMBERS.has(t.id));
}

/** The core's refined list holds the tool (a combined tool counts when any of its modes is in it). */
function refinedHas(id: string): boolean {
  const group = modeGroupOf(id);
  return (group?.id === id ? group.modes.some((m) => app.refined!.includes(m.tool)) : app.refined!.includes(id));
}

/** Tools usable with the current selection: counts checked here, the core's extra checks once it replies. */
function usableTools(): ToolInfo[] {
  return listedTools().filter((t) => (acceptsSelection(t, expand(t, app.currentSels)) || acceptsWithRail(t, expand(t, app.currentSels), app.chosenSketch) || (t.id === "move_body" && movableObject())) && (app.refined === null || refinedHas(t.id)));
}

/** Whether the selection has what the tool takes (the counts, the chosen rail or a movable sketch), whatever the core adds. */
function fitsSelection(t: ToolInfo): boolean {
  return acceptsSelection(t, expand(t, app.currentSels)) || acceptsWithRail(t, expand(t, app.currentSels), app.chosenSketch) || (t.id === "move_body" && movableObject());
}

/** A tool chosen in the drawer: with a fitting selection it starts as usual; otherwise it waits and says what to select. */
function waitForSelection(tool: ToolInfo): boolean {
  if (fitsSelection(tool)) {
    waitingTool.cancel();
    return false;
  }
  waitingTool.wait(tool);
  status.classList.remove("error");
  status.textContent = waitingHint(tool);
  return true;
}

/** A tool chosen whose selection does not fit: it waits (see waitForSelection) and the panel already shows its parameters, with nothing previewed.
 *  The form is a card nothing was changed in, so choosing the selection closes it and the waiting tool then starts as usual. Tools that have no form of their own (the editors, the drag tools but Push/Pull) show only the status line. */
function waitWithPanel(tool: ToolInfo): boolean {
  if (!waitForSelection(tool)) return false;
  toolPanel.close(); // the open form (if any) is dropped
  if (tool.id !== "push_pull") pushPullCard.close();
  if (tool.id === "push_pull") pushPullCard.open();
  else if (tool.id !== HOLE_EDITOR_ID && tool.id !== BOSS_EDITOR_ID) {
    const group = modeGroupOf(tool.id);
    const shown = group?.id === tool.id ? tools.find((t) => t.id === (lastMode.get(group.id) ?? group.modes[0].tool)) : tool;
    if (shown && dragParam(shown) === null) toolPanel.openForm(shown, {}, "drawer", undefined, true);
  }
  return true;
}

/** The kept sketch Move/Rotate would move: the sketch whose row was picked, or whose region was picked in the view. */
function movableSketch(): number | null {
  if (app.pickedRow?.list === "sketch") return app.pickedRow.id;
  const pending = app.pendingProfile;
  if (pending && app.committed === pending.mesh && app.currentSels.length > 0 && app.currentSels.every((s) => s.kind === "face" && pending.faces.includes(s.id))) return pending.sketchId;
  if (app.chosenSketch !== null && app.currentSels.length === 0) return app.chosenSketch; // chosen with Shift+click on its curve, nothing else selected
  return null;
}
/** The image row last clicked: Move/Rotate moves its picture (see imagemove.ts). */
function movableImage(): number | null {
  return app.pickedRow?.list === "image" ? app.pickedRow.id : null;
}
/** Whether Move/Rotate has a sketch or an image to move. */
function movableObject(): boolean {
  return movableSketch() !== null || movableImage() !== null;
}
/** The kept sketch chosen with Shift or Ctrl+click on its curve in the view; kept beside the face and edge selection. */
function setChosenSketch(id: number | null) {
  if (app.chosenSketch === id) return;
  app.chosenSketch = id;
  keptSketches.setChosen(id);
}
/** The kept sketch the open Move/Rotate form is moving (its plane moves, see sketchmove.py); null for a body move. */
let sketchMove: number | null = null;
/** "Alt: copy on" or "Alt: copy off", kept on the status line while the tool stays open (altcopy.ts). */
let altCopyNote = "";

/** Open Move/Rotate for a sketch: the region pick that led here is taken out of the model first, then the same arrows and rings move the sketch. */
async function openSketchMove(tool: ToolInfo, id: number, surface: Surface) {
  await dropPendingProfile();
  toolPanel.openForm(tool, {}, surface); // this closes a form open before, which would reset the move below
  sketchMove = id;
  status.classList.remove("error");
  status.textContent = "Moving the sketch: drag the arrows and rings or type values, then Apply (Esc cancels)";
}

async function runSketchMovePreview(values: Record<string, ParamValue>) {
  const seq = ++formPreviewSeq;
  const id = sketchMove;
  if (id === null) return;
  try {
    const reply = await core.request<{ plane: PlaneData; handles: HandleInfo[] }>("sketch_move", { sketch_id: id, params: values });
    if (!toolPanel.isOpen || seq !== formPreviewSeq || sketchMove !== id) return; // closed or a newer preview was asked for
    keptSketches.previewPlane(id, reply.plane, (values.copy as number) >= 0.5); // Apply to Copy previews the copy and leaves the original
    viewport.manipulator.setHandles(moveHandlesAt(reply.handles, toolPanel.basePosition()));
    status.classList.remove("error");
  } catch (e) {
    if (seq !== formPreviewSeq) return;
    status.textContent = (e as Error).message;
    status.classList.add("error");
  }
}

/** The tool a drag on `sels` runs: the armed one if it applies, else the first with a drag parameter. */
function dragToolFor(sels: Sel[]): ToolInfo | null {
  const candidates = tools.filter((t) => dragParam(t) !== null && acceptsSelection(t, expand(t, sels)));
  return candidates.find((t) => t.id === armedTool) ?? candidates[0] ?? null;
}

/** The strip button that lights: the tool whose parameters the panel shows (the Hole Editor's sections count for its button, a combined tool's mode for its group), else the armed tool. */
function activeStripToolId(): string | undefined {
  if (toolPanel.isOpen) {
    const id = toolPanel.openToolId!;
    const editor = holeEditor.shownEditor(id);
    return editor ?? modeGroupOf(id)?.id ?? id;
  }
  if (pushPullCard.isOpen) return "push_pull";
  return armedTool ?? undefined;
}

/** The hole, boss or cut tool whose axis handles show for a selected hole face or rim, boss wall (or the wall of a square or slot cut) (none while a drag tool is armed). */
function holeHandleTool(sels: Sel[]): ToolInfo | null {
  if (armedTool !== null || sels.length !== 1) return null;
  const id = app.refined?.includes("edit_hole") ? "edit_hole" : app.refined?.includes("edit_boss") ? "edit_boss" : app.refined?.includes("edit_void") ? "edit_void" : null; // a round hole or boss, else a square or slot cut
  return id ? (tools.find((t) => t.id === id) ?? null) : null;
}
let selectionHandleTool: ToolInfo | null = null; // the tool the handles now shown on the selection belong to

/** An open form hides the selection's handles, except the Fillet/Chamfer card that opened by itself on the selected edges (its handles are the way to drag it). */
function formHidesHandles(): boolean {
  return toolPanel.isOpen && !(toolPanel.isCard && toolPanel.openToolId === "fillet_chamfer");
}

/** With a selection and no form open, the tool a drag would run shows its handles (push/pull's arrow on the face). */
async function refreshSelectionHandles() {
  const sels = app.currentSels;
  if (viewport.interceptor) {
    viewport.manipulator.clear(); // a sketch is open: model handles would sit over it
    return;
  }
  const tool = sels.length && !formHidesHandles() ? (holeHandleTool(sels) ?? dragToolFor(sels)) : null;
  selectionHandleTool = tool;
  if (!tool?.hasHandles || tool.startsFrom === "tool") {
    viewport.manipulator.clear();
    return;
  }
  try {
    const reply = await core.request<{ handles: HandleInfo[] }>("tool_handles", { tool: tool.id, selection: selectionPayload(expand(tool, sels)), params: tool.id === "push_pull" ? viewport.pullDirection.params() : {} });
    if (app.currentSels !== sels || formHidesHandles()) return; // the selection changed or a form took over while waiting
    viewport.manipulator.setHandles(reply.handles);
  } catch {
    viewport.manipulator.clear(); // handles are a convenience; the plain drag still works
  }
}

const toolbar = $("tools");
$("drawerbtn").prepend(uiIcon(TOOLS_HANDLE_ICON, 24));

// Icons beside the labels of the top bar buttons (the label stays: icons alone are not self-explanatory).
for (const [id, name] of [["menubtn", "menu"], ["undo", "undo"], ["redo", "redo"], ["editlast", "edit"]] as const) $(id).prepend(uiIcon(name));
$("palette-input").parentElement!.insertBefore(Object.assign(uiIcon("search"), { className: "icon searchicon" }), $("palette-input"));

// File menu: model, import/export and view toggles live in one popup so the top bar stays small.
const menuPanel = $("menupanel");
$("menubtn").addEventListener("click", () => {
  menuPanel.hidden = !menuPanel.hidden;
});
menuPanel.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest("button")) menuPanel.hidden = true;
});
menuPanel.addEventListener("change", (e) => {
  if (["demo", "exportmesh"].includes((e.target as HTMLElement).id)) menuPanel.hidden = true;
});
document.addEventListener("pointerdown", (e) => {
  if (!menuPanel.hidden && !(e.target as HTMLElement).closest("#menuwrap")) menuPanel.hidden = true;
}, true);

// Browse drawer: every tool by group, hidden until asked for (the left handle, key T, or the strip's "..." button). It opens and closes only from the handle or T: clicking tools or the 3D view never closes it.
const drawer = $("drawer");
function toggleDrawer(open = drawer.hidden, usableOnly?: boolean) {
  drawer.hidden = !open;
  document.documentElement.style.setProperty("--leftw", open ? "calc(492px + var(--handlew))" : "calc(212px + var(--handlew))");
  document.documentElement.style.setProperty("--drawerw", open ? "280px" : "0px"); // the drawer sits at the edge and pushes the body list over; the tool form and the measurement card sit beside both
  renderToolbar(); // the strip's room depends on the drawer
  $("drawerbtn").setAttribute("aria-expanded", String(open));
  if (usableOnly !== undefined) {
    ($("drawerusable") as HTMLInputElement).checked = usableOnly;
    drawer.classList.toggle("usableonly", usableOnly);
  }
}
$("drawerbtn").addEventListener("click", () => {
  toggleDrawer();
  menuPanel.hidden = true;
});
$("drawerusable").addEventListener("change", (e) => drawer.classList.toggle("usableonly", (e.target as HTMLInputElement).checked));



/** While a sketch is open the top strip holds the drawing tools instead of the model's tools. The sketch itself is made below. */
let currentSketchTool: () => SketchTool = () => "select";
let chooseSketchTool: (tool: SketchTool) => void = () => { };
let sketchConstraints: () => { label: string; enabled: boolean }[] = () => [];
let chooseConstraint: (label: string) => void = () => { };
let stripLast: () => Record<string, string> = () => ({});
let sketchNames: () => { drawing: boolean; constraints: boolean } = () => ({ drawing: false, constraints: true });

const { renderToolbar } = createToolStrip({
  toolbar,
  sketchOpen: () => !!viewport.interceptor,
  sketchTool: () => currentSketchTool(),
  chooseSketchTool: (tool) => chooseSketchTool(tool),
  sketchConstraints: () => sketchConstraints(),
  sketchNames: () => sketchNames(),
  chooseConstraint: (label) => chooseConstraint(label),
  stripLast: () => stripLast(),
  drawerHidden: () => !!drawer.hidden,
  toggleDrawer: (open, usableOnly) => toggleDrawer(open, usableOnly),
  selection: () => app.currentSels,
  allTools: () => listedTools(),
  usableTools: () => usableTools(),
  startTool: (tool) => {
    if (fitsSelection(tool)) return armTool(tool, "strip");
    void settleOpenArray().then(() => { waitWithPanel(tool); }); // dimmed: waits for its selection, as in the drawer
  },
  activeToolId: () => activeStripToolId(),
  helperSignature: () => helperSignature(),
  selectionHelpers: () => selectionHelpers(),
  renderChips: () => renderChips(),
});

// The docked parameters panel on the right (see sidepanel.ts); the strip's room depends on it like on the drawer.
const dock = new SidePanel($("dock"), $("dockbtn"), () => renderToolbar());
dock.onHiddenContent = () => { status.textContent = "The parameters are in the hidden panel (Shift+T shows it)."; };


const helperDeps: HelperDeps = {
  core,
  status,
  committed: () => app.committed,
  selection: () => app.currentSels,
  select: (sels) => {
    viewport.selectItems(sels);
    setSelection(sels);
  },
  editPrimitive: (id) => editPrimitive(id),
  sharpAngle: () => settings.sharpAngle,
};
const helperSignature = () => helperSignatureOf(helperDeps);
const selectionHelpers = () => selectionHelpersOf(helperDeps);

/** Reopen the creation form and handles of an editable primitive body, filled with the values it was made with. */
async function editPrimitive(id: number) {
  await settleOpenArray(); // an array still being edited is applied or discarded first
  const body = app.committed ? bodiesOf(app.committed).find((b) => b.id === id) : undefined;
  const tool = body?.editable && body.recipe ? tools.find((t) => t.id === body.recipe!.tool) : undefined;
  if (!body || !tool || !body.recipe) {
    status.textContent = body?.why ?? "That body is not an editable primitive";
    return;
  }
  const picked: Sel[] = [{ kind: "body", id }];
  viewport.selectItems(picked);
  setSelection(picked);
  toolPanel.openForm(tool, body.recipe.params, "other", id);
  status.classList.remove("error");
  status.textContent = `Editing ${body.name}: change the values or drag its handles, then Apply (Esc cancels)`;
}

/** Combined tools whose modes all take the same selection (the edge handling of Fillet/Chamfer does not apply). */
const ARRAY_LIKE: ReadonlySet<string> = new Set(["array_modes", "add_modes"]);

/** A mode button of a combined tool was pressed: open that mode's tool on the edges. The chamfers measured on a face reopen on the face beside the first edge (twodistances.ts). */
function chooseMode(member: ToolInfo) {
  if (ARRAY_LIKE.has(modeGroupOf(member.id)?.id ?? "")) { // the arrays and primitives: the same selection, another mode's form (the preview of the old mode is dropped)
    lastMode.set(modeGroupOf(member.id)!.id, member.id);
    toolPanel.close();
    armedTool = null;
    if (!waitForSelection(member)) toolPanel.openForm(member, {}, "drawer");
    return;
  }
  const needsFace = /^chamfer_|^round_face$/.test(member.id);
  if (!needsFace) lastMode.set(modeGroupOf(member.id)!.id, member.id); // these modes need a face beside the edge: the entry itself starts on the edges alone
  let edges = app.currentSels.filter((s) => s.kind === "edge");
  if (edges.length) modeEdges = edges;
  else if (!needsFace && modeEdges.length) edges = modeEdges; // coming back from Face edges: the edges it was opened from
  if (needsFace) {
    const own = app.currentSels.find((s) => s.kind === "face");
    if (member.id === "round_face" && own && !edges.length) { // faces already selected: round their edges
      toolPanel.close();
      armedTool = null;
      toolPanel.openForm(member, {}, "drawer");
      return;
    }
    twoDistances(1, member.id);
    return;
  }
  if (!edges.length) { // nothing to round: say what to select
    status.textContent = "Select edges first";
    status.classList.add("error");
    return;
  }
  toolPanel.close();
  armedTool = null;
  if (edges.length !== app.currentSels.length || edges.some((e, i) => app.currentSels[i] !== e)) { // coming back from a chamfer or Face edges: its reference face leaves the selection
    viewport.selectItems(edges);
    setSelection(edges);
  }
  toolPanel.openForm(member, {}, "drawer");
}

/** The edges a combined tool was last used on, to return to from a mode that replaced them with a face. */
let modeEdges: Sel[] = [];

/** The mode each combined tool was last used in (modetools.ts). */
const lastMode = new Map<string, string>();

function armTool(tool: ToolInfo, surface: Surface) {
  waitingTool.cancel();
  if (isArrayTool(toolPanel.openToolId)) {
    void settleOpenArray().then(() => armTool(tool, surface));
    return;
  }
  if (tool.id === HOLE_EDITOR_ID || tool.id === BOSS_EDITOR_ID) {
    usage.record(tool.id, "start", surface);
    void holeEditor.start(app.currentSels, tool.id === BOSS_EDITOR_ID ? "boss" : "hole").then((why) => {
      status.classList.toggle("error", why !== null);
      if (why !== null) status.textContent = why;
    });
    return;
  }
  const group = modeGroupOf(tool.id);
  if (group?.id === tool.id) { // a combined tool opens the mode used last (the first at first)
    const facesOnly = group.id === "fillet_modes" && app.currentSels.length > 0 && app.currentSels.every((s) => s.kind === "face"); // faces alone round their edges
    const member = tools.find((t) => t.id === (facesOnly ? "round_face" : (lastMode.get(group.id) ?? group.modes[0].tool)));
    if (member && ARRAY_LIKE.has(group.id) && waitForSelection(member)) return; // Path waits for its edge
    if (member) toolPanel.openForm(member, {}, surface);
    return;
  }
  const movableImg = tool.id === "move_body" ? movableImage() : null;
  if (movableImg !== null) {
    imageMove.open(tool, movableImg, surface);
    return;
  }
  const movable = tool.id === "move_body" ? movableSketch() : null;
  if (movable !== null) {
    void openSketchMove(tool, movable, surface);
    return;
  }
  if (dragParam(tool) === null) {
    toolPanel.openForm(tool, {}, surface);
    return;
  }
  usage.record(tool.id, "start", surface);
  armedTool = tool.id;
  if (tool.id === "push_pull") pushPullCard.open(); // the Push/Pull button always opens its card
  renderChips();
  void refreshSelectionHandles();
  renderToolbar();
  if (!status.classList.contains("error")) status.textContent = `${tool.label}: drag the selection`;
}

/** The model state made by picking a sketch region, while its face is still the only selection and nothing was done with it. */

/** A sketch region picked in the view becomes a temporary face of the model, selected so the usual tools work on it. */
let profilePicking: Promise<void> | null = null;
function pickProfile(sketchId: number, region: number, additive = false) {
  const run = pickProfileNow(sketchId, region, additive);
  profilePicking = run.finally(() => { if (profilePicking === run) profilePicking = null; });
  return run;
}
async function pickProfileNow(sketchId: number, region: number, additive: boolean) {
  // Shift or Ctrl adds another region of the same sketch (or takes a picked one out again): all the picked regions become faces together.
  const before = additive && app.pendingProfile && app.pendingProfile.sketchId === sketchId && app.committed === app.pendingProfile.mesh ? app.pendingProfile.regions : [];
  const regions = before.includes(region) ? before.filter((r) => r !== region) : [...before, region];
  await dropPendingProfile();
  if (!regions.length) return setSelection([]);
  try {
    const mesh = await core.request<MeshData>("sketch_regions", { sketch_id: sketchId, region: regions[0], picked_regions: regions });
    const faces: number[] = mesh.header.selection?.faces ?? [];
    setCommitted(mesh, false, faces.map((id) => ({ kind: "face" as const, id })));
    if (faces.length) app.pendingProfile = { mesh, faces, sketchId, regions };
    else {
      // Nothing came back selected (a core that was not restarted adds every region): take the faces out again so none stay in the model.
      await history("undo");
      status.textContent = "That region could not be picked; restart the core and try again";
      status.classList.add("error");
    }
  } catch (e) {
    status.textContent = (e as Error).message;
    status.classList.add("error");
  }
}

/** Take the temporary face of a picked region out of the model again (an undo of the pick). */
async function dropPendingProfile() {
  const pending = app.pendingProfile;
  app.pendingProfile = null;
  if (pending && app.committed === pending.mesh) await history("undo");
}

/** An array form that is only a preview is open: ask to apply or discard it; resolves with the answer once the form is closed, or null at once when none is open. */
async function settleOpenArray(): Promise<"apply" | "discard" | null> {
  if (!isArrayTool(toolPanel.openToolId) || app.askingArray) return null;
  app.askingArray = true;
  try {
    const answer = await askApplyOrDiscard(toolPanel.openToolLabel);
    if (answer === "apply") await toolPanel.apply();
    else toolPanel.close();
    return answer;
  } finally {
    app.askingArray = false;
  }
}


/** A selection the gizmo or handles belong to shows that tool's parameters in the panel without arming it: a face opens the Push/Pull card, edges open Fillet/Chamfer's form as a card
 *  (closed again unchanged when the selection changes, like the Hole Editor). Only a new selection does this, so closing the card by hand sticks. */
function openSelectionParameters(sels: Sel[]) {
  const tool = selectionHandleTool;
  if (armedTool !== null || toolPanel.isOpen || !tool) return;
  if (tool.id === "push_pull") pushPullCard.open();
  else if (tool.id === "fillet_chamfer" && sels.length && sels.every((s) => s.kind === "edge")) toolPanel.openForm(tool, {}, "other", undefined, true);
}

const { setSelection, selectionPayload, mappedSelection, showReadout } = createSelection({
  viewport, core, navCube, measurePanel, dimensionOverlay, selected,
  get toolPanel() { return toolPanel; },
  get bodyList() { return bodyList; },
  renderChips, renderToolbar, renderSketchBar, settleOpenArray, dropPendingProfile, setChosenSketch, pickRow, refreshSelectionHandles, logOnce,
  decorateMeasured: (dims) => pinnedDims.decorateMeasured(dims),
  selectionSettled() {
    const tool = waitingTool.take(fitsSelection); // the selection now fits the tool chosen before it
    if (tool) armTool(tool, "drawer");
    else {
      void holeEditor.maybeOpen(app.currentSels); // a selected hole opens the Hole Editor
      openSelectionParameters(app.currentSels);
    }
  },
});

/** Tells the list of kept sketches what the document holds; set once that list exists. */
let onSketches: (list: { id: number; name: string; rev: number; attached_image?: number }[]) => void = () => { };
let onDatums: (list: DatumPlane[], mirror: MirrorMode | null) => void = () => { };
let onImages: (list: ImageEntry[]) => void = () => { };

const { show, syncHistoryButtons, setCommitted } = createModelView({
  viewport, core, status, dimensionOverlay, undoButton, redoButton, dev: DEV,
  get bodyList() { return bodyList; },
  get editLastButton() { return editLastButton; },
  get sketch() { return sketch; },
  get loadedSample() { return loadedSample; },
  onSketches: (list) => onSketches(list),
  onDatums: (list, mirror) => onDatums(list, mirror),
  onImages: (list) => onImages(list),
  setChosenSketch, setSelection,
  onPinned: (pinned) => pinnedDims.onPinned(pinned),
  onHistoryChange: () => syncTitle(),
});
const pinnedDims = createPinnedDims({
  overlay: dimensionOverlay,
  request: (kind, args) => keptRequest(kind, args),
  selection: () => selectionPayload(app.currentSels),
  hidden: () => sketch.active,
});

async function load(name: string) {
  status.textContent = `loading ${name}...`;
  setCommitted(await core.openDemo(name), true);
}

function pickItemInView(kind: "vertex" | "edge" | "face", message: string): Promise<number | null> {
  return new Promise((resolve) => {
    cancelEyedrop();
    if (app.committed) show(app.committed); // pick against the committed model, whose ids the core knows
    status.classList.remove("error");
    status.textContent = `${message} (Esc cancels)`;
    eyedropResolve = () => resolve(null);
    viewport.eyedropper = (sel) => {
      if (sel.kind !== kind) {
        status.textContent = `Pick a${kind === "edge" ? "n" : ""} ${kind} (Esc cancels)`;
        status.classList.add("error");
        return; // stays armed
      }
      viewport.eyedropper = null;
      eyedropResolve = null;
      status.textContent = "Picked";
      resolve(sel.id);
    };
  });
}

const pushPullCard = createPushPullCard({
  viewport, el: $("ppcard"), selection: () => app.currentSels, armedTool: () => armedTool,
  pickFace: () => pickItemInView("face", "Up to face: click the face to pull up to"),
  interactionDefault: () => tools.find((t) => t.id === "push_pull")?.interaction ?? null,
  changed: () => renderToolbar(), // the strip lights the button of the card now shown
});
const itemDrag = createItemDrag({
  viewport, core, status, latency, dimLabel: $("dim"), measurePanel, dimensionOverlay,
  get armedTool() { return armedTool; },
  dragToolFor, show, setCommitted, setSelection, selectionPayload, mappedSelection, rememberOp,
  pushPullCard,
});

viewport.onSelect = setSelection;
viewport.toolOpen = () => toolPanel.isOpen || isArrayTool(toolPanel.openToolId);

// Editing a displayed dimension in place (dimedit.ts): the core maps it to the matching tool, so it previews like one and is one undo step.
const dimensionEditor = new DimensionEditor({
  overlay: dimensionOverlay,
  container: $("viewport"),
  send: (edit, value, flip, commit) => core.request("dimension_edit", { selection: selectionPayload(app.currentSels), dimension: edit.kind, value, flip, commit }),
  preview: (reply) => {
    show(reply as MeshData);
    status.classList.remove("error");
  },
  revert: () => {
    if (app.committed) show(app.committed);
  },
  committed: (reply, summary) => {
    const mesh = reply as MeshData;
    setCommitted(mesh, false, mappedSelection(mesh));
    status.textContent = summary;
  },
});
void dimensionEditor;
viewport.onHoverBody = (id) => bodyList.setHovered(id);

// Moving a hole by dragging its center dot (holecentremove.ts).
function centreRequest(face: number, o: { x: number; y: number; z: number }) {
  const tool = tools.find((t) => t.id === "move_hole");
  if (!tool) return null;
  return { tool: tool.id, selection: selectionPayload(expand(tool, [{ kind: "face", id: face }])), params: { dx: o.x, dy: o.y, dz: o.z } };
}
installHoleCentreMove({
  viewport,
  core,
  status,
  request: centreRequest,
  show: (mesh) => show(mesh),
  committed: () => app.committed,
  currentSels: () => app.currentSels,
  setCommitted: (mesh, frame, sels) => setCommitted(mesh, frame, sels),
  mappedSelection: (mesh) => mappedSelection(mesh),
});
viewport.onEyedropCancel = () => cancelEyedrop();
// The push/pull direction: the gizmo's pick icon asks for an edge (a straight line) or a face (its normal); the selected face itself goes back to its own normal.
viewport.pullDirection.onChange = () => void refreshSelectionHandles();
viewport.pullGizmo.onPick = () => {
  cancelEyedrop();
  status.classList.remove("error");
  status.textContent = "Push/pull direction: click a straight edge (or a face for its normal); the selected face resets it; Esc cancels";
  // The icon is an HTML button, so its press and release are over (the click event comes after them) and cannot pick anything in the view: arm at once.
  viewport.eyedropper = pickPullDirection;
};
const pickPullDirection = (sel: Sel) => {
  const own = app.currentSels.length === 1 && app.currentSels[0].kind === "face" && sel.kind === "face" && sel.id === app.currentSels[0].id;
  const result = resolvePick(own, own ? null : viewport.directionOf(sel), viewport.pullDirection.normal);
  if (result.kind === "refused") {
    status.textContent = "Pick a straight edge or a flat face for the direction (Esc cancels)";
    status.classList.add("error");
    return; // the picker stays armed
  }
  viewport.eyedropper = null;
  viewport.pullDirection.set(result.kind === "set" ? result.direction : null);
  status.textContent = result.kind === "set" ? "Push/pull direction set; drag the arrow" : "Push/pull direction reset to the face normal";
};
viewport.onFaceBody = (id) => {
  const picked: Sel[] = [{ kind: "body", id }];
  viewport.selectItems(picked);
  setSelection(picked);
  status.textContent = "Whole body selected by double-click on a face (the same as its row in the body list)";
};
viewport.onEdgeLoop = async (edgeId, additive) => {
  try {
    // The chain follows tangent continuity only (a rim, a smooth outline); Ctrl adds it to the selection.
    const { edges } = await core.request<{ edges: number[] }>("edge_chain", { edge: edgeId });
    const picked: Sel[] = edges.map((id) => ({ kind: "edge" as const, id }));
    const sels = additive ? [...app.currentSels.filter((s) => !(s.kind === "edge" && edges.includes(s.id))), ...picked] : picked;
    viewport.selectItems(sels);
    setSelection(sels);
    status.textContent = `${picked.length} edge${picked.length === 1 ? "" : "s"} selected by double-click (edges that continue smoothly from this one; ${keyNames("Ctrl+double-click")} adds them to the selection)`;
  } catch (e) {
    status.textContent = (e as Error).message;
  }
};

itemDrag.installKeys();

viewport.onItemDrag = itemDrag.onItemDrag;

const editLastButton = $("editlast") as HTMLButtonElement;

function rememberOp(tool: ToolInfo | null, sels: Sel[], distance: number) {
  const param = tool && dragParam(tool);
  if (!tool || !param) return;
  app.lastOp = { tool, sels, values: { [param]: distance } };
  editLastButton.disabled = false;
}

editLastButton.addEventListener("click", async () => {
  const op = app.lastOp;
  if (!op) return;
  await history("undo"); // back to the model before the operation (same ids, so the selection still fits)
  viewport.selectItems(op.sels);
  setSelection(op.sels);
  toolPanel.openForm(op.tool, op.values);
});

async function history(kind: "undo" | "redo") {
  if (sketch.active) return sketch.step(kind); // while a sketch is edited the top bar steps through the sketch's own edits
  try {
    setCommitted(await core.request<MeshData>(kind));
  } catch (e) {
    status.textContent = (e as Error).message;
  }
}
undoButton.addEventListener("click", () => history("undo"));
redoButton.addEventListener("click", () => history("redo"));
const { bodyList, setVisibility } = installBodyActions({
  core,
  status,
  list: $("bodylist"),
  count: $("bodycount"),
  surfaceList: $("surfacelist"),
  surfaceCount: $("surfacecount"),
  committed: () => app.committed,
  selection: () => app.currentSels,
  show: (mesh) => show(mesh),
  setCommitted: (mesh, frame, sels) => setCommitted(mesh, frame, sels),
  select: (sels) => {
    viewport.selectItems(sels);
    setSelection(sels);
  },
  hover: (sel) => viewport.hoverItem(sel),
  editPrimitive: (id) => editPrimitive(id),
});

// Zoom to fit leaves out the strip across the top of the view (the tool buttons): the fit uses the room below it.
viewport.fitInsets = () => {
  const strip = $("tools").getBoundingClientRect();
  const view = $("viewport").getBoundingClientRect();
  return { top: strip.height > 0 ? Math.max(0, strip.bottom - view.top + 8) : 0, right: 0, bottom: 0, left: 0 };
};

/** New, Open, Save and Save As: run by their keys and by the desktop app's File menu. */
const fileCommands: Record<FileCommandId, () => void> = {
  "file.new": () => $("newproject").click(),
  "file.open": () => $("openproject").click(),
  "file.save": () => void saveProject(),
  "file.saveAs": () => void saveProject(true),
};
installShellMenu(window as MenuWindow, fileCommands);
// Keyboard shortcuts: one router applies the policy in keys.ts (engagement, blur, repeat, entry, sketch) and runs these.
const keys = new KeyRouter({
  viewport: $("viewport"),
  handlers: {
    ...Object.fromEntries(Object.entries(VIEW_KEYS).map(([, name]) => [`view.${name}`, () => viewport.setView(name)])),
    "view.projection": () => navCube.toggleProjection(),
    "display.seeThrough": () => viewport.toggleSeeThrough(),
    "ui.shortcuts": () => keys.openSettings(),
    "view.lookAtFace": () => {
      if (app.currentSels.length === 1 && app.currentSels[0].kind === "face" && !viewport.alignToFace(app.currentSels[0].id)) status.textContent = "Align view to face: could not find a view direction for this face";
    },
    measure: () => {
      const why = viewport.toggleMeasureKey();
      if (why) status.textContent = why;
    },
    "display.drawer": () => toggleDrawer(),
    "display.dock": () => dock.toggle(),
    "display.hide": () => setVisibility("hide"),
    "display.isolate": () => setVisibility("isolate"),
    "display.showAll": () => setVisibility("show"),
    "history.undo": () => void history("undo"),
    "history.redo": () => void history("redo"),
    ...fileCommands,
    "sketch.smartDimension": () => sketch.chooseConstraint("Dimension"),
    ...Object.fromEntries(SKETCH_TOOL_KEYS.map((k) => [k.id, () => sketch.selectTool(nextToolForKey(k, sketch.activeTool, keyLastTool(k)))])),
    ...Object.fromEntries(SKETCH_CONSTRAINT_KEYS.map((k) => [k.id, () => (statefulGroupOf(k.constraint) ? void pressSlotKey(sketch, k.constraint) : sketch.chooseConstraint(k.constraint))])),
    ...Object.fromEntries(["sketch.undo", "sketch.redo", "sketch.cancel", "sketch.finish", "sketch.delete"].map((id) => [id, (e: KeyboardEvent) => sketch.onKey(e)])),
  },
  entryActive: () => viewport.dragging || itemDrag.isDragging() || viewport.manipulator.dragging || viewport.pullGizmo.dragging,
  sketchActive: () => sketch.active,
  cancelInteraction: () => {
    viewport.cancelDrag();
    viewport.manipulator.cancel();
    viewport.pullGizmo.cancel();
  },
  status,
  hints: { get: () => hintLine.prefs.on, set: (on) => hintLine.setOn(on) },
});
syncSeeThrough();
setKeysOpener(() => keys.openSettings());
setHintsBinding({ get: () => hintLine.prefs.on, set: (on) => hintLine.setOn(on) });
// Leaving with an open sketch, or with edits since the project was last saved, asks first; autosave still protects against crashes.
const PAGE_TITLE = document.title;
const unsavedWork = () => hasUnsavedWork({ canUndo: app.modelHistory.undo, sketchOpen: sketch.active, state: app.modelState, saved: app.savedState });
/** The title carries a mark while there is unsaved work; the desktop shell reads it to ask before it quits. */
function syncTitle() {
  const title = pageTitle(PAGE_TITLE, unsavedWork(), titleName(projectFile));
  if (document.title !== title) document.title = title;
}
/** The project file the model was opened from or last saved to. The title names it once the desktop shell has written it. */
let projectFile: ProjectFile = openedFrom(null);
function setProjectFile(file: ProjectFile) {
  projectFile = file;
  syncTitle();
}
window.addEventListener("beforeunload", (e) => {
  if (leavePromptDisabled(import.meta.env.DEV, location.search)) return;
  if (unsavedWork()) e.preventDefault();
});

installFileOpening(
  {
    core, status, closeCurrent, setCommitted: (mesh, frame) => setCommitted(mesh as MeshData, frame),
    documentReplaced: (project) => setProjectFile(openedFrom(project)),
    endTool: () => {
      if (toolPanel.isOpen) toolPanel.close(false); // an open tool form would be applied to the new model by the selection reset
      armedTool = null;
      waitingTool.cancel();
      viewport.cancelDrag();
      viewport.manipulator.cancel();
      viewport.pullGizmo.cancel();
    }
  },
  { open: $("open"), openAsNew: $("openasnew"), openProject: $("openproject"), newProject: $("newproject") },
  { step: fileInput, project: $("projectfile") as HTMLInputElement },
);

/** Ask the core for the model in a file format and save it through the browser. */
const exportAs = (request: string, extension: string, params: Record<string, unknown> = {}) => saveModel(core, status, loadedSample || "model", request, extension, params);

$("export").addEventListener("click", () => exportAs("export_step", "step"));
/** Save the project, and remember the state that was saved so leaving does not ask about it again. In the desktop app a
 *  project that the shell has written to a file is written over that file without asking; `ask` (Save As) takes the name
 *  out of the title while saving, which makes the shell ask where to save. */
async function saveProject(ask = false): Promise<boolean> {
  const state = app.modelState;
  const before = projectFile;
  const during = ask ? asking(before) : before;
  setProjectFile(during);
  const saved = await saveModel(core, status, projectBaseName(before.name, loadedSample || "model"), "save_project", "plbl", {}, before.name !== null);
  const savedAs = takeSavedName();
  if (projectFile !== during) return saved; // another model took this one's place while the save dialog was open
  if (!saved) {
    setProjectFile(before);
    return false;
  }
  app.savedState = state;
  setProjectFile(afterSave(before, ask, savedAs));
  return true;
}
/** Close the current model so another can take its place. Unsaved work asks first: save it (the model is closed only once
 *  it is saved), close anyway, or cancel. With nothing unsaved there is no question. False when the model stays. */
async function closeCurrent(): Promise<boolean> {
  if (!unsavedWork()) return true;
  const answer = await askUnsaved();
  if (answer === "save") return saveProject();
  return answer === "discard";
}
$("saveproject").addEventListener("click", () => saveProject());
const exportCad = $("exportcad") as HTMLSelectElement;
exportCad.addEventListener("change", () => {
  const format = exportCad.value;
  exportCad.value = "";
  if (format) void exportAs("export_cad", format === "stpz" ? "stpZ" : format, { format });
});
const exportMesh = $("exportmesh") as HTMLSelectElement;
/** Ask for the tessellation, then export the mesh. */
async function exportMeshAs(format: string) {
  const options = await askMeshOptions(format);
  if (options) void exportAs("export_mesh", format, { format, ...options });
}
exportMesh.addEventListener("change", () => {
  const format = exportMesh.value;
  exportMesh.value = "";
  if (format) void exportMeshAs(format);
});

select.addEventListener("change", async () => {
  const name = select.value;
  select.value = ""; // back to the prompt, so any sample (the first too) can be chosen again
  if (!name) return;
  if (!(await closeCurrent())) return;
  loadedSample = name;
  setProjectFile(openedFrom(null));
  load(name).catch((e) => (status.textContent = e.message));
});

function commands(): Command[] {
  const usable = new Set(usableTools().map((t) => t.id));
  const toolCommands: Command[] = listedTools().map((tool) => ({
    label: tool.label,
    scope: "tool" as const,
    keywords: toolKeywords(tool.id),
    title: toolTooltip(tool),
    hint: usable.has(tool.id) ? "drag the selection" : `select ${describeNeeds(tool)}`,
    enabled: true, // never hidden or blocked: a tool whose selection does not fit waits for one
    nofit: !usable.has(tool.id),
    run: () => {
      if (fitsSelection(tool)) return armTool(tool, "search");
      void settleOpenArray().then(() => { waitWithPanel(tool); }); // same wait as the drawer
    },
  }));
  const demos: Command[] = [...select.options].filter((option) => option.value).map((option) => ({
    label: `Open sample model: ${option.value}`,
    scope: "file" as const,
    enabled: true,
    run: () => {
      select.value = option.value;
      select.dispatchEvent(new Event("change")); // same confirm as the menu
    },
  }));
  const settingCommands: Command[] = SETTING_ENTRIES.map((entry) => ({
    label: `Setting: ${entry.label}`,
    scope: "setting" as const,
    keywords: entry.keywords,
    hint: settingValue(entry.id),
    title: "Open the settings window at this row",
    enabled: true,
    run: () => openSettings(entry.id),
  }));
  return [
    ...toolCommands,
    ...settingCommands,
    { label: "Undo", scope: "view", hint: keys.keymap.hint("history.undo"), enabled: !undoButton.disabled, run: () => history("undo") },
    { label: "Redo", scope: "view", hint: keys.keymap.hint("history.redo"), enabled: !redoButton.disabled, run: () => history("redo") },
    { label: "Hide body", scope: "body", hint: keys.keymap.hint("display.hide"), enabled: app.currentSels.length > 0, run: () => setVisibility("hide") },
    { label: "Isolate body", scope: "body", hint: keys.keymap.hint("display.isolate"), enabled: app.currentSels.length > 0, run: () => setVisibility("isolate") },
    { label: "Show all bodies", scope: "body", hint: keys.keymap.hint("display.showAll"), enabled: bodyView.hidden.size > 0, run: () => setVisibility("show") },
    { label: "See-through selection (pick edges and faces behind the model)", scope: "view", keywords: ["x ray", "transparent", "xray"], hint: keys.keymap.hint("display.seeThrough"), enabled: true, run: () => viewport.toggleSeeThrough() },
    {
      label: `Measure pick (hidden mode: press ${keys.keymap.hint("measure") || "its key"} while dragging a tool)`,
      scope: "view" as const,
      keywords: ["distance", "dimension", "ruler"],
      hint: `${keys.keymap.hint("measure")} while dragging`,
      title: "Start dragging a tool, then press the measure key to measure distances to other geometry. It cannot start from this list.",
      enabled: true,
      run: () => (status.textContent = "Measure pick: start dragging a tool, then press M to pick geometry to measure against"),
    },
    { label: "Keyboard shortcuts (see and change them; hotkeys)", scope: "view", keywords: ["keys", "bindings", "rebind"], hint: keys.keymap.hint("ui.shortcuts"), enabled: true, run: () => keys.openSettings() },
    { label: hintLine.prefs.on ? "Turn hints off" : "Turn hints on", scope: "view", keywords: ["tips", "help line"], enabled: true, run: () => hintLine.setOn(!hintLine.prefs.on) },
    { label: "Getting started (the first things to try)", scope: "view", keywords: ["help", "tutorial", "learn", "tips", "intro", "basics"], enabled: true, run: () => hintLine.showGettingStarted() },
    { label: "Import STEP file (add to model)", scope: "file", keywords: ["iges", "igs", "brep", "stpz", "stp", "3dm", "ifc", "cad"], enabled: true, run: () => $("open").click() },
    { label: "New project (empty)", scope: "file", keywords: ["blank", "clear"], enabled: true, run: () => $("newproject").click() },
    { label: "Open STEP file as new project", scope: "file", keywords: ["iges", "igs", "brep", "stpz", "stp", "3dm", "ifc", "cad"], enabled: true, run: () => $("openasnew").click() },
    ...(["XY", "XZ", "YZ"] as const).map((plane) => ({ label: `Add datum plane: ${plane} origin plane`, scope: "file" as const, keywords: ["helper plane", "construction", "mirror"], enabled: true, run: () => addDatum({ plane }) })),
    ...(["XY", "XZ", "YZ"] as const).map((plane) => ({ label: `Mirror mode on: ${plane} origin plane`, scope: "file" as const, keywords: ["symmetry", "symmetric", "mirror"], enabled: true, run: () => keptRequest("mirror_set", { plane }) })),
    { label: "Mirror mode on: the selected face", scope: "file", keywords: ["symmetry", "symmetric", "mirror"], enabled: app.currentSels.length === 1 && app.currentSels[0].kind === "face", run: () => keptRequest("mirror_set", { face: app.currentSels[0].id, name: "Selected face" }) },
    ...datumPlanes.planes.map((d) => ({ label: `Mirror mode on: datum plane ${d.name}`, scope: "file" as const, keywords: ["symmetry", "symmetric", "mirror"], enabled: true, run: () => keptRequest("mirror_set", { datum_id: d.id }) })),
    { label: "Mirror mode off", scope: "file", keywords: ["symmetry", "symmetric", "mirror"], enabled: true, run: () => keptRequest("mirror_clear", {}) },
    { label: "Import image (on the selected face, or the XY plane)", scope: "file", keywords: ["picture", "photo", "png", "jpg", "jpeg", "trace", "reference", "background", "drawing"], enabled: true, run: () => importImageHere() },
    ...(["XY", "XZ", "YZ"] as const).map((plane) => ({ label: `Import image: ${plane} origin plane`, scope: "file" as const, keywords: ["picture", "photo", "png", "jpg", "trace", "reference", "drawing"], enabled: true, run: () => void importImage({ plane }) })),
    { label: "Scale image (two points and a real distance)", scope: "file", keywords: ["picture", "resize", "measure", "calibrate", "trace"], enabled: app.pickedRow?.list === "image", run: () => imageScale.start(app.pickedRow!.id) },
    { label: "Flip image horizontally", scope: "file", keywords: ["picture", "mirror"], enabled: app.pickedRow?.list === "image", run: () => keptRequest("image_flip", { image_id: app.pickedRow!.id, axis: "u" }) },
    { label: "Flip image vertically", scope: "file", keywords: ["picture", "mirror"], enabled: app.pickedRow?.list === "image", run: () => keptRequest("image_flip", { image_id: app.pickedRow!.id, axis: "v" }) },
    { label: "Sketch on image (trace it)", scope: "file", keywords: ["picture", "trace"], enabled: app.pickedRow?.list === "image", run: () => startSketchOnImage(app.pickedRow!.id) },
    { label: "Add datum plane on the selected face", scope: "file", keywords: ["helper plane", "construction", "mirror"], enabled: app.currentSels.length === 1 && app.currentSels[0].kind === "face", run: () => addDatum({ face: app.currentSels[0].id }) },
    { label: "Add datum plane midway between two selected faces", scope: "file", keywords: ["helper plane", "construction", "mirror", "middle"], enabled: app.currentSels.length === 2 && app.currentSels.every((s) => s.kind === "face"), run: () => addDatum({ midplane: app.currentSels.map((s) => s.id) }) },
    { label: "Export STEP file", scope: "file", enabled: true, run: () => exportAs("export_step", "step") },
    { label: "Save project (.plbl file with bodies, names and sketches)", scope: "file", keywords: ["save", "pliable file"], enabled: true, run: () => saveProject() },
    { label: "Open project (.plbl file)", scope: "file", keywords: ["load", "pliable file"], enabled: true, run: () => $("openproject").click() },
    ...["stl", "obj", "3mf"].map((format) => ({
      label: `Export ${format.toUpperCase()} mesh (lossy)`,
      scope: "file" as const,
      keywords: ["save", "download", "print"],
      enabled: true,
      run: () => void exportMeshAs(format),
    })),
    ...demos,
  ];
}

// Sketch mode: entered from the bar at the bottom (on the selected flat face, or on a world plane).
const sketch = new SketchMode(
  viewport,
  core,
  dimensionOverlay,
  {
    status(text, error = false) {
      status.textContent = text;
      status.classList.toggle("error", error === true);
      status.classList.toggle("warn", error === "warn");
      warnedText = error === "warn" ? text : null;
    },
    pickPoint: () => pointPicker.pick(),
    showBase: (point) => pointPicker.showBase(point),
    restore() {
      if (app.committed) show(app.committed);
      renderSketchBar();
    },
    committed: (mesh) => setCommitted(mesh, false, []),
  },
  $("sketchpanel"),
);
currentSketchTool = () => sketch.activeTool;
sketch.freshFieldKey = (e) => {
  const key = SKETCH_CONSTRAINT_KEYS.find((k) => k.id === keys.keymap.find(e, true)?.id);
  if (!key || !statefulGroupOf(key.constraint)) return false;
  void pressSlotKey(sketch, key.constraint);
  return true;
};
stripLast = () => sketch.options.stripLast;
/** The last used tool of the stacked strip slot a tool key belongs to (a key whose tools are not stacked has none). */
function keyLastTool(k: { tools: SketchTool[] }): SketchTool | undefined {
  const group = groupOfTool(k.tools[0]);
  return group ? currentOfGroup(group, sketch.options.stripLast) : undefined;
}
chooseSketchTool = (tool) => sketch.selectTool(tool);
sketchConstraints = () => sketch.constraintChoices();
chooseConstraint = (label) => sketch.chooseConstraint(label);
sketchNames = () => ({ drawing: sketch.options.drawNames, constraints: sketch.options.constraintNames });
if (import.meta.env.DEV) (window as any).__pliableTest = createTestHook(viewport, sketch, app); // for the browser tests (uitests/); not in a release build
sketch.onToolChange = () => {
  if (sketch.active) {
    selected.textContent = sketch.selectionText(); // the readout in the panel header names what is selected
    selected.title = selected.textContent || "What is selected";
  } else showReadout(app.currentSels);
  renderToolbar();
  syncHistoryButtons();
  navCube.fitSelectedButton.disabled = sketch.active ? !sketch.selection.length : app.currentSels.length === 0; // in a sketch the fit button follows the sketch selection
};
/** Run a request that changes the kept sketches and takes the document state it answers with. */
function keptRequest(kind: string, args: Record<string, unknown>) {
  core
    .request<MeshData>(kind, args)
    .then((mesh) => setCommitted(mesh, false, app.currentSels))
    .catch((e) => {
      status.textContent = (e as Error).message;
      status.classList.add("error");
    });
}
const keptSketches = new KeptSketches({
  core,
  detach: (id) => keptRequest("sketch_detach", { sketch_id: id }),
  imageName: (id) => imagePlanes.entry(id)?.name,
  scene: viewport.scene,
  list: $("keptsketches"),
  count: $("keptsketchcount"),
  async open(id) {
    if (sketch.active) {
      status.textContent = "Finish or discard the open sketch first";
      return;
    }
    try {
      const reply = await core.request<{ sketch_id: number; name: string; sketch: any }>("sketch_get", { sketch_id: id });
      sketch.start(reply.sketch.plane, undefined, null, undefined, { id: reply.sketch_id, name: reply.name, sketch: reply.sketch });
    } catch (e) {
      status.textContent = (e as Error).message;
      status.classList.add("error");
    }
  },
  remove: (id) => keptRequest("sketch_delete", { sketch_id: id }),
  pick: (id) => pickRow({ list: "sketch", id }),
  rename: (id, name) => keptRequest("sketch_rename", { sketch_id: id, name }),
  duplicate: (id) => keptRequest("sketch_duplicate", { sketch_id: id }),
});
onSketches = (list) => keptSketches.setList(list);
const datumPlanes = new DatumPlanes({
  scene: viewport.scene,
  list: $("datumlist"),
  count: $("datumcount"),
  mirror: $("mirrorstate"),
  mirrorOff: () => keptRequest("mirror_clear", {}),
  remove: (id) => keptRequest("datum_delete", { datum_id: id }),
  pick: (id) => pickRow({ list: "datum", id }),
  rename: (id, name) => keptRequest("datum_rename", { datum_id: id, name }),
});
// The Delete key (listdelete.ts): selected bodies, or the sketch or datum plane row last clicked.
function pickRow(row: RowRef | null) {
  app.pickedRow = row;
  keptSketches.setPicked(row?.list === "sketch" ? row.id : null);
  datumPlanes.setPicked(row?.list === "datum" ? row.id : null);
  imagePlanes.setPicked(row?.list === "image" ? row.id : null);
  if (row?.list !== "image") imageScale.cancel();
  imageCard.show(row?.list === "image" ? row.id : null);
  if (row && app.currentSels.length) {
    viewport.selectItems([]);
    setSelection([]);
  }
}
window.addEventListener("keydown", (e) => {
  const action = deleteAction(e.key, {
    bodies: app.currentSels.filter((s) => s.kind === "body").map((s) => s.id),
    row: app.pickedRow,
    typing: isTyping(e.target),
    blocked: sketch.active || toolPanel.isOpen || e.ctrlKey || e.metaKey || e.altKey || viewport.dragging || itemDrag.isDragging(),
  }, IS_MAC);
  if (!action) return;
  e.preventDefault();
  if (action.kind === "bodies") {
    if (action.ids.length === 1) void core.request<MeshData>("delete_body", { body: action.ids[0] }).then((mesh) => setCommitted(mesh, false, [])).catch(showError);
    else void core.request<MeshData>("delete_body", { bodies: action.ids }).then((mesh) => setCommitted(mesh, false, [])).catch(showError);
  } else {
    const id = action.row.id;
    pickRow(null);
    void (action.row.list === "sketch" ? keptRequest("sketch_delete", { sketch_id: id }) : action.row.list === "image" ? keptRequest("image_delete", { image_id: id }) : keptRequest("datum_delete", { datum_id: id }));
  }
});
function showError(e: unknown) {
  status.textContent = (e as Error).message;
  status.classList.add("error");
}
onDatums = (list, mirror) => {
  datumPlanes.setList(list);
  datumPlanes.setMirror(mirror);
};
$("datumhead").addEventListener("click", () => {
  const head = $("datumhead");
  head.setAttribute("aria-expanded", String(head.getAttribute("aria-expanded") !== "true"));
});
$("surfacehead").addEventListener("click", () => {
  const head = $("surfacehead");
  head.setAttribute("aria-expanded", String(head.getAttribute("aria-expanded") !== "true"));
});
/** Add a datum plane from a request the core understands as a sketch plane (or a midplane of two faces). */
function addDatum(args: Record<string, unknown>) {
  keptRequest("datum_add", args);
}
// Images placed on a plane (imageplanes.ts): their list and drawing, the two-point Scale image, and Move/Rotate for a picture (imagemove.ts).
const imagePlanes = new ImagePlanes({
  core,
  scene: viewport.scene,
  list: $("imagelist"),
  count: $("imagecount"),
  pick: (id) => pickRow({ list: "image", id }),
  remove: (id) => keptRequest("image_delete", { image_id: id }),
  rename: (id, name) => keptRequest("image_rename", { image_id: id, name }),
  duplicate: (id) => keptRequest("image_duplicate", { image_id: id }),
  setLocked: (id, locked) => keptRequest("image_lock", { image_id: id, locked }),
  setOpacity: (id, opacity) => keptRequest("image_opacity", { image_id: id, opacity }),
});
// What to do with the picked picture is in the Image card of the parameters panel (imagecard.ts), not in its right-click menu.
const imageCard = new ImageCard($("imagecard"), {
  planes: imagePlanes,
  edit: (kind, args) => keptRequest(kind, args),
  pickPlane: () => toolPanel.host.pickPlane?.() ?? Promise.resolve(null),
  selectedFace: () => (app.currentSels.length === 1 && app.currentSels[0].kind === "face" ? app.currentSels[0].id : null),
  previewOpacity: (id, value) => imagePlanes.previewOpacity(id, value),
  scale: (id) => imageScale.start(id),
  sketchOn: (id) => startSketchOnImage(id),
});
reference.pictures = { points: () => imagePlanes.snapPoints(), under: (ray) => imagePlanes.pointUnder(ray) }; // a point pick snaps to a picture, or lands anywhere on it
onImages = (list) => {
  imagePlanes.setList(list);
  imageCard.refresh();
};
const imageScale = new ImageScaleMode({ viewport, planes: imagePlanes, card: imageCard, core, status, committed: (mesh) => setCommitted(mesh, false, app.currentSels) });
const imageMove = new ImageMove({
  core,
  planes: imagePlanes,
  status,
  openForm: (tool, surface) => toolPanel.openForm(tool, {}, surface),
  nextPreview: () => ++formPreviewSeq,
  stillCurrent: (seq) => toolPanel.isOpen && seq === formPreviewSeq,
  showHandles: (handles) => viewport.manipulator.setHandles(moveHandlesAt(handles, toolPanel.basePosition())),
  committed: (mesh) => setCommitted(mesh, false),
  pickCopy: (id) => pickRow({ list: "image", id }),
  record: (tool, event) => usage.record(tool, event),
});
$("importimage").addEventListener("click", () => importImageHere());
$("imagehead").addEventListener("click", () => {
  const head = $("imagehead");
  head.setAttribute("aria-expanded", String(head.getAttribute("aria-expanded") !== "true"));
});
/** Pick a picture file and place it on a plane (`{plane, offset}` or `{face}`, as for a datum plane); it starts 100 mm wide until Scale image sets its size. */
async function importImage(placement: Record<string, unknown>) {
  const file = await chooseImage($("imagefile") as HTMLInputElement);
  if (!file) return;
  status.classList.remove("error");
  status.textContent = `Importing ${file.name}...`;
  try {
    const mesh = await addImage(core, file, placement);
    setCommitted(mesh, false, app.currentSels);
    const id = (mesh.header as { imageId?: number }).imageId;
    if (id !== undefined) pickRow({ list: "image", id });
    status.textContent = "Image added 100 mm wide: use the Image panel to place it on a plane or Scale image to set its real size";
  } catch (e) {
    showError(e);
  }
}
/** Import onto the selected face when exactly one face is selected, otherwise onto the XY plane. */
function importImageHere() {
  const face = app.currentSels.length === 1 && app.currentSels[0].kind === "face" ? app.currentSels[0].id : null;
  void importImage(face === null ? { plane: "XY" } : { face });
}
/** Open a sketch on a picture's plane so it can be traced. */
function startSketchOnImage(id: number) {
  const entry = imagePlanes.entry(id);
  if (!entry) return;
  if (sketch.active) {
    status.textContent = "Finish or discard the open sketch first";
    status.classList.add("error");
    return;
  }
  pickRow(null); // the sketch panel replaces the Image card while sketching
  sketch.start(entry.plane);
  sketch.attachImage = id; // the kept sketch stays attached to the picture (it follows it; right-click the sketch's row to detach)
}
viewport.profileTargets = () => (sketch.active ? [] : keptSketches.fillTargets());
viewport.onProfileClick = (id, region, additive) => void pickProfile(id, region, additive);
viewport.curveTargets = () => keptSketches.curveTargets();
// Shift or Ctrl+click on a kept sketch's curve chooses the whole sketch beside the selection (click it again to let it go); the curves turn orange.
viewport.onSketchCurveClick = (id) => {
  if (toolPanel.isOpen) return;
  setChosenSketch(app.chosenSketch === id ? null : id);
  const name = keptSketches.infos.find((k) => k.id === id)?.name ?? `Sketch ${id}`;
  status.classList.remove("error");
  status.textContent = app.chosenSketch === null ? `${name} no longer chosen` : `${name} chosen (Shift+click its curve again to let it go)`;
  app.keepingChosen = true; // the tools that can follow it (Sweep face, Array along path) now fit the selection
  try {
    setSelection(app.currentSels);
  } finally {
    app.keepingChosen = false;
  }
};
reference.keptSnaps = () => keptSketches.snapData(); // point picks snap to the ends, centers, midpoints and curves of kept sketches
viewport.onProfileHover = (at, curve) => {
  keptSketches.setHoveredRegion(at);
  keptSketches.setHovered(curve ?? at?.id ?? null);
};
// Double-clicking a sketch in the view selects the whole sketch (the same pick as its row in the list, so Delete removes it).
viewport.onSketchDouble = (id) => void (profilePicking ?? Promise.resolve()).then(() => pickRow({ list: "sketch", id }));
sketch.onEditing = (id) => keptSketches.setEditing(id);
$("keptsketchhead").addEventListener("click", () => {
  const head = $("keptsketchhead");
  head.setAttribute("aria-expanded", String(head.getAttribute("aria-expanded") !== "true"));
});
const sketchBar = new SketchBar({
  core,
  sketch,
  bar: $("sketchbar"),
  selection: () => app.currentSels,
  viewPlane: () => viewport.viewPlane(),
  status(text, error = false) {
    status.textContent = text;
    status.classList.toggle("error", error);
  },
  diagnostics: () => showDiagnostics(core),
});
const hintLine = new HintLine(
  $("viewport"),
  () => ({ dragging: viewport.dragging || itemDrag.isDragging(), sketch: sketch.active, hasSelection: app.currentSels.length > 0 }),
  (id) => keys.keymap.hint(id),
);
function renderSketchBar() {
  sketchBar.update();
}
renderSketchBar();

// Tools without a drag parameter (and the "All tools" list) use a typed-value form with live preview.
let eyedropResolve: ((v: number | null) => void) | null = null;
function cancelEyedrop() {
  viewport.eyedropper = null;
  eyedropResolve?.(null);
  eyedropResolve = null;
}

/** The number a measured item holds for a tool parameter: radius, diameter, angle, else a length. */
function readValue(rows: { label: string; value: number | number[] | string }[], param: string, kind: string): number | null {
  const num = (label: string) => {
    const v = rows.find((r) => r.label === label)?.value;
    return typeof v === "number" ? v : null;
  };
  const radius = num("Radius") ?? (num("Diameter") !== null ? num("Diameter")! / 2 : null);
  const diameter = num("Diameter") ?? (radius !== null ? radius * 2 : null);
  if (kind === "angle") return num("Angle");
  if (/diam/i.test(param)) return diameter;
  if (/radius/i.test(param)) return radius;
  return num("Length") ?? num("Distance") ?? radius;
}

/** While the Divide face form is open, the viewport lets a drag over the model place the dividing line. */
async function updateDivideFrame() {
  const face = toolPanel.openToolId === "divide_face" && app.currentSels.length === 1 && app.currentSels[0].kind === "face" ? app.currentSels[0].id : null;
  if (face === null) {
    viewport.divideFrame = null;
    return;
  }
  try {
    const f = await core.request<{ centre: number[]; normal: number[]; u: number[]; v: number[] }>("face_frame", { face });
    if (toolPanel.openToolId !== "divide_face") return;
    const vec = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
    viewport.divideFrame = { face, centre: vec(f.centre), normal: vec(f.normal), u: vec(f.u), v: vec(f.v) };
    if (!status.classList.contains("error")) status.textContent = "Divide face: drag across the face to place the dividing edge, or type the offset";
  } catch {
    viewport.divideFrame = null;
  }
}
viewport.onDivideDrag = (across, offset) => toolPanel.setValues({ across, offset, angle: 0, columns: 0, rows: 0 }); // a drag places one line along an axis

let formPreviewSeq = 0;
let previewBusy = false;
let previewWaiting: { tool: ToolInfo; values: Record<string, ParamValue>; editBody?: number } | null = null;
async function drainPreviews() {
  previewBusy = true;
  try {
    while (previewWaiting) {
      const next = previewWaiting;
      previewWaiting = null;
      if (!toolPanel.isOpen) break; // the form closed while this waited
      await runPreview(next.tool, next.values, next.editBody);
    }
  } finally {
    previewBusy = false;
  }
}

/** A drag of a move arrow in an open form: the arrow's value now, and what the last shown preview was for. */
let slideLive: { info: HandleInfo; value: number } | null = null;
let slideTrack: { centres: Map<number, [number, number, number]>; value: number; moving: Set<number> | null } | null = null;

/** Show the shift the pointer has made since the shown preview was asked for, on the bodies that move (client side, at once). */
function slideNow() {
  if (!slideLive || !slideTrack?.moving) return;
  const { info, value } = slideLive;
  const d = (value - slideTrack.value) / (info.scale || 1);
  (window as any).__slid = ((window as any).__slid ?? 0) + 1;
  viewport.slideBodies(slideTrack.moving, [info.direction[0] * d, info.direction[1] * d, info.direction[2] * d]);
}

async function runPreview(tool: ToolInfo, values: Record<string, ParamValue>, editBody?: number) {
  if (imageMove.id !== null) return imageMove.preview(values);
  if (sketchMove !== null) return runSketchMovePreview(values);
  const seq = ++formPreviewSeq;
  const t0 = performance.now();
  const sentValue = slideLive?.value;
  try {
    const mesh = await core.request<MeshData>("tool_preview", { tool: tool.id, selection: selectionPayload(editBody === undefined ? expand(tool, app.currentSels) : []), params: values, ...(editBody === undefined ? {} : { edit_body: editBody }) });
    const t1 = performance.now();
    if (!toolPanel.isOpen || seq !== formPreviewSeq) return; // closed or a newer preview was asked for
    show(mesh);
    toolPanel.setSideColours(mesh.header.sides);
    if (slideLive && sentValue !== undefined) {
      // Which bodies a move arrow moves is read off two previews of the same drag (their centers shift along the arrow).
      const centres = bodyCentres(mesh.vertices);
      const before = slideTrack;
      const moving = before && before.value !== sentValue ? movedBodies(before.centres, centres, slideLive.info.direction, 1e-4, (sentValue - before.value) / (slideLive.info.scale || 1)) : before?.moving ?? null;
      slideTrack = { centres, value: sentValue, moving };
      slideNow();
    }
    ((window as any).__perf ??= []).push({ sinceEvent: t0 - lastDragEvent, roundTrip: t1 - t0, show: performance.now() - t1, timings: mesh.header.timings, tris: mesh.indices.length / 3 });
    viewport.manipulator.setHandles(moveHandlesAt(mesh.header.handles ?? [], toolPanel.basePosition()));
    status.classList.remove("error");
    status.textContent = (mesh.header.notice ?? `${tool.label}: preview`) + (altCopyNote ? ` | ${altCopyNote}` : ""); // the notice (what the result changed) is worth more than the plain label; the Alt copy state stays on the line
  } catch (e) {
    if (seq !== formPreviewSeq) return;
    status.textContent = (e as Error).message;
    status.classList.add("error");
  }
}

function twoDistances(distance: number, toolId?: string) {
  void switchToTwoDistances(
    {
      core,
      tools: () => tools,
      selection: () => app.currentSels,
      open(tool, sels, values) {
        toolPanel.close();
        armedTool = null;
        viewport.selectItems(sels);
        setSelection(sels);
        renderToolbar();
        toolPanel.openForm(tool, values, "other");
      },
      say(text, error) {
        status.textContent = text;
        status.classList.toggle("error", error);
      },
    },
    distance,
    toolId,
  );
}

// The Hole Editor: opens on a selected hole in the tool form's place (see holeeditorcard.ts); it needs the tool form below, which calls back into it.
const holeEditor = createHoleEditor({
  toolPanel: () => toolPanel,
  tools: () => tools,
  classify: (sels) => core.request<HoleReply>("hole_selection", { selection: selectionPayload(sels) }),
  selection: () => app.currentSels,
  busy: () => armedTool !== null || !!viewport.interceptor,
});
const toolPanel = new ToolPanel($("toollist"), $("toolform"), {
  selectedEdges: () => app.currentSels.filter((s) => s.kind === "edge").map((s) => s.id),
  pickPoint: (options) => pointPicker.pick(options),
  showBase: (point) => pointPicker.showBase(point),
  async anchors(tool, values) {
    try {
      return (await core.request<{ anchors: AnchorInfo[] }>("tool_handles", { tool: tool.id, selection: selectionPayload([]), params: values })).anchors;
    } catch {
      return [];
    }
  },
  tools: () => listedTools(),
  gizmoCenter: () => viewport.manipulator.items.find((i) => i.info.param === "dx")?.info.anchor ?? null,
  applyToAvailable: () => applyToVisible(app.currentSels, movableObject(), bodyList.order.length),
  scaleAvailable: () => !app.currentSels.some((s) => s.kind === "edge") && !movableObject(),
  cardHeader: (tool) => holeEditor.header(tool),
  cardForm: (tool, values, changed) => holeEditor.form(tool, values, changed),
  startOwn: (tool) => (tool.id === HOLE_EDITOR_ID || tool.id === BOSS_EDITOR_ID || modeGroupOf(tool.id)?.id === tool.id ? (armTool(tool, "drawer"), true) : false),
  modeHeader: (tool) => modeHeader(tool, tools, chooseMode),
  waitFor: (tool) => waitWithPanel(tool),
  usable: (tool) => (acceptsSelection(tool, expand(tool, app.currentSels)) || acceptsWithRail(tool, expand(tool, app.currentSels), app.chosenSketch) || (tool.id === "move_body" && movableObject())) && (app.refined === null || refinedHas(tool.id)),
  preview(tool, values, editBody) {
    // One preview in flight at a time, the newest request waiting behind it (latest wins): the core answers in order, so
    // sending every pointer move would show nothing until the pointer rests while the replies queue up.
    previewWaiting = { tool, values, editBody };
    if (!previewBusy) void drainPreviews();
    return Promise.resolve();
  },
  async commit(tool, values, editBody) {
    if (imageMove.id !== null) return imageMove.commit(tool, values);
    if (sketchMove !== null) {
      const id = sketchMove;
      sketchMove = null;
      try {
        const mesh = await core.request<MeshData>("sketch_move", { sketch_id: id, params: values, commit: true });
        keptSketches.previewPlane(id, null);
        setCommitted(mesh, false);
        const copied = (mesh.header as { sketchId?: number }).sketchId;
        if (copied !== undefined) pickRow({ list: "sketch", id: copied }); // a copy is what is selected afterwards
        usage.record(tool.id, "commit");
      } catch (e) {
        usage.record(tool.id, "error");
        keptSketches.previewPlane(id, null);
        status.textContent = (e as Error).message;
        status.classList.add("error");
      }
      return;
    }
    const sels = app.currentSels;
    try {
      const mesh = await core.request<MeshData>("tool_commit", { tool: tool.id, selection: selectionPayload(editBody === undefined ? expand(tool, sels) : []), params: values, ...(editBody === undefined ? {} : { edit_body: editBody }) });
      setCommitted(mesh, false, mappedSelection(mesh));
      if (mesh.header.notice) status.textContent = mesh.header.notice; // a plain note on the result (a stretch that made a face free-form)
      app.lastOp = { tool, sels, values };
      editLastButton.disabled = false;
      usage.record(tool.id, "commit");
    } catch (e) {
      usage.record(tool.id, "error");
      if (app.committed) setCommitted(app.committed, false, sels);
      status.textContent = (e as Error).message;
      status.classList.add("error");
    }
  },
  eyedrop(param, kind) {
    return new Promise((resolve) => {
      cancelEyedrop();
      if (app.committed) show(app.committed); // pick against the committed model, whose ids the core knows
      status.classList.remove("error");
      status.textContent = "Eyedropper: click the item to copy from (Esc cancels)";
      eyedropResolve = resolve;
      viewport.eyedropper = async (sel) => {
        viewport.eyedropper = null;
        eyedropResolve = null;
        try {
          const reply = await core.request<MeasureReply>("measure", { selection: selectionPayload([sel]) });
          const value = readValue(reply.items[0]?.rows ?? [], param, kind);
          status.textContent = value === null ? "That item has no matching value" : `Copied ${value}`;
          resolve(value);
        } catch (e) {
          status.textContent = (e as Error).message;
          resolve(null);
        }
      };
    });
  },
  pickEdgePoint() {
    return new Promise((resolve) => {
      cancelEyedrop();
      if (app.committed) show(app.committed); // pick against the committed model, whose edges the core knows
      status.classList.remove("error");
      status.textContent = "Pick the edge the face pivots about (any edge or corner of the model; Esc cancels)";
      eyedropResolve = () => resolve(null);
      viewport.eyedropper = (sel) => {
        const data = app.committed;
        // A click near an end of an edge picks its corner point instead of the edge; that point is as good a pivot, so it counts too.
        const corner = sel.kind === "vertex" && data ? data.vertices.find((v) => v.id === sel.id)?.position ?? null : null;
        const point = sel.kind === "edge" && data ? edgeMiddle(data.edges, data.edgePositions, sel.id) : sel.kind === "axis" ? [0, 0, 0] : corner ? [...corner] : null; // a global axis passes through the origin
        if (!point) {
          status.textContent = "Pick an edge or a corner point (Esc cancels)";
          status.classList.add("error");
          return; // stays armed
        }
        viewport.eyedropper = null;
        eyedropResolve = null;
        status.textContent = "Pivot edge picked";
        resolve(point);
      };
    });
  },
  pickEdgeId() {
    return new Promise((resolve) => {
      cancelEyedrop();
      if (app.committed) show(app.committed); // pick against the committed model, whose edge ids the core knows
      status.classList.remove("error");
      status.textContent = "Pick the axis: a straight or circular edge, or a global axis (Esc cancels)";
      eyedropResolve = () => resolve(null);
      viewport.eyedropper = (sel) => {
        if (sel.kind !== "edge" && sel.kind !== "axis") {
          status.textContent = "Pick an edge or a global axis (Esc cancels)";
          status.classList.add("error");
          return; // stays armed
        }
        viewport.eyedropper = null;
        eyedropResolve = null;
        status.textContent = "Axis picked";
        resolve(sel.kind === "axis" ? -2 - sel.id : sel.id); // a global axis X, Y, Z is -2, -3, -4
      };
    });
  },
  pickPlane() {
    return new Promise((resolve) => {
      cancelEyedrop();
      if (app.committed) show(app.committed); // pick against the committed model, whose face ids the core knows
      status.classList.remove("error");
      status.textContent = "Pick a flat face for the plane (Esc cancels)";
      eyedropResolve = () => resolve(null);
      viewport.eyedropper = async (sel) => {
        if (sel.kind !== "face") {
          status.textContent = "Pick a flat face (Esc cancels)";
          status.classList.add("error");
          return; // stays armed
        }
        viewport.eyedropper = null;
        eyedropResolve = null;
        try {
          const f = await core.request<{ centre: number[]; normal: number[] }>("face_frame", { face: sel.id });
          status.textContent = "Plane picked";
          resolve({ origin: f.centre, normal: f.normal });
        } catch (e) {
          status.textContent = (e as Error).message; // not a flat face
          status.classList.add("error");
          resolve(null);
        }
      };
    });
  },
  pickItem: pickItemInView,
  async planeFrom(request) {
    try {
      const plane = (await core.request<{ plane: PlaneData }>("sketch_plane", request)).plane;
      status.classList.remove("error");
      status.textContent = "Plane made";
      return { origin: plane.origin, normal: plane.normal };
    } catch (e) {
      status.textContent = (e as Error).message;
      status.classList.add("error");
      return null;
    }
  },
  datumPlanes: () => datumPlanes.planes,
  twoDistances,
  sketchList: () => keptSketches.infos,
  async sketchPlane(id) {
    try {
      return (await core.request<{ sketch: { plane: PlaneData } }>("sketch_get", { sketch_id: id })).sketch.plane;
    } catch {
      return null;
    }
  },
  cancelEyedrop,
  changed: () => {
    if (toolPanel.isOpen) pushPullCard.close(); // another tool's form takes the card's place
    if (!toolPanel.isOpen) {
      altCopyNote = "";
      pointPicker.cancel(); // a point pick the closed form was waiting for (Apply during Pick destination point) must not stay armed
      viewport.manipulator.clear();
      void refreshSelectionHandles(); // back to the selection's own handles
    }
    renderChips();
    updateDivideFrame();
    renderToolbar(); // the strip lights the button of the form now shown
  },
  async settleOpenForm() {
    await settleOpenArray();
  },
  cancel() {
    imageMove.cancel();
    if (sketchMove !== null) {
      keptSketches.previewPlane(sketchMove, null);
      sketchMove = null;
    }
    if (app.committed) {
      show(app.committed);
      status.classList.remove("error");
    }
  },
});
toolPanel.renderList();
sectionPanel = new SectionPanel($("sectioncard"), section, toolPanel.host);
const sectionPanelChanged = section.onChange;
section.onChange = () => {
  sectionPanelChanged();
  syncSection();
};
syncSection();
// A handle dragged in the view sets its parameter through the open form, so typed entry and the preview stay in step.
// With no form open (a selection waiting for its drag tool) the handle runs that tool's normal drag instead.
let lastDragEvent = 0;
// The value arrow of the selection's drag tool (push/pull's) starts the same drag as pressing the face: measure pick, typed value, Shift.
viewport.handleStartsItemDrag = (info) =>
  !toolPanel.isOpen && selectionHandleTool?.id === "push_pull" && !info.toggle && info.param === dragParam(selectionHandleTool);
// A bare tap of Alt switches Apply to: Copy on and the next tap off, before or during a Move/Rotate/Scale gizmo drag or while a value is typed on it (altcopy.ts).
const altCopy = new AltCopyToggle({
  applies: () => altCopyApplies(toolPanel.openToolId, toolPanel.host.applyToAvailable?.() ?? false),
  current: () => toolPanel.applyToCopy,
  set: (copy) => toolPanel.setApplyTo(copy), // what is on at release (or when the typed value is confirmed) stays until the tool applies or closes
  say: (text) => {
    altCopyNote = text;
    status.classList.remove("error");
    status.textContent = text;
  },
});
window.addEventListener("keydown", (e) => {
  if (altCopy.keyDown(e.key, e.repeat)) e.preventDefault(); // a bare Alt must not open the browser's menu
}, true);
window.addEventListener("keyup", (e) => {
  if (altCopy.keyUp(e.key)) e.preventDefault(); // Alone, Alt types nothing, so a focused field does not matter
}, true);
window.addEventListener("pointerdown", () => altCopy.spoil(), true); // Alt+click is a modifier, not a tap
window.addEventListener("wheel", () => altCopy.spoil(), true);
viewport.manipulator.onDrag = (param, value, phase, x, y, linked) => {
  lastDragEvent = performance.now();
  if (sketch.onPlaneDrag(param, value, phase)) return; // a sketch's plane gizmo
  if (section.onDrag(param, value, phase)) return; // the section plane's slide arrow
  const info = viewport.manipulator.dragInfo;
  if (toolPanel.isOpen && phase === "move" && info?.kind === "move") {
    slideLive = { info, value };
    slideNow();
  } else if (phase !== "move") {
    slideLive = null;
    slideTrack = null;
  }
  if (toolPanel.isOpen) toolPanel.setValues({ ...linked, [param]: value });
  else if (selectionHandleTool && dragParam(selectionHandleTool) === null) {
    // A tool without a drag value (a hole's size, depth and position): its handle opens the form, which then carries the preview.
    toolPanel.openForm(selectionHandleTool, {}, "drag");
    toolPanel.setValues({ ...linked, [param]: value });
  } else void viewport.onItemDrag(app.currentSels, phase === "cancel" ? 0 : value, phase, x, y);
};

new Palette(commands);
$("gettingstartedbtn").addEventListener("click", () => hintLine.showGettingStarted());
window.setTimeout(() => hintLine.autoShowGettingStarted(), 1500);
renderToolbar();

// Connect to the core, retrying while it is not running and whenever the connection drops (coreconnect.ts).
/** Everything the page needs from the core after (re)connecting: tools, then the model (kept across a reconnect when the core still holds it). */
async function syncWithCore(hadModel: boolean) {
  void showLaunchNotice(core);
  tools = (await core.request<{ tools: ToolInfo[] }>("list_tools")).tools.filter((t) => !t.hidden);
  tools.push(holeEditorTool(), bossEditorTool()); // the Hole Editor and Boss Editor entries (no tool of their own in the core)
  tools.push(...modeGroupTools(tools)); // one entry per combined tool, its modes being tools of the core
  renderToolbar();
  toolPanel.renderList();
  const { restore, resume } = await core.request<{ restore?: { name: string; steps: number; saved?: number }; resume?: { name: string } }>("hello");
  if (hadModel || resume) {
    try {
      setCommitted(await core.request<MeshData>("resume_session"), true);
      return;
    } catch {
      // The core no longer has it (it was restarted): fall through to the normal start-up.
    }
  }
  const wanted = restore ? await askRestore(restore) : false;
  if (!core.isOpen()) throw new Error("Lost connection to the core");
  if (restore && wanted) {
    setCommitted(await core.request<MeshData>("restore_session"), true);
    status.textContent = `Restored ${restore.name} (${restore.steps} undo steps)`;
    return;
  }
  await load(loadedSample);
}

connectCore({
  core,
  status,
  reconnectButton: document.getElementById("reconnect") as HTMLButtonElement,
  hadModel: () => app.committed !== null,
  sync: syncWithCore,
  dropped: () => dismissRestorePrompt(),
});

$("bodyhead").addEventListener("click", () => {
  const head = $("bodyhead");
  head.setAttribute("aria-expanded", String(head.getAttribute("aria-expanded") !== "true"));
});

// Escape clears a body selection (when nothing else is using the key).
window.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented || !app.currentSels.some((s) => s.kind === "body")) return;
  if (toolPanel.isOpen || viewport.dragging || (e.target as HTMLElement).closest?.("input, textarea")) return;
  viewport.selectItems([]);
  setSelection([]);
});
