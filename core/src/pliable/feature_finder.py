"""The one place that finds a hole or a boss from any of its faces.

`find_feature(topology, face_id=..., edge_id=...)` takes a face (the round wall, a bottom, a shoulder, a countersink cone, a
boss's top) or a circular rim edge and returns the `Feature` it belongs to, or None. It fails closed: a cut or post that does not
fit the strict definition in `holes.py` (a pocket, a slot, a partial round, two pockets that only share an axis) is not reported,
and the caller falls back to the faces that were selected. `require_feature` is the same search that raises a plain message,
and `selected_features` gives one feature per selected round wall.

A hole reports its faces, axis, diameter, depth or through, bottom and counterbore and countersink stages (`Feature.info`);
a boss reports its wall, its flat top and any round or chamfer at its top or base (`Feature.faces`, `top`, `rounds`). Both give
the round wall as a solid (`Feature.wall`) and a hole gives the whole cut for copying (`Feature.cutter`).
"""

from functools import cached_property
from typing import TYPE_CHECKING

from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.GeomAbs import GeomAbs_Cone, GeomAbs_Cylinder, GeomAbs_Plane, GeomAbs_Torus
from OCP.TopAbs import TopAbs_EDGE
from OCP.TopExp import TopExp_Explorer
from OCP.TopoDS import TopoDS
from OCP.gp import gp_Lin, gp_Vec

from .holes import NOT_ROUND, TOL, HoleInfo, _axis_of, _circle_edges, _inward, _on_axis, _parallel, _segment, find_hole
from .ops import OperationError
from .splitwalls import wall_chain

if TYPE_CHECKING:
    from .shared.hole_groups import Hole

THREAD_REACH = 1.5  # mm beyond the widest wall that is searched for a thread groove (the standard depth is 0.54 of a pitch, 1.35 mm at most for the metric sizes)


class Feature:
    """A hole or a boss: `kind` is "hole" or "boss"; `picked` is the face it was found from (None when found from a rim edge)."""

    def __init__(self, topology, kind: str, picked: int | None, wall: "Hole | None" = None, info: HoleInfo | None = None, reach: bool = True):
        self.topology = topology
        self.kind = kind
        self.picked = picked
        self.wall = wall
        self._info = info
        self._reach = reach

    @property
    def is_boss(self) -> bool:
        return self.kind == "boss"

    @cached_property
    def info(self) -> HoleInfo | None:
        """The hole's axis, size, depth or through, bottom and stages; None for a boss."""
        if self.is_boss:
            return None
        if self._info is None:
            self._info = find_hole(self.topology, face_id=self.picked, reach=self._reach)
        return self._info

    @cached_property
    def chain(self) -> list[int]:
        """The faces of the round wall (several when the cylinder is split)."""
        if self.wall is None or self.picked is None:
            return []
        return wall_chain(self.topology, self.picked) or [self.picked]

    @cached_property
    def top(self) -> int | None:
        """A boss's flat top (a disk coaxial with its wall), else None."""
        return self._boss_parts[0]

    @cached_property
    def rounds(self) -> list[int]:
        """The faces of a round or chamfer at a boss's top or base (cones and tori about the same axis)."""
        return self._boss_parts[1]

    @cached_property
    def faces(self) -> list[int]:
        if not self.is_boss:
            return sorted(self.info.faces)
        return sorted({*self.chain, *([self.top] if self.top is not None else []), *self.rounds})

    @cached_property
    def _boss_parts(self) -> tuple[int | None, list[int]]:
        axis = self.wall_axis()
        topology, top, rounds = self.topology, None, []
        for wall_id in self.chain:
            explorer = TopExp_Explorer(topology.face(wall_id), TopAbs_EDGE)
            while explorer.More():
                for other in topology.edge_faces(TopoDS.Edge(explorer.Current())):
                    oid = topology.face_id(other)
                    if oid is None or oid in self.chain:
                        continue
                    kind = BRepAdaptor_Surface(other).GetType()
                    if kind == GeomAbs_Plane and top is None and _is_disk_on(other, axis):
                        top = oid
                    elif kind in (GeomAbs_Cone, GeomAbs_Torus) and _round_on(other, axis) and oid not in rounds:
                        rounds.append(oid)
                explorer.Next()
        return top, sorted(rounds)

    def wall_axis(self):
        return BRepAdaptor_Surface(self.topology.face(self.picked)).Cylinder().Axis()

    @cached_property
    def cutter(self) -> tuple[object, set[int]] | None:
        """(the solid that is this hole's whole cut, the ids of its coaxial walls), or None for a boss: the empty space around the axis,
        a cylinder just wider than the widest coaxial wall over the walls' length, minus the model. It holds the bore, counterbore,
        countersink and thread groove exactly as they are, whatever made them."""
        if self.is_boss or self.picked is None:
            return None
        return _whole_cut(self.topology, self.picked)


def _is_disk_on(face, axis) -> bool:
    """A flat face bounded by one circle whose axis is the given line."""
    circles = _circle_edges(face)
    if not circles or len(circles) != 1:
        return False
    circle = circles[0]
    return _parallel(circle.Axis().Direction(), axis.Direction()) and _on_axis(circle.Location(), axis)


def _round_on(face, axis) -> bool:
    surface = BRepAdaptor_Surface(face)
    kind = surface.GetType()
    other = surface.Cone().Axis() if kind == GeomAbs_Cone else surface.Torus().Axis()
    return _parallel(other.Direction(), axis.Direction()) and gp_Lin(axis).Distance(other.Location()) < TOL * 10


