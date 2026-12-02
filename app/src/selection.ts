/** The selection: what a click, a box or a row pick changes on the page, and the core's answers about it. Moved out of main.ts. */
import type { MeshData } from "./client.ts";
import type { CoreClient } from "./client.ts";
import type { Dimension, DimensionOverlay } from "./dimensions.ts";
import type { MeasurePanel, MeasureReply } from "./measure.ts";
import type { NavCube } from "./navcube.ts";
import type { Viewport, Sel } from "./viewport.ts";
import type { ToolPanel } from "./toolpanel.ts";
import type { RowRef } from "./listdelete.ts";
import { app } from "./appstate.ts";
import { isArrayTool } from "./arrayprompt.ts";
import { describeSelection, type NameLookups } from "./selectedreadout.ts";
import { clickAway, closesUnchangedCard } from "./toolclickaway.ts";
import { withoutDraftTag } from "./dimedit.ts";
import { materialOrDefault, ownDensities } from "./materials.ts";
import { relatedState, type RelatedRule } from "./relatedrules.ts";
import { settings } from "./settings.ts";
import { bodiesOf } from "./visibility.ts";

export interface SelectionDeps {
  viewport: Viewport;
  core: CoreClient;
  navCube: NavCube;
  measurePanel: MeasurePanel;
  dimensionOverlay: DimensionOverlay;
  selected: HTMLElement;
  /** Built after this module is made, so read at call time. */
  readonly toolPanel: ToolPanel;
  readonly bodyList: { setSelected(ids: number[]): void };
  renderChips(): void;
  renderToolbar(): void;
  renderSketchBar(): void;
  settleOpenArray(): Promise<"apply" | "discard" | null>;
  dropPendingProfile(): Promise<void>;
  setChosenSketch(id: number | null): void;
  pickRow(row: RowRef | null): void;
  refreshSelectionHandles(): Promise<void>;
  logOnce(kind: string, e: unknown): void;
  /** The measured dimensions as they are drawn: the ones that can be pinned get their pin. */
  decorateMeasured(dims: Dimension[]): Dimension[];
  /** The selection and the core's answers about it are in place: a tool waiting for a selection may start. */
  selectionSettled(): void;
}

