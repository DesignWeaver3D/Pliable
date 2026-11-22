"""Offset copies of sketch curves: a chain of lines, arcs and circles moved sideways by a distance, with round or
sharp corners, trimmed where the copy would cross itself."""

import math

from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeEdge, BRepBuilderAPI_MakeVertex, BRepBuilderAPI_MakeWire
from OCP.BRepExtrema import BRepExtrema_DistShapeShape
from OCP.BRepOffsetAPI import BRepOffsetAPI_MakeOffset
from OCP.GeomAbs import GeomAbs_Arc, GeomAbs_Intersection, GeomAbs_JoinType
from OCP.gp import gp_Pnt
from OCP.TopAbs import TopAbs_WIRE
from OCP.TopExp import TopExp_Explorer
from OCP.TopoDS import TopoDS, TopoDS_Shape
from build123d import Edge, Vector, Wire

from .errors import SketchError
from .planes import frame
from .profiles import _edges

JOINS: dict[str, GeomAbs_JoinType] = {"round": GeomAbs_Arc, "sharp": GeomAbs_Intersection}
SAME_POINT = 1e-6
TANGENT = 1e-6
OFFSETTABLE = {"line", "arc", "circle"}


def _kind(edge: Edge) -> str:
    return edge.geom_type.name if hasattr(edge.geom_type, "name") else str(edge.geom_type)


def _wires_in(shape: TopoDS_Shape) -> list[Wire]:
    found: list[Wire] = []
    if shape.IsNull():
        return found
    explorer = TopExp_Explorer(shape, TopAbs_WIRE)
    while explorer.More():
        found.append(Wire(TopoDS.Wire(explorer.Current())))
        explorer.Next()
    return [w for w in found if w.edges()]


def _kernel_offset(wire: Wire, distance: float, join: GeomAbs_JoinType) -> list[Wire]:
    """The kernel's offset of one chain: an open chain gives an open copy on one side. Empty when nothing is left."""
    try:
        maker = BRepOffsetAPI_MakeOffset(wire.wrapped, join, not wire.is_closed)
        maker.Perform(distance)
        return _wires_in(maker.Shape())
    except Exception:  # the kernel raises its own error types when the copy cannot be built
        return []


def _shifted_line(edge: Edge, distance: float, normal: Vector) -> list[Wire]:
    """A lone straight line has no corner for the kernel to find its plane from: its copy is the line moved sideways."""
    start, end = edge.position_at(0), edge.position_at(1)
    shift = normal.cross(end - start).normalized() * distance
    a, b = start + shift, end + shift
    moved = BRepBuilderAPI_MakeEdge(gp_Pnt(a.X, a.Y, a.Z), gp_Pnt(b.X, b.Y, b.Z)).Edge()
    return [Wire(BRepBuilderAPI_MakeWire(moved).Wire())]


def _offset_chain(wire: Wire, distance: float, join: str, normal: Vector) -> list[Wire]:
    """One chain offset by a signed distance. Sharp corners that cannot be built fall back to round ones."""
    edges = wire.edges()
    if len(edges) == 1 and _kind(edges[0]) == "LINE":
        return _shifted_line(edges[0], distance, normal)
    made = _kernel_offset(wire, distance, JOINS[join])
    if not made and join == "sharp":
        made = _kernel_offset(wire, distance, GeomAbs_Arc)
    return made


def _nearest(shape: TopoDS_Shape, point: Vector) -> Vector:
    """The point of `shape` nearest to `point`."""
    vertex = BRepBuilderAPI_MakeVertex(gp_Pnt(point.X, point.Y, point.Z)).Vertex()
    found = BRepExtrema_DistShapeShape(vertex, shape)
    if not found.IsDone() or found.NbSolution() < 1:
        raise SketchError("Could not measure to the curves being offset")
    p = found.PointOnShape2(1)
    return Vector(p.X(), p.Y(), p.Z())


