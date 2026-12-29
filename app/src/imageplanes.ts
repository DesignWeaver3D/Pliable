/** The pictures kept in the document: a list under the datum planes (show or hide, see-through, lock, rename, delete; the rest of the editing is in imagecard.ts) and each
 *  picture drawn in the view on its plane. Built like datumplanes.ts; the arithmetic is in imagemath.ts. Hiding is kept by the page
 *  for the session (like hiding a sketch); the lock and the opacity are the document's. */
import * as THREE from "three";
import type { CoreClient } from "./client.ts";
import { openRowMenuItems } from "./rowmenu.ts";
import { uiIcon } from "./icons.ts";
import { deleteButton } from "./deletebutton.ts";
import { FAINT_OPACITY, imageCorners, imageOpacity, imageUvs, type ImageEntry } from "./imagemath.ts";
import { loadTexture } from "./imagetexture.ts";

export interface ImageHost {
  core: CoreClient;
  scene: THREE.Scene;
  list: HTMLElement;
  count: HTMLElement;
  /** A row was clicked: the Delete key then removes it, and Move/Rotate moves it (see listdelete.ts). */
  pick(id: number): void;
  remove(id: number): void;
  rename(id: number, name: string): void;
  duplicate(id: number): void;
  setLocked(id: number, locked: boolean): void;
  setOpacity(id: number, value: number): void;
}

const PICKED_COLOR = 0xff8a1f;
const PLACEHOLDER_COLOR = 0x8890a0;
const DRAW_ORDER = -1; // before everything else see-through: a group is ordered ahead of its members, and the sketch being drawn sits in a group of order 0

export class ImagePlanes {
  private list: ImageEntry[] = [];
  private readonly hidden = new Set<number>();
  private readonly textures = new Map<string, THREE.Texture | "loading">();
  private readonly group = new THREE.Group();
  private readonly meshes = new Map<number, THREE.Mesh>();
  private picked: number | null = null;
  private preview: { id: number; plane: ImageEntry["plane"]; copy: boolean } | null = null;
  private readonly host: ImageHost;

  constructor(host: ImageHost) {
    this.host = host;
    this.group.renderOrder = DRAW_ORDER;
    host.scene.add(this.group);
    this.render();
  }

  get pictures(): readonly ImageEntry[] {
    return this.list;
  }

  entry(id: number): ImageEntry | undefined {
    return this.list.find((e) => e.id === id);
  }

  /** The drawn picture of an image, for picking a point on it (null while it is hidden). */
  meshOf(id: number): THREE.Mesh | null {
    return this.meshes.get(id) ?? null;
  }

  /** Snap points of the shown pictures for a point pick: each one's center, corners and edge middles. */
  snapPoints(): { point: THREE.Vector3; label: string }[] {
    const out: { point: THREE.Vector3; label: string }[] = [];
    for (const e of this.list) {
      if (this.hidden.has(e.id)) continue;
      const corners = imageCorners(e).map((c) => new THREE.Vector3(...c));
      out.push({ point: new THREE.Vector3(...e.plane.origin), label: "Image center" });
      corners.forEach((c, i) => {
        out.push({ point: c, label: "Image corner" });
        out.push({ point: c.clone().add(corners[(i + 1) % 4]).multiplyScalar(0.5), label: "Image edge middle" });
      });
    }
    return out;
  }

  /** Where a ray meets the nearest shown picture (null when it misses them all). */
  pointUnder(ray: THREE.Raycaster): THREE.Vector3 | null {
    const meshes = [...this.meshes].filter(([id]) => !this.hidden.has(id)).map(([, m]) => m);
    return ray.intersectObjects(meshes, false)[0]?.point.clone() ?? null;
  }

