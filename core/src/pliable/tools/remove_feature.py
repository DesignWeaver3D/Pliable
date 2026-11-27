"""The Remove action of the Hole Editor and the Boss Editor: fills a whole hole, or cuts a whole boss back flush."""

from ..feature_finder import find_feature
from ..feature_remove import removal_solid
from ..ops import OperationError
from ..shared.solids import _combine, _compound, finish
from ..tools import Accepts, Tool, register

NOT_A_FEATURE = "Select a face of a hole or boss"


def features_of_faces(topology, selection) -> list:
    """The distinct holes and bosses the selected faces belong to; raises when a face belongs to none."""
    found, seen = [], set()
    for i in selection.faces:
        feature = find_feature(topology, face_id=i, reach=False)
        if feature is None:
            raise OperationError(NOT_A_FEATURE)
        key = frozenset(feature.faces)
        if key not in seen:
            seen.add(key)
            found.append(feature)
    return found


@register
class RemoveFeature(Tool):
    id = "remove_feature"
    label = "Remove hole / boss"
    description = "Fills a whole hole (its counterbore and countersink too) or cuts a whole boss back flush. Select any face of it."
    accepts = Accepts(faces=(1, None))
    scope_to_bodies = True

    def applies(self, topology, selection):
        try:
            return bool(features_of_faces(topology, selection))
        except OperationError:
            return False

    def refusal(self, topology, selection):
        return NOT_A_FEATURE if self.accepts.matches(selection) else None

    def run(self, topology, selection, values, preview):
        shape = topology.shape
        features = features_of_faces(topology, selection)
        for boss in (False, True):
            solids = [removal_solid(f) for f in features if f.is_boss == boss]
            if solids:
                shape = _combine(shape, _compound(solids), fuse=not boss)
        return finish(shape)
