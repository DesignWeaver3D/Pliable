"""The Move/Rotate tool."""

import math

from OCP.TopLoc import TopLoc_Location
from OCP.gp import gp_Ax1, gp_Dir, gp_Trsf, gp_Vec

from ..mergememo import merge_remembering
from ..mergescope import changed_solids, merge_settled
from ..ops import MIN_DISTANCE, OpResult
from ..shared.bodies import _body_bounds, _body_centre, _on_bodies, _unlocked_shape
from ..shared.solids import finish
from ..tools import Accepts, Handle, Param, register, Tool
from .move_edge import edge_handles, edge_run


TURN_SPAN = 80.0  # the width of a turn arc in degrees: 5 degrees clear of each of the two axes it lies between


def turn_and_shift(centre, offset, angles) -> gp_Trsf:
    """Turn about `centre` by the angles (degrees) about X, then Y, then Z, then shift by `offset`."""
    total = gp_Trsf()
    total.SetTranslation(offset)
    for axis_index in (2, 1, 0):  # Multiply puts the later factor first, so this applies X, then Y, then Z
        if abs(angles[axis_index]) < 1e-9:
            continue
        turn = gp_Trsf()
        turn.SetRotation(gp_Ax1(centre, gp_Dir(*(1.0 if k == axis_index else 0.0 for k in range(3)))), math.radians(angles[axis_index]))
        total.Multiply(turn)
    return total


def move_handles(lo, hi, values) -> list:
    """The move arrows and turn arcs for something whose box is `lo`..`hi`, at its current move and turn."""
    centre = [(a + b) / 2 for a, b in zip(lo, hi)]
    size = max(b - a for a, b in zip(lo, hi))
    margin = max(size * 0.1, 3.0)
    now = (values["dx"], values["dy"], values["dz"])
    axes = ((1, 0, 0), (0, 1, 0), (0, 0, 1))
    reach = [(hi[k] - lo[k]) / 2 + margin for k in range(3)]  # each arrow sticks out past its face of the body
    out = [
        Handle(name, f"Move along {label}", tuple(centre[k] + now[k] + axes[i][k] * reach[i] for k in range(3)), axes[i], kind="move")
        for i, (name, label) in enumerate((("dx", "X"), ("dy", "Y"), ("dz", "Z")))
    ]
    # One arc per axis about the body's (moved) center, in the plane square to the axis, on the side opposite the move arrows (the negative quadrant):
    # TURN_SPAN degrees wide, centered 225 degrees round from the plane's first axis, so TURN_GAP degrees clear of each axis it lies between. The view draws the
    # arc itself as the handle and drags it by the pointer's true angle about the axis (scale = degrees per unit, for typed values).
    here = [centre[k] + now[k] for k in range(3)]
    radius = max(math.sqrt(sum(((hi[k] - lo[k]) / 2) ** 2 for k in range(3))) * 1.15, 8.0)
    theta = math.radians(225)
    for i, name in enumerate(("rx", "ry", "rz")):
        u, v = (i + 1) % 3, (i + 2) % 3
        anchor, tangent = list(here), [0.0, 0.0, 0.0]
        anchor[u], anchor[v] = here[u] + radius * math.cos(theta), here[v] + radius * math.sin(theta)
        tangent[u], tangent[v] = -math.sin(theta), math.cos(theta)
        out.append(Handle(name, f"Rotate about {'XYZ'[i]}", tuple(anchor), tuple(tangent), scale=math.degrees(1 / radius), unit="°", axis=axes[i], ring=(*here, radius), arc=True, span=TURN_SPAN))
    return out


@register
class MoveBody(Tool):
    """Move and rotate the selected solids (the whole model when nothing is selected): each is first turned about its
    own center by rx, ry and rz degrees (X, then Y, then Z), then shifted by (dx, dy, dz)."""

    id = "move_body"
    whole_model_needs_one_body = True
    keeps_body_order = True
    label = "Move/Rotate"
    description = (
        "Moves and turns a whole solid in one step. Drag the arrows (or type distances) to move along X, Y and Z, and drag the arcs (or type degrees) "
        "to turn about X, Y and Z through the body's center; the turn is applied first, then the move. Select bodies from the list, any face of the solid, or nothing to move the whole model. "
        "With edges selected it moves only the edges (the faces beside them follow): the gizmo sits at the edge middle with two arrows square to the edge and one arc between them that turns the arrows about the edge (Rotate X, which never moves the edge), snapping square to the faces beside the edge. Move X, Y and Z are the edge's world move; Rotate Y and Z are not used."
    )
    accepts = Accepts(faces=(0, None), edges=(0, None), bodies=(0, None))
    params = [Param("dx", "length"), Param("dy", "length"), Param("dz", "length"), Param("rx", "angle"), Param("ry", "angle"), Param("rz", "angle")]
    move_vector = ("dx", "dy", "dz")

    starts_from = "selection"

    def handles(self, topology, selection, values):
        if selection.edges:
            return edge_handles(topology, selection, values)
        lo, hi = _body_bounds(topology, selection)
        return move_handles(lo, hi, values)

    def run(self, topology, selection, values, preview):
        if selection.edges:
            return edge_run(topology, selection, values)  # the turn angles turn the gizmo, not the geometry
        offset = gp_Vec(values["dx"], values["dy"], values["dz"])
        angles = [values[n] for n in ("rx", "ry", "rz")]
        if offset.Magnitude() < MIN_DISTANCE and all(abs(a) < 1e-9 for a in angles):
            return OpResult(topology.shape, [])
        whole = []  # the middle of the bodies that move, not the locked ones; measured only when a move has no body center of its own

        def move_trsf(centre):
            """Turn about `centre` (the body's own, else the whole model's) by rx, ry, rz in that order, then shift."""
            if centre is None and not whole:
                whole.append(_body_centre(_unlocked_shape(topology)))
            return turn_and_shift(centre or whole[0], offset, angles)

        def change(shape, centre=None):
            # Placed, not copied: the shape keeps its geometry and its triangulation, and the move is its location (a move and
            # a turn are rigid, which a location can hold)
            return shape.Moved(TopLoc_Location(move_trsf(centre)))

        record: dict = {}
        placed = _on_bodies(topology, selection, change, pivot=True, trsf=move_trsf, record=record, centre_always=True)
        changed = changed_solids(topology, record)  # only the moved bodies are merged again, when the rest are known merged
        result = finish(placed, changed=changed) if changed is not None else merge_remembering(topology, placed, record, finish)
        result.moved = record
        result.merged = changed is not None or merge_settled(topology, result.shape)
        if result.merged:
            topology.merged = True  # a rigid move leaves the counts as they were: when the merge changed nothing, the model this started from was merged already, so the next preview or commit merges only its moved bodies
        return result
