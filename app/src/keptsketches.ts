/** The sketches kept in the document: a list under the bodies (show or hide, open, rename, delete) and their curves drawn in the view. Open paths are kept like closed outlines. */
import { openRowMenuItems } from "./rowmenu.ts";
import * as THREE from "three";
import type { CoreClient } from "./client.ts";
import { uiIcon } from "./icons.ts";
import { deleteButton } from "./deletebutton.ts";
import * as M from "./sketchmodel.ts";
import { sketchSnapPoints, type SketchSnapPoint } from "./keptsnap.ts";

export interface KeptInfo {
  id: number;
  name: string;
  rev: number;
  /** The picture this sketch is attached to (it moves and scales with it), when it is. */
  attached_image?: number;
}

export interface KeptHost {
  core: CoreClient;
  scene: THREE.Scene;
  list: HTMLElement;
  count: HTMLElement;
  /** Open the sketch for editing. */
  open(id: number): void;
  remove(id: number): void;
  rename(id: number, name: string): void;
  /** Add a copy of the sketch after it. */
  duplicate(id: number): void;
  /** Let the sketch go from the picture it is attached to. */
  detach?(id: number): void;
  /** The name of a picture, for the tip on an attached sketch. */
  imageName?(id: number): string | undefined;
  /** A row was clicked: the Delete key then removes it (see listdelete.ts). */
  pick?(id: number): void;
}

const CURVE_COLOR = 0x9bb7d4;
/** A sketch under the pointer (its row or its curves) and a picked one: the same colors as the model's hover and selection. */
const HOVER_COLOR = 0xffffff;
const PICKED_COLOR = 0xff8a1f;
/** Closed regions are drawn as tinted faces that belong to no model: this color is used for nothing else. */
const PROFILE_COLOR = 0x2fd4c0;

export class KeptSketches {
  private list: KeptInfo[] = [];
  private readonly hidden = new Set<number>();
  private readonly cache = new Map<number, { rev: number; data: M.SketchData }>();
  private readonly curves = new Map<number, { rev: number; lines: THREE.LineSegments; fills: THREE.Mesh[] }>();
  private readonly profiles = new Map<number, { rev: number; meshes: { positions: number[]; indices: number[] }[] }>();
  private editing: number | null = null;
  private picked: number | null = null;
  private hovered: number | null = null;
  private chosen: number | null = null;
  private hoveredRegion: { id: number; region: number } | null = null;
  private readonly rows = new Map<number, HTMLElement>();
  private readonly group = new THREE.Group();
  private syncing = false;
  private again = false;
  private readonly host: KeptHost;

  constructor(host: KeptHost) {
    this.host = host;
    this.group.renderOrder = 4;
    host.scene.add(this.group);
    host.list.addEventListener("pointerleave", () => this.setHovered(null));
    this.render();
  }

  /** The kept sketches, for forms that offer a sketch's plane. */
  get infos(): readonly KeptInfo[] {
    return this.list;
  }

  /** The document's sketches changed (every committed state, so undo and redo come through here too). */
  setList(list: KeptInfo[]) {
    if (JSON.stringify(list) === JSON.stringify(this.list)) return;
    this.list = list;
    for (const id of [...this.hidden]) if (!list.some((k) => k.id === id)) this.hidden.delete(id);
    this.render();
    void this.sync();
  }

  /** The sketch chosen in the view with Shift or Ctrl+click on its curve (null for none): its curves are drawn in the selection color. */
  setChosen(id: number | null) {
    this.chosen = id;
    this.paint();
  }

  /** Highlight the row the Delete key would remove (null for none). */
  setPicked(id: number | null) {
    this.picked = id;
    this.paint();
  }

  /** The sketch under the pointer, from its row or from the view (null for none): its row and its curves light up. */
  setHovered(id: number | null) {
    if (this.hovered === id) return;
    this.hovered = id;
    this.paint();
  }

  /** The tinted region under the pointer in the view (null for none) is drawn stronger. */
  setHoveredRegion(at: { id: number; region: number } | null) {
    if (this.hoveredRegion?.id === at?.id && this.hoveredRegion?.region === at?.region) return;
    this.hoveredRegion = at;
    this.paint();
  }

  /** Color the rows and the drawn curves for the hovered and picked sketch without rebuilding anything (a rebuilt row would break a double-click). */
  private paint() {
    for (const [id, row] of this.rows) {
      row.classList.toggle("selected", this.picked === id);
      row.classList.toggle("hovered", this.hovered === id);
    }
    for (const [id, c] of this.curves) {
      const color = this.picked === id || this.chosen === id ? PICKED_COLOR : this.hovered === id ? HOVER_COLOR : CURVE_COLOR;
      (c.lines.material as THREE.LineBasicMaterial).color.setHex(color);
      c.fills.forEach((fill, region) => ((fill.material as THREE.MeshBasicMaterial).opacity = this.hoveredRegion?.id === id && this.hoveredRegion.region === region ? 0.5 : 0.28));
    }
  }

