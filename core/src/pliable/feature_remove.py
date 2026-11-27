"""What a hole or boss is called in words, and the solid that takes it away: the hole filled (its counterbore and countersink included)
or the boss cut back flush with the face it stands on. Both start from the feature the one finder reports."""

from OCP.BRepAdaptor import BRepAdaptor_Curve
from OCP.GeomAbs import GeomAbs_Circle
from OCP.TopAbs import TopAbs_EDGE
from OCP.TopExp import TopExp_Explorer
from OCP.TopoDS import TopoDS
from OCP.gp import gp_Vec

from .feature_finder import Feature
from .hole_rebuild import hole_solid


def _mm(value: float) -> str:
    return f"{value:.2f}".rstrip("0").rstrip(".")


def describe(feature: Feature) -> str:
    """One line saying what was found, for the card to show before anything is done."""
    if feature.is_boss:
        text = f"Boss, {_mm(2 * feature.wall.radius)} mm diameter, {_mm(feature.wall.length)} mm tall"
        if feature.top is not None:
            text += ", flat top"
        if feature.rounds:
            text += f", {len(feature.rounds)} round or chamfer face" + ("s" if len(feature.rounds) > 1 else "")
        return text
    info = feature.info
    text = f"{'Through hole' if info.through else 'Blind hole'}, {_mm(info.diameter)} mm diameter"
    text += "" if info.through else f", {_mm(info.depth)} mm deep"
    for stage in info.stages + info.end_stages:
        text += f", {stage['type']} {_mm(stage['diameter'])} mm" + (f" at {_mm(stage['angle'])} degrees" if stage["type"] == "countersink" else f" x {_mm(stage['depth'])} mm")
    return text


def _round_extent(feature: Feature) -> tuple[float, float, float]:
    """(widest radius, lowest s, highest s) of the boss's wall, top and rounds along its axis, with s measured from the wall's start."""
    wall = feature.wall
    d = gp_Vec(wall.direction)
    lo, hi, widest = 0.0, wall.length, wall.radius
    topology = feature.topology
    for face_id in [*feature.rounds, *([feature.top] if feature.top is not None else [])]:
        explorer = TopExp_Explorer(topology.face(face_id), TopAbs_EDGE)
        while explorer.More():
            curve = BRepAdaptor_Curve(TopoDS.Edge(explorer.Current()))
            if curve.GetType() == GeomAbs_Circle:
                circle = curve.Circle()
                s = gp_Vec(wall.origin, circle.Location()).Dot(d)
                lo, hi, widest = min(lo, s), max(hi, s), max(widest, circle.Radius())
            explorer.Next()
    return widest, lo, hi


def removal_solid(feature: Feature):
    """The shape to fill a hole with, or to cut a boss away with."""
    from .shared.solids import _cylinder

    if not feature.is_boss:
        return hole_solid(feature.info)
    widest, lo, hi = _round_extent(feature)
    wall = feature.wall
    start = wall.origin.Translated(gp_Vec(wall.direction).Multiplied(lo))
    return _cylinder(start, wall.direction, widest, hi - lo)
