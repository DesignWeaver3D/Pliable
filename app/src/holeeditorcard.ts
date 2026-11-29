/** Opens the Hole Editor when a hole is selected and connects it to the tool form that carries its fields.
 *
 *  The host is chosen here: the editor is drawn as the header of the floating tool form (`ToolPanel.openForm` with `card`), which sits in
 *  the push/pull card's slot. The content (holeeditor.ts, holediagram.ts, holepresets.ts) knows nothing of that, so a docked side panel
 *  can later show the same header and the same tool forms; only this file and the `card` flag of the form would change. */
import type { Sel } from "./viewport.ts";
import type { ToolInfo } from "./tools.ts";
import type { ToolPanel } from "./toolpanel.ts";
import { threadSizeNames } from "./holethreadsizes.ts";
import { buildHoleEditor, sectionsFor, type HoleEditorView, type HoleKind, type HolePick, type HoleSection } from "./holeeditor.ts";
import { featuresOf, FEATURES_TOOL, hiddenFields, resolveEnds } from "./holefeatures.ts";

/** A new hole starts at this diameter (the form's own 0 means "leave the size" for an existing hole). */
const NEW_HOLE_DIAMETER = 6;

export interface HoleReply {
  kind: string;
  count?: number;
  pick?: HolePick;
  /** What the core found, in words. */
  detected?: string;
}

export interface HoleEditorDeps {
  toolPanel(): ToolPanel;
  tools(): ToolInfo[];
  /** The core's answer for the selection: what the Hole Editor makes of it. */
  classify(sels: Sel[]): Promise<HoleReply>;
  selection(): Sel[];
  /** A tool the user armed, or a sketch open: no card then. */
  busy(): boolean;
}

export function createHoleEditor(d: HoleEditorDeps) {
  let sections: HoleSection[] = [];
  let kind: HoleKind | null = null;
  let view: HoleEditorView | null = null; // the header now shown (its picture is redrawn as features are switched)
  let detected = ""; // what the core found in the selection, shown on the Remove and Boss sections

  function openSection(section: HoleSection) {
    const tool = d.tools().find((t) => t.id === section.tool);
    if (tool) d.toolPanel().openForm(tool, section.tool === FEATURES_TOOL && kind === "new" ? { diameter: NEW_HOLE_DIAMETER } : {}, "other", undefined, true);
  }

  /** Open the sections the core's answer calls for; false when the answer is not a hole or a flat face for one. Only `explicit` (the user chose Hole Editor) opens a new hole. */
  function show(reply: HoleReply, sels: Sel[], explicit: boolean, want: "hole" | "boss" | "any" = "any"): boolean {
    if (reply.kind === "hole" && sels.length !== 1) return false; // one hole picked by several faces: the tools take one pick
    if (reply.kind !== "hole" && reply.kind !== "holes" && reply.kind !== "boss" && !(explicit && reply.kind === "new")) return false;
    if (want === "boss" ? reply.kind !== "boss" : want === "hole" && reply.kind === "boss") return false; // the Hole Editor entry takes holes, the Boss Editor entry bosses
    detected = reply.detected ?? "";
    sections = sectionsFor(reply.kind as HoleKind, reply.count ?? 1, reply.pick);
    kind = reply.kind as HoleKind;
    if (!sections.length) return false;
    openSection(sections[0]);
    if (reply.kind === "new") d.toolPanel().setValues({}); // a new hole is previewed at once
    return true;
  }

  return {
    /** Open the editor for the selection when it is one hole (picked by one face or its center dot) or several holes (picked by their walls).
     *  An edge never opens it, a hole's rim included: the edge stays selected for the tools that take an edge. The Hole Editor button still
     *  edits the hole of a selected rim (`start`). */
    async maybeOpen(sels: Sel[]) {
      if (!sels.length || d.busy() || d.toolPanel().isOpen) return;
      if (sels.some((s) => s.kind === "edge")) return;
      let reply: HoleReply;
      try {
        reply = await d.classify(sels);
      } catch {
        return; // the card is a convenience; the tools still work
      }
      if (d.selection() !== sels || d.busy() || d.toolPanel().isOpen) return; // the selection moved on or a tool started while the core answered
      show(reply, sels, false);
    },
    /** The user chose Hole Editor: edit the selected hole(s) or start a new hole on the selected flat face. Returns why not, or null. */
    async start(sels: Sel[], want: "hole" | "boss" = "hole"): Promise<string | null> {
      let reply: HoleReply;
      try {
        reply = await d.classify(sels);
      } catch (e) {
        return (e as Error).message;
      }
      if (d.selection() !== sels) return null; // the selection moved on while the core answered
      if (show(reply, sels, true, want)) return null;
      return want === "boss" ? "Boss Editor: select the round wall of a boss to edit it" : "Hole Editor: select a flat face for a new hole, or a hole to edit it";
    },
    /** The editor button the open form belongs to ("hole_editor" or "boss_editor"), or null when the form is not one of the editor's sections. */
    shownEditor(openToolId: string): string | null {
      if (!d.toolPanel().isCard || !sections.some((s) => s.tool === openToolId)) return null;
      return kind === "boss" ? "boss_editor" : "hole_editor";
    },
    /** The header drawn above the fields of a tool opened as a card (null for a tool that has no section). */
    header(tool: ToolInfo): HTMLElement | null {
      if (!sections.some((s) => s.tool === tool.id)) return null;
      view = buildHoleEditor({
        sections,
        active: tool.id,
        choose: (section) => {
          openSection(section);
          d.toolPanel().setValues({}); // a chosen section shows its preview at once (the card opened on a selection shows none)
        },
        fill: (values) => d.toolPanel().setValues(values),
        focus: (param) => d.toolPanel().focusField(param),
        threadNames: threadSizeNames(d.tools()),
        title: kind === "boss" ? "Boss Editor" : "Hole Editor",
        detected,
      });
      return view.element;
    },
    /** The one form's fields after the field `changed` was changed (undefined: the form just opened or a preset filled it): the values the switches force, the fields to hide, and the picture redrawn. Null for the other forms. */
    form(tool: ToolInfo, values: Record<string, unknown>, changed?: string): { set: Record<string, number>; hidden: string[] } | null {
      if (tool.id !== FEATURES_TOOL || (kind !== "new" && kind !== "hole")) return null;
      const set = changed ? resolveEnds(changed, values, kind) : {};
      const now = { ...values, ...set };
      view?.draw(featuresOf(now));
      return { set, hidden: hiddenFields(kind, now) };
    },
  };
}
