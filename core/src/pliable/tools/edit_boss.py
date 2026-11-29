"""The Boss Editor's form: resize and move one or several bosses together (diameter and position in one step)."""

from OCP.gp import gp_Vec

from ..feature_finder import selected_features
from ..ops import MIN_DISTANCE, OperationError, OpResult
from ..shared.hole_groups import _CylinderFaces, apply_holes
from ..shared.solids import finish
from ..tools import Accepts, Param, get_tool, register


@register
class EditBoss(_CylinderFaces):
    id = "edit_boss"
    label = "Edit boss"
    description = "Changes the diameter and the position of a boss together, keeping its height. Select its round face; a diameter of 0 leaves it unchanged."
    related = ("equal_radius",)
    accepts = Accepts(faces=(1, None))
    params = [Param("diameter", "length", 0.0), Param("dx", "length"), Param("dy", "length"), Param("dz", "length")]
    move_vector = ("dx", "dy", "dz")

    def applies(self, topology, selection):
        if not super().applies(topology, selection):
            return False
        try:
            return all(f.is_boss for f in selected_features(topology, selection))
        except OperationError:
            return False

    def handles(self, topology, selection, values):
        # The grips of Resize and of Move, on the first selected boss: the diameter grips and the three arrows together.
        return get_tool("resize_hole").handles(topology, selection, values) + get_tool("move_hole").handles(topology, selection, values)

    def run(self, topology, selection, values, preview):
        diameter = values["diameter"]
        if diameter < 0:
            raise OperationError("The diameter can't be negative")
        offset = gp_Vec(values["dx"], values["dy"], values["dz"])
        resize, move = diameter >= MIN_DISTANCE, offset.Magnitude() >= MIN_DISTANCE
        if not resize and not move:
            return OpResult(topology.shape, [topology.face(i) for i in selection.faces])
        features = selected_features(topology, selection)
        if not all(f.is_boss for f in features):
            raise OperationError("Select the round wall of a boss")
        walls = [f.wall for f in features]
        result = finish(apply_holes(topology.shape, walls, [(diameter / 2 if resize else None, offset if move else None)] * len(walls)))
        from ..holes import follow_cylinder

        for i in selection.faces:
            result.tracked_faces += follow_cylinder(result.shape, topology.face(i), offset if move else None, diameter / 2 if resize else None)
        return result
