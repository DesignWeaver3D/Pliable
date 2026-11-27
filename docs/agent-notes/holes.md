# Holes agent notes (branch agent/perf-core)

Status: items 1 to 6 done. Resume point: none; remaining work is the owner's decisions on the proposed lines below.

## What was built
- `core/src/pliable/feature_finder.py`: the one finder (`find_feature`, `require_feature`, `require_hole`, `selected_features`, `selected_walls`, `wall_of`). Fails closed. Boss reports wall, flat top, rounds (cones and tori about its axis). `holes.find_hole` is now only its engine (a test guards that no other module calls it); `Hole.of`, `Hole.of_selection`, `_holes` and `shared/hole_copy.py` are gone.
- `feature_remove.py` (describe, removal_solid), core tools `remove_feature` (Remove) and `edit_boss` (diameter and position in one form, with the Resize and Move grips). Both are helpers hidden from the drawer.
- `hole_selection.classify` also returns `detected` (what was found, in words) and, for bosses, `count`.
- App: Boss Editor entry (`bosseditortool.ts`), the card reuses `holeeditorcard.ts` and `holeeditor.ts` (kind "boss"); Hole Editor sections now Hole, Remove, Slot. `layout.ts` `withoutHelpers`; Resize, Move, Fill, Edit boss and Remove are helpers (no drawer or strip entry); search keywords on the two editors find the old names.
- Defeature (`delete_face`) stays literal; only its description changed.

## Decisions made
- Remove on a hole fills the exact cut (`hole_solid`), counterbore and countersink included; a thread groove stays (same as Fill hole today). Boss Remove cuts a cylinder from the base round to the top, wide enough for any base round.
- hole_cutter used to accept bosses and partly round cylinders; the one finder does not (arrays never reached those cases).

## Proposed behavior.md changes
- Line 257: replace "A boss, a flat face alone, a mixed selection or an edge opens nothing" with "A flat face alone, a mixed selection (a hole with a boss, or anything with a non-hole) or an edge opens nothing; a boss opens the Boss Editor".
- Line 258: "the Resize, Move and Fill buttons stay for now" becomes "Resize hole / boss, Move hole / boss and Fill hole / remove boss have no button and no drawer entry; the Hole Editor and the Boss Editor cover them, and searching resize, move, fill, remove, hole or boss finds an editor". The Hole Editor sections are Hole, Remove and Slot (Size, Move, Align, Distribute, Remove for several holes).
- Line 259 is unchanged in meaning ("array tools... selecting its round wall"); add "(a boss too)".
- New: "When the round wall of a boss (or several bosses) is selected, the Boss Editor opens in the parameters panel with one form for diameter and position (the Resize and Move grips together) and a Remove section; the card says what it found (diameter, height, flat top, rounds)."
- New: "When Remove is chosen in the Hole Editor, the whole hole is filled (counterbore and countersink included), whichever face of it is selected; in the Boss Editor the whole boss, with its top and base rounds, is cut back flush. The card shows what was detected first."
- New: "Defeature removes exactly the faces selected; its description says that a whole hole or boss is removed with its editor."
- Drawer line 92 and search lines: "Resize hole / boss, Move hole / boss and Fill hole / remove boss are not listed in the all-tools drawer or on the toolbar; they stay registered in the core. Search finds the Hole Editor or Boss Editor for each old name." (Tested in `app/tests/editorsdrawer.test.mjs`.)

## Not checked in the app
Grips of the Boss Editor were seen as dimension labels only (no drag); Hole Editor Remove not clicked in the browser (core tests cover it); apply of the Boss Editor not done.
