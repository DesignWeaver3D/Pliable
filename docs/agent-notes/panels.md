# Panels agent notes

## Overlapping bodies choice: proposed behavior.md wording

Line 77: The "Overlapping bodies" setting (buttons "Leave alone" and "Merge or cut") shows on the card or form of every tool that has the setting (Push/Pull, holes, boss, slot, Revolve, Sweep, Loft, Emboss/Cut along surface); it is hidden on every other tool (Mirror, arrays, primitives, Offset body, Move/Rotate/Scale, ...), shows the value the core reports, is hidden when the core offers no choice (a loose sketch region), is greyed out in Push/Pull New body mode, resets to the tool default every time the tool opens, is applied, cancelled or closed, and changing it re-previews.
(The old line listed Mirror, arrays and primitives, which have no setting in the core; the control had shown there only because of the display bug. Owner to confirm that they should not have it.)

Line 117 (numbering as of the task; it is the tools list): replace "This body / Other bodies" with "Overlapping bodies (Leave alone / Merge or cut)"; "This body: only the bodies owning the selection..." becomes "Leave alone: ..."; "Other bodies: the visible unlocked bodies too" becomes "Merge or cut: ...". Line 92 and line 126 carry the same old names.

Placement: the Push/Pull card keeps the row where it was (after Symmetric, before the tilt rows); not moved, to leave the hand-tested card untouched. The generic form and Hole Editor card have it directly above Apply/Close.

## Ctrl+click with a tool open

Cause (older than the combined tool): a Ctrl+click on the only selected item toggles it off, the selection becomes empty, and the empty-space rule (toolclickaway.ts) applied the tool. Fix: the viewport tells setSelection when an empty result came from a Ctrl+click on an item; that never applies. The form stays open and the item stays selected.
Question: should Ctrl+click on the selected item instead deselect it and keep the form open? Default used: it does nothing (line 96: another item is not picked).
