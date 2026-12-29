/** The Image card in the parameters panel: what to do with the picture picked in the Images list (or just imported) - the plane it sits on,
 *  flips, the two-point Scale image, opacity, lock and tracing it in a sketch. Moving and turning is the Move/Rotate tool. The card
 *  also holds the box the Scale image mode puts its distance field in (imagescale.ts), so scaling happens here and not in a popup. */
import type { ImagePlanes } from "./imageplanes.ts";
import { ORIGIN_PLANES } from "./planepicks.ts";
import { parseNumber, allowedChars } from "./numberformat.ts";
import { imageOpacity } from "./imagemath.ts";

export interface ImageCardHost {
  planes: ImagePlanes;
  /** Send an edit of one image (see the core's image_* requests) and show its reply. */
  edit(kind: string, args: Record<string, unknown>): void;
  /** Click a flat face of the model and use its plane (null when cancelled). */
  pickPlane?(): Promise<{ origin: number[]; normal: number[] } | null>;
  /** The face selected now, when exactly one is. */
  selectedFace(): number | null;
  /** Draw the picture at this opacity while the slider is dragged (nothing is sent). */
  previewOpacity(id: number, value: number): void;
  scale(id: number): void;
  sketchOn(id: number): void;
}

export class ImageCard {
  /** The Scale image mode fills this (the instruction, the measured length and the real distance field). */
  readonly scaleBox = document.createElement("div");
  private readonly controls = document.createElement("div");
  private readonly title = document.createElement("div");
  private id: number | null = null;
  /** The offset each picture was last given from its plane in this session (a new import is 0); the offset box edits it. */
  private readonly offsets = new Map<number, number>();

  constructor(
    private readonly card: HTMLElement,
    private readonly host: ImageCardHost,
  ) {
    card.hidden = true;
    this.title.className = "title";
    this.scaleBox.hidden = true;
    card.append(this.title, this.controls, this.scaleBox);
  }

  get shownId(): number | null {
    return this.id;
  }

  /** Show the card for a picture (null hides it). */
  show(id: number | null) {
    this.id = id;
    this.refresh();
  }

  /** Build the card again from the picture's current state (the list changed); it hides when the picture is gone. */
  refresh() {
    const entry = this.id === null ? undefined : this.host.planes.entry(this.id);
    this.card.hidden = !entry;
    if (!entry) {
      this.id = null;
      this.scaleBox.hidden = true;
      this.scaleBox.replaceChildren();
      return;
    }
    this.title.textContent = `Image: ${entry.name}`;
    const id = entry.id;
    const locked = entry.locked;
    /** A button; an edit of the picture (`edits`) is off while it is locked. */
    const make = (text: string, title: string, run: () => void, enabled = true, edits = true) => {
      const button = document.createElement("button");
      button.textContent = text;
      button.title = locked && edits && enabled ? "The image is locked: unlock it first" : title;
      button.disabled = (locked && edits) || !enabled;
      button.addEventListener("click", run);
      return button;
    };
    const heading = (text: string) => {
      const h = document.createElement("div");
      h.className = "imghead";
      h.textContent = text;
      return h;
    };
    const offset = document.createElement("input");
    offset.type = "text";
    offset.size = 5;
    offset.value = String(this.offsets.get(id) ?? 0);
    offset.title = "How far the picture sits from its plane, along its normal: it applies to the next plane you choose, and Enter moves the picture now";
    offset.setAttribute("aria-label", "Image offset from the plane");
    const wanted = () => parseNumber(offset.value) ?? 0;
    const place = (extra: Record<string, unknown>) => {
      this.offsets.set(id, wanted());
      this.host.edit("image_place", { image_id: id, offset: wanted(), ...extra });
    };
    offset.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        const value = parseNumber(offset.value);
        if (value === null) return;
        const delta = value - (this.offsets.get(id) ?? 0);
        this.offsets.set(id, value);
        if (delta !== 0) this.host.edit("image_shift", { image_id: id, distance: delta });
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !allowedChars(e.key)) e.preventDefault();
    });
    const offsetRow = document.createElement("div");
    offsetRow.className = "row";
    const offsetLabel = document.createElement("span");
    offsetLabel.textContent = "Offset";
    offsetRow.append(offsetLabel, offset);
    offset.disabled = locked;
    const origins = document.createElement("div");
    origins.style.cssText = "display:flex;gap:4px";
    for (const o of ORIGIN_PLANES) {
      const b = make(o.name, `Put the picture on the ${o.name} origin plane (it starts centered there; an earlier move is dropped)`, () => place({ plane: o.name }));
      b.style.textAlign = "center";
      origins.append(b);
    }
    const face = this.host.selectedFace();
    const onFace = make("Selected face", "Put the picture on the face selected in the view", () => face !== null && place({ face }), face !== null);
    const pick = make("Pick plane", "Click a flat face anywhere on the model and put the picture on its plane", async () => {
      const plane = await this.host.pickPlane?.();
      if (plane) place({ origin: plane.origin, normal: plane.normal });
    }, this.host.pickPlane !== undefined);
    const flips = document.createElement("div");
    flips.style.cssText = "display:flex;gap:4px";
    flips.append(
      make("Flip horizontally", "Mirror the picture left to right", () => this.host.edit("image_flip", { image_id: id, axis: "u" })),
      make("Flip vertically", "Mirror the picture top to bottom", () => this.host.edit("image_flip", { image_id: id, axis: "v" })),
    );
    const opacity = document.createElement("input");
    opacity.type = "range";
    opacity.min = "5";
    opacity.max = "100";
    opacity.value = String(Math.round(imageOpacity(entry) * 100));
    opacity.title = "How solid the picture is drawn: lower shows more of what is behind it";
    opacity.setAttribute("aria-label", "Image opacity");
    const readout = document.createElement("span");
    readout.textContent = `${opacity.value} %`;
    opacity.addEventListener("input", () => {
      readout.textContent = `${opacity.value} %`;
      this.host.previewOpacity(id, (parseNumber(opacity.value) ?? 100) / 100);
    });
    opacity.addEventListener("change", () => this.host.edit("image_opacity", { image_id: id, opacity: (parseNumber(opacity.value) ?? 100) / 100 }));
    const opacityRow = document.createElement("div");
    opacityRow.className = "row";
    const opacityLabel = document.createElement("span");
    opacityLabel.textContent = "Opacity";
    opacityRow.append(opacityLabel, opacity, readout);
    const lock = make(locked ? "Unlock image" : "Lock image", locked ? "Let the picture be moved, scaled, flipped and deleted again" : "Keep the picture from being moved, scaled, flipped or deleted", () => this.host.edit("image_lock", { image_id: id, locked: !locked }), true, false);
    const hint = document.createElement("div");
    hint.className = "hint";
    hint.textContent = "To move or turn the picture, select it and use Move/Rotate.";
    this.controls.replaceChildren(
      heading("Place on"), origins, offsetRow, onFace, pick,
      heading("Flip"), flips,
      heading("Size"),
      make("Scale image", "Click two points on the picture, then type the real distance between them", () => this.host.scale(id)),
      heading("Trace"),
      make("Sketch on image", "Open a sketch on the picture's plane so you can trace it", () => this.host.sketchOn(id), true, false),
      heading("Display"), opacityRow, lock, hint,
    );
  }

  /** While the Scale image mode runs the card shows its box and hides the rest. */
  setScaling(on: boolean) {
    this.controls.hidden = on;
    this.scaleBox.hidden = !on;
    if (!on) this.scaleBox.replaceChildren();
  }
}
