# Gizmos agent notes (branch agent/perf-core)

## Done
- A. Move/Rotate body gizmo: one 80 degree arc per axis (`Handle.span`), true-angle drag, no grip or arrow. Edge form, Push/Pull, pie grip, sketch plane ring untouched. No gizmo pin changed.
- B. Move/Rotate/Scale: `move_body` (label "Move/Rotate/Scale") gained `sx, sy, sz, su`; order scale, turn, move about the body center. Scale cubes (`kind="scale"`, `Handle.radial`), shown/hidden by a panel button stored in `settings.showScaleCubes`. `scale_body` stays registered, hidden through `COMBINED_TOOL_HELPERS` in layout.ts; search words scale, resize, enlarge, shrink find Move/Rotate/Scale.

## Proposed behavior.md lines
- When Move/Rotate/Scale is open on a body, each axis has one 80 degree arc in the plane square to that axis, in the axis color, 5 degrees clear of the two other axes and on the side opposite the move arrows; there is no grip or arrow: hovering lights the arc, grabbing it turns the body about that axis through the body's center, following the pointer's true angle around the axis; typed degrees, snapping to nothing, undo and the label work as before.
- When Move/Rotate/Scale is applied, the body is scaled first, then turned (X, then Y, then Z), then moved, all about the body's center.
- When Move/Rotate/Scale is open on bodies or faces, a cube in each axis color sits on the negative side of each axis (opposite its move arrow) at a fixed screen distance from the center; dragging it scales that axis about the center (the cube follows the pointer), typing a factor sets it; these are the only cubes in the app with axis colors.
- When a scale cube is clicked, it is picked (stays lit); Shift or Ctrl+click adds or removes another cube, and dragging a picked cube scales all picked axes by the same ratio (two-axis scale). A plain press on an unpicked cube starts over with that cube.
- When the neutral larger cube on the gizmo's center is dragged along the diagonal, the Scale all factor changes and the body scales in every direction.
- When the Hide scale cubes button in the Move/Rotate/Scale panel is pressed, the scale cubes disappear (the fields stay); it becomes Show scale cubes; the choice is remembered between sessions and defaults to shown.
- When Move/Rotate/Scale is used on edges (or a sketch), there are no scale cubes, no scale fields and no hide button.
- Scale body has no button, drawer or search entry of its own; searching scale, resize, enlarge or shrink finds Move/Rotate/Scale.

## Decisions made (defaults; see questions)
- Arc anchor stays at the 225 degree middle of its quadrant; during a drag the arc swings with the pointer, after release it returns home (the handles are recomputed with the new angle).
- Scale pivot is the body's own center (what rotation already used); a picked base point only moves the arrows (unchanged), it does not become the scale pivot.
- Params are sx, sy, sz and su (all-axes), final factor per axis = s? * su, instead of scale_body's Uniform/Non-uniform selector (toolformscale.ts stays for scale_body): the gizmo needs per-axis and all-axis at once. Limits 0.001..1000 as in Scale body.
- Axis cubes sit 70 px from the center (SCALE_REF_PX); the cube follows the pointer 1:1 (factor change = travel / 70 px). Picked cubes other than the dragged one stay in place while dragging.
- Uniform cube: neutral gray, 1.6 times larger, on the center, dragged along the (1,1,1) diagonal.
- Picked cubes stay lit (hover color) and show their labels; hover is the usual white (axis cubes) or orange (uniform).
- Non-uniform scale uses Scale body's GTransform, which refuses some shapes ("failed on this shape"): same limit as before, seen on the demo bracket.

## Resume
Nothing open. Possible follow-ups: owner answers to the questions in the report; arrows vs arcs overlap check on very small bodies.
