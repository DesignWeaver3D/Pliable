/** Move/Rotate for a picture: the same arrows, rings and typed values as moving a kept sketch (main.ts `sketchMove`), applied to the picture's plane
 *  by the core's `image_move`. main.ts only opens the form and forwards the form's preview, commit and cancel here. */
import type { CoreClient, MeshData } from "./client.ts";
import type { ImagePlanes } from "./imageplanes.ts";
import type { ParamValue } from "./toolpanel.ts";
import type { HandleInfo, ToolInfo } from "./tools.ts";
import type { PlaneData } from "./sketchdata.ts";
import type { Surface } from "./usage.ts";

export interface ImageMoveHost {
  core: CoreClient;
  planes: ImagePlanes;
  status: HTMLElement;
  /** Open the Move/Rotate form (this closes a form open before, which would reset the move). */
  openForm(tool: ToolInfo, surface: Surface): void;
  /** A new preview request starts: its number, and whether the form is still open and this is still the newest. */
  nextPreview(): number;
  stillCurrent(seq: number): boolean;
  /** Put the move arrows and rings for the previewed values in the view. */
  showHandles(handles: HandleInfo[]): void;
  committed(mesh: MeshData): void;
  /** Select the row of the copy that Apply to Copy made. */
  pickCopy(id: number): void;
  record(tool: string, event: "commit" | "error"): void;
}

export class ImageMove {
  private moving: number | null = null;
  private readonly host: ImageMoveHost;

  constructor(host: ImageMoveHost) {
    this.host = host;
  }

  /** The picture the open Move/Rotate form is moving, or null for a body or a sketch. */
  get id(): number | null {
    return this.moving;
  }

  open(tool: ToolInfo, id: number, surface: Surface) {
    const entry = this.host.planes.entry(id);
    if (entry?.locked) return this.fail("The image is locked: unlock it first");
    this.host.openForm(tool, surface);
    this.moving = id;
    this.host.status.classList.remove("error");
    this.host.status.textContent = "Moving the image: drag the arrows and rings or type values, then Apply (Esc cancels)";
  }

  async preview(values: Record<string, ParamValue>) {
    const seq = this.host.nextPreview();
    const id = this.moving;
    if (id === null) return;
    try {
      const reply = await this.host.core.request<{ plane: PlaneData; handles: HandleInfo[] }>("image_move", { image_id: id, params: values });
      if (!this.host.stillCurrent(seq) || this.moving !== id) return; // closed or a newer preview was asked for
      this.host.planes.previewPlane(id, reply.plane, (values.copy as number) >= 0.5); // Apply to Copy previews the copy and leaves the original
      this.host.showHandles(reply.handles);
      this.host.status.classList.remove("error");
    } catch (e) {
      if (!this.host.stillCurrent(seq)) return;
      this.fail((e as Error).message);
    }
  }

  async commit(tool: ToolInfo, values: Record<string, ParamValue>) {
    const id = this.moving;
    if (id === null) return;
    this.moving = null;
    try {
      const mesh = await this.host.core.request<MeshData>("image_move", { image_id: id, params: values, commit: true });
      this.host.planes.previewPlane(id, null);
      this.host.committed(mesh);
      const copied = (mesh.header as { imageId?: number }).imageId;
      if (copied !== undefined) this.host.pickCopy(copied); // a copy is what is selected afterwards
      this.host.record(tool.id, "commit");
    } catch (e) {
      this.host.record(tool.id, "error");
      this.host.planes.previewPlane(id, null);
      this.fail((e as Error).message);
    }
  }

  cancel() {
    if (this.moving === null) return;
    this.host.planes.previewPlane(this.moving, null);
    this.moving = null;
  }

  private fail(text: string) {
    this.host.status.textContent = text;
    this.host.status.classList.add("error");
  }
}
