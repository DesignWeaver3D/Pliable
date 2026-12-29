"""Session methods for images placed on a plane (see images.py): adding, scaling, flipping, moving and the rest."""

import base64
import binascii
import copy
import math

from .. import imageattach, images, sketchmove
from ..sketch.planes import plane_normal_to
from .common import RequestError


class ImageHandlers:
    """Session methods for images placed on a plane: every edit is one undo step and replies with the model's mesh reply."""

    def _image_entry(self, entries: list[dict], request: dict, editing: bool = True) -> dict:
        """The entry a request names; an edit of a locked one is refused (renaming and locking are not edits)."""
        try:
            image_id = int(request["image_id"])
        except (KeyError, ValueError, TypeError) as e:
            raise RequestError("Malformed image request") from e
        entry = next((e for e in entries if e["id"] == image_id), None)
        if entry is None:
            raise RequestError("No such image")
        if editing and entry["locked"]:
            raise RequestError("The image is locked: unlock it first")
        return entry

    def _image_add(self, request: dict) -> bytes:
        """Import a picture: `data` (base64 of the file), `px` ([width, height] as the page read them), an optional `name`,
        and the plane it sits on as for a datum plane (a standard plane, or a face, each with an offset)."""
        document = self._require_document()
        try:
            data = base64.b64decode(request["data"], validate=True)
            px = (int(request["px"][0]), int(request["px"][1]))
            blob, ext = images.checked_bytes(data)
            plane = self._sketch_plane(request)
            entries = document.image_list()
            number = document.new_image_id()
            name = str(request.get("name") or "").strip()[:80] or f"Image {number}"
            entries.append(images.new_entry(number, name, plane, blob, ext, px))
        except (KeyError, IndexError, ValueError, TypeError, binascii.Error) as e:  # ImageError is a ValueError
            raise RequestError(str(e) if isinstance(e, images.ImageError) else f"Malformed image request: {e!r}") from e
        document.image_blobs[blob] = data
        target = document.set_images(entries)
        self._autosave()
        return self._mesh_reply(target, {}, preview=False, imageId=number)

    def _image_data(self, request: dict) -> dict:
        """The bytes of one picture's file, for the page to draw."""
        document = self._require_document()
        blob = str(request.get("blob") or "")
        if not any(e["blob"] == blob for e in document.image_list()) or blob not in document.image_blobs:
            raise RequestError("No such image file")
        return {"data": base64.b64encode(document.image_blobs[blob]).decode(), "ext": next(e["ext"] for e in document.image_list() if e["blob"] == blob)}

    def _image_edit(self, request: dict, kind: str) -> bytes:
        document = self._require_document()
        entries = document.image_list()
        entry = self._image_entry(entries, request, editing=kind not in ("image_rename", "image_lock", "image_opacity"))
        extra = {}
        old_plane, old_width = entry["plane"], entry["width"]
        sketches = None  # the kept sketches, when some of them are attached to this picture and go with it
        try:
            if kind == "image_delete":
                entries.remove(entry)
                sketches = imageattach.detached(document.sketches, image_id=entry["id"])
            elif kind == "image_rename":
                name = str(request.get("name", "")).strip()
                if not name:
                    raise RequestError("An image needs a name")
                entry["name"] = name[:80]
            elif kind == "image_lock":
                entry["locked"] = bool(request.get("locked"))
            elif kind == "image_place":  # onto another plane: size, flips and lock stay, an earlier move or turn does not
                if "origin" in request:  # a plane the page picked: its point and normal, moved along the normal by the offset
                    normal = [float(c) for c in request["normal"][:3]]
                    plane = plane_normal_to([float(c) for c in request["origin"][:3]], normal)
                    shift = float(request.get("offset", 0))
                    plane["origin"] = [plane["origin"][k] + shift * plane["normal"][k] for k in range(3)]
                else:
                    plane = self._sketch_plane(request)
                entries[entries.index(entry)] = {**entry, "plane": {k: list(plane[k]) for k in ("origin", "normal", "xdir")}}
            elif kind == "image_shift":  # along its normal, keeping everything else (the offset box of the Image card)
                shift = float(request["distance"])
                if not math.isfinite(shift):
                    raise RequestError("The offset must be a number")
                n = entry["plane"]["normal"]
                norm = math.sqrt(sum(c * c for c in n)) or 1.0
                origin = [entry["plane"]["origin"][k] + shift * n[k] / norm for k in range(3)]
                entries[entries.index(entry)] = {**entry, "plane": {**entry["plane"], "origin": origin}}
            elif kind == "image_opacity":
                value = float(request["opacity"])
                if not math.isfinite(value):
                    raise RequestError("The opacity must be a number")
                entry["opacity"] = min(1.0, max(images.MIN_OPACITY, value))
            elif kind == "image_flip":
                entries[entries.index(entry)] = images.flipped(entry, str(request.get("axis")))
            elif kind == "image_scale":
                first, second = (tuple(float(c) for c in request[k][:2]) for k in ("first", "second"))
                entries[entries.index(entry)] = images.scaled(entry, first, second, float(request["distance"]))
            else:  # image_duplicate
                twin = copy.deepcopy(entry)
                twin["id"] = document.new_image_id()
                twin["name"] = f"{entry['name']} copy"[:80]
                entries.insert(entries.index(entry) + 1, twin)
                extra["imageId"] = twin["id"]
            if kind in ("image_place", "image_shift", "image_scale"):
                moved = next(e for e in entries if e["id"] == entry["id"])
                sketches = self._carried_sketches(document, moved, old_plane, old_width)
        except images.ImageError as e:
            raise RequestError(str(e)) from e
        except (KeyError, IndexError, ValueError, TypeError) as e:
            raise RequestError(f"Malformed image request: {e!r}") from e
        target = document.set_images(entries, sketches)
        self._autosave()
        return self._mesh_reply(target, {}, preview=False, **extra)

    @staticmethod
    def _carried_sketches(document, moved: dict, old_plane: dict, old_width: float) -> list[dict] | None:
        """The kept sketches with those attached to the picture carried to where it is now (None when none are attached)."""
        sketches = document.sketches
        if not any(s.get("attached_image") == moved["id"] for s in sketches):
            return None
        return imageattach.follow(sketches, moved["id"], old_plane, moved["plane"], moved["width"] / old_width)

    def _sketch_detach(self, request: dict) -> bytes:
        """Let a sketch go from the picture it is attached to: it stays where it is and no longer follows the picture."""
        document = self._require_document()
        try:
            sketch_id = int(request["sketch_id"])
        except (KeyError, ValueError, TypeError) as e:
            raise RequestError("Malformed sketch request") from e
        sketches = document.sketches
        if not any(s["id"] == sketch_id and "attached_image" in s for s in sketches):
            raise RequestError("That sketch is not attached to an image")
        target = document.set_sketches(imageattach.detached(sketches, sketch_id=sketch_id))
        self._autosave()
        return self._mesh_reply(target, {}, preview=False)

    def _image_move(self, request: dict):
        """Turn and shift a picture as a whole (its plane moves), the way a kept sketch moves (see _sketch_move). Without
        `commit` it only answers with the plane and the move handles for the values, to show the move before it is made."""
        document = self._require_document()
        entries = document.image_list()
        entry = self._image_entry(entries, request)
        try:
            values = sketchmove.move_values(request.get("params") or {})
            content = images.content_of(entry)
            plane = sketchmove.moved_plane(content, values)
        except (TypeError, ValueError, KeyError) as e:
            raise RequestError(f"Malformed image move: {e!r}") from e
        if not request.get("commit"):
            return {"image_id": entry["id"], "plane": plane, "handles": sketchmove.handles_for(content, values)}
        extra = {}
        sketches = None
        if values.get("copy", 0.0) >= 0.5:  # Apply to Copy: the original stays and a duplicate takes the move
            twin = {**copy.deepcopy(entry), "id": document.new_image_id(), "name": f"{entry['name']} copy"[:80], "plane": plane}
            entries.insert(entries.index(entry) + 1, twin)
            extra["imageId"] = twin["id"]
        else:
            old_plane, old_width = entry["plane"], entry["width"]
            entry["plane"] = plane
            sketches = self._carried_sketches(document, entry, old_plane, old_width)
        target = document.set_images(entries, sketches)
        self._autosave()
        return self._mesh_reply(target, {}, preview=False, **extra)
