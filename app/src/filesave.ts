/** Saving a model from the core as a file through the browser, and reading a picked file for the core. Moved out of main.ts. */
import { shellReportsSaves, shellSaveOutcome, type ShellWindow } from "./shellsave.ts";

export interface FileCore {
  request<T>(type: string, params?: Record<string, unknown>): Promise<T>;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Ask the core for the model in a file format and save it through the browser. `baseName` suggests the file name
 *  (and, with `nameDownload`, also names the download, in place of the core's name for the model).
 *  True when the file was written (or, in a browser with no save dialog of its own, handed over as a download);
 *  false when it was cancelled or failed. In the desktop shell the answer waits for the shell's Save As dialog. */
export async function exportAs(core: FileCore, status: HTMLElement, baseName: string, request: string, extension: string, params: Record<string, unknown> = {}, nameDownload = false): Promise<boolean> {
  type Picker = (o: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<{ createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> }>;
  try {
    // Where the browser has a save dialog, ask for the name and place before building the file; otherwise download.
    const pick = (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker;
    let handle: Awaited<ReturnType<Picker>> | null = null;
    if (pick) {
      try {
        handle = await pick({ suggestedName: `${baseName}.${extension}`, types: [{ description: extension.toUpperCase() + " file", accept: { "application/octet-stream": ["." + extension] } }] });
      } catch (e) {
        if ((e as Error).name === "AbortError") return false; // cancelled in the dialog
      }
    }
    const reply = await core.request<{ name: string; data: string }>(request, params);
    if (typeof reply?.data !== "string") throw new Error(`The core did not return a file for ${request} (restart the core if it is out of date)`);
    const data = reply.data;
    const name = nameDownload ? baseName : reply.name;
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: "application/octet-stream" });
    if (handle) {
      const out = await handle.createWritable();
      await out.write(blob);
      await out.close();
      return true;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name.replace(/\.(step|stp|stpz|iges|igs|brep|brp|3dm|ifc|stl|obj|3mf|plbl)$/i, "") + "." + extension;
    const outcome = shellReportsSaves(window as ShellWindow) ? shellSaveOutcome(window as ShellWindow, link.download) : null;
    link.click();
    URL.revokeObjectURL(link.href);
    return outcome ? await outcome : true;
  } catch (e) {
    status.textContent = (e as Error).message;
    status.classList.add("error");
    return false;
  }
}

export interface OpenFileDeps {
  core: FileCore;
  status: HTMLElement;
  /** Whether the model has edits (an enabled Undo): replacing it asks first. */
  hasEdits(): boolean;
  /** Show a mesh the core answered with as the committed model; `frame` fits the camera to it. */
  setCommitted(mesh: unknown, frame: boolean): void;
  /** Ends the open or armed tool without applying it (New Project does this before the state is reset). */
  endTool(): void;
  /** The model was replaced: by the project file of this name, or (null) by something that is not a project file. */
  documentReplaced(project: string | null): void;
}

/** Import adds a STEP file as bodies and keeps the session; "Open as new model" starts again from the file.
 *  A project file (.plbl) always replaces the model. */
export function installFileOpening(d: OpenFileDeps, buttons: { open: HTMLElement; openAsNew: HTMLElement; openProject: HTMLElement; newProject: HTMLElement }, inputs: { step: HTMLInputElement; project: HTMLInputElement }) {
  const fail = (e: unknown) => {
    d.status.textContent = (e as Error).message;
    d.status.classList.add("error");
  };
  let importAsNew = false;
  buttons.open.addEventListener("click", () => {
    importAsNew = false;
    inputs.step.click();
  });
  buttons.openAsNew.addEventListener("click", () => {
    importAsNew = true;
    inputs.step.click();
  });
  inputs.step.addEventListener("change", async () => {
    const file = inputs.step.files?.[0];
    inputs.step.value = "";
    if (!file) return;
    const mode = importAsNew ? "replace" : "add";
    if (mode === "replace" && d.hasEdits() && !window.confirm("Opening a file as a new model replaces the current model and its undo history. Continue? (Use Import STEP to add the file to the current model instead.)")) return;
    try {
      d.status.textContent = `importing ${file.name}...`;
      const data = toBase64(new Uint8Array(await file.arrayBuffer()));
      const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? "step"; // the core reads STEP, compressed STEP, IGES, BREP, 3dm and IFC by it
      if (mode === "replace") {
        d.setCommitted(await d.core.request("import_step", { name: file.name, data, extension }), true);
        d.documentReplaced(null);
      }
      else d.setCommitted(await d.core.request("combine_step", { data, mode, extension }), false);
    } catch (e) {
      fail(e);
    }
  });
  buttons.newProject.addEventListener("click", async () => {
    if (d.hasEdits() && !window.confirm("A new project replaces the current model and its undo history. Continue?")) return;
    d.endTool();
    try {
      d.setCommitted(await d.core.request("new_project"), true);
      d.documentReplaced(null);
    } catch (e) {
      fail(e);
    }
  });
  buttons.openProject.addEventListener("click", () => inputs.project.click());
  inputs.project.addEventListener("change", async () => {
    const file = inputs.project.files?.[0];
    inputs.project.value = "";
    if (!file) return;
    if (d.hasEdits() && !window.confirm("Opening a project replaces the current model and its undo history. Continue?")) return;
    try {
      d.status.textContent = `opening ${file.name}...`;
      const data = toBase64(new Uint8Array(await file.arrayBuffer()));
      d.setCommitted(await d.core.request("open_project", { data }), true);
      d.documentReplaced(file.name);
    } catch (e) {
      fail(e);
    }
  });
}
