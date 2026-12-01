"""Pinned dimensions: a distance between two flat faces that stays on screen after the selection is gone.

A pinned dimension is a plain dict stored with each document state, so it travels with undo and redo:

    {"id": 3, "value": 40.0, "anchor": [x, y, z], "ends": [{"origin": [x, y, z], "normal": [x, y, z]}, {...}]}

`anchor` is where the dimension is drawn from: an end of the edge it was pinned on, or the middle of its first face.

Each end is the plane of a flat face with the face's outward normal, not a face id: ids change with every edit, a
plane does not change until that face itself is moved. A pin only shows a value; it never stops an edit. After a tool
has run, `follow` finds every end again on the result: an end that moved takes the dimension with it and the value
changes, and a whole-body move carries the dimension along. A dimension whose end is gone, or cannot be told apart
from other faces that moved, is dropped with that edit (Undo brings it back).

The dicts are written to project and autosave files as they are (`from_json` checks them when a file is read).

Limits: planes are matched across the whole model (not per body); an end follows a moved face only when no other face
is left on its old plane; and only tool runs are followed (after another kind of change a dimension whose face is gone
is not drawn, and the next tool run drops it).
"""

from OCP.Bnd import Bnd_Box
from OCP.BRepAdaptor import BRepAdaptor_Curve, BRepAdaptor_Surface
from OCP.BRepBndLib import BRepBndLib
from OCP.TopAbs import TopAbs_FACE
from OCP.TopoDS import TopoDS
from OCP.gp import gp_Dir, gp_Pnt, gp_Trsf

from . import dimedit
from .ops import OperationError, OpResult, planar_normal
from .tools import Selection
from .topology import Topology

TOLERANCE = 1e-6

Vector = tuple[float, float, float]


def _dot(a, b) -> float:
    return sum(x * y for x, y in zip(a, b))


def _scaled(v, k: float) -> Vector:
    return (v[0] * k, v[1] * k, v[2] * k)


def _added(a, b) -> list[float]:
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]


def _same_vector(a, b) -> bool:
    return all(abs(x - y) < TOLERANCE for x, y in zip(a, b))


def _vector(value) -> list[float]:
    if not isinstance(value, list) or len(value) != 3:
        raise ValueError("a pinned dimension needs three numbers for a point or a direction")
    return [float(v) for v in value]


def from_json(data) -> list[dict]:
    """The pinned dimensions read from a file, checked; raises ValueError, KeyError or TypeError when they are damaged."""
    pinned = []
    for entry in data or []:
        ends = [{"origin": _vector(end["origin"]), "normal": _vector(end["normal"])} for end in entry["ends"]]
        if len(ends) != 2:
            raise ValueError("a pinned dimension has two ends")
        pinned.append({"id": int(entry["id"]), "value": float(entry["value"]), "anchor": _vector(entry["anchor"]), "ends": ends})
    if len({entry["id"] for entry in pinned}) != len(pinned):
        raise ValueError("two pinned dimensions share an id")
    return pinned


def end_of(face) -> dict:
    """The plane of a flat face as an end of a pinned dimension."""
    normal = planar_normal(face)
    if normal is None:
        raise OperationError("a pinned dimension needs flat faces")
    origin = BRepAdaptor_Surface(face).Plane().Location()
    return {"origin": [origin.X(), origin.Y(), origin.Z()], "normal": [normal.X(), normal.Y(), normal.Z()]}


def _offset(end: dict, face) -> float | None:
    """How far the plane of `face` lies from `end` along the end's normal, or None when it does not face the same way."""
    normal = planar_normal(face)
    if normal is None or _dot((normal.X(), normal.Y(), normal.Z()), end["normal"]) < 1 - TOLERANCE:
        return None
    at = BRepAdaptor_Surface(face).Plane().Location()
    return _dot((at.X() - end["origin"][0], at.Y() - end["origin"][1], at.Z() - end["origin"][2]), end["normal"])


def faces_on(topology: Topology, end: dict) -> list[int]:
    """Ids of the faces that lie on the plane of `end` and face the same way."""
    return [i for i, face in topology.faces() if (d := _offset(end, face)) is not None and abs(d) < TOLERANCE]


def distance(pinned: dict) -> float:
    a, b = pinned["ends"]
    return abs(_dot([q - p for p, q in zip(a["origin"], b["origin"])], a["normal"]))


def _end_faces(topology: Topology, selection: Selection) -> list[int]:
    """The two flat faces a selection's distance is measured between: two selected faces, or the faces at the ends of one straight edge."""
    if len(selection.faces) == 2 and not selection.edges:
        dimedit.plan(topology, selection, "face_distance")  # raises unless they are flat and parallel
        return list(selection.faces)
    if len(selection.edges) == 1 and not selection.faces:
        return [dimedit.plan(topology, selection, "edge_length", flip).selection["faces"][0] for flip in (False, True)]
    raise OperationError("only the distance between two flat faces, or the length of a straight edge, can be pinned")


def _anchor(topology: Topology, selection: Selection, first_face: int) -> Vector:
    """Where a new pinned dimension is drawn from: the start of the selected edge, else the middle of its first face."""
    if selection.edges:
        curve = BRepAdaptor_Curve(topology.edge(selection.edges[0]))
        at = curve.Value(curve.FirstParameter())
        return (at.X(), at.Y(), at.Z())
    return _centre(topology.face(first_face))


def make(topology: Topology, selection: Selection, pin_id: int) -> dict:
    """A pinned dimension for the selection at its present value."""
    faces = _end_faces(topology, selection)
    ends = [end_of(topology.face(i)) for i in faces]
    pinned = {"id": pin_id, "value": 0.0, "anchor": list(_anchor(topology, selection, faces[0])), "ends": ends}
    pinned["value"] = distance(pinned)
    return pinned


