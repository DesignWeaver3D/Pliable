# Image import: proposal

Owner requests (2026-12-12, in `docs/progress.md`): import images with scaling and advanced placement; scale by two-point measured distance on the image; several images (or one duplicated) placed on world planes or model faces; placement with the existing Move tool; flip; trace into sketches; hide, lock and see-through. Undo history stays out of the project file (`docs/behavior.md`). Owner (2026-12-28): "write the image import proposal and then execute the proposal unattended".

## The object

An **image** is a document object built like a datum plane (a per-state list in the document, an undo step for every change, saved in the project file, listed in the bodies panel). It is a flat picture on a plane; it is not a body, has no volume, is never exported to STEP and takes no part in booleans, measuring or zoom-to-fit.

Entry (one per image, a plain dict like the datum entries):

| field | meaning |
|---|---|
| `id` | stable id, never reused (`image_next`, like `datum_next`) |
| `name` | "Image N" by default; rename is an undo step |
| `plane` | `{origin, normal, xdir}` as for sketches and datum planes; the picture's width runs along `xdir`, its height along `normal x xdir`; `origin` is the picture's center |
| `width`, `height` | size on the plane in model units (mm); the aspect ratio of the file |
| `flip_u`, `flip_v` | the picture is mirrored across its own vertical or horizontal middle line |
| `locked` | saved with the file; a locked image cannot be moved, scaled, flipped or deleted |
| `blob` | content hash of the file bytes (SHA-256 hex) |
| `ext` | `png`, `jpg`, `webp`, `gif` or `bmp` (from the file's first bytes, never from the name) |
| `px` | `[width, height]` in pixels, as the browser read them |

The file bytes live once per document in a blob store keyed by hash (`Document.image_blobs`), not in the per-state entries, so undo states stay small and a duplicate shares its bytes. The project file stores each referenced blob once as `images/<hash>.<ext>` beside `project.json`; `objects.images` and `objects.image_next` hold the entries. A file from before images opens with none. Blobs no state refers to any more are left out when the project is packed.

Hide and see-through are view settings kept by the page for the session, the same as hiding a kept sketch; they are not saved and are not undo steps. Lock is saved and undoable, like a body's lock.

## What the user does

1. **Import image.** In the command search and the top bar's file group: "Import image" (the browser's file picker; PNG, JPEG, WebP, GIF and BMP; at most 15 MB). The command variants copy the datum plane ones: on the XY, XZ or YZ origin plane, or on the selected face (the picture is centered on the face's plane origin). The picture starts 100 mm wide with the file's aspect ratio and the status line says to scale it.
2. **Scale image** (row menu, command search, and a button on the row): click two points on the picture, type the real distance between them, Apply. The whole picture is scaled uniformly so the two points are that far apart, about the first point (that point stays where it is). Two markers and the measured line show while picking; Esc cancels. One undo step.
3. **Place with the Move tool.** Select the image's row, open Move/Rotate: the same arrows, rings, typed values and Apply to Copy as a kept sketch (the core reuses `sketchmove.py` by describing the picture as a rectangle of points on its plane). A locked image refuses.
4. **Flip.** Row menu and command search: "Flip image horizontally" and "Flip image vertically". Turning by 90 or 180 degrees is the Move tool's rotation.
5. **Trace.** Row menu "Sketch on image" opens a sketch on the image's plane (the sketch looks square onto the picture); the picture stays visible behind the sketch geometry and does not take clicks. Sketches never snap to the picture.
6. **Row buttons**, built like the datum plane rows: eye (hide), see-through (the picture at 40 percent instead of 100), lock. Right-click: Rename, Duplicate, Scale image, Sketch on image, Flip horizontally, Flip vertically, Delete. Delete (the key) removes the picked row, like sketches and datum planes.
7. **Duplicate** adds a copy right after the original, named "<name> copy", same plane, size and bytes; one undo step. The usual use is a second view of the same drawing moved onto another plane.

The picture is drawn on both sides (a back view shows it flipped, which is what the Flip commands are for), is depth-tested so a solid in front of it hides it, and never writes depth, so geometry behind a see-through picture stays pickable. Images are never picked by clicking in the view except while Scale image is active.

## Core

- `core/src/pliable/images.py`: the entry model (build, validate the first bytes of a file, content hash, the picture as a rectangle for `sketchmove`, scale about a point, flip, duplicate). No OpenCASCADE.
- `core/src/pliable/handlers/images.py`: `ImageHandlers` mixin, requests `image_add`, `image_rename`, `image_delete`, `image_duplicate`, `image_lock`, `image_flip`, `image_scale`, `image_move` (preview without `commit`, as `sketch_move`) and `image_data` (the bytes of one blob, base64, for the page). Every edit replies with a mesh reply whose header carries `images` (entries without bytes), like `datums`.
- `Document`: `_images` per state beside `_datums`, `_image_next`, `image_list`, `new_image_id`, `set_images`, `image_blobs`, and the same places that already trim, fold, snapshot and rebuild the datum lists (`_push`, `fold_previous_step`, `project_of`, `from_project`, `from_states`).
- `projectfile.py`: `Project.images`, `image_next`, `image_blobs`; `KNOWN_OBJECTS` gains `images` and `image_next`; the blobs are zip entries. Autosave writes one project per undo state, so it carries the blobs of that state; the 15 MB cap and the 50-state cap bound it (recorded as a known limit).
- `docs/protocol.md`: the new requests and the `images` header field.

## Frontend

- `app/src/imageplanes.ts`: the Images section of the bodies panel (rows, buttons, menu) and the drawing of the pictures (a textured plane per image in a scene group); built the way `datumplanes.ts` is.
- `app/src/imagemath.ts`: pure helpers (plane corners of a picture, a point on the picture to pixel and normalized coordinates, the scale factor of two points); node-tested.
- `app/src/imagescale.ts`: the two-point scale mode (markers, line, distance entry) on the parameters panel's existing form helpers.
- `app/src/imagemove.ts`: the Move/Rotate hooks for an image (the same preview, commit and cancel the sketch move has), so `main.ts` only gains the dispatch lines.
- `app/src/imageimport.ts`: the file picker, size read in the browser, and the `image_add` request.
- `app/index.html`: the Images section markup and styles, copied from the datum planes section.

## Not in this change

Automatic edge tracing, perspective correction, cropping, brightness and contrast, SVG and PDF input, images in STEP export, and saving hide and see-through in the file. Each can be added later without changing the object above.

## Decisions taken without the owner

Logged in `docs/decisions-log.md`: scaling about the first picked point; 100 mm starting width; see-through at 40 percent; 15 MB cap; view settings not saved; locked images also refuse Delete; image rows live in a new Images section under Datum planes.