  /** What a 3D point pick may snap to on the visible sketches: their ends, centers and midpoints, and the world segments of their curves. */
  snapData(): { points: SketchSnapPoint[]; curves: ArrayLike<number>[] } {
    const points: SketchSnapPoint[] = [];
    const curves: ArrayLike<number>[] = [];
    for (const [id, c] of this.curves) {
      const data = this.cache.get(id)?.data;
      if (data) points.push(...sketchSnapPoints(data));
      curves.push(c.lines.geometry.getAttribute("position").array);
    }
    return { points, curves };
  }

  /** The curves (not the tinted regions) of the visible sketches, for a double-click in the view to find the sketch under the pointer. */
  curveTargets(): { id: number; object: THREE.LineSegments }[] {
    return [...this.curves].map(([id, c]) => ({ id, object: c.lines }));
  }

  /** The drawn copies that preview a moved copy of a sketch (removed with the next preview). */
  private ghosts: THREE.Object3D[] = [];

  /** Show a sketch moved to `plane` (null puts it back) without changing anything stored: its drawn curves and regions are carried along. */
  previewPlane(id: number, plane: M.PlaneData | null, copy = false) {
    const drawn = this.curves.get(id);
    const data = this.cache.get(id)?.data;
    for (const g of this.ghosts) g.parent?.remove(g);
    this.ghosts = [];
    if (!drawn || !data) return;
    const basis = (p: M.PlaneData) => {
      const f = M.frame(p);
      return new THREE.Matrix4().makeBasis(new THREE.Vector3(...f.x), new THREE.Vector3(...f.y), new THREE.Vector3(...f.n)).setPosition(...f.origin);
    };
    const carry = plane ? basis(plane).multiply(basis(data.plane).invert()) : new THREE.Matrix4();
    for (const o of [drawn.lines, ...drawn.fills]) {
      o.matrixAutoUpdate = false;
      o.matrix.copy(copy ? new THREE.Matrix4() : carry); // a copy leaves the original where it is
      o.matrixWorldNeedsUpdate = true;
      if (copy && plane) {
        const ghost = o.clone(); // the copy's preview: the same drawing, carried to the moved plane
        ghost.matrixAutoUpdate = false;
        ghost.matrix.copy(carry);
        ghost.matrixWorldNeedsUpdate = true;
        o.parent?.add(ghost);
        this.ghosts.push(ghost);
      }
    }
  }

  /** The sketch being edited is drawn by the sketch editor; its kept copy is hidden meanwhile. */
  setEditing(id: number | null) {
    this.editing = id;
    void this.sync();
  }

