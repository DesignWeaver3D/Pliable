/** On-screen manipulators (gizmos): the handles a tool declares (docs/protocol.md, Handles), drawn over the model and
 *  dragged with the left button. One handle sets one parameter; the host receives the new value while dragging.
 *  The maths that does not need a camera is exported for tests (`node --test app/tests`). */
import * as THREE from "three";
import type { HandleInfo } from "./tools.ts";
import { TypedFields } from "./typedentry.ts";
import { projectOnSegment } from "./segmentmath.ts";
import { mirrorEnd, segmentPx } from "./pushpullhit.ts";
import { isPushPullArrow, pickScore, grabFraction, handleColors, handleValue, snappedIndex } from "./handlemath.ts";
import { SCALE_REF_PX, ARM_PX, GRAB_PX, PUSH_PULL_ARM_RATIO, COLOR_SNAPPED, HOVER_SCALE, ACTIVE_SCALE } from "./gizmostyle.ts";
import { piePoint } from "./piegizmo.ts";
import { ScaleSelection, fitScaleCube, gripInfo, isScaleCube, pickedAxisCubes } from "./gizmoscale.ts";
import { ARROW_LENGTHS, arrowLength, layOutArrow } from "./gizmoarrow.ts";
import { screenPoint } from "./gizmoscreen.ts";
import { placeAxisLine, refitRotationRing, writeLabel } from "./manipulatorframe.ts";
import { styleArc } from "./gizmoarc.ts";
import { arcDistance, buildHandle, drawPie, reaim, turnArc } from "./manipulatorbuild.ts";
import { cancelHandle, finishHandle, handleDown, handleKey, handleMove, handleUp } from "./manipulatordrag.ts";
export * from "./handlemath.ts"; // the maths moved to its own file; the tests and other modules still import it from here

export interface Item {
  info: HandleInfo;
  /** A rotation handle as the tool declared it, before its ring was fitted to the view. */
  declared?: HandleInfo;
  group: THREE.Group;
  tip: THREE.Mesh;
  arm: THREE.Line;
  /** An axis handle's line from its far end back to `info.axisFrom`, with a dot at that end (not grabbable). */
  axis?: THREE.Group;
  label: HTMLElement;
  /** An arrow another handle turns: the direction it was built with. */
  baseDirection?: THREE.Vector3;
  /** Travel from the declared anchor while this handle is being dragged. */
  travel: number;
  /** A grid grip: how far the drag moved it from its anchor, and the counts it now asks for. */
  shift: THREE.Vector3;
  grid?: { columns: number; rows: number };
}

export interface Active {
  item: Item;
  t0: number;
  /** Fallback when the pointer ray is parallel to the handle's line: screen-space dragging from the press. */
  x: number;
  y: number;
  axisPx: THREE.Vector2;
  travel0: number;
  moved: boolean;
  lastX?: number;
  lastY?: number;
  /** Typed entry: the text so far (null while the mouse sets the value) and its sign. */
  typed: string | null;
  /** The button was let go while a typed value held the handle. */
  released?: boolean;
  negative: boolean;
  /** A turn arc with a span: the pointer's direction from the ring center at the press (in the ring's plane) and the value then; the drag follows the true angle from there. */
  turn?: { start: THREE.Vector3; value0: number };
  /** A grid grip: where the pointer first met the plane of the steps. */
  p0?: THREE.Vector3;
  /** A grid grip's typed entry: columns, then rows (Tab switches); null while the mouse sets them. */
  fields?: TypedFields | null;
}

function dispose(o: THREE.Object3D) {
  const m = o as THREE.Mesh;
  m.geometry?.dispose();
  (m.material as THREE.Material | undefined)?.dispose();
}

export class Manipulator {
  /** Called with the new parameter value while a handle is dragged, then once more with phase "end". */
  onDrag: (param: string, value: number, phase: "move" | "end" | "cancel", x: number, y: number, linked: Record<string, number>) => void = () => {};

  /** Called with the band strip the handles carry (null: none) so the view can shade it. */
  onStrip: (strip: NonNullable<HandleInfo["strip"]> | null) => void = () => {};