def _toward(wire: Wire, size: float, join: str, normal: Vector, side: Vector) -> list[Wire]:
    """The copy of `wire` at `size` on the side `side` lies on; empty when that side's copy has collapsed."""
    foot = _nearest(wire.wrapped, side)
    aim = side - foot
    best: list[Wire] = []
    best_score = -math.inf
    for signed in (size, -size):
        made = _offset_chain(wire, signed, join, normal)
        if not made:
            continue
        score = min(((_nearest(w.wrapped, foot) - foot) for w in made), key=lambda v: v.length).dot(aim)
        if score > best_score:
            best, best_score = made, score
    return best if best_score >= -SAME_POINT else []


def _left_of_start(wire: Wire, distance: float, normal: Vector) -> Vector:
    """A point `distance` to the left of the chain's first curve (negative: to its right), so a sign picks a side."""
    first = wire.edges()[0]
    return first.position_at(0.5) + normal.cross(first.tangent_at(0.5)).normalized() * distance


def _offset_wire(wire: Wire, distance: float, join: str, normal: Vector, side: Vector | None) -> list[Wire]:
    if side is not None:
        return _toward(wire, abs(distance), join, normal, side)
    if wire.is_closed:
        return _offset_chain(wire, distance, join, normal)  # the kernel grows a closed outline for a positive distance
    return _toward(wire, abs(distance), join, normal, _left_of_start(wire, distance, normal))


class _Copy:
    """The new points, entities and constraints being collected, with ids that follow the sketch's own."""

    def __init__(self, sketch: dict) -> None:
        self.origin, self.x, self.y, self.normal = frame(sketch["plane"])
        used = [item["id"] for key in ("points", "entities", "constraints") for item in sketch.get(key, [])]
        self.next_id = max(used, default=0) + 1
        self.points: list[dict] = []
        self.entities: list[dict] = []
        self.constraints: list[dict] = []

    def _take_id(self) -> int:
        self.next_id += 1
        return self.next_id - 1

    def point(self, p: Vector) -> int:
        d = [p.X - self.origin[0], p.Y - self.origin[1], p.Z - self.origin[2]]
        u, v = sum(a * b for a, b in zip(d, self.x)), sum(a * b for a, b in zip(d, self.y))
        for q in self.points:  # curves of one chain meet at shared points
            if abs(q["u"] - u) < SAME_POINT and abs(q["v"] - v) < SAME_POINT:
                return q["id"]
        self.points.append({"id": self._take_id(), "u": u, "v": v})
        return self.points[-1]["id"]

    def entity(self, entity: dict) -> None:
        self.entities.append({"id": self._take_id(), **entity})

    def constraint(self, constraint: dict) -> None:
        self.constraints.append({"id": self._take_id(), **constraint})


def _is_whole_circle(wire: Wire, edges: list[Edge]) -> bool:
    """A whole circle can come back from the offset as two half arcs."""
    if not wire.is_closed or any(_kind(e) != "CIRCLE" for e in edges):
        return False
    first = edges[0]
    return all((e.arc_center - first.arc_center).length < SAME_POINT and abs(e.radius - first.radius) < SAME_POINT for e in edges)


def _add_edge(copy: _Copy, edge: Edge) -> None:
    kind = _kind(edge)
    if kind == "LINE":
        copy.entity({"type": "line", "a": copy.point(edge.position_at(0)), "b": copy.point(edge.position_at(1))})
    elif kind == "CIRCLE":
        start, middle, end = edge.position_at(0), edge.position_at(0.5), edge.position_at(1)
        if edge.is_closed or (start - end).length < SAME_POINT:
            copy.entity({"type": "circle", "center": copy.point(edge.arc_center), "radius": edge.radius})
            return
        if (middle - start).cross(end - middle).dot(Vector(*copy.normal)) < 0:  # arcs run counterclockwise in the sketch
            start, end = end, start
        copy.entity({"type": "arc", "center": copy.point(edge.arc_center), "start": copy.point(start), "end": copy.point(end)})
    else:
        raise SketchError("Offsetting this kind of curve is not supported yet")


def _add_wire(copy: _Copy, wire: Wire) -> None:
    edges = wire.edges()
    if _is_whole_circle(wire, edges):
        copy.entity({"type": "circle", "center": copy.point(edges[0].arc_center), "radius": edges[0].radius})
        return
    for edge in edges:
        _add_edge(copy, edge)


