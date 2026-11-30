import math

import pytest

from pliable import sketch
from pliable.ops import OperationError
from pliable.server import Session

XY = sketch.STANDARD_PLANES["XY"]
DUMBBELL = [(0, 0), (10, 0), (10, 4), (12, 4), (12, 0), (22, 0), (22, 10), (12, 10), (12, 6), (10, 6), (10, 10), (0, 10)]


def polyline(corners: list[tuple[float, float]], closed: bool) -> dict:
    points = [{"id": i + 1, "u": u, "v": v} for i, (u, v) in enumerate(corners)]
    count = len(corners)
    pairs = [(i, i + 1) for i in range(count - 1)] + ([(count - 1, 0)] if closed else [])
    lines = [{"id": 100 + k, "type": "line", "a": a + 1, "b": b + 1} for k, (a, b) in enumerate(pairs)]
    return {"plane": XY, "points": points, "entities": lines, "constraints": []}


def ids(sk: dict) -> list[int]:
    return [e["id"] for e in sk["entities"]]


def as_sketch(made: dict) -> dict:
    return {"plane": XY, "points": made["points"], "entities": made["entities"], "constraints": made["constraints"]}


def line_ends(made: dict) -> list[tuple[tuple[float, float], tuple[float, float]]]:
    where = {p["id"]: (round(p["u"], 6), round(p["v"], 6)) for p in made["points"]}
    return [tuple(sorted((where[e["a"]], where[e["b"]]))) for e in made["entities"] if e["type"] == "line"]


def kinds(made: dict) -> list[str]:
    return sorted(e["type"] for e in made["entities"])


def test_single_line_is_copied_to_one_side_only():
    sk = polyline([(0, 0), (10, 0)], False)
    left = sketch.offset_entities(sk, [100], 1)
    right = sketch.offset_entities(sk, [100], -1)
    assert line_ends(left) == [((0, 1), (10, 1))]
    assert line_ends(right) == [((0, -1), (10, -1))]


def test_side_point_chooses_the_side_and_ignores_the_sign():
    sk = polyline([(0, 0), (10, 0)], False)
    for distance in (2, -2):
        assert line_ends(sketch.offset_entities(sk, [100], distance, side=(3, 9))) == [((0, 2), (10, 2))]
        assert line_ends(sketch.offset_entities(sk, [100], distance, side=(3, -9))) == [((0, -2), (10, -2))]


def test_open_chain_stays_open_with_a_round_or_sharp_outside_corner():
    sk = polyline([(0, 0), (10, 0), (10, 10)], False)
    inner = sketch.offset_entities(sk, ids(sk), 1, side=(5, 5))
    assert kinds(inner) == ["line", "line"]
    assert sorted(line_ends(inner)) == [((0, 1), (9, 1)), ((9, 1), (9, 10))]
    rounded = sketch.offset_entities(sk, ids(sk), 1, side=(5, -5))
    assert kinds(rounded) == ["arc", "line", "line"]
    assert len(rounded["constraints"]) == 2 and all(c["type"] == "tangent" for c in rounded["constraints"])
    sharp = sketch.offset_entities(sk, ids(sk), 1, join="sharp", side=(5, -5))
    assert sorted(line_ends(sharp)) == [((0, -1), (11, -1)), ((11, -1), (11, 10))]
    assert sharp["constraints"] == []


def test_part_of_a_closed_outline_is_offset_as_an_open_chain():
    sk = polyline([(0, 0), (10, 0), (10, 10), (0, 10)], True)
    made = sketch.offset_entities(sk, [100], 1, side=(5, 5))
    assert line_ends(made) == [((0, 1), (10, 1))]


def test_closed_outline_side_point_inside_shrinks_and_outside_grows():
    sk = polyline([(0, 0), (10, 0), (10, 10), (0, 10)], True)
    inside = sketch.offset_entities(sk, ids(sk), 2, side=(5, 5))
    (zone,) = sketch.regions(as_sketch(inside))
    assert zone.area == pytest.approx(36)
    outside = sketch.offset_entities(sk, ids(sk), 2, join="sharp", side=(50, 5))
    assert kinds(outside) == ["line"] * 4
    (zone,) = sketch.regions(as_sketch(outside))
    assert zone.area == pytest.approx(196)


