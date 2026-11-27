"""The Move/Rotate/Scale tool: one tool and one gizmo (move arrows, turn arcs and scale cubes) that scales, then turns, then moves, about the body's center."""

import math

from OCP.TopLoc import TopLoc_Location
from OCP.gp import gp_Ax1, gp_Dir, gp_Trsf, gp_Vec

from ..mergememo import merge_remembering
from ..mergescope import changed_solids, merge_settled
from OCP.BRepBuilderAPI import BRepBuilderAPI_Copy, BRepBuilderAPI_Transform
from OCP.gp import gp_Pnt

from ..ops import MIN_DISTANCE, OperationError, OpResult, solids_of
from ..shared.bodies import _body_bounds, _body_centre, _compound_of, _on_bodies, _unlocked_shape
from ..shared.solids import finish
from ..tools import Accepts, Handle, Param, register, Tool
from .move_edge import edge_handles, edge_run
from .scale_body import LIMITS, _scale_axes


TURN_SPAN = 80.0  # the width of a turn arc in degrees: 5 degrees clear of each of the two axes it lies between


SCALE_CUBE_PX = 115.0  # an axis scale cube sits this many pixels from the center, on the side opposite its move arrow, clear of the 80 pixel turn arcs (see gizmostyle.ts)
SCALE_PARAMS = ("sx", "sy", "sz", "su")


def turn_and_shift(centre, offset, angles, factor=1.0) -> gp_Trsf:
    """Scale about `centre` by `factor`, then turn about it by the angles (degrees) about X, then Y, then Z, then shift by `offset`."""
    total = gp_Trsf()
    total.SetTranslation(offset)
    for axis_index in (2, 1, 0):  # Multiply puts the later factor first, so this applies X, then Y, then Z
        if abs(angles[axis_index]) < 1e-9:
            continue
        turn = gp_Trsf()
        turn.SetRotation(gp_Ax1(centre, gp_Dir(*(1.0 if k == axis_index else 0.0 for k in range(3)))), math.radians(angles[axis_index]))
        total.Multiply(turn)
    if factor != 1.0:
        scale = gp_Trsf()
        scale.SetScale(centre, factor)
        total.Multiply(scale)  # the factor applied last by Multiply is the first applied: scale, then turn, then shift
    return total


def scale_factors(values) -> tuple[float, float, float]:
    """The factor along each world axis: each axis's own, times the all-axes one."""
    su = values.get("su", 1.0)
    factors = tuple(values.get(n, 1.0) * su for n in ("sx", "sy", "sz"))
    if any(f < 1e-3 or f > 1e3 for f in factors):
        raise OperationError(LIMITS)
    return factors


def pivot_of(lo, hi, values) -> list:
    """The point the gizmo is centered on and the scale and turn are about: the picked base point (pivot 1, at px, py, pz), else the middle of the box `lo`..`hi`."""
    if values.get("pivot", 0.0) >= 0.5:
        return [values["px"], values["py"], values["pz"]]
    return [(a + b) / 2 for a, b in zip(lo, hi)]