  /** The color of the push/pull arrow at rest, when something else decides it (Flip turns it red, see pushpullarrows.ts); null: the handle's own color. */
  pushPullRest: number | null = null;
  /** The scale cubes picked with Shift or Ctrl: a drag of one of them scales them all (see gizmoscale.ts). */
  readonly scaleSelection = new ScaleSelection();
  /** Alt-drag copy (altcopy.ts): whether a press with Alt on this handle makes a copy, and what to do when it does. Set by the host for Move/Rotate/Scale. */
  altCopy: { applies: (info: HandleInfo) => boolean; start: () => void } | null = null;
  /** Whether the scale cubes are drawn (the parameters panel's button; kept in the settings). */
  private scaleShown = true;
  private lastHandles: HandleInfo[] = [];
  /** Set while a point is being picked: the handles and their labels are neither drawn nor grabbed (see Viewport.setGizmosHidden). */
  hidden = false;

  readonly root = new THREE.Group();
  items: Item[] = [];
  private hot: Item | null = null;
  active: Active | null = null;
  private readonly raycaster = new THREE.Raycaster();
  readonly layer: HTMLElement;
  private readonly ndc = new THREE.Vector2();

  private readonly camera: () => THREE.Camera;
  readonly dom: HTMLElement;
  readonly pixelSizeAt: (p: THREE.Vector3) => number;

