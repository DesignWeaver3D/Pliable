"""Pinned dimensions: a measured dimension that stays on screen after the selection is gone.

A pinned dimension is a plain dict stored with each document state, so it travels with undo and redo:

    {"id": 3, "kind": "distance", "value": 40.0, "anchor": [x, y, z], "ends": [reference, ...]}

`kind` says what is measured between the references in `ends` (see pinrefs.py for a reference):

    distance     two planes: the distance between two flat faces, or the length of a straight edge between them
    diameter     one axis: the diameter of a whole round wall (a hole or boss)
    radius       one axis: the radius of a part of one (a fillet)
    centres      two axes: the distance between the centers of two holes or bosses
    centre_face  an axis and a plane: the distance from the center of a hole or boss to a flat face

`anchor` is where a distance is drawn from: an end of the edge it was pinned on, or the middle of its first face.

A pin only shows a value; it never stops an edit. After a tool has run, `follow` finds every reference again on the
result and the dimension takes the new value; a whole-body move carries it along. A dimension with a reference that is
gone, or cannot be told apart from other faces that changed, is dropped with that edit (Undo brings it back).

The dicts are written to project and autosave files as they are (`from_json` checks them when a file is read; an entry
without a kind is a distance).

Limits: references are matched across the whole model (not per body); a plane follows a moved face only when no other
face is left on it; and only tool runs are followed (after another kind of change a dimension whose face is gone is
not drawn, and the next tool run drops it).
"""

from OCP.Bnd import Bnd_Box
from OCP.BRepAdaptor import BRepAdaptor_Curve, BRepAdaptor_Surface
from OCP.BRepBndLib import BRepBndLib
from OCP.BRepTools import BRepTools
from OCP.GeomAbs import GeomAbs_Circle, GeomAbs_Line
from OCP.TopAbs import TopAbs_FACE
from OCP.TopoDS import TopoDS
from OCP.gp import gp_Pnt

from . import dimedit, pinrefs
from .measure import _cylinder_dims
from .ops import OperationError, OpResult
from .pinrefs import added, between, dot, length, scaled
from .tools import Selection
from .topology import Topology

TOLERANCE = 1e-6
SHAPES = {"distance": ("plane", "plane"), "diameter": ("axis",), "radius": ("axis",), "centres": ("axis", "axis"), "centre_face": ("axis", "plane")}
DRAWN = {"distance": "linear", "diameter": "diameter", "radius": "radius", "centres": "linear", "centre_face": "linear"}  # the kind of measured dimension each is shown as
NOT_PINNABLE = "this dimension cannot be pinned: only a distance between flat faces, a straight edge's length, a diameter, a fillet radius, or a distance from a hole's center"


def _shape_of(ends: list[dict]) -> tuple:
    return tuple("axis" if pinrefs.is_axis(end) else "plane" for end in ends)


def from_json(data) -> list[dict]:
    """The pinned dimensions read from a file, checked; raises ValueError, KeyError or TypeError when they are damaged."""
    pinned = []
    for entry in data or []:
        kind = str(entry.get("kind", "distance"))
        ends = [pinrefs.from_json(end) for end in entry["ends"]]
        if _shape_of(ends) != SHAPES[kind]:
            raise ValueError("a pinned dimension's ends do not fit its kind")
        pinned.append({"id": int(entry["id"]), "kind": kind, "value": float(entry["value"]), "anchor": pinrefs.vector(entry["anchor"]), "ends": ends})
    if len({entry["id"] for entry in pinned}) != len(pinned):
        raise ValueError("two pinned dimensions share an id")
    return pinned


def value_of(pinned: dict) -> float:
    """What the dimension measures now, from its references alone."""
    ends = pinned["ends"]
    if pinned["kind"] == "diameter":
        return 2 * ends[0]["radius"]
    if pinned["kind"] == "radius":
        return ends[0]["radius"]
    if pinned["kind"] == "centres":
        return length(between(ends[0]["origin"], ends[1]["origin"]))
    plane = ends[1]  # distance: plane to plane; centre_face: center to plane
    return abs(dot(between(plane["origin"], ends[0]["origin"]), plane["normal"]))


