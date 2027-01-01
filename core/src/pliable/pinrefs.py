"""References a pinned dimension measures from: the plane of a flat face, or the axis of a round one, found again after edits.

A reference is a plain dict, never a face id (ids change with every edit):

    plane: {"origin": [x, y, z], "normal": [x, y, z]}           the face's plane with its outward normal
    axis:  {"type": "axis", "origin": [x, y, z], "direction": [x, y, z], "radius": r, "full": bool}

An axis is the axis of a cylinder face; `origin` is the middle of the face along it (the center of a hole or boss), and
`full` tells a whole round wall (a hole or boss) from a part of one (a fillet).

`found` gives the faces a reference lies on; `followed` gives the reference as it is after a tool has run, or None when
its face is gone or cannot be told apart from others that changed.
"""

import math

from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.BRepTools import BRepTools
from OCP.GeomAbs import GeomAbs_Cylinder
from OCP.gp import gp_Dir, gp_Pnt, gp_Trsf, gp_Vec

from .ops import OperationError, planar_normal
from .topology import Topology

TOLERANCE = 1e-6


def dot(a, b) -> float:
    return sum(x * y for x, y in zip(a, b))


def scaled(v, k: float) -> list[float]:
    return [v[0] * k, v[1] * k, v[2] * k]


def added(a, b) -> list[float]:
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]


def between(a, b) -> list[float]:
    """The vector from `a` to `b`."""
    return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]


def length(v) -> float:
    return math.sqrt(dot(v, v))


def _xyz(p) -> list[float]:
    return [p.X(), p.Y(), p.Z()]


def is_axis(ref: dict) -> bool:
    return ref.get("type") == "axis"


def plane_of(face) -> dict:
    """The plane of a flat face as a reference."""
    normal = planar_normal(face)
    if normal is None:
        raise OperationError("this dimension needs a flat face")
    return {"origin": _xyz(BRepAdaptor_Surface(face).Plane().Location()), "normal": _xyz(normal)}


def axis_of(face) -> dict | None:
    """The axis of a cylinder face as a reference, or None for any other face."""
    surface = BRepAdaptor_Surface(face)
    if surface.GetType() != GeomAbs_Cylinder:
        return None
    u0, u1, v0, v1 = BRepTools.UVBounds_s(face)
    cylinder = surface.Cylinder()
    axis = cylinder.Axis()
    middle = axis.Location().Translated(gp_Vec(axis.Direction()).Multiplied((v0 + v1) / 2))
    return {"type": "axis", "origin": _xyz(middle), "direction": _xyz(axis.Direction()), "radius": cylinder.Radius(), "full": bool(u1 - u0 >= 2 * math.pi - TOLERANCE)}


def _parallel(a: dict, b: dict) -> bool:
    return abs(dot(a["direction"], b["direction"])) > 1 - TOLERANCE


def _coaxial(a: dict, b: dict) -> bool:
    if not _parallel(a, b):
        return False
    gap = between(a["origin"], b["origin"])
    return length(between(scaled(a["direction"], dot(gap, a["direction"])), gap)) < TOLERANCE


def same_axis(a: dict, b: dict) -> bool:
    """True when two axis references are the same round wall: one axis, one radius, both whole or both a part."""
    return a["full"] == b["full"] and abs(a["radius"] - b["radius"]) < TOLERANCE and _coaxial(a, b)


def _plane_offset(ref: dict, face) -> float | None:
    """How far the plane of `face` lies from `ref` along its normal, or None when it does not face the same way."""
    normal = planar_normal(face)
    if normal is None or dot(_xyz(normal), ref["normal"]) < 1 - TOLERANCE:
        return None
    return dot(between(ref["origin"], _xyz(BRepAdaptor_Surface(face).Plane().Location())), ref["normal"])


def same_plane(a: dict, b: dict) -> bool:
    return dot(a["normal"], b["normal"]) > 1 - TOLERANCE and abs(dot(between(a["origin"], b["origin"]), a["normal"])) < TOLERANCE