  private render() {
    const { list, count } = this.host;
    count.textContent = String(this.list.length);
    list.replaceChildren();
    this.rows.clear();
    for (const k of this.list) {
      const row = document.createElement("div");
      row.className = "bodyrow keptrow";
      const eye = document.createElement("button");
      eye.className = "rowbtn";
      eye.title = this.hidden.has(k.id) ? "Show this sketch" : "Hide this sketch";
      eye.append(uiIcon(this.hidden.has(k.id) ? "eyeOff" : "eye", 14));
      eye.addEventListener("click", () => {
        if (this.hidden.has(k.id)) this.hidden.delete(k.id);
        else this.hidden.add(k.id);
        this.render();
        void this.sync();
      });
      const name = document.createElement("span");
      name.className = "bodyname";
      name.textContent = k.name;
      const edit = document.createElement("button");
      edit.className = "rowbtn";
      edit.title = "Edit this sketch";
      edit.append(uiIcon("edit", 14));
      edit.addEventListener("click", () => this.host.open(k.id));
      const del = deleteButton("Delete this sketch (Undo brings it back)", () => this.host.remove(k.id));
      row.append(eye, name, edit, del);
      row.classList.toggle("selected", this.picked === k.id);
      row.classList.toggle("hovered", this.hovered === k.id);
      row.title = k.attached_image === undefined ? "Double-click to edit this sketch" : `Double-click to edit this sketch. It is attached to ${this.host.imageName?.(k.attached_image) ?? "an image"} and moves with it (right-click to detach).`;
      row.addEventListener("pointerenter", () => this.setHovered(k.id));
      row.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest("button, input")) return;
        this.host.pick?.(k.id);
      });
      row.addEventListener("dblclick", (e) => {
        if ((e.target as HTMLElement).closest("button, input")) return;
        this.host.open(k.id);
      });
      row.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        this.host.pick?.(k.id);
        openRowMenuItems(e.clientX, e.clientY, [
          { label: "Rename", run: () => this.rename(k, row.querySelector<HTMLElement>(".bodyname")!), title: "Rename this sketch" },
          { label: "Duplicate", run: () => this.host.duplicate(k.id), title: "Add a copy of this sketch to the list (Undo removes it)" },
          ...(k.attached_image !== undefined && this.host.detach ? [{ label: "Detach from image", run: () => this.host.detach!(k.id), title: "Stop this sketch following its image: it stays where it is" }] : []),
          { label: "Delete", run: () => this.host.remove(k.id), title: "Delete this sketch (Undo brings it back)" },
        ]);
      });
      this.rows.set(k.id, row);
      list.append(row);
    }
    if (!this.list.length) {
      const none = document.createElement("div");
      none.className = "nobodies";
      none.textContent = "No sketches yet";
      list.append(none);
    }
  }

  /** The drawn profile regions, so a click in the view can pick them like faces. */
  fillTargets(): { id: number; region: number; object: THREE.Object3D }[] {
    return [...this.curves].flatMap(([id, c]) => c.fills.map((object, region) => ({ id, region, object })));
  }

  private rename(k: KeptInfo, label: HTMLElement) {
    const input = document.createElement("input");
    input.value = k.name;
    input.className = "renamefield";
    let finished = false;
    const done = (commit: boolean) => {
      if (finished) return;
      finished = true;
      const value = input.value.trim();
      if (commit && value && value !== k.name) this.host.rename(k.id, value);
      else this.render();
    };
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") done(true);
      else if (e.key === "Escape") done(false);
    });
    input.addEventListener("blur", () => done(false));
    label.replaceWith(input);
    input.focus();
    input.select();
  }

  /** Fetch what is missing and draw the visible sketches' curves; one pass at a time, rerun if the list changed meanwhile. */
  private async sync() {
    if (this.syncing) {
      this.again = true;
      return;
    }
    this.syncing = true;
    try {
      do {
        this.again = false;
        const wanted = this.list.filter((k) => !this.hidden.has(k.id) && k.id !== this.editing);
        for (const k of wanted) {
          if (this.cache.get(k.id)?.rev === k.rev) continue;
          try {
            const reply = await this.host.core.request<{ sketch: M.SketchData }>("sketch_get", { sketch_id: k.id });
            this.cache.set(k.id, { rev: k.rev, data: reply.sketch });
          } catch {
            // a sketch that cannot be read is simply not drawn
          }
        }
        for (const k of wanted) {
          if (this.profiles.get(k.id)?.rev === k.rev) continue;
          try {
            const reply = await this.host.core.request<{ profiles: { positions: number[]; indices: number[] }[] }>("sketch_profiles", { sketch_id: k.id });
            this.profiles.set(k.id, { rev: k.rev, meshes: reply.profiles });
          } catch {
            this.profiles.set(k.id, { rev: k.rev, meshes: [] });
          }
        }
        for (const [id, c] of [...this.curves]) {
          if (!wanted.some((k) => k.id === id) || c.rev !== this.cache.get(id)?.rev) {
            for (const o of [c.lines, ...c.fills]) {
              this.group.remove(o);
              o.geometry.dispose();
            }
            this.curves.delete(id);
          }
        }
        for (const k of wanted) {
          const cached = this.cache.get(k.id);
          if (!cached || this.curves.has(k.id)) continue;
          const lines = this.build(cached.data);
          const fills = (this.profiles.get(k.id)?.meshes ?? []).map((m) => this.fill(m));
          this.group.add(lines, ...fills);
          this.curves.set(k.id, { rev: cached.rev, lines, fills });
          this.paint();
        }
        for (const id of [...this.cache.keys()]) if (!this.list.some((k) => k.id === id)) this.cache.delete(id);
        for (const id of [...this.profiles.keys()]) if (!this.list.some((k) => k.id === id)) this.profiles.delete(id);
      } while (this.again);
    } finally {
      this.syncing = false;
    }
  }

  /** One closed region as a tinted face that belongs to no model; a click on it makes it a temporary face of the model (see pickProfile in main.ts). */
  private fill(mesh: { positions: number[]; indices: number[] }): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(mesh.positions, 3));
    geometry.setIndex(mesh.indices);
    const material = new THREE.MeshBasicMaterial({ color: PROFILE_COLOR, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const fill = new THREE.Mesh(geometry, material);
    fill.renderOrder = 3;
    fill.frustumCulled = false;
    return fill;
  }

  private build(data: M.SketchData): THREE.LineSegments {
    const positions: number[] = [];
    for (const e of data.entities) {
      if (e.reference || e.construction) continue;
      const line = M.polyline(data, e);
      for (let i = 0; i + 1 < line.length; i++) positions.push(...M.toWorld(data.plane, line[i][0], line[i][1]), ...M.toWorld(data.plane, line[i + 1][0], line[i + 1][1]));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: CURVE_COLOR, depthTest: false, transparent: true, opacity: 0.85 }));
    lines.renderOrder = 4;
    lines.frustumCulled = false;
    return lines;
  }
}