def _centre(face) -> list[float]:
    box = Bnd_Box()
    BRepBndLib.AddOptimal_s(face, box, False, False)
    lo, hi = box.CornerMin(), box.CornerMax()
    return [(lo.X() + hi.X()) / 2, (lo.Y() + hi.Y()) / 2, (lo.Z() + hi.Z()) / 2]


def _edge_ends(topology: Topology, selection: Selection) -> tuple[str, list[dict], list[float]]:
    """Kind, references and anchor for one selected edge: a straight edge between two flat faces, or the rim of a round wall."""
    edge = topology.edge(selection.edges[0])
    curve = BRepAdaptor_Curve(edge)
    if curve.GetType() == GeomAbs_Line:
        faces = [dimedit.plan(topology, selection, "edge_length", flip).selection["faces"][0] for flip in (False, True)]
        start = curve.Value(curve.FirstParameter())
        return "distance", [pinrefs.plane_of(topology.face(i)) for i in faces], [start.X(), start.Y(), start.Z()]
    if curve.GetType() == GeomAbs_Circle:
        walls = [axis for face in topology.edge_faces(edge) if (axis := pinrefs.axis_of(face)) is not None and abs(axis["radius"] - curve.Circle().Radius()) < TOLERANCE]
        if len(walls) == 1:
            return ("diameter" if walls[0]["full"] else "radius"), walls, walls[0]["origin"]
    raise OperationError(NOT_PINNABLE)


def _face_ends(topology: Topology, selection: Selection) -> tuple[str, list[dict], list[float]]:
    """Kind, references and anchor for one or two selected faces."""
    faces = [topology.face(i) for i in selection.faces]
    axes = [pinrefs.axis_of(face) for face in faces]
    if len(faces) == 1 and axes[0] is not None:
        return ("diameter" if axes[0]["full"] else "radius"), axes, axes[0]["origin"]
    if len(faces) == 2 and all(axis is not None and axis["full"] for axis in axes):
        return "centres", axes, axes[0]["origin"]
    if len(faces) == 2 and any(axis is not None and axis["full"] for axis in axes) and any(axis is None for axis in axes):
        round_one, flat = (0, 1) if axes[0] is not None else (1, 0)
        return "centre_face", [axes[round_one], pinrefs.plane_of(faces[flat])], axes[round_one]["origin"]
    if len(faces) == 2 and all(axis is None for axis in axes):
        dimedit.plan(topology, selection, "face_distance")  # raises unless they are flat and parallel
        return "distance", [pinrefs.plane_of(face) for face in faces], _centre(faces[0])
    raise OperationError(NOT_PINNABLE)


def make(topology: Topology, selection: Selection, pin_id: int) -> dict:
    """A pinned dimension for the selection at its present value; OperationError when the selection has none that can be pinned."""
    if selection.vertices or selection.bodies or bool(selection.faces) == bool(selection.edges) or len(selection.edges) > 1 or len(selection.faces) > 2:
        raise OperationError(NOT_PINNABLE)
    kind, ends, anchor = _edge_ends(topology, selection) if selection.edges else _face_ends(topology, selection)
    pinned = {"id": pin_id, "kind": kind, "value": 0.0, "anchor": list(anchor), "ends": ends}
    pinned["value"] = value_of(pinned)
    return pinned


def _same(a: dict, b: dict) -> bool:
    """True when two pinned dimensions measure the same thing between the same references, in either order."""
    if a["kind"] != b["kind"]:
        return False
    return any(all(pinrefs.same(x, y) for x, y in zip(ends, b["ends"])) for ends in (a["ends"], a["ends"][::-1]))


def matching(topology: Topology, selection: Selection, pinned: list[dict]) -> int | None:
    """The id of the pinned dimension that measures what the selection's dimension does, or None."""
    try:
        mine = make(topology, selection, 0)
    except OperationError:
        return None
    return next((entry["id"] for entry in pinned if _same(mine, entry)), None)


def mark_measured(topology: Topology, selection: Selection, dimensions: list[dict], pinned: list[dict]) -> None:
    """Mark the measured dimension of a selection that can be pinned (`pinnable`), with the id of its pin when it has one (`pinned`), in place."""
    try:
        mine = make(topology, selection, 0)
    except OperationError:
        return
    for dim in dimensions:
        if dim["kind"] == DRAWN[mine["kind"]] and len(dim["points"]) == 2 and abs(length(between(*dim["points"])) - mine["value"]) < TOLERANCE:
            dim["pinnable"] = True
            dim["pinned"] = next((entry["id"] for entry in pinned if _same(mine, entry)), None)
            return