def matching(topology: Topology, selection: Selection, pinned: list[dict]) -> int | None:
    """The id of the pinned dimension that measures the same two planes as the selection, or None."""
    try:
        ends = [end_of(topology.face(i)) for i in _end_faces(topology, selection)]
    except OperationError:
        return None
    for entry in pinned:
        for mine in (ends, ends[::-1]):
            if all(_same_plane(a, b) for a, b in zip(mine, entry["ends"])):
                return entry["id"]
    return None


def _same_plane(a: dict, b: dict) -> bool:
    return _dot(a["normal"], b["normal"]) > 1 - TOLERANCE and abs(_dot([q - p for p, q in zip(a["origin"], b["origin"])], a["normal"])) < TOLERANCE


def intact(topology: Topology, pinned: dict) -> bool:
    """True when both ends are found on the model."""
    return all(faces_on(topology, end) for end in pinned["ends"])


def _centre(face) -> Vector:
    box = Bnd_Box()
    BRepBndLib.AddOptimal_s(face, box, False, False)
    lo, hi = box.CornerMin(), box.CornerMax()
    return ((lo.X() + hi.X()) / 2, (lo.Y() + hi.Y()) / 2, (lo.Z() + hi.Z()) / 2)


def describe(topology: Topology, pinned: dict) -> dict:
    """The pinned dimension for the page: its id, its value, whether both ends are found, and the two points to draw it between."""
    a, b = pinned["ends"]
    anchor = pinned["anchor"]
    start = _added(anchor, _scaled(a["normal"], _dot([q - p for p, q in zip(anchor, a["origin"])], a["normal"])))  # the anchor, on the first plane
    gap = _dot([q - p for p, q in zip(start, b["origin"])], a["normal"])
    return {"id": pinned["id"], "value": pinned["value"], "intact": intact(topology, pinned), "points": [start, _added(start, _scaled(a["normal"], gap))]}


def _transformed(end: dict, trsf: gp_Trsf) -> dict:
    origin = gp_Pnt(*end["origin"]).Transformed(trsf)
    normal = gp_Dir(*end["normal"]).Transformed(trsf)
    return {"origin": [origin.X(), origin.Y(), origin.Z()], "normal": [normal.X(), normal.Y(), normal.Z()]}


def _carried(after: Topology, pinned: dict, moved: dict) -> dict:
    """`pinned` after a whole-body move: its ends moved with the body that carries them, when they are found there."""
    for trsf in moved.values():
        anchor = gp_Pnt(*pinned["anchor"]).Transformed(trsf)
        candidate = {**pinned, "anchor": [anchor.X(), anchor.Y(), anchor.Z()], "ends": [_transformed(end, trsf) for end in pinned["ends"]]}
        if intact(after, candidate):
            return candidate
    return pinned


def _faces(shapes: list) -> list:
    """The faces among tracked shapes, as faces (a tool may hand them over as plain shapes)."""
    return [TopoDS.Face(shape) for shape in shapes if shape.ShapeType() == TopAbs_FACE]


def _new_offsets(before: Topology, faces: list, end: dict) -> set[float]:
    """Offsets along the end's normal of the planes among `faces` that no face of `before` lay on."""
    old = {round(d, 6) for _, face in before.faces() if (d := _offset(end, face)) is not None}
    return {round(d, 6) for face in faces if (d := _offset(end, face)) is not None} - old


def _new_planes(before: Topology, after: Topology, tracked: list, end: dict) -> set[float]:
    """Where a missing end may have gone: the offsets of the new planes among the faces the tool tracked, else among
    all faces of the result. One offset is the answer; none means the face is gone; several cannot be told apart."""
    for faces in (_faces(tracked), [face for _, face in after.faces()]):
        offsets = _new_offsets(before, faces, end)
        if offsets:
            return offsets
    return set()


def _moved_end(end: dict, move: Vector) -> dict:
    return {"origin": _added(end["origin"], move), "normal": list(end["normal"])}


def _shifted(pinned: dict, moves: list[Vector]) -> dict:
    """`pinned` with each end moved by its vector; the anchor goes with the first end."""
    return {**pinned, "anchor": _added(pinned["anchor"], moves[0]), "ends": [_moved_end(end, move) for end, move in zip(pinned["ends"], moves)]}


def _shift(before: Topology, after: Topology, tracked: list, end: dict) -> float | None:
    """How far `end` moved along its normal (0 when a face is still found on it); None when it is gone or cannot be traced."""
    if faces_on(after, end):
        return 0.0
    offsets = _new_planes(before, after, tracked, end)
    return offsets.pop() if len(offsets) == 1 else None


def _settled(before: Topology, after: Topology, tracked: list, pinned: dict) -> dict | None:
    """One pinned dimension on the result, with its ends where they are now and the value between them; None when an end is lost."""
    shifts = [_shift(before, after, tracked, end) for end in pinned["ends"]]
    if any(shift is None for shift in shifts):
        return None
    moved = _shifted(pinned, [_scaled(end["normal"], shift) for end, shift in zip(pinned["ends"], shifts)])
    return {**moved, "value": distance(moved)}


def follow(before: Topology, after: Topology, result: OpResult, pinned: list[dict]) -> list[dict]:
    """The pinned dimensions as they are on a tool's result (`after`): each follows its faces and takes the new value.

    A whole-body move carries a dimension along. One whose end is gone from the result, cannot be traced on it, or was
    already missing before the tool ran, is left out."""
    tracked = list(result.tracked_faces)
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
