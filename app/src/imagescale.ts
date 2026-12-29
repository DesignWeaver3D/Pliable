/** Scale image: click two points on a picture, type the real distance between them, Apply. The core scales the whole picture about the first
 *  point so the two are that far apart (see images.scaled in the core). While the mode is on, a left click on the view picks a point on the
 *  picture and nothing else; the wheel and the other mouse buttons still move the view. Esc cancels. */
import * as THREE from "three";
import type { Viewport } from "./viewport.ts";
import type { CoreClient, MeshData } from "./client.ts";
import type { ImagePlanes } from "./imageplanes.ts";
import { onPicture, pickedDistance, planeCoords } from "./imagemath.ts";
import { allowedChars, parseNumber } from "./numberformat.ts";

export interface ImageScaleHost {
  viewport: Viewport;
  planes: ImagePlanes;
  core: CoreClient;
  status: HTMLElement;
  /** The core answered the scale: show its mesh reply as the new committed state. */
  committed(mesh: MeshData): void;
}

const MARK_COLOR = 0xff8a1f;
const CLICK_SLOP = 5; // pixels the pointer may move between press and release and still be a click

export class ImageScaleMode {
  private id: number | null = null;
  private points: [number, number][] = [];
  private marks: THREE.Object3D | null = null;
  private markPoints: THREE.Vector3[] = [];
  private card: HTMLElement | null = null;
  private down: { x: number; y: number } | null = null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly host: ImageScaleHost;
  private readonly onDown = (e: PointerEvent) => this.press(e);
  private readonly onUp = (e: PointerEvent) => this.release(e);
  private readonly onClick = (e: Event) => this.swallow(e);
  private readonly onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      this.cancel();
    }
  };

  constructor(host: ImageScaleHost) {
    this.host = host;
  }

  get active(): boolean {
    return this.id !== null;
  }

  private get surface(): HTMLElement {
    return this.host.viewport.renderer.domElement.parentElement ?? this.host.viewport.renderer.domElement;
  }

  start(id: number) {
    this.cancel();
    const entry = this.host.planes.entry(id);
    if (!entry) return;
    if (entry.locked) return this.say("The image is locked: unlock it first", true);
    this.host.planes.show(id);
    this.id = id;
    this.points = [];
    const surface = this.surface;
    surface.addEventListener("pointerdown", this.onDown, true);
    surface.addEventListener("pointerup", this.onUp, true);
    surface.addEventListener("click", this.onClick, true);
    surface.addEventListener("dblclick", this.onClick, true);
    window.addEventListener("keydown", this.onKey, true);
    this.say("Scale image: click the first point on the picture (Esc cancels)");
  }

  cancel() {
    if (this.id === null) return;
    const surface = this.surface;
    surface.removeEventListener("pointerdown", this.onDown, true);
    surface.removeEventListener("pointerup", this.onUp, true);
    surface.removeEventListener("click", this.onClick, true);
    surface.removeEventListener("dblclick", this.onClick, true);
    window.removeEventListener("keydown", this.onKey, true);
    this.clearMarks();
    this.markPoints = [];
    this.card?.remove();
    this.card = null;
    this.id = null;
    this.points = [];
    this.down = null;
  }

  private say(text: string, error = false) {
    this.host.status.textContent = text;
    this.host.status.classList.toggle("error", error);
  }

  private swallow(e: Event) {
    e.stopPropagation();
    e.stopImmediatePropagation();
  }

  private press(e: PointerEvent) {
    if (e.button !== 0) return; // other buttons keep moving the view
    this.swallow(e);
    this.down = { x: e.clientX, y: e.clientY };
  }

  private release(e: PointerEvent) {
    if (e.button !== 0 || !this.down) return;
    this.swallow(e);
    const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y);
    this.down = null;
    if (moved <= CLICK_SLOP && !this.card) this.pick(e);
  }

  private pick(e: PointerEvent) {
    const entry = this.id === null ? undefined : this.host.planes.entry(this.id);
    const mesh = this.id === null ? null : this.host.planes.meshOf(this.id);
    if (!entry || !mesh) return;
    const canvas = this.host.viewport.renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.host.viewport.camera);
    const hit = this.raycaster.intersectObject(mesh, false)[0];
    const spot = hit ? planeCoords(entry, [hit.point.x, hit.point.y, hit.point.z]) : null;
    if (!spot || !onPicture(entry, spot)) return this.say("Click on the picture", true);
    this.points.push(spot);
    this.markPoints.push(hit.point.clone());
    this.drawMarks();
    if (this.points.length === 1) return this.say("Scale image: click the second point");
    if (pickedDistance(this.points[0], this.points[1]) < 1e-9) {
      this.points.pop();
      this.markPoints.pop();
      this.drawMarks();
      return this.say("That is the first point: click a different second point", true);
    }
    this.askDistance();
  }

  /** Two dots and the line between them, drawn over the model. */
  private drawMarks() {
    this.clearMarks();
    const group = new THREE.Group();
    const dots = new THREE.Points(new THREE.BufferGeometry().setFromPoints(this.markPoints), new THREE.PointsMaterial({ color: MARK_COLOR, size: 9, sizeAttenuation: false, depthTest: false }));
    dots.renderOrder = 20;
    dots.frustumCulled = false;
    group.add(dots);
    if (this.markPoints.length === 2) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(this.markPoints), new THREE.LineBasicMaterial({ color: MARK_COLOR, depthTest: false }));
      line.renderOrder = 20;
      line.frustumCulled = false;
      group.add(line);
    }
    this.marks = group;
    this.host.viewport.scene.add(group);
  }

  private clearMarks() {
    if (!this.marks) return;
    this.host.viewport.scene.remove(this.marks);
    this.marks.traverse((o) => {
      (o as THREE.Mesh).geometry?.dispose();
      ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose();
    });
    this.marks = null;
  }

  private askDistance() {
    const card = document.createElement("div");
    card.className = "imgscalecard";
    const label = document.createElement("label");
    label.textContent = "Real distance between the two points";
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "decimal";
    input.placeholder = "mm";
    input.setAttribute("aria-label", "Real distance between the two points, in millimeters");
    label.append(input);
    const apply = document.createElement("button");
    apply.textContent = "Apply";
    apply.title = "Scale the whole picture so the two points are this far apart";
    const cancel = document.createElement("button");
    cancel.textContent = "Cancel";
    cancel.title = "Leave the picture as it is";
    apply.addEventListener("click", () => void this.apply(input));
    cancel.addEventListener("click", () => this.cancel());
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") void this.apply(input);
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !allowedChars(e.key)) e.preventDefault(); // digits, a sign and the decimal character only
    });
    card.append(label, apply, cancel);
    document.body.append(card);
    this.card = card;
    this.say("Scale image: type the real distance between the two points, then Apply");
    input.focus();
  }

  private async apply(input: HTMLInputElement) {
    const id = this.id;
    const distance = parseNumber(input.value);
    if (id === null || distance === null || !(distance > 0)) return this.say("Type a distance larger than zero", true);
    try {
      const mesh = await this.host.core.request<MeshData>("image_scale", { image_id: id, first: this.points[0], second: this.points[1], distance });
      this.cancel();
      this.host.committed(mesh);
      this.say("Image scaled");
    } catch (e) {
      this.say((e as Error).message, true);
    }
  }
}
