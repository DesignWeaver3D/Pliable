/** The constraint row's drop lists: the strict variants sit under the smart button they refine (Horizontal distance and Vertical
 *  distance under Dimension; Horizontal and Vertical under Horizontal / vertical). A plain click on the button keeps the smart behavior.
 *  Every grouped option stays a constraint option, so its hotkey and `chooseConstraint(label)` still reach it. The Radius slot is the one
 *  stateful group: its button shows the last used of Radius and Diameter (the shared currentOfGroup of the tool slots). No DOM. */
import { currentOfGroup, type StripLast } from "./sketchstripgroups.ts";

export const CONSTRAINT_GROUPS: Record<string, string[]> = {
  Dimension: ["Horizontal distance", "Vertical distance"],
  "Horizontal / vertical": ["Horizontal", "Vertical"],
};

/** Stateful constraint slots: the button is the last used member (saved in the strip's last-used record under the id), the caret lists all. */
export const STATEFUL_CONSTRAINT_GROUPS: { id: string; tools: string[] }[] = [{ id: "radius", tools: ["Radius", "Diameter"] }];

export const statefulGroupOf = (label: string) => STATEFUL_CONSTRAINT_GROUPS.find((g) => g.tools.includes(label));

/** The order of the constraint row, the one place it is defined (a slot stands where its first member is listed; anything not listed follows). */
export const CONSTRAINT_ROW_ORDER = ["Dimension", "Radius", "Angle", "Equal", "Coincident", "Tangent / collinear", "Symmetric", "Parallel", "Perpendicular", "Horizontal / vertical", "Midpoint", "Fixed", "Lock"];

/** Options that are no row button: Coincident is the smart button for them (two points are joined, a point and a curve become a Point on). */
export const OUT_OF_ROW = ["Point on"];

export interface StripChoice {
  label: string;
  enabled: boolean;
  /** The drop list under this button, when it has one. */
  menu?: { label: string; enabled: boolean }[];
}

/** The buttons of the constraint row, in CONSTRAINT_ROW_ORDER: the grouped options leave the row and become the drop list of their group's button;
 *  a stateful slot shows the last used member. */
export function stripChoices(all: { label: string; enabled: boolean }[], last: StripLast = {}): StripChoice[] {
  const grouped = new Set(Object.values(CONSTRAINT_GROUPS).flat());
  const find = (l: string) => all.find((x) => x.label === l);
  const row = all
    .filter((c) => !grouped.has(c.label) && !OUT_OF_ROW.includes(c.label))
    .flatMap((c): StripChoice[] => {
      const slot = statefulGroupOf(c.label);
      if (slot) {
        if (slot.tools[0] !== c.label) return [];
        const current = find(currentOfGroup(slot, last)) ?? c;
        return [{ ...current, menu: slot.tools.map(find).filter((x): x is { label: string; enabled: boolean } => !!x) }];
      }
      const members = CONSTRAINT_GROUPS[c.label];
      return [members ? { ...c, menu: members.map(find).filter((x): x is { label: string; enabled: boolean } => !!x) } : c];
    });
  const rank = (c: StripChoice) => {
    const i = CONSTRAINT_ROW_ORDER.indexOf(statefulGroupOf(c.label)?.tools[0] ?? c.label);
    return i < 0 ? CONSTRAINT_ROW_ORDER.length : i;
  };
  return row.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c);
}
