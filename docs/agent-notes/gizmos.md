# Gizmos agent notes (branch agent/perf-core)

## Done
- A. Move/Rotate body gizmo: one 80 degree arc per axis (`Handle.span`), true-angle drag, no grip or arrow. Edge form, Push/Pull, pie grip, sketch plane ring untouched. No gizmo pin changed.
- B. Move/Rotate/Scale: `move_body` (label "Move/Rotate/Scale") gained `sx, sy, sz, su`; order scale, turn, move about the body center. Scale cubes (`kind="scale"`, `Handle.radial`), shown/hidden by a panel button stored in `settings.showScaleCubes`. `scale_body` stays registered, hidden through `COMBINED_TOOL_HELPERS` in layout.ts; search words scale, resize, enlarge, shrink find Move/Rotate/Scale.

## Proposed behavior.md lines (final behavior)
- Move/Rotate/Scale is one tool and one gizmo, and Scale body has no button, drawer or search entry of its own; searching scale, resize, enlarge or shrink finds Move/Rotate/Scale. Its icon is the four-way arrow. Applying scales first, then turns (X, then Y, then Z), then moves.
- The gizmo is centered on the pivot: the body's center by default, or the picked base point. The move arrows start at the gizmo center (80 pixels long); each axis has one 80 degree turn arc at 80 pixels in the plane square to the axis, in the axis color, 5 degrees clear of the other axes, on the side opposite the arrows, with no grip or arrow: hover lights it and a drag follows the pointer's true angle about the axis (typed degrees work).
- Scale cubes sit on the negative side of each axis at 115 pixels (outside the arcs, never touching them), one per axis in the axis color (the only colored cubes in the app), plus a larger neutral cube on the center that scales every direction. Dragging a cube scales that axis about the pivot; typing a factor works.
- Shift or Ctrl+click picks scale cubes; with two picked, a neutral grip appears at the midpoint between them and scales both by the same ratio (the two cubes move along); a picked cube dragged itself stays single-axis. Escape lets go of the picked cubes and the grip.
- In the Move/Rotate/Scale panel the Pick base point, Clear base point (once a base is picked) and Pick destination point buttons are at the very top, above the move fields; the Hide/Show scale cubes button is just above the scale fields. The hide choice is remembered between sessions and defaults to shown. Edges and kept sketches get no scale cubes, no scale fields and no hide button.
- Pick base point is one click and ends there: the whole gizmo (arrows, arcs, cubes, grip) moves to that point at once and it is the pivot of the scale and the turn (replaces the line that rotate and scale pivot about the move base point, and the chain of base then destination in line 83). Picking again replaces it; Clear base point returns to the body's center. Pick destination point is a separate optional step: it fills the move by the vector from the base point (the body's center when none) to the clicked point.
- In the Move/Rotate/Scale panel, directly under the pick buttons, "Apply to: Original | Copy" (icons: one square, two overlapping squares; tooltips "Original: move, rotate or scale this body." and "Copy: leave this body alone and make a new body with the change."; all texts in one table, applyto.ts). Original (the default, and the state each time the tool opens) changes the body as before. Copy leaves the body alone and adds a new separate body with the move, turn and scale applied, named like Duplicate names a copy ("<name> copy"), not merged with bodies it overlaps, selected afterwards, shown in the preview with the original unchanged, undone in one step. A locked body can be copied (the original stays locked and in place). The choice shows for whole-body selections (bodies, or faces that only name a body) and, with nothing selected, when the model has exactly one body (the tool then acts on the whole model, so Copy adds one copy of it); it is hidden for edges, vertices, kept sketches and for nothing selected on a model of several bodies (the tool waits for a selection). It follows the selection while the form stays open (the typed values and the Original or Copy choice stay while it shows; it returns to Original if the row hides), and starts on Original each time the tool opens.
- The "This body / Other bodies" choice does not show on Move/Rotate/Scale (a move never merges or cuts); it shows on the other tools as before.
- When Apply is pressed while a point pick is still waiting, the tool is applied and the pick ends; no other mode starts.

## Decisions made (defaults; see questions)
- Arc anchor stays at the 225 degree middle of its quadrant; during a drag the arc swings with the pointer, after release it returns home (the handles are recomputed with the new angle).
- Scale pivot is the body's own center (what rotation already used); a picked base point only moves the arrows (unchanged), it does not become the scale pivot.
- Params are sx, sy, sz and su (all-axes), final factor per axis = s? * su, instead of scale_body's Uniform/Non-uniform selector (toolformscale.ts stays for scale_body): the gizmo needs per-axis and all-axis at once. Limits 0.001..1000 as in Scale body.
- Axis cubes sit 70 px from the center (SCALE_REF_PX); the cube follows the pointer 1:1 (factor change = travel / 70 px). Picked cubes other than the dragged one stay in place while dragging.
- Uniform cube: neutral gray, 1.6 times larger, on the center, dragged along the (1,1,1) diagonal (owner: stays as is).
- Picked cubes stay lit (hover color) and show their labels; hover is the usual white (axis cubes) or orange (uniform).
- Non-uniform scale uses Scale body's GTransform, which refuses some shapes ("failed on this shape"): same limit as before, seen on the demo bracket.