def _ends(entity: dict) -> list[int]:
    return [entity["a"], entity["b"]] if entity["type"] == "line" else [entity["start"], entity["end"]] if entity["type"] == "arc" else []


def _touch_tangent(a: dict, b: dict, at: int, where: dict[int, tuple[float, float]]) -> bool:
    """Whether two curves that share the end point `at` leave it in the same direction (at least one is an arc)."""

    def spoke(arc: dict) -> tuple[float, float]:
        (cu, cv), (pu, pv) = where[arc["center"]], where[at]
        return pu - cu, pv - cv

    def along(line: dict) -> tuple[float, float]:
        (au, av), (bu, bv) = where[line["a"]], where[line["b"]]
        return bu - au, bv - av

    if a["type"] == "line" and b["type"] == "line":
        return False
    if a["type"] == "arc" and b["type"] == "arc":
        (pu, pv), (qu, qv) = spoke(a), spoke(b)
        return abs(pu * qv - pv * qu) <= TANGENT * (math.hypot(pu, pv) * math.hypot(qu, qv) or 1.0)
    arc, line = (a, b) if a["type"] == "arc" else (b, a)
    (pu, pv), (du, dv) = spoke(arc), along(line)
    return abs(pu * du + pv * dv) <= TANGENT * (math.hypot(pu, pv) * math.hypot(du, dv) or 1.0)


def _add_tangents(copy: _Copy) -> None:
    """Tangent constraints where an arc of the copy runs smoothly into its neighbor, so the copy keeps its shape."""
    where = {p["id"]: (p["u"], p["v"]) for p in copy.points}
    curves = [e for e in copy.entities if e["type"] in ("line", "arc")]
    for i, a in enumerate(curves):
        for b in curves[i + 1:]:
            shared = set(_ends(a)) & set(_ends(b))
            if len(shared) == 1 and _touch_tangent(a, b, next(iter(shared)), where):
                copy.constraint({"type": "tangent", "entities": [a["id"], b["id"]]})


def _chains(sketch: dict, entity_ids: list[int]) -> list[Wire]:
    wanted = set(entity_ids)
    chosen = [e for e in sketch.get("entities", []) if e["id"] in wanted]
    if not chosen:
        raise SketchError("Select the lines, arcs or circles to offset")
    if any(e["type"] not in OFFSETTABLE for e in chosen):
        raise SketchError("Offsetting this kind of curve is not supported yet")
    picked = {**sketch, "entities": [{**e, "construction": False} for e in chosen]}
    wires = Wire.combine(_edges(picked))
    return wires if isinstance(wires, list) else [wires]


def offset_entities(sketch: dict, entity_ids: list[int], distance: float, join: str = "round", side: tuple[float, float] | None = None) -> dict:
    """Offset copies of the selected lines, arcs and circles, `distance` away.

    With `side` (a point in sketch coordinates) each chain's copy is made on the side that point lies on and the sign
    of `distance` is ignored. Without it a positive distance grows a closed outline and puts an open chain's copy to
    the left of its first curve; a negative one does the opposite. `join` is "round" (an arc about each outside
    corner, a true constant distance) or "sharp" (the sides extended until they meet). Where the copy would cross
    itself it is trimmed, so an outline pinched in two comes back as two outlines.

    Returns the new points, entities and tangent constraints (fresh ids) for the caller to add."""
    if join not in JOINS:
        raise SketchError(f"Unknown corner style {join!r}: use round or sharp")
    if abs(distance) < 1e-6:
        raise SketchError("Give an offset distance")
    copy = _Copy(sketch)
    normal = Vector(*copy.normal)
    toward = None if side is None else Vector(*(copy.origin[k] + side[0] * copy.x[k] + side[1] * copy.y[k] for k in range(3)))
    for wire in _chains(sketch, entity_ids):
        made = _offset_wire(wire, distance, join, normal, toward)
        if not made:
            raise SketchError(f"Nothing is left of these curves at an offset of {abs(distance):g}: use a smaller distance or the other side")
        for result in made:
            _add_wire(copy, result)
    _add_tangents(copy)
    return {"points": copy.points, "entities": copy.entities, "constraints": copy.constraints}