def intact(topology: Topology, pinned: dict) -> bool:
    """True when every reference is found on the model."""
    return all(pinrefs.found(topology, end) for end in pinned["ends"])


def _round_points(topology: Topology, axis: dict) -> list[list[float]]:
    """The two points a diameter or radius is drawn between, on the round face itself."""
    face = pinrefs.nearest_face(topology, axis)
    surface = BRepAdaptor_Surface(face)
    return _cylinder_dims(surface, surface.Cylinder(), not axis["full"], *BRepTools.UVBounds_s(face))[0]["points"]


def _points(topology: Topology, pinned: dict) -> list[list[float]]:
    """The two points to draw the dimension between."""
    ends = pinned["ends"]
    if pinned["kind"] in ("diameter", "radius"):
        return _round_points(topology, ends[0])
    if pinned["kind"] == "centres":
        return [ends[0]["origin"], ends[1]["origin"]]
    if pinned["kind"] == "centre_face":
        centre, plane = ends[0]["origin"], ends[1]
        return [centre, added(centre, scaled(plane["normal"], -dot(between(plane["origin"], centre), plane["normal"])))]
    a, b = ends
    start = added(pinned["anchor"], scaled(a["normal"], dot(between(pinned["anchor"], a["origin"]), a["normal"])))  # the anchor, on the first plane
    return [start, added(start, scaled(a["normal"], dot(between(start, b["origin"]), a["normal"])))]


def describe(topology: Topology, pinned: dict) -> dict:
    """The pinned dimension for the page: its id, kind and value, whether its references are found, and the two points to draw it between."""
    found = intact(topology, pinned)
    return {"id": pinned["id"], "kind": pinned["kind"], "value": pinned["value"], "intact": found, "points": _points(topology, pinned) if found else []}


def _carried(after: Topology, pinned: dict, moved: dict) -> dict:
    """`pinned` after a whole-body move: its references moved with the body that carries them, when they are found there."""
    for trsf in moved.values():
        anchor = gp_Pnt(*pinned["anchor"]).Transformed(trsf)
        candidate = {**pinned, "anchor": [anchor.X(), anchor.Y(), anchor.Z()], "ends": [pinrefs.transformed(end, trsf) for end in pinned["ends"]]}
        if intact(after, candidate):
            return candidate
    return pinned


def _faces(shapes: list) -> list:
    """The faces among tracked shapes, as faces (a tool may hand them over as plain shapes)."""
    return [TopoDS.Face(shape) for shape in shapes if shape.ShapeType() == TopAbs_FACE]


def _settled(before: Topology, after: Topology, tracked: list, pinned: dict) -> dict | None:
    """One pinned dimension on the result, with its references where they are now and the value between them; None when one is lost."""
    ends = [pinrefs.followed(before, after, tracked, end) for end in pinned["ends"]]
    if any(end is None for end in ends):
        return None
    anchor = added(pinned["anchor"], between(pinned["ends"][0]["origin"], ends[0]["origin"]))  # the anchor goes with the first reference
    moved = {**pinned, "anchor": anchor, "ends": ends}
    return {**moved, "value": value_of(moved)}


def follow(before: Topology, after: Topology, result: OpResult, pinned: list[dict]) -> list[dict]:
    """The pinned dimensions as they are on a tool's result (`after`): each follows its faces and takes the new value.

    A whole-body move carries a dimension along. One with a reference that is gone from the result, cannot be traced on
    it, or was already missing before the tool ran, is left out."""
    tracked = _faces(list(result.tracked_faces))
    held = []
    for entry in pinned:
        if not intact(before, entry):
            continue
        carried = _carried(after, entry, result.moved) if result.moved else entry
        settled = _settled(before, after, tracked, carried)
        if settled is not None:
            held.append(settled)
    return held


def dropped_note(count: int) -> str:
    """The status line's note for pinned dimensions an edit left behind; empty when there are none."""
    if count <= 0:
        return ""
    return "1 pinned dimension was removed with its face." if count == 1 else f"{count} pinned dimensions were removed with their faces."