export function createSelection(d: SelectionDeps) {
  const { viewport, core, navCube, measurePanel, dimensionOverlay, selected, renderChips, renderToolbar, renderSketchBar, dropPendingProfile, setChosenSketch, pickRow, refreshSelectionHandles, logOnce } = d;

  function setSelection(sels: Sel[], onItem = false) {
    if (isArrayTool(d.toolPanel.openToolId)) {
      // Clicking empty space away from an array being edited applies it, like any other open tool; the click itself is not carried over (the preview's ids are not the model's).
      if (clickAway(sels, onItem) === "ignore") { viewport.selectItems(app.currentSels); return; } // another item: the form stays open
      if (!app.askingArray) void d.toolPanel.apply();
      return;
    }
    if (closesUnchangedCard(d.toolPanel.isCard, d.toolPanel.hasPreview)) d.toolPanel.close(); // a Hole Editor card nothing was changed in has nothing to apply: it closes and the new selection may open it again; a changed one follows the rules below like any tool card
    if (d.toolPanel.isOpen && clickAway(sels, onItem) === "ignore") { viewport.selectItems(app.currentSels); return; } // another item: the open tool card stays as it is
    // The picked region stays a pick while it is still selected, alone or with an edge or global axis added to it (Revolve face from a sketch).
    if (app.pendingProfile && (app.committed !== app.pendingProfile.mesh || !app.pendingProfile.faces.every((f) => sels.some((s) => s.kind === "face" && s.id === f)) || sels.some((s) => s.kind === "face" ? !app.pendingProfile!.faces.includes(s.id) : s.kind !== "edge" && s.kind !== "axis"))) {
      if (app.committed === app.pendingProfile.mesh && !d.toolPanel.isOpen) void dropPendingProfile(); // clicked away from the picked region: it was only a pick
      else app.pendingProfile = null; // a tool used it, or the history moved on
    }
    if (d.toolPanel.isOpen) { // a click on empty space applies the open tool card (to the selection it was opened on); another item leaves it open; the click itself is not carried over
      void d.toolPanel.apply();
      return;
    }
    viewport.pullDirection.reset(); // a chosen push/pull direction belongs to the face it was chosen for
    if (sels.length === 0 && !app.keepingChosen) setChosenSketch(null); // a click on empty space lets the chosen sketch go
    if (sels.length && app.pickedRow) pickRow(null); // a body or face was picked: the Delete key leaves the sketch and datum rows
    if (d.toolPanel.isOpen) d.toolPanel.close(false); // the selection changed under an open tool form
    viewport.manipulator.clear();
    app.currentSels = sels;
    navCube.fitSelectedButton.disabled = sels.length === 0;
    d.bodyList.setSelected(sels.filter((s) => s.kind === "body").map((s) => s.id));
    app.refined = null;
    relatedState.rules = [];
    showReadout(sels);
    if (sels.length === 0) {
      measurePanel.hide();
      app.measuredDims = []; app.previewDimsShown = false; dimensionOverlay.set([]);
      renderChips();
      renderToolbar();
      d.toolPanel.renderList();
      renderSketchBar();
      // The core knows which tools make sense with nothing selected (whole-model tools need a single body).
      core
        .request<{ tools: string[] }>("available_tools", { selection: selectionPayload(sels) })
        .then((reply) => {
          if (app.currentSels !== sels) return;
          app.refined = reply.tools;
          renderToolbar();
          d.toolPanel.renderList();
        })
        .catch((e) => logOnce("available tools", e));
      return;
    }
    // Wait for the core's answers and render once: rendering the count-only guess first, then the refined set,
    // made tools flip between enabled and grayed and the chips blink on every face click.
    const rules = sels.length === 1 && sels[0].kind === "face" ? core.request<{ rules: RelatedRule[] }>("related", { face: sels[0].id }) : Promise.resolve({ rules: [] as RelatedRule[] });
    const available = core.request<{ tools: string[] }>("available_tools", { selection: selectionPayload(sels) });
    Promise.allSettled([rules, available]).then(([rulesReply, availableReply]) => {
      if (app.currentSels !== sels) return; // the selection changed while waiting
      relatedState.rules = rulesReply.status === "fulfilled" ? rulesReply.value.rules : [];
      app.refined = availableReply.status === "fulfilled" ? availableReply.value.tools : null;
      void refreshSelectionHandles();
      renderChips();
      renderToolbar();
      d.toolPanel.renderList();
      renderSketchBar();
      d.selectionSettled();
    });
    core
      .request<MeasureReply>("measure", { selection: selectionPayload(sels), density: materialOrDefault(settings.material).density, densities: ownDensities(app.committed ? bodiesOf(app.committed) : []) }) // the density gives a selected body its mass
      .then((reply) => {
        // Not while a drag is live (the panel is hidden then); never on a stale dragSels left by a drag that failed to end.
        if (app.currentSels === sels && !viewport.dragging) {
          measurePanel.show(reply);
          app.measuredDims = d.decorateMeasured(withoutDraftTag(reply.dimensions ?? []));
          app.previewDimsShown = false;
          dimensionOverlay.set(app.measuredDims);
        }
      })
      .catch((e) => {
        logOnce("measurement", e);
        if (app.currentSels === sels) {
          measurePanel.hide();
          app.measuredDims = []; app.previewDimsShown = false; dimensionOverlay.set([]);
        }
      });
  }

  function selectionPayload(sels: Sel[]) {
    const ids = (kind: Sel["kind"]) => sels.filter((s) => s.kind === kind).map((s) => s.id);
    return { faces: ids("face"), edges: ids("edge"), vertices: ids("vertex"), bodies: ids("body"), axes: ids("axis"), ...(app.chosenSketch === null ? {} : { rail: app.chosenSketch }) }; // rail: the kept sketch chosen as a path
  }

  /** The model's names for the readout: a body's name, and the body that owns a face, edge or vertex. */
  function lookups(): NameLookups {
    const mesh = app.committed;
    const owners = { face: new Map<number, number | null | undefined>(), edge: new Map<number, number | null | undefined>(), vertex: new Map<number, number | null | undefined>() };
    if (mesh) {
      for (const f of mesh.faces) owners.face.set(f.id, f.body);
      for (const e of mesh.edges) owners.edge.set(e.id, e.body);
      mesh.vertices.forEach((v, i) => owners.vertex.set(v.id ?? i, v.body));
    }
    return { bodyName: (id) => (mesh ? bodiesOf(mesh).find((b) => b.id === id)?.name : undefined), owner: (kind, id) => owners[kind].get(id) };
  }

  function describe(sels: Sel[]): string {
    return describeSelection(sels, lookups()).text;
  }

  /** Put the named selection in the readout (whole list as its tooltip). */
  function showReadout(sels: Sel[]) {
    const { text, full } = describeSelection(sels, lookups());
    selected.textContent = text;
    selected.title = full || "What is selected";
  }

  /** The selection a reply says the old selection maps to. */
  function mappedSelection(mesh: MeshData): Sel[] {
    const s = mesh.header.selection ?? {};
    const result: Sel[] = [];
    for (const [key, kind] of [["faces", "face"], ["edges", "edge"], ["vertices", "vertex"], ["bodies", "body"], ["axes", "axis"]] as const) {
      for (const id of s[key] ?? []) result.push({ kind, id });
    }
    return result;
  }

  return { setSelection, selectionPayload, describe, showReadout, mappedSelection };
}