  constructor(scene: THREE.Scene, camera: () => THREE.Camera, dom: HTMLElement, pixelSizeAt: (p: THREE.Vector3) => number) {
    this.camera = camera;
    this.dom = dom;
    this.pixelSizeAt = pixelSizeAt;
    this.root.renderOrder = 10;
    scene.add(this.root);
    this.layer = document.createElement("div");
    this.layer.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden";
    const parent = dom.parentElement!;
    if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
    parent.append(this.layer);
    if (typeof window !== "undefined") {
      // Escape lets go of the picked scale cubes first (before the tool form sees it and closes).
      window.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this.escape()) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      }, true);
    }
  }

  /** Let go of the picked scale cubes (and the grip that scales two); false when none were picked or a handle is being dragged. */
  escape(): boolean {
    if (this.active || !this.scaleSelection.size) return false;
    this.scaleSelection.clear();
    this.syncScaleGrip();
    return true;
  }

  /** Show the grip that scales two picked axis cubes together while exactly two are picked, and none otherwise. */
  syncScaleGrip() {
    const old = this.items.find((i) => i.info.together);
    const picked = pickedAxisCubes(this.items.map((i) => i.declared ?? i.info), this.scaleSelection);
    const pair = picked.length === 2 ? picked.map((c) => c.param) : null;
    if (old && pair && old.info.together!.join() === pair.join()) return; // the same two cubes: the grip stays
    if (old) {
      this.removeItem(old);
      if (this.hot === old) this.hot = null;
    }
    if (pair) this.items.push(buildHandle(this, gripInfo(picked[0], picked[1])));
  }

  private removeItem(item: Item) {
    this.root.remove(item.group);
    if (item.axis) this.root.remove(item.axis);
    item.axis?.traverse(dispose);
    item.group.traverse(dispose);
    item.label.remove?.();
    this.items = this.items.filter((i) => i !== item);
  }

  get dragging(): boolean {
    return this.active !== null;
  }

  /** The handle under the pointer, if any. */
  get hotInfo(): HandleInfo | null {
    return this.hot?.info ?? null;
  }

  /** The handle being dragged right now, if any. */
  get dragInfo(): HandleInfo | null {
    return this.active?.item.info ?? null;
  }

  /** Whether a handle for this parameter is shown. */
  has(param: string): boolean {
    return this.items.some((i) => i.info.param === param);
  }

  get count(): number {
    return this.items.length;
  }

  /** The push/pull arrow as it stands now (where it starts and which way it points), for the direction gizmo that sits past its head. */
  pushPullHandle(): { anchor: [number, number, number]; direction: [number, number, number]; frame: [[number, number, number], [number, number, number]] | null } | null {
    const item = this.items.find((i) => i.info.param === "distance" && i.info.label === "Push/pull");
    return item ? { anchor: item.info.anchor, direction: item.info.direction, frame: item.info.frame ?? null } : null;
  }

  /** The handles now shown; a handle being dragged keeps its own position until the drag ends. */
  setHandles(handles: HandleInfo[]) {
    this.onStrip(handles.find((h) => h.strip)?.strip ?? null); // the band shading follows even while a handle is dragged
    this.lastHandles = handles;
    if (this.active) return;
    this.clear(false);
    const shown = handles.filter((h) => this.scaleShown || !isScaleCube(h));
    this.scaleSelection.keepOnly(shown.filter(isScaleCube).map((h) => h.param));
    for (const info of shown) {
      this.items.push(buildHandle(this, info));
    }
    this.syncScaleGrip();
  }

  /** Show or hide the scale cubes (the other handles stay). */
  setScaleShown(shown: boolean) {
    if (shown === this.scaleShown) return;
    this.scaleShown = shown;
    this.setHandles(this.lastHandles);
  }

  clear(strip = true) {
    if (strip) this.onStrip(null);
    this.active = null;
    this.hot = null;
    for (const item of this.items) {
      this.root.remove(item.group);
      if (item.axis) this.root.remove(item.axis);
      item.axis?.traverse(dispose);
      item.group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
    }
    this.items = [];
    this.layer.replaceChildren();
    this.dom.style.cursor = "";
  }

  /** Per frame: keep handles a constant size on screen and put the value labels beside them. */
  update() {
    this.root.visible = !this.hidden;
    this.layer.style.display = this.hidden ? "none" : "";
    const rect = this.dom.getBoundingClientRect();
    for (const item of this.items) {
      if (item.declared?.ring && item.axis && item !== this.active?.item) refitRotationRing(this, item, rect);
      if (item.declared?.arc && item.axis) turnArc(this, item);
      if (item.declared?.radial && item !== this.active?.item) {
        const fit = fitScaleCube(item.declared as Required<Pick<HandleInfo, "anchor" | "direction" | "scale" | "radial">>, this.pixelSizeAt(new THREE.Vector3(...item.declared.radial!.slice(0, 3) as [number, number, number])));
        item.info.anchor = fit.anchor;
        item.info.scale = fit.scale;
        if (isScaleCube(item.info) && !item.info.together && item !== this.active?.item) {
          // The cubes of a pair move with its grip, so they stay in step with it.
          const grip = this.active?.item.info;
          const ratio = grip?.together?.includes(item.info.param) && grip.value ? handleValue(grip, this.active!.item.travel) / grip.value : 1;
          item.travel = (ratio - 1) * this.pixelSizeAt(new THREE.Vector3(...item.declared.radial!.slice(0, 3) as [number, number, number])) * SCALE_REF_PX;
        }
      }
      if (item.baseDirection && this.active?.item.info.arc && this.active.item.info.param === item.info.turnedBy) reaim(this, item, this.active.item);
      const { info, group } = item;
      const pos = this.tipPoint(item);
      group.position.copy(pos);
      if (info.pie && item.axis) drawPie(this, item);
      if (item.axis && info.axisFrom) placeAxisLine(this, item, pos);
      const size = this.pixelSizeAt(pos) * ARM_PX;
      group.scale.setScalar(size);
      const length = arrowLength(info);
      if (length !== ARROW_LENGTHS.plain) layOutArrow(item.tip, item.arm, new THREE.Vector3(...info.direction), length); // the long arrows: move and push/pull
      const hot = item === this.hot || item === this.active?.item || (isScaleCube(info) && !info.together && this.scaleSelection.has(info.param)); // the picked scale cubes stay lit
      const colors = handleColors(info);
      const color = hot ? colors.hot : isPushPullArrow(info) && this.pushPullRest !== null ? this.pushPullRest : colors.rest;
      (item.tip.material as THREE.MeshBasicMaterial).color.setHex(color);
      (item.arm.material as THREE.LineBasicMaterial).color.setHex(color);
      const snapped = info.arc ? snappedIndex(handleValue(info, item.travel), info.snaps) : -1;
      if (info.arc && item.axis) {
        styleArc(item.axis.children[0] as THREE.Line, snapped >= 0 ? COLOR_SNAPPED : color, hot);
      }
      group.scale.multiplyScalar(item === this.active?.item ? ACTIVE_SCALE : hot ? HOVER_SCALE : 1); // hovered and dragged handles grow
      writeLabel(this, item, pos, hot, snapped, this.camera(), rect);
    }
  }

  // ---- Pointer ------------------------------------------------------------------------------------------------

  screen(p: THREE.Vector3): THREE.Vector2 {
    return screenPoint(p, this.camera(), this.dom);
  }

  tipPoint(item: Item): THREE.Vector3 {
    if (item.info.pie && item.info.ring) return piePoint(item.info, handleValue(item.info, item.travel)); // the grip rides the arc
    if (item.info.badge) return new THREE.Vector3(...item.info.anchor); // a number stays where it is while the wheel or typing changes its value
    return new THREE.Vector3(...item.info.anchor).addScaledVector(new THREE.Vector3(...item.info.direction), item.travel).add(item.shift);
  }

  /** The handle under the pointer: the nearest one whose arm or tip is within the grab range. */
  hit(e: { clientX: number; clientY: number }): Item | null {
    const pointer = new THREE.Vector2(e.clientX, e.clientY);
    let best: Item | null = null;
    let bestD = GRAB_PX;
    for (const item of this.items) {
      if (item.info.badge) continue; // a count shown over its point is not grabbed
      if (item.info.arc && item.axis) {
        const d = arcDistance(this, item, pointer);
        if (d < bestD) {
          bestD = d;
          best = item;
        }
        continue;
      }
      const tip = this.tipPoint(item);
      const dir = new THREE.Vector3(...item.info.direction);
      const ratio = arrowLength(item.info);
      const reach = this.pixelSizeAt(tip) * ARM_PX * ratio;
      const end = item.info.toggle ? this.screen(tip) : this.screen(tip.clone().addScaledVector(dir, reach));
      // a is the tail (a move arrow's start, a pull handle's grab point) and b the head (a move arrow's tip, a pull handle's arm end).
      const a = this.screen(tip);
      const b = end;
      const ab = b.clone().sub(a);
      const only = grabFraction(item.info.kind, item.info.toggle);
      const t = only !== null ? only : projectOnSegment(pointer.x, pointer.y, a.x, a.y, b.x, b.y, 1e-6).t;
      const d = pickScore(pointer.distanceTo(a.clone().addScaledVector(ab, t)), item.info.kind, t);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
      if (isPushPullArrow(item.info)) {
        // The red mirrored arrow (pushpullarrows.ts) is the same handle seen from its other side: grabbing it grabs this one.
        const anchor = new THREE.Vector3(...item.info.anchor);
        const far = mirrorEnd(item.info.anchor, item.info.direction, this.pixelSizeAt(anchor) * ARM_PX * PUSH_PULL_ARM_RATIO);
        const m = segmentPx({ x: pointer.x, y: pointer.y }, this.screen(anchor), this.screen(new THREE.Vector3(...far)));
        if (m < bestD) {
          bestD = m;
          best = item;
        }
      }
    }
    return best;
  }

  /** Hover feedback; call on pointer movement while no button is down. */
  hover(e: { clientX: number; clientY: number }) {
    const hot = this.items.length ? this.hit(e) : null;
    if (hot !== this.hot) {
      this.hot = hot;
      this.dom.style.cursor = hot ? "grab" : "";
    }
  }

  ray(e: { clientX: number; clientY: number }): THREE.Ray {
    const rect = this.dom.getBoundingClientRect();
    this.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera());
    return this.raycaster.ray;
  }

  down(e: PointerEvent): boolean {
    return handleDown(this, e);
  }

  move(e: PointerEvent) {
    return handleMove(this, e);
  }

  /** Whether a number is being typed for the handle being dragged. */
  get typing(): boolean {
    return this.active?.typed != null;
  }

  key(e: { key: string }): boolean {
    return handleKey(this, e);
  }

  finish() {
    return finishHandle(this);
  }

  cancel() {
    return cancelHandle(this);
  }

  up(e: PointerEvent) {
    return handleUp(this, e);
  }

}