  /** Draw a picture at an opacity right now (the card's slider is being dragged); the document keeps it once the slider is released. */
  previewOpacity(id: number, value: number) {
    for (const child of this.group.children) {
      if (child.userData.imageId === id) ((child as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = imageOpacity({ opacity: value });
    }
    this.draw();
  }

  isHidden(id: number): boolean {
    return this.hidden.has(id);
  }

  /** Make a hidden picture visible (the two-point scale needs to see it). */
  show(id: number) {
    if (!this.hidden.delete(id)) return;
    this.render();
    this.draw();
  }

  /** Highlight the row the Delete key would remove (null for none). */
  setPicked(id: number | null) {
    this.picked = id;
    this.render();
    this.draw();
  }

  /** The document's pictures changed (every committed state, so undo and redo come through here too). */
  setList(list: ImageEntry[]) {
    if (JSON.stringify(list) === JSON.stringify(this.list)) return;
    this.list = list;
    for (const id of [...this.hidden]) if (!list.some((e) => e.id === id)) this.hidden.delete(id);
    if (this.picked !== null && !list.some((e) => e.id === this.picked)) this.picked = null;
    for (const [blob, texture] of [...this.textures]) {
      if (list.some((e) => e.blob === blob)) continue;
      if (texture !== "loading") texture.dispose();
      this.textures.delete(blob);
    }
    this.render();
    this.draw();
  }

  /** Show a picture at a plane the Move/Rotate form is previewing (null ends it); with `copy` the original stays and a copy shows there. */
  previewPlane(id: number, plane: { origin: number[]; normal: number[]; xdir: number[] } | null, copy = false) {
    this.preview = plane ? { id, plane: plane as ImageEntry["plane"], copy } : null;
    this.draw();
  }

  private texture(entry: ImageEntry): THREE.Texture | null {
    const held = this.textures.get(entry.blob);
    if (held && held !== "loading") return held;
    if (!held) {
      this.textures.set(entry.blob, "loading");
      void this.host.core
        .request<{ data: string; ext: string }>("image_data", { blob: entry.blob })
        .then((reply) => loadTexture(reply.data, reply.ext))
        .then((texture) => {
          if (!this.list.some((e) => e.blob === entry.blob)) return texture.dispose();
          this.textures.set(entry.blob, texture);
          this.draw();
        })
        .catch(() => this.textures.delete(entry.blob));
    }
    return null;
  }

  private draw() {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      const m = child as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    }
    this.meshes.clear();
    for (const e of this.list) {
      if (this.hidden.has(e.id)) continue;
      const moved = this.preview?.id === e.id ? { ...e, plane: this.preview.plane } : null;
      if (!moved || this.preview?.copy) this.add(e, true);
      if (moved) this.add(moved, !this.preview?.copy);
    }
  }

  private add(e: ImageEntry, main: boolean) {
    const corners = imageCorners(e);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners.flat(), 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(imageUvs(e), 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const map = this.texture(e);
    const material = new THREE.MeshBasicMaterial({
      map: map ?? null,
      color: map ? 0xffffff : PLACEHOLDER_COLOR,
      transparent: true,
      opacity: map ? imageOpacity(e) : 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true, // a hair toward the camera so the face it was placed on (the same plane) does not show through; sketch lines ignore depth and are drawn after it
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = DRAW_ORDER;
    mesh.frustumCulled = false;
    mesh.userData.imageId = e.id;
    this.group.add(mesh);
    if (main) this.meshes.set(e.id, mesh);
    if (this.picked === e.id) {
      const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(corners.map((c) => new THREE.Vector3(...c))), new THREE.LineBasicMaterial({ color: PICKED_COLOR }));
      outline.renderOrder = DRAW_ORDER + 1;
      outline.frustumCulled = false;
      this.group.add(outline);
    }
  }

  private toggle(icon: string, title: string, on: boolean, run: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "bodybtn" + (on ? " on" : "");
    button.title = title;
    button.setAttribute("aria-label", title);
    button.setAttribute("aria-pressed", String(on));
    button.append(uiIcon(icon, 15));
    button.addEventListener("click", (ev) => {
      ev.stopPropagation();
      run();
    });
    return button;
  }

  private render() {
    const { list, count } = this.host;
    count.textContent = String(this.list.length);
    list.replaceChildren();
    for (const e of this.list) {
      const hidden = this.hidden.has(e.id);
      const through = imageOpacity(e) < 1;
      const row = document.createElement("div");
      row.className = "bodyrow keptrow" + (hidden ? " dim" : "") + (e.locked ? " locked" : "");
      const eye = this.toggle(hidden ? "eyeOff" : "eye", hidden ? "Show this image" : "Hide this image", false, () => {
        if (hidden) this.hidden.delete(e.id);
        else this.hidden.add(e.id);
        this.render();
        this.draw();
      });
      const xray = this.toggle("xray", through ? "Make this image solid again" : "See-through: draw this image faint so you can see what is behind it", through, () => this.host.setOpacity(e.id, through ? 1 : FAINT_OPACITY));
      const lock = this.toggle(e.locked ? "lock" : "unlock", e.locked ? "Unlock this image" : "Lock this image so it cannot be moved, scaled, flipped or deleted", e.locked, () => this.host.setLocked(e.id, !e.locked));
      const name = document.createElement("span");
      name.className = "bodyname";
      name.textContent = e.name;
      name.title = "Double-click to rename";
      name.addEventListener("dblclick", () => this.rename(e, name));
      const del = deleteButton("Delete this image (Undo brings it back)", () => this.host.remove(e.id));
      row.append(eye, xray, lock, name, del);
      row.classList.toggle("selected", this.picked === e.id);
      row.addEventListener("click", (ev) => {
        if ((ev.target as HTMLElement).closest("button, input")) return;
        this.host.pick(e.id);
      });
      row.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        this.host.pick(e.id);
        openRowMenuItems(ev.clientX, ev.clientY, [
          { label: "Rename", run: () => this.rename(e, name), title: "Rename this image" },
          { label: "Duplicate", run: () => this.host.duplicate(e.id), title: "Add a copy of this image right after it" },
          { label: "Delete", run: () => this.host.remove(e.id), title: "Delete this image (Undo brings it back)" },
        ]);
      });
      list.append(row);
    }
    if (!this.list.length) {
      const none = document.createElement("div");
      none.className = "nobodies";
      none.textContent = "No images yet";
      list.append(none);
    }
  }

  private rename(e: ImageEntry, label: HTMLElement) {
    const input = document.createElement("input");
    input.value = e.name;
    input.className = "renamefield";
    let finished = false;
    const done = (commit: boolean) => {
      if (finished) return;
      finished = true;
      const value = input.value.trim();
      if (commit && value && value !== e.name) this.host.rename(e.id, value);
      else this.render();
    };
    input.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") done(true);
      else if (ev.key === "Escape") done(false);
    });
    input.addEventListener("blur", () => done(false));
    label.replaceWith(input);
    input.focus();
    input.select();
  }
}
