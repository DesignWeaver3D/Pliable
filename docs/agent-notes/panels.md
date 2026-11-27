# Panels agent notes

## Overlapping bodies choice: proposed docs/behavior.md wording (docs/behavior.md is not edited)

Names: label "Overlapping bodies"; buttons "Leave alone" (internal value this) and "Merge or cut" (internal value others). Tooltip: "Merge into or cut the visible, unlocked bodies this result overlaps; hidden and locked bodies are never touched."
Shows on: Push/Pull, holes, Add boss, Add slot, Revolve, Sweep, Loft, Emboss/Cut along surface, Mirror and the four arrays. Hidden on everything else (primitives, Offset body, Move/Rotate/Scale, ...). Mirror and the arrays default to Merge or cut (their behavior before the setting existed); the other tools default to Leave alone.

Every line of docs/behavior.md that names the old labels:

- Line 77, replace with: The "Overlapping bodies" setting ("Leave alone" / "Merge or cut") shows on the card or form of Push/Pull, holes, boss, slot, Revolve, Sweep, Loft, Emboss/Cut along surface, Mirror and the arrays, and on no other tool (not primitives, Offset body or Move/Rotate/Scale); it shows the value the core reports, is hidden when the core offers no choice (a loose sketch region), is greyed out in Push/Pull New body mode, resets to the tool default every time the tool opens, is applied, cancelled or closed, and changing it re-previews. (owner request 2026-11-10; provisional until hand-checked)
- Line 92, replace with: The "Overlapping bodies" choice does not show on Move/Rotate/Scale (a move never merges or cuts), nor on any other tool without the setting; it shows on the tools listed in the line about the setting. (owner, 2026-11-27)
- Line 118: no old names; no change.
- Line 123 (names the setting in lower case), replace the last sentence with: With "Leave alone", Mirror and the arrays fuse only into the body the copies come from; the default for them is "Merge or cut". (owner, 2026-11-10)
- Line 126, replace with: Tools that touch other bodies (push/pull and its Up to face, Up to last and Through all, new hole, counterbore, countersink, boss, slot, Revolve, Sweep, Loft, Emboss/Cut along surface, Mirror, the arrays) have an "Overlapping bodies" setting in the card, with the buttons "Leave alone" and "Merge or cut". It resets to the tool's default when the tool opens (Leave alone; Merge or cut for Mirror and the arrays, and when a loose sketch region is selected, where Leave alone is not offered); hidden and locked bodies are always skipped. Leave alone: only the bodies owning the selection are merged into or cut; Merge or cut: the visible unlocked bodies too. New body ignores it. Up to face, Up to last and Through all still end on the target or on the last surface of any body that is not hidden, a locked body included (a reference that is never fused or cut). (owner, 2026-11-10; core built, not hand-checked)

Placement: the Push/Pull card keeps the row where it was (after Symmetric, before the tilt rows), not moved so the hand-tested card stays as is. Other panels have it directly above Apply/Close; the label sits above the two buttons.

## Ctrl+click with a tool open

Cause (older than the combined tool): a Ctrl+click on the only selected item toggles it off, the selection becomes empty, and the empty-space rule (toolclickaway.ts) applied the tool. Fix: the viewport tells setSelection when an empty result came from a Ctrl+click on an item; that never applies. The form stays open and the item stays selected.
Question: should Ctrl+click on the selected item instead deselect it and keep the form open? Default used (owner confirmed): it does nothing.