def _wall(topology, face_id: int) -> "Hole":
    """The round wall of a face as a solid; one face of a split wall stands for the whole wall. Raises when it is not a full round wall."""
    from .shared.hole_groups import Hole  # here, not at the top: the tools import this module while hole_groups imports them

    return Hole(topology.face(face_id), split=len(wall_chain(topology, face_id)) > 1)


def wall_of(topology, face_id: int) -> "Hole":
    """The round wall of one face as a solid (a hole's or a boss's); raises when the face is not a full round wall."""
    return _wall(topology, face_id)


def _coaxial_wall(face, axis) -> bool:
    """A hole wall (cylinder or cone, material toward the axis) on the same line; a groove's partly round end faces count too."""
    other = _axis_of(face)
    return other is not None and _parallel(other[0].Direction(), axis.Direction()) and _on_axis(other[0].Location(), axis) and _inward(face)


def _whole_cut(topology, face_id: int) -> tuple[object, set[int]] | None:
    from .shared.solids import _combine, _cylinder  # here, not at the top: the tools import this module

    found = _axis_of(topology.face(face_id))
    if found is None:
        return None
    axis = found[0]
    segments = {}
    for i in range(topology.face_count):
        face = topology.face(i)
        if i == face_id or _coaxial_wall(face, axis):
            try:
                segments[i] = _segment(topology, i, face, axis)
            except OperationError:
                continue
    if face_id not in segments:
        return None
    # Keep the walls that join the picked one end to end along the axis (another hole on the same line stays out).
    lo, hi = segments[face_id].s0, segments[face_id].s1
    members, changed = {face_id}, True
    while changed:
        changed = False
        for i, seg in segments.items():
            if i not in members and seg.s0 <= hi + TOL * 10 and seg.s1 >= lo - TOL * 10:
                members.add(i)
                lo, hi = min(lo, seg.s0), max(hi, seg.s1)
                changed = True
    radius = max(max(segments[i].r0, segments[i].r1) for i in members) + THREAD_REACH
    margin = 0.01 * (hi - lo) + 1e-3
    direction = axis.Direction()
    start = axis.Location().Translated(gp_Vec(direction).Multiplied(lo - margin))
    ring = _cylinder(start, direction, radius, hi - lo + 2 * margin)
    return _combine(ring, topology.shape, fuse=False), members


def require_feature(topology, face_id: int | None = None, edge_id: int | None = None, reach: bool = True) -> Feature:
    """The hole or boss a face or rim edge belongs to. Raises OperationError with a plain message when there is none."""
    kind = BRepAdaptor_Surface(topology.face(face_id)).GetType() if face_id is not None else None
    if kind == GeomAbs_Cylinder and not _inward(topology.face(face_id)):  # an outward round wall: a boss
        try:
            wall = _wall(topology, face_id)
        except OperationError:
            raise OperationError(NOT_ROUND) from None  # only partly round (a fillet)
        return Feature(topology, "boss", face_id, wall)
    try:
        info = find_hole(topology, face_id=face_id, edge_id=edge_id, reach=reach)
    except OperationError:
        boss = _boss_of_top(topology, face_id) if kind == GeomAbs_Plane else None
        if boss is None:
            raise
        return boss
    wall = None
    if kind == GeomAbs_Cylinder:
        try:
            wall = _wall(topology, face_id)
        except OperationError:
            wall = None
    return Feature(topology, "hole", face_id, wall, info, reach)


def require_hole(topology, face_id: int | None = None, edge_id: int | None = None, reach: bool = True) -> Feature:
    """`require_feature` for the tools that edit holes only: a boss is refused like any other face that is not a hole."""
    found = require_feature(topology, face_id=face_id, edge_id=edge_id, reach=reach)
    if found.is_boss:
        raise OperationError(NOT_ROUND)
    return found


def _boss_of_top(topology, face_id: int) -> Feature | None:
    """The boss whose flat top this face is, or None."""
    face = topology.face(face_id)
    circles = _circle_edges(face)
    if not circles or len(circles) != 1:
        return None
    explorer = TopExp_Explorer(face, TopAbs_EDGE)
    while explorer.More():
        for other in topology.edge_faces(TopoDS.Edge(explorer.Current())):
            oid = topology.face_id(other)
            if oid is None or oid == face_id or BRepAdaptor_Surface(other).GetType() != GeomAbs_Cylinder or _inward(other):
                continue
            try:
                wall = _wall(topology, oid)
            except OperationError:
                continue
            if wall.boss:
                return Feature(topology, "boss", oid, wall)
        explorer.Next()
    return None


def find_feature(topology, face_id: int | None = None, edge_id: int | None = None, reach: bool = True) -> Feature | None:
    """Like `require_feature`, but None (fail closed) when the face or edge is not part of a hole or boss that fits the strict definition."""
    try:
        return require_feature(topology, face_id=face_id, edge_id=edge_id, reach=reach)
    except OperationError:
        return None


def selected_features(topology, selection) -> list[Feature]:
    """One feature per selected round wall (two selected halves of one split wall give one). Raises OperationError when a selected face
    is not the full round wall of a hole or boss."""
    seen: set[int] = set()
    found = []
    for i in selection.faces:
        if i in seen:
            continue
        seen.update(wall_chain(topology, i))
        wall = _wall(topology, i)
        found.append(Feature(topology, "boss" if wall.boss else "hole", i, wall))
    return found


def selected_walls(topology, selection) -> list["Hole"]:
    """The round wall of each selected hole or boss, as solids the tools clear and place again."""
    return [f.wall for f in selected_features(topology, selection)]
