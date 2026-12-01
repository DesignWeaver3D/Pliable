/** Showing a mesh and committing one as the model: the view, the body list, the history buttons and the status line. Moved out of main.ts. */
import type { CoreClient, MeshData } from "./client.ts";
import { perf } from "./devtiming.ts";
import type { DatumPlane, MirrorMode } from "./datumcorners.ts";
import type { ImageEntry } from "./imagemath.ts";
import type { Dimension, DimensionOverlay } from "./dimensions.ts";
import type { PinnedEntry } from "./pinneddimview.ts";
import type { Sel, Viewport } from "./viewport.ts";
import { showImportNotice } from "./alpha.ts";
import { app, bodyView } from "./appstate.ts";
import { pruneGhost, pruneHidden } from "./bodylogic.ts";
import { bodiesOf, filterHidden } from "./visibility.ts";

export interface ModelViewDeps {
  viewport: Viewport;
  core: CoreClient;
  status: HTMLElement;
  dimensionOverlay: DimensionOverlay;
  undoButton: HTMLButtonElement;
  redoButton: HTMLButtonElement;
  dev: boolean;
  /** Built after this module is made (or reassigned later), so read at call time. */
  readonly bodyList: { setBodies(bodies: ReturnType<typeof bodiesOf>, hidden: ReadonlySet<number>, ghost: ReadonlySet<number>, focus: number | null): void };
  readonly editLastButton: HTMLButtonElement;
  readonly sketch: { active: boolean; canUndo: boolean; canRedo: boolean; exit(): void };
  readonly loadedSample: string;
  onSketches(list: { id: number; name: string; rev: number }[]): void;
  onDatums(list: DatumPlane[], mirror: MirrorMode | null): void;
  onImages(list: ImageEntry[]): void;
  setChosenSketch(id: number | null): void;
  setSelection(sels: Sel[]): void;
  /** Called with every mesh shown (a preview too): the pinned dimensions on it. */
  onPinned(pinned: PinnedEntry[]): void;
  /** Called whenever the undo state or the open sketch may have changed. */
  onHistoryChange(): void;
}

export function createModelView(d: ModelViewDeps) {
  const { viewport, core, status, dimensionOverlay, undoButton, redoButton, setChosenSketch, setSelection } = d;
  const DEV = d.dev;

  function show(mesh: MeshData, frame = false) {
    const showStart = performance.now(); // dev timing log
    // A preview that keeps one face or edge selected (a hole being moved) brings the dimensions of its own model.
    const previewDims: Dimension[] | undefined = mesh.header.preview ? mesh.header.dimensions : undefined;
    if (previewDims) {
      dimensionOverlay.set(previewDims);
      app.previewDimsShown = true;
    } else if (app.previewDimsShown && !mesh.header.preview) {
      dimensionOverlay.set(app.measuredDims); // the preview ended without a commit: the committed model's dimensions again
      app.previewDimsShown = false;
    }
    bodyView.hidden = pruneHidden(bodyView.hidden, bodiesOf(mesh).map((b) => b.id));
    const pruned = pruneGhost(bodyView.ghost, bodyView.focus, bodiesOf(mesh).map((b) => b.id));
    bodyView.ghost = pruned.ghost;
    bodyView.focus = pruned.focus;
    const setMeshStart = performance.now();
    viewport.setMesh(filterHidden(mesh, bodyView.hidden), frame);
    const setMeshEnd = performance.now();
    viewport.setGhosted(bodyView.ghost);
    viewport.subtractGhost.set(mesh.header.preview ? (mesh.ghost ?? null) : null); // the red subtract volume only during a preview
    if (mesh.header.preview && mesh.header.notice) status.textContent = mesh.header.notice; // a preview that changes nothing says why
    d.onPinned(mesh.header.pinned ?? []);
    if (!mesh.header.preview) {
      d.bodyList.setBodies(bodiesOf(mesh), bodyView.hidden, bodyView.ghost, bodyView.focus?.body ?? null);
      d.onSketches(mesh.header.sketches ?? []);
      d.onDatums(mesh.header.datums ?? [], mesh.header.mirror ?? null);
      d.onImages(mesh.header.images ?? []);
    }
    app.modelHistory = { undo: !!mesh.header.canUndo, redo: !!mesh.header.canRedo };
    app.modelState = typeof mesh.header.state === "string" ? mesh.header.state : null;
    syncHistoryButtons();
    perf.shown(showStart, setMeshStart, setMeshEnd, !!mesh.header.preview, mesh.indices.length / 3);
  }

  /** The top bar's Undo and Redo follow the sketch's edits while a sketch is open, and the model's otherwise. */
  function syncHistoryButtons() {
    undoButton.disabled = d.sketch.active ? !d.sketch.canUndo : !app.modelHistory.undo;
    redoButton.disabled = d.sketch.active ? !d.sketch.canRedo : !app.modelHistory.redo;
    d.onHistoryChange();
  }

  function setCommitted(mesh: MeshData, frame = false, sels: Sel[] = []) {
    app.committed = mesh;
    setChosenSketch(null); // a sketch chosen with Shift+click was for the step just taken
    app.lastOp = null; // callers that commit a tool run set it again afterwards
    d.editLastButton.disabled = true;
    if (frame) { // a newly opened model: its body ids restart at 1, so the old model's hidden, see-through and focus state would hit its bodies
      d.sketch.exit(); // an open sketch belongs to the old model: left open it kept its curves and projected edges over the new one
      bodyView.hidden = new Set();
      bodyView.ghost = new Set();
      bodyView.focus = null;
    }
    show(mesh, frame);
    viewport.selectItems(sels);
    setSelection(sels);
    status.classList.remove("error");
    const warnings: string[] = mesh.header.warnings ?? [];
    if (mesh.header.solids !== undefined) showImportNotice(core, mesh.header.solids, warnings, (mesh.header.timings?.importMs ?? 0) + (mesh.header.timings?.meshMs ?? 0));
    status.textContent = `${mesh.header.name ?? d.loadedSample}: ${mesh.faces.length} faces` + (DEV ? `, ${mesh.indices.length / 3} triangles` : "") + (warnings.length ? ` | Warning: ${warnings.join("; ")}` : "") + (mesh.header.pinned_note ? ` | ${mesh.header.pinned_note}` : "");
  }

  return { show, syncHistoryButtons, setCommitted };
}
