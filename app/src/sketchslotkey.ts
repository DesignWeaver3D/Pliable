/** The key of a stateful constraint slot (Shift+R for Radius / Diameter): the first press applies the slot's last used constraint to the selection;
 *  pressed again with the same selection and nothing else done in between, it replaces the dimension it just made with the slot's other member,
 *  as one undo step per press, and the slot's remembered choice follows. */
import { currentOfGroup } from "./sketchstripgroups.ts";
import { statefulGroupOf } from "./sketchconstraintgroups.ts";
import { allConstraintOptions } from "./sketchsmartdim.ts";
import { applyConstraint, chooseConstraint, rememberSlotChoice } from "./sketchconstrain.ts";
import type { SketchMode } from "./sketch.ts";

interface Made {
  constraint: number;
  entity: number;
  /** The whole sketch right after it was made: any other edit makes this differ, which ends the repeat. */
  snapshot: string;
}
const lastMade = new WeakMap<object, Made>();

export async function pressSlotKey(mode: SketchMode, member: string) {
  const slot = statefulGroupOf(member)!;
  const made = lastMade.get(mode);
  const entity = made && mode.s.constraints.some((c) => c.id === made.constraint) && JSON.stringify(mode.s) === made.snapshot ? made.entity : undefined;
  const same = entity !== undefined && (mode.selection.length === 0 || (mode.selection.length === 1 && mode.selection[0].kind === "entity" && mode.selection[0].id === entity));
  lastMade.delete(mode);
  const label = same ? slot.tools[(slot.tools.indexOf(currentOfGroup(slot, mode.options.stripLast)) + 1) % slot.tools.length] : currentOfGroup(slot, mode.options.stripLast);
  const ids = new Set(mode.s.constraints.map((c) => c.id));
  if (same) {
    rememberSlotChoice(mode, label);
    mode.selection = [{ kind: "entity", id: entity! }];
    await applyConstraint(mode, allConstraintOptions(mode.s, mode.selection).find((c) => c.option.label === label)!.option, made!.constraint);
  } else {
    const chosen = allConstraintOptions(mode.s, mode.selection).find((c) => c.option.label === label);
    if (!chosen?.enabled) return chooseConstraint(mode, label); // says what to select
    const target = mode.selection.find((s) => s.kind === "entity");
    await applyConstraint(mode, chosen.option);
    const created = mode.s.constraints.find((c) => !ids.has(c.id) && c.entity !== undefined && c.entity === (target as { id: number } | undefined)?.id);
    if (created) lastMade.set(mode, { constraint: created.id, entity: created.entity!, snapshot: JSON.stringify(mode.s) });
    return;
  }
  const created = mode.s.constraints.find((c) => c.entity === entity && (c.type === "radius" || c.type === "diameter")); // the old one is gone (its id may be reused)
  if (created) lastMade.set(mode, { constraint: created.id, entity: entity!, snapshot: JSON.stringify(mode.s) });
}
