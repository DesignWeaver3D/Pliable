/** The strip at the top center of the view: the tools that work with the selection (or, in a sketch, the drawing tools
 *  and a row of constraints), fitted to the room between the bodies list and the nav cube. Moved out of main.ts. */
import { constraintTip } from "./sketchconstrainthelp.ts";
import { stripChoices } from "./sketchconstraintgroups.ts";
import { chooseAtCursor } from "./sketchmenu.ts";
import { rowWidth, stripRoom } from "./stripfit.ts";
import { constraintIcon, sketchIcon, toolIcon, uiIcon } from "./icons.ts";
import { groupingFor, pickTools, SECOND_ROW, STRIP_LABELS, TOP_ROW } from "./stripgroups.ts";
import { toolTooltip, type ToolInfo } from "./tools.ts";
import type { Sel } from "./viewport.ts";
import { onSettingsChange, settings } from "./settings.ts";
import { currentOfGroup, groupOfTool, type StripGroup, type StripLast } from "./sketchstripgroups.ts";
import { SKETCH_SHORT_LABELS, SKETCH_TOOLS, type Tool as SketchTool } from "./sketchtypes.ts";

export interface StripDeps {
  toolbar: HTMLElement;
  /** A sketch is open (the strip then holds the sketch tools). */
  sketchOpen(): boolean;
  sketchTool(): SketchTool;
  chooseSketchTool(tool: SketchTool): void;
  sketchConstraints(): { label: string; enabled: boolean }[];
  /** The sketch settings that choose whether the drawing and constraint buttons show their names. */
  sketchNames(): { drawing: boolean; constraints: boolean };
  chooseConstraint(label: string): void;
  /** The last used tool of each stacked strip slot (arc, rectangle, circle). */
  stripLast(): StripLast;
  drawerHidden(): boolean;
  toggleDrawer(open?: boolean, usableOnly?: boolean): void;
  selection(): Sel[];
  /** Every tool that has a button. */
  allTools(): ToolInfo[];
  /** The tools that fit the selection (the others are dimmed). */
  usableTools(): ToolInfo[];
  /** A strip button was pressed: the tool starts, or waits for the selection it needs (the drawer's rule). */
  startTool(tool: ToolInfo): void;
  /** The id of the button whose tool's parameters are shown in the panel (or that is armed), if any. */
  activeToolId(): string | undefined;
  helperSignature(): string;
  selectionHelpers(): HTMLButtonElement[];
  renderChips(): void;
}

/** A tool button and its drop-list caret as one strip item: a single flex item (the pair never wraps apart) that the stylesheet draws as one split button. */
function splitButton(button: HTMLButtonElement, caret: HTMLButtonElement): HTMLElement {
  const pair = document.createElement("span");
  pair.className = "split";
  pair.append(button, caret);
  return pair;
}

/** Room for the context strip: from the edge of the bodies list to the nav cube group. */
function stripWidthAvailable(d: StripDeps): { width: number; centre: number } {
  const vw = document.documentElement.clientWidth;
  const list = document.getElementById("bodypanel")!.getBoundingClientRect();
  const left = list.width > 0 ? list.right + STRIP_MARGIN_PX : d.drawerHidden() ? LEFT_RESERVE_PX : DRAWER_RESERVE_PX;
  const cube = document.getElementById("navcube")!.getBoundingClientRect();
  const right = cube.width > 0 ? vw - cube.left + STRIP_MARGIN_PX : 160;
  return stripRoom(vw, left, right);
}
const STRIP_MARGIN_PX = 8;
const DRAWER_RESERVE_PX = 532; // list, drawer and its handle
const LEFT_RESERVE_PX = 240;

