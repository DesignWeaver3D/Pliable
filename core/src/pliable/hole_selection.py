"""What a selection means to the Hole Editor card: a place for a new hole, one hole, several holes, or something that is not a hole."""

from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.BRepTools import BRepTools
from OCP.GeomAbs import GeomAbs_Cylinder

from .hole_bore import bore_wall
from .feature_finder import find_feature
from .feature_remove import describe
from .holes import FULL_TURN
from .ops import OperationError, planar_normal


def _hole_faces(topology, face_id: int | None, edge_id: int | None) -> tuple[int, ...] | None:
    """The faces of the hole that a face or rim edge belongs to, or None when it is not part of a round hole."""
    found = find_feature(topology, face_id=face_id, edge_id=edge_id, reach=False)
    return tuple(found.faces) if found is not None and not found.is_boss else None


def _is_boss_wall(topology, face_id: int) -> bool:
    found = find_feature(topology, face_id=face_id, reach=False) if BRepAdaptor_Surface(topology.face(face_id)).GetType() == GeomAbs_Cylinder else None
    return found is not None and found.is_boss


def _whole_wall(topology, faces: tuple[int, ...]) -> int | None:
    """A face of the hole that is one whole round wall (what Thread and Fill take), or None when the wall is split."""
    for i in faces:
        face = topology.face(i)
        if BRepAdaptor_Surface(face).GetType() == GeomAbs_Cylinder:
            u0, u1, _, _ = BRepTools.UVBounds_s(face)
            if u1 - u0 >= FULL_TURN:
                return i
    return None


def _pick_kind(topology, selection) -> str:
    """How a single picked face sits in its hole: "wall" (one whole round wall), "cylinder" (part of a split wall or a step) or "other"."""
    if len(selection.faces) != 1 or selection.edges:
        return "other"
    face = topology.face(selection.faces[0])
    if BRepAdaptor_Surface(face).GetType() != GeomAbs_Cylinder:
        return "other"
    u0, u1, _, _ = BRepTools.UVBounds_s(face)
    return "wall" if u1 - u0 >= FULL_TURN else "cylinder"


def _detected(topology, selection, kind: str, count: int) -> str:
    """What the card shows before anything is done: the first picked hole or boss in words, or how many there are."""
    if count > 1:
        return f"{count} {'bosses' if kind == 'boss' else 'holes'}"
    found = find_feature(topology, face_id=selection.faces[0], reach=False) if selection.faces else None
    return describe(found) if found is not None else ""


def classify(topology, selection) -> dict:
    """{"kind": ...} where kind is "new" (one flat face: a place for a new hole), "hole" (one hole, picked by any of its faces, its rim or
    its center dot), "holes" (several holes, each picked by its round wall), "boss" (boss walls only, with their count) or "none" (empty, mixed or anything else).
    A single hole also reports "wall", a whole round wall of it (or null), "pick", how the picked face sits in it (Fill needs a round wall picked), and "thread",
    whether one picked face leads to a bore wall that Thread hole can cut (any face of the hole will do, a counterbore or countersink included)."""
    picks = [(i, None) for i in selection.faces] + [(None, e) for e in selection.edges]
    if not picks:
        return {"kind": "none"}
    found = [_hole_faces(topology, f, e) for f, e in picks]
    if all(h is not None for h in found):
        distinct = set(found)
        if len(distinct) == 1:
            threadable = len(selection.faces) == 1 and not selection.edges and bore_wall(topology, selection.faces[0]) is not None
            return {"kind": "hole", "wall": _whole_wall(topology, found[0]), "pick": _pick_kind(topology, selection), "thread": threadable, "detected": _detected(topology, selection, "hole", 1)}
        walls_only = not selection.edges and all(BRepAdaptor_Surface(topology.face(i)).GetType() == GeomAbs_Cylinder for i in selection.faces)
        return {"kind": "holes", "count": len(distinct), "detected": _detected(topology, selection, "hole", len(distinct))} if walls_only else {"kind": "none"}
    if selection.edges or any(h is not None for h in found):
        return {"kind": "none"}
    if len(picks) == 1 and planar_normal(topology.face(selection.faces[0])) is not None:
        return {"kind": "new"}
    if all(_is_boss_wall(topology, i) for i in selection.faces):
        walls = {tuple(find_feature(topology, face_id=i, reach=False).faces) for i in selection.faces}
        return {"kind": "boss", "count": len(walls), "detected": _detected(topology, selection, "boss", len(walls))}
    return {"kind": "none"}
