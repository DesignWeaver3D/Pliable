/** Scale image: click two points on a picture, see the measured distance between them live on the picture, type the real distance in the
 *  Image card and press Enter. It works like drawing a construction line with a non-driving dimension: a line follows the pointer from the
 *  first point and carries its length, and entering the real length scales the picture to fit (the core scales the whole picture about
 *  the first point, see images.scaled). While the mode is on, a left click on the view picks a point on the picture and nothing else;
 *  the wheel and the other mouse buttons still move the view. Esc cancels. */
import * as THREE from "three";
import type { Viewport } from "./viewport.ts";
import type { CoreClient, MeshData } from "./client.ts";
import type { ImagePlanes } from "./imageplanes.ts";
import type { ImageCard } from "./imagecard.ts";
import { onPicture, pickedDistance, planeCoords } from "./imagemath.ts";
import { allowedChars, parseNumber } from "./numberformat.ts";
import { showNumber } from "./precision.ts";

export interface ImageScaleHost {
  viewport: Viewport;
  planes: ImagePlanes;
  card: ImageCard;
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
  private markPoints: THREE.Vector3[] = [];
  private follow: THREE.Vector3 | null = null; // where the pointer is on the picture while the second point is still to pick
  private marks: THREE.Object3D | null = null;
  private label: HTMLElement | null = null;
  private hint: HTMLElement | null = null;
  private measured: HTMLElement | null = null;
  private input: HTMLInputElement | null = null;
  private down: { x: number; y: number } | null = null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly host: ImageScaleHost;
  private readonly onDown = (e: PointerEvent) => this.press(e);
  private readonly onUp = (e: PointerEvent) => this.release(e);
  private readonly onMove = (e: PointerEvent) => this.moved(e);
  private readonly onClick = (e: Event) => this.swallow(e);
  private readonly onCamera = () => this.placeLabel();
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
    this.markPoints = [];
    this.follow = null;
    const surface = this.surface;
    surface.addEventListener("pointerdown", this.onDown, true);
    surface.addEventListener("pointerup", this.onUp, true);
    surface.addEventListener("pointermove", this.onMove);
    surface.addEventListener("click", this.onClick, true);
    surface.addEventListener("dblclick", this.onClick, true);
    window.addEventListener("keydown", this.onKey, true);
    this.host.viewport.controls.addEventListener("change", this.onCamera);
    this.buildBox();
    this.tell("Click the first point on the picture");
  }

  cancel() {
    if (this.id === null) return;
    const surface = this.surface;
    surface.removeEventListener("pointerdown", this.onDown, true);
    surface.removeEventListener("pointerup", this.onUp, true);
    surface.removeEventListener("pointermove", this.onMove);
    surface.removeEventListener("click", this.onClick, true);
    surface.removeEventListener("dblclick", this.onClick, true);
    window.removeEventListener("keydown", this.onKey, true);
    this.host.viewport.controls.removeEventListener("change", this.onCamera);
    this.clearMarks();
    this.label?.remove();
    this.label = this.hint = this.measured = this.input = null;
    this.markPoints = [];
    this.points = [];
    this.follow = null;
    this.down = null;
    this.id = null;
    this.host.card.setScaling(false);
    this.host.viewport.wake();
  }

  private say(text: string, error = false) {
    this.host.status.textContent = text;
    this.host.status.classList.toggle("error", error);
  }

  /** Guidance for the step in hand, in the card and in the status line. It is never an error: a click beside the picture only asks again. */
  private tell(text: string) {
    if (this.hint) this.hint.textContent = text;
    this.say(`Scale image: ${text} (Esc cancels)`);
  }

  private onLabel(e: Event): boolean {
    return e.target instanceof Node && !!this.label?.contains(e.target);
  }

  private swallow(e: Event) {
    if (this.onLabel(e)) return; // the measured value can be double-clicked and typed over
    e.stopPropagation();
    e.stopImmediatePropagation();
  }

  private press(e: PointerEvent) {
    if (e.button !== 0 || this.onLabel(e)) return; // other buttons keep moving the view
    this.swallow(e);
    this.down = { x: e.clientX, y: e.clientY };
  }

  private release(e: PointerEvent) {
    if (e.button !== 0 || !this.down || this.onLabel(e)) return;
    this.swallow(e);
    const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y);
    this.down = null;
    if (moved <= CLICK_SLOP && this.points.length < 2) this.pick(e);
  }

  /** The point of the picture under the pointer, as a model point and plane coordinates; null when the pointer is not on the picture. */
  private under(e: PointerEvent): { point: THREE.Vector3; spot: [number, number] } | null {
    const entry = this.id === null ? undefined : this.host.planes.entry(this.id);
    const mesh = this.id === null ? null : this.host.planes.meshOf(this.id);
    if (!entry || !mesh) return null;
    const canvas = this.host.viewport.renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.host.viewport.camera);
    const hit = this.raycaster.intersectObject(mesh, false)[0];
    if (!hit) return null;
    const spot = planeCoords(entry, [hit.point.x, hit.point.y, hit.point.z]);
    return onPicture(entry, spot) ? { point: hit.point.clone(), spot } : null;
  }

  /** After the first point the line follows the pointer and its length is shown, so the picture's present scale is seen at once. */
  private moved(e: PointerEvent) {
    if (this.points.length !== 1) return;
    const at = this.under(e);
    if (!at) return;
    this.follow = at.point;
    this.updateMeasured(pickedDistance(this.points[0], at.spot));
    this.drawMarks();
  }

  private pick(e: PointerEvent) {
    const at = this.under(e);
    if (!at) return this.tell(this.points.length ? "click the second point on the picture" : "click the first point on the picture");
    if (this.points.length === 1 && pickedDistance(this.points[0], at.spot) < 1e-9) return this.tell("that is the first point: click a different second point");
    this.points.push(at.spot);
    this.markPoints.push(at.point);
    this.follow = null;
    if (this.points.length === 1) {
      this.tell("click the second point on the picture");
      return this.drawMarks();
    }
    this.updateMeasured(pickedDistance(this.points[0], this.points[1]));
    this.drawMarks();
    this.tell("type the real distance between the two points, then press Enter");
    if (this.input) {
      this.input.disabled = false;
      this.input.focus();
    }
  }

  /** The line from the first point to the second point (or to the pointer), with two dots. */
  private drawMarks() {
    this.clearMarks();
    const group = new THREE.Group();
    group.renderOrder = 20; // a group is ordered ahead of its members: this one must come after the picture's group
    const dots = new THREE.Points(new THREE.BufferGeometry().setFromPoints(this.markPoints), new THREE.PointsMaterial({ color: MARK_COLOR, size: 9, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true }));
    dots.renderOrder = 20;
    dots.frustumCulled = false;
    group.add(dots);
    const end = this.markPoints[1] ?? this.follow;
    if (this.markPoints.length && end) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([this.markPoints[0], end]), new THREE.LineBasicMaterial({ color: MARK_COLOR, depthTest: false, depthWrite: false, transparent: true }));
      line.renderOrder = 20;
      line.frustumCulled = false;
      group.add(line);
    }
    this.marks = group;
    this.host.viewport.scene.add(group);
    this.placeLabel();
    this.host.viewport.wake();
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

  /** The measured length, in the card and on the line. */
  private measuredText = "";
  private updateMeasured(length: number) {
    const text = showNumber(length);
    this.measuredText = text;
    if (this.measured) this.measured.textContent = `Measured on the picture: ${text}`;
    if (!this.label) {
      this.label = document.createElement("div");
      this.label.className = "imgdimlabel";
      this.label.addEventListener("dblclick", () => this.editLabel());
      this.surface.append(this.label);
    }
    if (!this.label.querySelector("input")) this.label.textContent = text;
    this.label.classList.toggle("editable", this.points.length === 2);
    this.label.title = this.points.length === 2 ? "Double-click to type the real distance here" : "";
  }

  /** Double-clicking the measured value turns it into the real-distance field, right on the line; Enter scales, Esc leaves the field. */
  private editLabel() {
    if (this.points.length < 2 || !this.label || this.label.querySelector("input")) return;
    const label = this.label;
    const field = document.createElement("input");
    field.type = "text";
    field.inputMode = "decimal";
    field.size = 8;
    field.value = this.input?.value ?? "";
    field.setAttribute("aria-label", "Real distance between the two points");
    const finish = () => {
      if (this.input) this.input.value = field.value;
      label.textContent = this.measuredText;
      this.input?.focus();
    };
    field.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        if (this.input) this.input.value = field.value;
        void this.apply();
      } else if (e.key === "Escape") {
        e.preventDefault();
        finish();
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !allowedChars(e.key)) e.preventDefault();
    });
    label.replaceChildren(field);
    field.focus();
  }

  /** The label sits at the middle of the line, wherever the camera is. */
  private placeLabel() {
    const end = this.markPoints[1] ?? this.follow;
    if (!this.label || !this.markPoints.length || !end) {
      if (this.label) this.label.hidden = true;
      return;
    }
    const middle = this.markPoints[0].clone().add(end).multiplyScalar(0.5).project(this.host.viewport.camera);
    const canvas = this.host.viewport.renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    const parent = (this.surface as HTMLElement).getBoundingClientRect();
    this.label.hidden = middle.z > 1;
    this.label.style.left = `${rect.left - parent.left + ((middle.x + 1) / 2) * rect.width}px`;
    this.label.style.top = `${rect.top - parent.top + ((1 - middle.y) / 2) * rect.height}px`;
  }

  /** The card's box for the mode: the step, the measured length, the real distance field, Cancel. */
  private buildBox() {
    const hint = document.createElement("div");
    hint.className = "hint";
    const measured = document.createElement("div");
    measured.className = "readout";
    const row = document.createElement("div");
    row.className = "row";
    const name = document.createElement("span");
    name.textContent = "Real distance";
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "decimal";
    input.disabled = true;
    input.title = "The real distance between the two points; Enter scales the whole picture so they are this far apart";
    input.setAttribute("aria-label", "Real distance between the two points");
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") void this.apply();
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !allowedChars(e.key)) e.preventDefault(); // digits, a sign and the decimal character only
    });
    row.append(name, input);
    const apply = document.createElement("button");
    apply.textContent = "Apply";
    apply.title = "Scale the whole picture so the two points are this far apart";
    apply.addEventListener("click", () => void this.apply());
    const cancel = document.createElement("button");
    cancel.textContent = "Cancel";
    cancel.title = "Leave the picture as it is (Esc)";
    cancel.addEventListener("click", () => this.cancel());
    this.hint = hint;
    this.measured = measured;
    this.input = input;
    this.host.card.scaleBox.replaceChildren(hint, measured, row, apply, cancel);
    this.host.card.setScaling(true);
  }

  private async apply() {
    const id = this.id;
    const distance = parseNumber(this.input?.value ?? "");
    if (id === null || this.points.length < 2) return this.tell("click the two points first");
    if (distance === null || !(distance > 0)) return this.say("Type a distance larger than zero", true);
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
