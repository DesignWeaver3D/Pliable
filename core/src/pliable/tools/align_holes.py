"""The Align holes / bosses tool."""

from ..feature_finder import selected_walls
from ..shared.hole_groups import _HoleGroup
from ..tools import Accepts, Param, register


@register
class AlignHoles(_HoleGroup):
    """Match the position of every selected hole to the first selected one along an axis (Figma-style align)."""

    id = "align_holes"
    label = "Align holes / bosses"
    description = "Lines up holes or bosses so their centers match the first one you selected, along the chosen axis (0 = X, 1 = Y, 2 = Z). Select two or more round faces."
    accepts = Accepts(faces=(2, None))

    def reference_face_ids(self, topology, selection):
        return list(selection.faces[:1])  # the first hole stays where it is
    params = [Param("axis", "number", 0)]

    def run(self, topology, selection, values, preview):
        axis = self._axis(values)
        holes = selected_walls(topology, selection)
        reference = self._centre(holes[0], axis)
        return self._shift(topology, holes, [reference - self._centre(h, axis) for h in holes], axis)