## Resume
Nothing open. Possible follow-ups: owner answers to the questions in the report; arrows vs arcs overlap check on very small bodies.

## Owner feedback round (2026-11-27)

### Non-uniform scale: cause and approach
- Cause: a body that was moved or turned is placed by a location (Move/Rotate keeps geometry and sets a location). The general transform of the kernel returns an invalid shape for a located shape (all faces and about half the edges failed the validity check on the demo bracket). Plain boxes, cylinders, holes and fillets worked only while unplaced.
- Fix: copy the shape with its geometry (location baked in) before the general transform (`_scale_axes`), then keep the existing validity check and its message. Scale body shares it.
- What the reference program does (read, not copied): its scale feature also copies the shape first (a comment there says the copy removes a "non-orthogonal transform" error), applies the general transform with a copy, and on failure only logs a warning and returns an empty result. It does no extra tolerance or fix-up pass and does not convert to splines first itself (the kernel's general transform does that to curved faces). Our approach is the same first step plus a real validity check and a clear message. Shapes: all classes tested (box, cylinder, hole, fillets, bracket, moved body, STEP import) pass; curved faces become splines, so volumes agree to about 2 percent.

### Two-axis grip, Escape, base point, arrow distance
- Two picked cubes: one neutral grip at their midpoint (view-made handle with `together`); dragging it scales both by the same ratio and the cubes move with it; a picked cube dragged alone is single-axis. Escape (capture phase, before the form) clears the picks and the grip.
- Pick base point: new tool params `pivot, px, py, pz` (hidden, filled by Pick base point). The whole gizmo is centered on the base point (plus the move) and scale and turn are about it; without a base point the pivot is each body's center. The kept-sketch move shares the params.
- Sketch toolbar after Apply: reproduced on this branch when Apply is clicked while the destination pick that follows Pick base point is still armed. That code path (reference.ts PointPicker, toolformplace.ts) is older than this branch and unchanged by it, so it is not a regression of this work; read, not run on main. Fix: the pick is cancelled whenever the tool form closes. After the fix, Apply in that state commits and stays in the normal mode (checked in the app). I could not identify which step enters the sketch toolbar; it no longer happens.
- Arrows: they started at the bounding box face plus a margin (far from the center for large bodies) and ran 80 px beyond. They now start at the gizmo center and keep the 80 px length (the edge form and the pins share that constant), slightly longer than the cubes (70 px) and shorter than the arcs (110 px).

### Proposed behavior.md changes
- Replace the Move/Rotate/Scale pivot line: when a base point is picked, the whole gizmo (arrows, arcs, cubes) sits on it and the scale and the turn are about it; without one they are about each body's own center.
- When two scale cubes are picked, a neutral grip appears at the midpoint between them and scales both axes together (the two cubes move with it); Escape lets go of the picked cubes.
- When Apply is pressed while Pick destination point is waiting, the tool is applied and the pick ends; no other mode starts.

### Icon alternatives
- Implemented: the four-way arrow alone (a new base shape "quad" in icons.ts, drawn like the other icons: thin strokes, round arrowheads, no mark).
- Alternative for the owner to pick: the four-way arrow with a small scale mark in the lower right corner: two short corner brackets (an L and a mirrored L) around the arrow's lower right quadrant, as the resize tools' scale mark does on their base shapes. It would read as "move and scale" but costs room at the small sizes.

### Layout and constants (final)
- Arcs 80 px (TURN_ARC_RADIUS_PX; the edge form keeps 110), arrows 80 px from the center, cubes 115 px (SCALE_CUBE_PX in move_body.py and SCALE_REF_PX in gizmostyle.ts, keep equal); a page test checks the positive gap between cubes and arcs.
- The pick buttons are placed by pivotPicks in toolformplace.ts only for tools with a pivot; the other tools keep their pick buttons below the fields. Moving the picks to the top for every tool would be the simpler consistent choice (a one-line change in placementPicks and the old move-vector picks); not done, it changes other tools' forms.
- The base point pick for tools without a pivot still chains destination after base (unchanged).

### Apply to Copy and the hidden merge choice
- Copy: the `copy` param of the tool; the run returns every original solid unchanged plus a deep copy of each changed solid (OpResult.copies); the handler names the copies like Duplicate (`copy_namer`) and selects them. Material of the source is not carried over (Duplicate carries it; the naming hook only sets the name). A copy with no change at all adds nothing.
- The "This body / Other bodies" control showed on every generic tool form, not only those with a setting: the shared control sets display flex inline, which overrides its hidden attribute, so the "no setting" state never hid it. Only Move/Rotate/Scale hides it now (NO_INTERACTION_CHOICE in interactionlogic.ts). Question for the owner: the same hidden-attribute bug shows the control on every other tool that has no merge setting (for example Mirror, Offset); fixing the shared control would hide it there too. What a move that overlaps other bodies does is unchanged (the tool never used the setting).

### Apply to follows the selection
- The row is always built and shown or hidden by `applyToVisible(selection, movingSketch, bodyCount)`; the form registers for selection changes (`FormParts.onSelection`, called from `ToolPanel.selectionChanged()`, which the chips refresh calls on every selection change, no polling). With nothing selected on a one-body model Copy copies the whole model (the unlocked bodies; here the one body): the original stays in place and one body named "<name> copy" is added and selected.