def move_handles(lo, hi, values, scale=True) -> list:
    """The move arrows, turn arcs and scale cubes for something whose box is `lo`..`hi`, at its current move, turn and scale."""
    centre = pivot_of(lo, hi, values)
    size = max(b - a for a, b in zip(lo, hi))
    now = (values["dx"], values["dy"], values["dz"])
    axes = ((1, 0, 0), (0, 1, 0), (0, 0, 1))
    # Every part of the gizmo (arrows, arcs and cubes) is centered on the pivot, where it now is; the view gives each its own fixed screen distance from there.
    out = [
        Handle(name, f"Move along {label}", tuple(centre[k] + now[k] for k in range(3)), axes[i], kind="move")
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
    if not scale:
        return out  # a kept sketch is only moved and turned
    # The scale cubes, on the side of each axis opposite its move arrow (the negative side), and one for all axes on the center. The view keeps each at a fixed
    # distance from the center (`radial`), so the nominal distance here only sets the factor per unit of travel until the view refits it.
    near = max(size * 0.75, 8.0)
    for i, (name, label) in enumerate((("sx", "X"), ("sy", "Y"), ("sz", "Z"))):
        back = tuple(-a for a in axes[i])
        out.append(Handle(name, f"Scale {label}", tuple(here[k] + back[k] * near for k in range(3)), back, scale=1 / near, min=1e-3, max=1e3, unit="x", kind="scale", radial=(*here, SCALE_CUBE_PX)))
    diagonal = (1.0, 1.0, 1.0)
    out.append(Handle("su", "Scale all", tuple(here), diagonal, scale=1 / near, min=1e-3, max=1e3, unit="x", kind="scale", radial=(*here, 0.0)))
    return out


def _as_copies(topology, placed) -> OpResult:
    """Apply to "Copy": every body the change reached stays as it was and a new, separate body with the change is added after the others (not merged with what it overlaps)."""
    original, changed = solids_of(topology.shape), solids_of(placed)
    copies = [(BRepBuilderAPI_Copy(new, True).Shape(), index) for index, (old, new) in enumerate(zip(original, changed)) if len(original) == len(changed) and not new.IsSame(old)]
    result = OpResult(_compound_of(original + [solid for solid, _ in copies]), [])
    result.unified = True  # the originals are not touched, and the copies must not merge with them
    result.copies = copies
    return result


@register
class MoveBody(Tool):
    """Move, rotate and scale the selected solids (the whole model when nothing is selected): each is first scaled about its own center
    (by sx, sy and sz along the world axes, all times su), then turned about it by rx, ry and rz degrees (X, then Y, then Z), then shifted by (dx, dy, dz)."""

    id = "move_body"
    whole_model_needs_one_body = True
    keeps_body_order = True
    label = "Move/Rotate/Scale"
    description = (
        "Moves, turns and scales a whole solid in one step. Drag the arrows (or type distances) to move along X, Y and Z, drag the arcs (or type degrees) "
        "to turn about X, Y and Z through the body's center, and drag the cubes (or type factors) to scale along X, Y and Z or, with the center cube, in every direction (Shift or Ctrl+click adds cubes to scale several axes together); the scale is applied first, then the turn, then the move. A picked base point (Pick base point) becomes the center of the gizmo and the point the scale and the turn are about; without one it is each body's own center. Select bodies from the list, any face of the solid, or nothing to move the whole model. "
        "With edges selected it moves only the edges (the faces beside them follow): the gizmo sits at the edge middle with two arrows square to the edge and one arc between them that turns the arrows about the edge (Rotate X, which never moves the edge), snapping square to the faces beside the edge. Move X, Y and Z are the edge's world move; Rotate Y and Z and the scale factors are not used."
    )
    accepts = Accepts(faces=(0, None), edges=(0, None), bodies=(0, None))
    params = [Param("dx", "length"), Param("dy", "length"), Param("dz", "length"), Param("rx", "angle"), Param("ry", "angle"), Param("rz", "angle"), Param("sx", "number", 1), Param("sy", "number", 1), Param("sz", "number", 1), Param("su", "number", 1), Param("pivot", "number", 0), Param("px", "length"), Param("py", "length"), Param("pz", "length"), Param("copy", "number", 0)]
    move_vector = ("dx", "dy", "dz")

    starts_from = "selection"

    def exempt_owners(self, topology, selection, values):
        # A copy leaves every body as it is, so a locked body may be named (duplicating one is allowed); the original stays locked and unchanged.
        if values.get("copy", 0.0) >= 0.5 and not selection.edges:
            return {i for i, body in enumerate(topology.bodies.bodies) if body.locked}
        return set()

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
        factors = scale_factors(values)
        scaled = any(abs(f - 1.0) > 1e-12 for f in factors)
        if offset.Magnitude() < MIN_DISTANCE and all(abs(a) < 1e-9 for a in angles) and not scaled:
            return OpResult(topology.shape, [])
        uneven = not (factors[0] == factors[1] == factors[2])
        whole = []  # the middle of the bodies that move, not the locked ones; measured only when a move has no body center of its own

        pivot = gp_Pnt(values["px"], values["py"], values["pz"]) if values.get("pivot", 0.0) >= 0.5 else None  # a picked base point: every body scales and turns about it

        def middle(centre):
            if pivot is not None:
                return pivot
            if centre is None and not whole:
                whole.append(_body_centre(_unlocked_shape(topology)))
            return centre or whole[0]

        def move_trsf(centre):
            """Scale (the same in every direction only), then turn about `centre` (the body's own, else the whole model's) by rx, ry, rz in that order, then shift."""
            return turn_and_shift(middle(centre), offset, angles, factors[0] if scaled and not uneven else 1.0)

        def change(shape, centre=None):
            if scaled:
                # A scale changes the geometry, so the shape is rebuilt (a different factor on each axis rebuilds the surfaces as splines, as Scale body did)
                if uneven:
                    shape = _scale_axes(shape, factors, middle(centre))
                    return shape.Moved(TopLoc_Location(turn_and_shift(middle(centre), offset, angles)))
                return BRepBuilderAPI_Transform(shape, move_trsf(centre), True).Shape()
            # Placed, not copied: the shape keeps its geometry and its triangulation, and the move is its location (a move and
            # a turn are rigid, which a location can hold)
            return shape.Moved(TopLoc_Location(move_trsf(centre)))

        record: dict = {}
        placed = _on_bodies(topology, selection, change, pivot=True, trsf=None if uneven else move_trsf, record=record, centre_always=True)
        if values.get("copy", 0.0) >= 0.5:
            return _as_copies(topology, placed)
        if scaled:
            result = finish(placed)
            result.moved = record
            return result
        changed = changed_solids(topology, record)  # only the moved bodies are merged again, when the rest are known merged
        result = finish(placed, changed=changed) if changed is not None else merge_remembering(topology, placed, record, finish)
        result.moved = record
        result.merged = changed is not None or merge_settled(topology, result.shape)
        if result.merged:
            topology.merged = True  # a rigid move leaves the counts as they were: when the merge changed nothing, the model this started from was merged already, so the next preview or commit merges only its moved bodies
        return result