def same(a: dict, b: dict) -> bool:
    if is_axis(a) != is_axis(b):
        return False
    return same_axis(a, b) if is_axis(a) else same_plane(a, b)


def _cylinders(faces: list) -> list[dict]:
    return [axis for face in faces if (axis := axis_of(face)) is not None]


def found(topology: Topology, ref: dict) -> list:
    """The faces of the model that `ref` lies on: flat faces on its plane facing the same way, or round faces on its axis with its radius."""
    faces = [face for _, face in topology.faces()]
    if is_axis(ref):
        return [face for face in faces if (axis := axis_of(face)) is not None and same_axis(ref, axis)]
    return [face for face in faces if (d := _plane_offset(ref, face)) is not None and abs(d) < TOLERANCE]


def nearest_face(topology: Topology, ref: dict):
    """The face `ref` lies on whose middle is closest to the reference's origin (an axis can carry several round faces)."""
    return min(found(topology, ref), key=lambda face: length(between(ref["origin"], axis_of(face)["origin"])))


def transformed(ref: dict, trsf: gp_Trsf) -> dict:
    origin = _xyz(gp_Pnt(*ref["origin"]).Transformed(trsf))
    if is_axis(ref):
        return {**ref, "origin": origin, "direction": _xyz(gp_Dir(*ref["direction"]).Transformed(trsf))}
    return {"origin": origin, "normal": _xyz(gp_Dir(*ref["normal"]).Transformed(trsf))}


def _followed_plane(before: Topology, after: Topology, tracked: list, ref: dict) -> dict | None:
    """A plane after an edit: where it is when a face is still on it, else the one new parallel plane the edit made."""
    if found(after, ref):
        return ref
    old = {round(d, 6) for _, face in before.faces() if (d := _plane_offset(ref, face)) is not None}
    for faces in (tracked, [face for _, face in after.faces()]):
        offsets = {round(d, 6) for face in faces if (d := _plane_offset(ref, face)) is not None} - old
        if offsets:
            return {"origin": added(ref["origin"], scaled(ref["normal"], offsets.pop())), "normal": list(ref["normal"])} if len(offsets) == 1 else None
    return None


def _distinct(axes: list[dict]) -> list[dict]:
    kept: list[dict] = []
    for axis in axes:
        if not any(same_axis(axis, other) for other in kept):
            kept.append(axis)
    return kept


def _followed_axis(before: Topology, after: Topology, tracked: list, ref: dict) -> dict | None:
    """An axis after an edit: the round face still on it, else the one new round face the edit made (on the same axis
    when there is one: a resize; otherwise the only new one along the same direction: a move)."""
    if found(after, ref):
        return axis_of(nearest_face(after, ref))  # the middle can shift when the wall got longer or shorter
    old = _cylinders([face for _, face in before.faces()])
    for faces in (tracked, [face for _, face in after.faces()]):
        new = _distinct([a for a in _cylinders(faces) if a["full"] == ref["full"] and _parallel(a, ref) and not any(same_axis(a, o) for o in old)])
        for candidates in ([a for a in new if _coaxial(a, ref)], new):
            if candidates:
                return candidates[0] if len(candidates) == 1 else None
    return None


def followed(before: Topology, after: Topology, tracked: list, ref: dict) -> dict | None:
    """`ref` as it is on a tool's result, or None when it is lost. `tracked` are the faces the tool reports as changed."""
    return _followed_axis(before, after, tracked, ref) if is_axis(ref) else _followed_plane(before, after, tracked, ref)


def vector(value) -> list[float]:
    if not isinstance(value, list) or len(value) != 3:
        raise ValueError("a pinned dimension needs three numbers for a point or a direction")
    return [float(v) for v in value]


def from_json(data: dict) -> dict:
    """One reference read from a file, checked; raises ValueError, KeyError or TypeError when it is damaged."""
    if data.get("type") == "axis":
        return {"type": "axis", "origin": vector(data["origin"]), "direction": vector(data["direction"]), "radius": float(data["radius"]), "full": bool(data["full"])}
    return {"origin": vector(data["origin"]), "normal": vector(data["normal"])}
