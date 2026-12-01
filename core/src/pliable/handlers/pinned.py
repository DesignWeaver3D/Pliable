"""Session methods for pinned dimensions: pinning the dimension of a selection so it stays on screen, and removing a pin."""

from .. import pinneddims
from ..tools import Selection
from .common import RequestError


class PinnedHandlers:
    """Session methods for pinned dimensions: pinning the dimension of a selection so it stays on screen, and removing a pin."""

    def _pin_edit(self, request: dict, kind: str) -> bytes:
        """Pin the dimension of the selection (two flat faces, or a straight edge), or remove a pinned dimension by id."""
        document = self._require_document()
        entries = document.pinned_list()
        if kind == "pin_remove":
            remaining = [e for e in entries if e["id"] != request.get("pin_id")]
            if len(remaining) == len(entries):
                raise RequestError("No such pinned dimension")
            entries = remaining
        else:
            topology = document.current
            selection = Selection.from_json(request.get("selection"))
            if pinneddims.matching(topology, selection, entries) is not None:
                raise RequestError("This dimension is already pinned")
            entries.append(pinneddims.make(topology, selection, document.new_pin_id()))
        target = document.set_pinned(entries)
        self._autosave()
        return self._mesh_reply(target, {}, preview=False)