def test_round_corners_get_tangent_constraints_that_solve():
    sk = polyline([(0, 0), (10, 0), (10, 10), (0, 10)], True)
    made = sketch.offset_entities(sk, ids(sk), 2)
    assert kinds(made) == ["arc"] * 4 + ["line"] * 4
    assert len(made["constraints"]) == 8
    used = [item["id"] for key in ("points", "entities", "constraints") for item in made[key]]
    assert len(set(used)) == len(used) and min(used) > max(ids(sk))
    assert sketch.solve(as_sketch(made))["status"] == "ok"
    (zone,) = sketch.regions(as_sketch(made))
    assert zone.area == pytest.approx(100 + 4 * 2 * 10 + math.pi * 4, rel=1e-6)


@pytest.mark.parametrize("join", ["round", "sharp"])
def test_pinched_outline_comes_back_as_two_outlines(join: str):
    sk = polyline(DUMBBELL, True)
    made = sketch.offset_entities(sk, ids(sk), -1.5, join=join)
    zones = sketch.regions(as_sketch(made))
    assert len(zones) == 2
    assert all(zone.area == pytest.approx(7 * 7, rel=0.02) for zone in zones)


def test_offset_that_leaves_nothing_says_so():
    square = polyline([(0, 0), (10, 0), (10, 10), (0, 10)], True)
    with pytest.raises(OperationError, match="Nothing is left"):
        sketch.offset_entities(square, ids(square), -6)
    with pytest.raises(OperationError, match="Nothing is left"):
        sketch.offset_entities(square, ids(square), 6, side=(5, 5))
    arc = {"plane": XY, "points": [{"id": 1, "u": 0, "v": 0}, {"id": 2, "u": 5, "v": 0}, {"id": 3, "u": -5, "v": 0}],
           "entities": [{"id": 10, "type": "arc", "center": 1, "start": 2, "end": 3}], "constraints": []}
    with pytest.raises(OperationError, match="Nothing is left"):
        sketch.offset_entities(arc, [10], 6, side=(0, 1))


def test_arc_and_circle_keep_their_center():
    arc = {"plane": XY, "points": [{"id": 1, "u": 0, "v": 0}, {"id": 2, "u": 5, "v": 0}, {"id": 3, "u": -5, "v": 0}],
           "entities": [{"id": 10, "type": "arc", "center": 1, "start": 2, "end": 3}], "constraints": []}
    made = sketch.offset_entities(arc, [10], 1, side=(0, 9))
    where = {p["id"]: (p["u"], p["v"]) for p in made["points"]}
    (copy,) = made["entities"]
    assert copy["type"] == "arc" and where[copy["center"]] == pytest.approx((0, 0), abs=1e-9)
    assert where[copy["start"]] == pytest.approx((6, 0), abs=1e-6) and where[copy["end"]] == pytest.approx((-6, 0), abs=1e-6)
    circle = {"plane": XY, "points": [{"id": 1, "u": 3, "v": 4}], "entities": [{"id": 2, "type": "circle", "center": 1, "radius": 10}], "constraints": []}
    assert sketch.offset_entities(circle, [2], 2, side=(4, 5))["entities"][0]["radius"] == pytest.approx(8)
    assert sketch.offset_entities(circle, [2], 2, side=(30, 4))["entities"][0]["radius"] == pytest.approx(12)


def test_sharp_corner_too_acute_to_extend_falls_back_to_round():
    sk = polyline([(0, 0), (10, 0), (0, 1)], False)
    made = sketch.offset_entities(sk, ids(sk), 1, join="sharp", side=(5, -3))
    assert kinds(made) == ["arc", "line", "line"]


def test_unknown_join_and_unsupported_curves_are_refused():
    sk = polyline([(0, 0), (10, 0)], False)
    with pytest.raises(OperationError, match="corner style"):
        sketch.offset_entities(sk, [100], 1, join="tangent")
    spline = {"plane": XY, "points": [{"id": 1, "u": 0, "v": 0}, {"id": 2, "u": 5, "v": 3}, {"id": 3, "u": 9, "v": 0}],
              "entities": [{"id": 10, "type": "spline", "points": [1, 2, 3]}], "constraints": []}
    with pytest.raises(OperationError, match="not supported"):
        sketch.offset_entities(spline, [10], 1)


def test_request_passes_the_join_and_the_side():
    sk = polyline([(0, 0), (10, 0), (10, 10)], False)
    made = Session().handle({"type": "sketch_offset", "sketch": sk, "entities": ids(sk), "distance": 1, "join": "sharp", "side": [5, -5]})
    assert sorted(line_ends(made)) == [((0, -1), (11, -1)), ((11, -1), (11, 10))]
    plain = Session().handle({"type": "sketch_offset", "sketch": sk, "entities": ids(sk), "distance": 1})
    assert kinds(plain) == ["line", "line"]
