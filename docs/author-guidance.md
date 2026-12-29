# Author guidance

The only list that asks for the owner's time. It holds what tests and the decision hierarchy cannot settle: things a person must see or feel, real choices, and anything that would override an approved entry in [behavior.md](behavior.md).

Rules for keeping it:

- Sorted by priority, then grouped by tool or workflow within each priority, so related checks are done in one sitting. When adding an item, put it in its group and re-sort; never append at the end.
- Priorities: **High** (possible bugs, data loss or workflow-breaking behavior), **Normal**, **Future** (long-term choices, no work waiting on them).
- Not listed here: any default that follows the decision hierarchy (see the project instructions file, "Deciding without the owner") and has passing tests. Those are finished; the reason is one line in [decisions-log.md](decisions-log.md) or the commit message. Problems found later come back as bugs or GitHub issues.
- Each item says what to do and see (or the question), and the default that stands if unanswered. A passed or answered item is deleted; git keeps the history. An approved behavior goes into behavior.md in the same commit.

## High priority

### Possible hangs, blank views and data loss


### Desktop app (Windows archive)


### Desktop app on Mac and Linux (cannot be run here)

- [ ] On a Mac or Linux desktop build: "Open bug report page" and the shortcut sheet's Print open a new window (no handler in `desktop/src-tauri/src/main.rs`); the "Continue?" questions (`window.confirm`) appear; Backspace deletes a selected body on a Mac; key names read Cmd and Option, Option+H shows all bodies.

## Normal priority

### Gizmos and handles that need a real mouse (hold the button down)

- [ ] Stretch: box-select one end of a bar with a middle hole and drag it longer and shorter (the hole stays, only the near part stretches, shortening past a feature removes it in the preview); the tilt rings; the band slider and its shaded strip (drawn on the moved part during a preview); the Stretch card's labels.
- [ ] Sketch card Flip (new): on an origin plane (for example XZ) and on a face sketch with geometry drawn, Flip keeps the drawing in place, the view turns to the other side, Undo reverses it; Finish then extruding goes toward the new normal; a kept sketch reopens flipped.
- [ ] Red subtract arrow and ghosts on other tools (new): drag the red arrow of Push/Pull (hover it, drag it; Flip, Escape, a typed value; hovering it lights the normal arrow, not the red one: say if that matters). Look at the red ghost in Helical sweep and Revolve face (Subtract) swinging out of a body, in Add hole, counterbore, countersink and slot (a blind hole running past the far face), and Emboss/Cut along surface; through holes and slots show none. Default if unanswered: stays as built.
- [ ] Push/pull: dragging the face arrow handle behaves like dragging the face (M or right-click edge measure, typed value, Shift symmetric); a slanted edge pick sets the direction.
- [ ] Move/Rotate on slanted and chamfer edges (single straight edges between planar faces pass), on sketches (rows or tinted regions; several sketches at once).
- [ ] Combined Move/Rotate/Scale gizmo (new): on a body, drag an arrow, an 80 degree turn arc, a scale cube, the pair grip (Shift or Ctrl on two cubes) and the uniform cube, and see the value and preview follow; Pick base point with one click moves the gizmo and the scale origin there; the hide button in the parameters panel hides the scale cubes and stays hidden; Alt-drag makes a copy and a bare Alt tap toggles Apply to Original or Copy; Escape drops picks. Default if unanswered: treated as passing.
- [ ] Round face edges, Divide face (edge grip, angle, grid).
- [ ] Push/pull tilt: tilt one arc by mouse then type degrees on the other (the first keeps its angle, sign follows the pulled way); the longer arrow keeps its head grabbable above the target at the arc crossing.
- [ ] New card gizmos, drag each once and see the value and preview follow: resize fillet radius, resize hole/boss, shell thickness, offset body arrow, mirror offset, chamfer distance and angle arc, revolve angle pie, path array count, add boss grips (depth 0 = through puts the grip on the far side by bounding box), pattern hole spacing and count, circular pattern angle, stretch arrows.
- [ ] Linear array: the Columns / Rows card order and the arrows (spacing between source and second instance, Z-offset arrows above it, X and Y shift arrows out of its side) on a real model.
- [ ] Circular array: drag the pie grip past 180 to 360 degrees, double-click the degrees to type, wheel and double-click the count badge. Concentric array (new): count, rings, spacing and grow badges stay legible when close together; tell me if the parameters are what you meant.
- [ ] Helical sweep gizmos and card (new, not yet looked at in the app): pitch is a draggable length dimension outside the profile on the side away from the axis, with extension lines back to the profile middle, an arrowhead grip and the value in the middle of the line; turns is a number changed by the wheel or double-click typing; the card's axis pick, preview and error text. Default if unanswered: stays as built.
- [ ] Add slot gizmos (depth grip when through, the angle arc); Cut with plane card: the dark list popup and the XY / XZ / YZ buttons (Split with plane shares the layout).