export function createToolStrip(d: StripDeps) {
  let toolbarKey = "";

  /** One drawing tool button. */
  function drawButton(id: SketchTool, active: boolean, drawingNames: boolean): HTMLButtonElement {
    const t = SKETCH_TOOLS.find((x) => x.id === id)!;
    const button = document.createElement("button");
    const label = document.createElement("span");
    label.className = "label";
    label.textContent = drawingNames ? SKETCH_SHORT_LABELS[t.id] : t.label;
    button.append(sketchIcon(t.id), label);
    button.title = `${t.label}: ${t.hint}`;
    button.className = active ? "draw active" : "draw";
    button.addEventListener("click", () => d.chooseSketchTool(t.id));
    return button;
  }

  /** The group's tool that comes first in the strip's own order: the slot takes its place. */
  function firstOfGroup(group: StripGroup): SketchTool {
    return SKETCH_TOOLS.find((t) => group.tools.includes(t.id))!.id;
  }

  /** A stacked slot: the button of the group's last used tool and a caret that opens the list of the group's tools (the pattern of the constraint drop lists). */
  function groupSlot(group: StripGroup, tool: SketchTool, drawingNames: boolean): HTMLElement[] {
    const current = group.tools.includes(tool) ? tool : currentOfGroup(group, d.stripLast());
    const button = drawButton(current, group.tools.includes(tool), drawingNames);
    const caret = document.createElement("button");
    caret.className = "caret";
    caret.append(uiIcon("caret", 10));
    caret.title = `${group.tools.map((id) => SKETCH_SHORT_LABELS[id]).join(", ")}`;
    caret.setAttribute("aria-haspopup", "menu");
    caret.addEventListener("click", async () => {
      const [r, from] = [caret.getBoundingClientRect(), button.getBoundingClientRect()];
      const picked = await chooseAtCursor({ x: from.left - 8, y: r.bottom - 8 }, group.tools.map((id) => ({ id, label: SKETCH_SHORT_LABELS[id] })), 11);
      if (picked) d.chooseSketchTool(picked.id);
    });
    return [splitButton(button, caret)];
  }

  function renderSketchStrip() {
    const room = stripWidthAvailable(d);
    const available = Math.round(room.width);
    const centre = Math.round(room.centre);
    const tool = d.sketchTool();
    const choices = stripChoices(d.sketchConstraints(), d.stripLast());
    const names = d.sketchNames();
    const key = `sketch|${settings.buttonStyle}|${names.drawing}${names.constraints}|${tool}|${JSON.stringify(d.stripLast())}|${available}|${centre}|${choices.map((c) => `${c.label}${c.enabled ? 1 : 0}${(c.menu ?? []).map((m) => m.enabled ? 1 : 0).join("")}`).join()}`;
    if (key === toolbarKey) return;
    toolbarKey = key;
    d.toolbar.classList.add("sketching");
    d.toolbar.classList.toggle("drawnames", names.drawing); // names under the drawing icons: taller buttons, so the list wraps and the constraint row moves down
    d.toolbar.classList.toggle("nocnames", !names.constraints);
    d.toolbar.style.maxWidth = `${available}px`;
    d.toolbar.style.width = `${available}px`; // the whole room, so a row fills before the next one starts
    d.toolbar.style.left = `${centre - Math.round(available / 2)}px`;
    d.toolbar.replaceChildren(
      ...SKETCH_TOOLS.flatMap((t) => {
        const group = groupOfTool(t.id);
        if (group) return firstOfGroup(group) === t.id ? groupSlot(group, tool, names.drawing) : [];
        return [drawButton(t.id, t.id === tool, names.drawing)];
      }),
      // The second row: every constraint and dimension, always available; the title says whether the selection fits (`enabled` is kept for that).
      Object.assign(document.createElement("div"), { className: "rowbreak" }),
      ...choices.flatMap((c) => {
        const button = document.createElement("button");
        const name = document.createElement("span");
        name.className = "clabel";
        name.textContent = c.label;
        button.append(constraintIcon(c.label), name);
        button.title = constraintTip(c.label); // what it does and what it needs; whether the selection fits is a warning when it is clicked
        button.addEventListener("click", () => d.chooseConstraint(c.label));
        if (!c.menu) return button;
        // A drop list of the strict variants beside the smart button; the button itself keeps the smart behavior.
        const caret = document.createElement("button");
        caret.className = "caret";
        caret.append(uiIcon("caret", 10));
        caret.title = `${c.label} variants: ${c.menu.map((m) => m.label).join(", ")}`;
        caret.setAttribute("aria-haspopup", "menu");
        caret.addEventListener("click", async () => {
          // Opens under the whole button group (its tool first), with the text the size of the buttons' own.
          const [r, from] = [caret.getBoundingClientRect(), button.getBoundingClientRect()];
          const picked = await chooseAtCursor({ x: from.left - 8, y: r.bottom - 8 }, c.menu!, 11);
          if (picked) d.chooseConstraint(picked.label);
        });
        return [splitButton(button, caret)];
      }),
    );
  }

  /** One tool button; a tool the selection does not fit is dimmed but can still be chosen (it waits for its selection). */
  function toolButton(tool: ToolInfo, usable: ReadonlySet<string>, active: string | undefined): HTMLButtonElement {
    const button = document.createElement("button");
    const name = document.createElement("span");
    name.className = "tlabel";
    name.textContent = STRIP_LABELS[tool.id] ?? tool.label;
    button.append(toolIcon(tool.id, tool.label), name);
    button.title = toolTooltip(tool);
    button.className = tool.id === active ? "active" : "";
    button.classList.toggle("nofit", !usable.has(tool.id));
    button.addEventListener("click", () => d.startTool(tool));
    return button;
  }

  function renderToolbar() {
    if (d.sketchOpen()) {
      renderSketchStrip(); // a sketch is open
      return;
    }
    d.toolbar.classList.remove("sketching");
    d.renderChips();
    const usable = new Set(d.usableTools().map((t) => t.id));
    const active = d.activeToolId();
    const grouping = groupingFor(d.selection());
    const helperKey = d.helperSignature();
    const room = stripWidthAvailable(d);
    const available = Math.round(room.width);
    const centre = Math.round(room.centre);
    const key = `${settings.buttonStyle}|${[...usable].join(",")}|${active}|${grouping}|${d.selection().length}|${helperKey}|${available}|${centre}`;
    if (key === toolbarKey) return; // unchanged: keep the buttons (avoids flicker as the core's replies arrive)
    toolbarKey = key;
    d.toolbar.style.maxWidth = `${available}px`;
    d.toolbar.style.width = `${available}px`; // the whole room, so a row fills before the next one starts
    d.toolbar.style.left = `${centre - Math.round(available / 2)}px`;
    const all = d.allTools();
    const top = pickTools(TOP_ROW, all).map((t) => toolButton(t, usable, active));
    const second = pickTools(SECOND_ROW[grouping], all).map((t) => toolButton(t, usable, active));
    const more = document.createElement("button");
    more.className = "more";
    more.title = "Open the tool drawer, showing the tools that work now (T)";
    more.addEventListener("click", () => d.toggleDrawer(true, true));
    more.append(uiIcon("more"), "... More");
    // The first row is the same for every selection; the second row is the grouping for the kind of selection, then its helper buttons.
    d.toolbar.replaceChildren(...top, Object.assign(document.createElement("div"), { className: "rowbreak" }), ...second, ...d.selectionHelpers(), more);
    // When the first row is wider than the room (drawer open, narrow window) its buttons show icons only, so it stays one row and nothing moves.
    const rects = top.map((b) => b.getBoundingClientRect());
    const room1 = d.toolbar.clientWidth; // the strip's inner width; the row is centered, so where the first button sits says nothing about it
    const gap = rects.length > 1 ? Math.max(0, rects[1].left - rects[0].right) : 0; // the gap between the first two buttons
    const used = rowWidth(rects.map((r) => r.width), gap); // the buttons and gaps added up; only meaningful while the row has not wrapped: a wrapped row reads wider than the room
    const wrapped = rects.some((r) => r.top > rects[0].top + 1);
    if (wrapped || used > room1) for (const b of top) b.classList.add("compact");
  }


  window.addEventListener("resize", () => renderToolbar());
  onSettingsChange(() => renderToolbar()); // the button style changes the widths the first row is fitted to
  return { renderToolbar };
}