### Sketch: drawing and dimensions (look and feel)

- [ ] Look at the changes from your 2026-10-27 review: the lavender for under-constrained geometry (is the shade right on the dark theme?), the centre crosses on circles and arcs, the gray parenthesised sizes while drawing a rectangle and a circle, tangent / Fixed / Lock / Equal marks as button icons (tangent between a line and two circles), the bottom-right list of selected objects, and the drop list under the Horizontal / vertical and Dimension buttons. Default if unanswered: all stay as built.
- [ ] Right-click a Fixed mark > Dimension to the axes, then right-click one of the two distances > Fix the point; click a mark and press Delete to remove one constraint.
### Sketch: tools

- [ ] Join (sketch card, two or more connected curves): two collinear lines become one, arcs on one circle become one arc, and kept constraints still hold.
- [ ] Ellipse arc tool: the five clicks (centre, long-axis end, short-radius point, start, end), the start and end direction, dragging an end along its ellipse, and Split on an ellipse (the cut point is marked only when hovered).
- [ ] Fillet and Chamfer on a line and an arc, two arcs and a circle: first click a curve, second click the side (real-mouse feel of the two-curve pick).
- [ ] Dimension and Horizontal / vertical drop lists (the small arrow beside each button) and the rule that only a click on empty space applies an open tool, with a real mouse on every tool card and gizmo.
- [ ] Fillet/Chamfer with edges selected: the Two distances chip (which side is first for edges on other faces).
- [ ] .ifc and .3dm in the native file dialogs: export both, open them in another program, import them back (IFC needs the optional IfcOpenShell extra; exports are lossy meshes/facets).
- [ ] Sketch parity with a real mouse: Shift/Ctrl+click a kept sketch's curve chooses the sketch; snapping to sketch ends, centres and midpoints; Array along path and Sweep face with a chosen sketch (sweep tested in the core only); the View button starts a sketch square to the camera and the plane stays fixed after orbiting.
- [ ] After the app split (selection, drag and preview, sketch solve code moved to new files): click, Ctrl-click and double-click selection, box select, push/pull and Move drags, and a sketch session with a real mouse feel and behave as before.
- [ ] Edit cut Length and Width grips on a slot (tested in the core only).
- [ ] Newest user constraint wins: a constraint that repeats an automatic one removes the automatic row with a warning naming it.
- [ ] Drag of a free line, circle or point (snaps, guides, nothing else moves).
- [ ] After the large-file splits, what the browser pass did not reach: measure mode in a face drag, dragging a hole's center dot, the Divide face drag, the right-click similar menu, sketch constraints, dimension editing and dragging, sketch plane move and Flip, Project, the base and destination point picks and Pick axis in tool forms.
- [ ] Sketch clicks that only set a size: in each tool (slot, circle, 3-point circle and arc, polygon, ellipse, arc by center) click the size point on the origin, an axis, a point and a curve, and see the Coincident mark.
- [ ] Sketch joints and trim: trim a line across other lines, a circle and an ellipse (each cut point gets a Coincident mark and follows the crossing curve when dragged; the marks follow the automatic-constraints option); every shared joint shows a Coincident mark beside the point, the mark selects on press and Delete on it splits the joint keeping both lines (are a rectangle's corners too crowded?); tangent circle and tangent arc accept the horizontal and vertical axes; Mirror across an axis works for points on and off the axis; Delete removes a free point.
- [ ] Sketch mark placement: constraint marks sit beside vertices and lines, not on them; Equal on three lines shows a mark per line and clicking one selects all; deleting a line leaves other symmetry constraints in place (if it still deletes them, send the steps).
- [ ] Sketch fillet and chamfer keep the corner: on a dimensioned rectangle, fillet one corner then chamfer another; the rectangle keeps its size and the old lines and corner stay as construction.
- [ ] Free circle: dragging its rim resizes it with the centre fixed, dragging its centre moves it; ellipse quadrant vertex rotates it with both construction lines live, and moving an ellipse feels smooth (checked only with synthetic pointer events).

### Model: faces, edges and selection (look and feel)

- [ ] After the per-body drawing change: see-through mode (now sorted per body) looks as before, a surface body's darker back side shows and moves with the body during a drag, and the enclosure redraws faster after a move.
- [ ] Extrude edge (Edges group: edges swept into a surface body) and the Hole Editor's Slot section (a simple round hole stretched into a slot); a typed 180 degree arc's angle dimension now runs counterclockwise like the arc.
- [ ] Scale body's Non-uniform view (X, Y, Z factors) and the Push/Pull card's Copy button (the original stays, the result is a new body).
- [ ] A box selection that takes faces and edges together shows no measurement card and no error.
- [ ] On the enclosure: select a face right after a push/pull, after deleting a body and after an undo, and check the face that lights is the one clicked.
- [ ] Surface bodies (STEP open surfaces kept as bodies): the Surfaces section in the bodies list, hide and delete from it, the right-click menu, and the result of push/pull, holes and fillets on a surface body's faces; the darker back side seen from inside, hover and selection highlight on the back side, see-through and isolate on a surface body.
- [ ] Measure (M) pressed right after pressing a face; measuring after other tools; Ctrl+double-click an edge with faces already selected keeps them.
- [ ] Click an X/Y/Z axis line near the model (it highlights; nearer faces and edges win); pick a sketch region and Ctrl+click an edge or axis (the region stays picked, Revolve face runs); Revolve face with only a face and its Axis list; Draft > Pick axis near an edge end; press M while dragging push/pull and double-click a candidate (nothing else starts). Stretch: send me the part where it fails.
- [ ] Choose a whole sketch in the Sketch list, Ctrl+click an edge or axis and run Revolve face; choose a round wall with a sketch drawn on the unrolled wall and run Emboss / Cut along surface.
- [ ] Selection feel: shift-select and the chips (what they are for), hard-to-hit small faces and edges, double-click chains that add non-tangent edges, box select with F, E, V filters and badge.
- [ ] Hole work with a real mouse: the Sizes preset list, push/pull and drag on a hole whose wall is two faces, and the display precision setting in tool forms, labels and drag rounding.
- [ ] Emboss and Cut along surface on a cylinder and a wrapped region; unrolled sketch on a cone, a flat-fillet-flat chain, and across a closed cylinder's seam.
- [ ] Section view (the cut-plane icon at the left of the view buttons above the nav cube): pick planes (Pick plane, XY/XZ/YZ, three points), drag the blue arrow and the slider through a model, Flip side, hatch angle and spacing differ per body and the lines are grey, two overlapping bodies show red where their cut faces overlap (try bodies that only touch: no red), and the view stays fast on a large imported part. Known limit: clicks still pick the hidden, cut-away part of the model.
- [ ] All tools usable at all times (new): with nothing selected open the tools drawer; the misfit tools should look only slightly dimmer, not blocked. Click Push/Pull or Extrude-like tools, Fillet and a two-face tool with the wrong selection: the status line says what to select, then select it and the tool's card or arrow appears as if preselected. Click another tool while one waits (the wait ends). Check the tooltip, and the "usable now" box still hides the dimmed ones. Default if unanswered: stays as built.

- [ ] Region picking over a coplanar body face (owner report 2026-10-29: "why is the solid face getting selected instead of the sketch area face?"): with a kept sketch moved onto a body face (YZ sketch moved to the -X face, so the region normal opposes the face's outward normal), hover and plain-click, Ctrl-click, and Shift-click a region over the face, with the face not selected and then selected. Expected (behavior.md): the region lights and is picked, never the face. The code reads right (`profileUnder` uses a double-sided fill and a 1.001x distance test, `clickOrProfile` and the hover prefer it over a face), so the cause was not found without a browser; the one known way a face wins is a face that is already selected (pressing it starts its drag). Note what was selected before the failing click.

- [ ] Locked bodies and extent cuts (new, not yet seen in the app): click the lock next to a body's eye (icon changes, Ctrl+Z undoes it, Shell/Push-pull/Move on that body say "This body is locked", its faces still pick and Mirror can use one as the plane); with a second body above a block, Flip then Up to last or Through all cuts it (the red subtract ghost draws), and without Flip fuses as before; Boolean has a Keep tools option that leaves the tool body in place.

- [ ] "This body / Other bodies" setting (new, not yet seen in the app): it shows on the Push/Pull card, the Hole Editor and other tool forms, starts on This body, resets when the tool opens, is greyed in New body mode and is hidden when a loose sketch region is selected. With a neighbor body, Up to last and Through all fuse only into your body under This body and also into the neighbor under Other bodies; a locked or hidden neighbor is never fused or cut. Up to face onto a locked body's face works. Mirror, arrays and joined primitives skip hidden and locked bodies.

- [ ] Same-surface face merge (new): pull a face crossing a bore drilled from the other end, and a face with a countersink; each hole wall should be one face (hover and pick it). Default if unanswered: stays as built.


### Parameters panel (new)

- [ ] Grayed strip buttons and the drawer/search: click a grayed tool (for example Fillet with nothing selected, or Move) and see its parameters in the panel with its button lit and the status line saying what to select; then select the item and see the tool start on it (the panel form is replaced by the live one). Also click Push/Pull with nothing selected (its card opens). Default if unanswered: stands as built.
- [ ] On your own screen, with a tool form, the Push/Pull card, the Hole Editor, a sketch and a selected body in turn: the panel on the right reads well at its default width; drag its inner edge to resize (double-click resets); hide it with the handle and with Shift+T (pointer over the 3D view) and check it stays hidden after a refresh; the nav cube group, the tool strip and the bottom hint lines sit where you want next to it. Default: it stays as built.

### Hole Editor (new)

- [ ] Hole Editor one form: choose Hole Editor with a flat face selected, pick a fastener size once (M5), switch on Counterbore and Thread, then also Countersink and check the countersink replaces the counterbore (the hint says so) until its end is set to Far end on a through hole; switch features on and off several times and check the entered size stays and no Apply is needed. Apply once: the hole, step(s) and thread appear and one Undo removes them all. Select an existing hole and do the same (including a diameter change); check the picture shows the features switched on, the picture labels focus their fields, the old hole buttons are gone from the drawer, the strip and the search, and several hole walls still show Size, Move, Align, Distribute, Fill. Default if unanswered: stays as built.
- [ ] Counterbore and countersink on a curved top face: on a hole whose opening is on a curved face, both cut their major diameter through the rest of the body above the opening (nothing buried under the curve), and below the far end for a through hole's far-end step.
- [ ] Should a plain hole on a curved face also have its bore continue through the rest of the body above the opening, as a counterbore or countersink now does? Today only the counterbore and countersink major diameters do, so a plain bore's mouth on a curved top may leave a sliver. Default if unanswered: leave as is.
- [ ] Does it matter that after Apply of a new hole (and of a counterbore or countersink) the hole stays selected and the Hole Editor opens on it? It makes a thread (or the next change) one click away, but the card opens each time a hole is applied. Options: keep, or close the card after Apply. Default if unanswered: keep.
- [ ] Hole Editor click-away: change a value (or switch the thread on) so the preview shows, then click empty 3D space with a real mouse: the change and the thread should be applied in one undo step like any tool card; with nothing changed the click only closes the card; Escape and Close discard. Default if unanswered: stays as built.
- [ ] Which tool should take a hole's rim edge (left selected as an edge after Apply, commit `e18ac0a`) as a profile? Once named, it gets checked that it accepts one circular edge. Default if unanswered: no tool is changed.
- [ ] Preset values still unverified (no readable source): inch 82 degree flat head countersink diameters, and the inch tap drills other than 1/2-13 (the number and letter drills; published tables only list metric-rounded drills that agree within rounding). The metric clearance series and metric 90 degree countersinks are now checked against published tables. The table is `app/src/holepresets.ts`; the header comment says which are which. Default if unanswered: the values stay as entered.
- [ ] Boss Editor in the running app: drag its grips and apply a boss edit; use Remove in the Boss Editor and the Hole Editor; select a hole and a boss together and see that nothing opens. Default if unanswered: treated as passing.
- [ ] Many-body speed on the 114-body enclosure: in your tab, move bodies by gizmo and apply holes; do they feel fast enough (earlier: gizmo move about 5 s, apply 2+ s)? Default if unanswered: treated as passing.

### Images (the Image card, scale feedback and base point were built without a browser check)

- [ ] Choose an image row (or import one): the parameters panel shows the Image card. XY, XZ, YZ with an offset, Selected face and Pick plane put the picture there; Flip horizontally and vertically, the Opacity slider and Lock work; Enter in Offset moves the picture along its normal at once, and the offset also applies to Selected face and Pick plane; the row's right-click menu has only Rename, Duplicate and Delete.
- [ ] Scale image from the card: after the first click an orange line follows the pointer with its measured length on it, visible from both sides of the picture (double-click the value after the second click to type the real distance on the line); after the second click type the real distance in the card and press Enter. A click beside the picture shows a plain hint that goes away on the next good click. Esc and Cancel leave the mode.
- [ ] Move/Rotate on a picture: Pick base point lands anywhere on the picture and snaps to its center, corners and edge middles.
- [ ] Sketch on image: the sketch panel replaces the Image card and the sketch lines show on the picture without making it faint. After keeping it, move, Place on another plane, shift (Offset + Enter) and scale the picture: the sketch goes with it (one Undo brings both back); the sketch row's right-click menu has Detach from image and its tooltip names the picture. The picture itself does not show the sketch moving during the Move/Rotate preview, only when you Apply.
- [ ] Right-drag orbit goes all the way over the top and upside down with no stop in both directions. Settings > Orbit style: Trackball (default) turns about the screen's vertical axis, Turntable keeps the horizon level; the standard views and the cube make the view upright again.

### Decisions

- [ ] Top strip: replace the `behavior.md` line "The tool strip is fixed at top center..." with the text below? The layout was approved in chat and is built; this only records it. Text: "The tool strip is fixed at top center, with no box behind it, from the bodies list to the nav cube group. Outside a sketch its first row is always the same tools in the same order (Move/Rotate/Scale, Push/Pull, Fillet/Chamfer, Boolean, Shell, Defeature, Hole Editor, Array, Mirror, Revolve, Sweep; icons only when the row would not fit), and its second row is one of four fixed groupings chosen by the selection's kind: nothing or bodies (Primitives, Offset body, Cut with plane), faces, edges, or a mix of kinds (a vertex counts as a mix); the selection's helper buttons and '... More' follow. A tool the selection does not fit is dimmed, never hidden or moved, and choosing it waits for its selection like the drawer. The tool a drag would run is only highlighted. Array (Linear, Circular, Concentric, Path) and Primitives (Box, Cylinder, Sphere, Cone, Torus, Prism) are one button each, with icon mode buttons at the top of the parameters panel showing only the current mode's fields." Also the sentence ending the kept-sketch line ("Choosing the sketch makes the tools appear in the strip") becomes "... makes those tools fit (not dimmed) in the strip". Default if unanswered: apply both as written.
- [ ] Should Hole to slot also cut other bodies the hole reaches ("Other bodies"), as a new hole does? Today it changes only the body that owns the hole. Default if unanswered: no, own body only.
- [ ] Push/Pull or sketch card Apply that did nothing (2026-10-30, not reproduced): which card, what was typed or dragged, and what did the status line say? Apply with no distance typed does nothing by design; every other case worked when tried.
- [ ] Sketch flipping when dragging under-constrained geometry fast (not reproduced): can you send or describe a sketch that flips? The solver now drags in up to 40 small steps and ten no-flip scenarios pass.
- [ ] Equal on arcs or circles that failed (not reproduced): which selection was it (an ellipse, a dimensioned radius, an automatic constraint in the way?) and what message showed? Two circles, two arcs and an arc with a circle all work in tests.
- [ ] Are these two sketch clicks wanted: an arc-by-center end click off the arc setting the end on the line through the center, and an ellipse third click off the minor axis being made tangent? Both need a solver constraint that does not exist yet. Default if unanswered: not built.
(none open; the session B review is in the plan, see progress.md "Review of 2026-10-26 session B")
- Flip on a plain body face: should Apply say more than "Nothing to subtract"? With Flip on, pulling a body face out subtracts and removes nothing, so Apply (and a click in empty space) changes nothing; pushing in adds material that is already solid, so it changes nothing and says nothing. Options: keep as built; show the "Nothing to subtract" / "Nothing to add" message in the Push/Pull card itself; or make Flip swap only the arrow colors and the Alt/Subtract meaning on loose regions. Default if unanswered: keep as built.

## Future

- [ ] Touchpad and touch devices: the owner has none; general users test sizing and gestures and report back, and problems become rows.
