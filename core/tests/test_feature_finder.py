"""The one finder of holes and bosses: what it reports for each face of each kind of hole and boss, and what it refuses."""

import pytest

import hole_scenes as scenes
from pliable.feature_finder import find_feature, require_feature, require_hole, selected_features
from pliable.ops import OperationError
from pliable.tools import Selection
from test_hole_finder_pins import build


def hole(name, face, **kwargs):
    return find_feature(build(name), face_id=face, **kwargs)


@pytest.mark.parametrize(
    "name, face, faces, diameter, depth, through, bottom, stages, end_stages",
    [
        ("plain", 6, [6], 6.0, 20.0, True, "through", [], []),
        ("blind", 7, [6, 7], 6.0, 8.0, False, "flat", [], []),
        ("counterbored", 8, [6, 7, 8], 6.0, 20.0, True, "through", ["counterbore"], []),
        ("countersunk", 6, [6, 7, 8], 6.0, 10.0, False, "flat", ["countersink"], []),
        ("stepped", 4, [2, 3, 4, 5, 6], 6.0, 20.0, True, "through", ["counterbore"], ["counterbore"]),
        ("two_pockets", 7, [7, 9], 12.0, 8.0, False, "flat", [], []),
    ],
)
def test_a_hole_is_reported_from_any_of_its_faces(name, face, faces, diameter, depth, through, bottom, stages, end_stages):
    found = hole(name, face)
    assert found.kind == "hole" and found.faces == faces
    info = found.info
    assert (round(info.diameter, 3), round(info.depth, 3), info.through, info.bottom) == (diameter, depth, through, bottom)
    assert [s["type"] for s in info.stages] == stages and [s["type"] for s in info.end_stages] == end_stages


def test_the_whole_cut_of_a_hole_holds_every_coaxial_wall_and_not_the_next_pocket():
    assert hole("stepped", 4).cutter[1] == {2, 4, 6}
    assert hole("counterbored", 6).cutter[1] == {6, 7}
    assert hole("two_pockets", 6).cutter[1] == {6} and hole("two_pockets", 7).cutter[1] == {7}
    assert hole("counterbored", 8).cutter is None  # a shoulder has no axis of its own to start from


def test_a_boss_is_reported_from_its_wall_and_its_top():
    topology = scenes.boss()
    wall = find_feature(topology, face_id=6)
    assert wall.kind == "boss" and wall.info is None and wall.cutter is None
    assert (wall.wall.radius, wall.wall.length) == pytest.approx((5.0, 10.0))
    assert wall.top is not None and wall.faces == sorted([6, wall.top]) and wall.rounds == []
    from_top = find_feature(topology, face_id=wall.top)
    assert from_top.kind == "boss" and from_top.picked == 6
    assert find_feature(topology, face_id=0) is None  # the block's own faces are neither


def test_a_rounded_boss_top_reports_its_round():
    from OCP.TopAbs import TopAbs_EDGE
    from OCP.TopExp import TopExp_Explorer
    from OCP.TopoDS import TopoDS

    from pliable.ops import fillet_chamfer
    from pliable.topology import Topology

    topology = scenes.boss()
    top = find_feature(topology, face_id=6).top
    explorer = TopExp_Explorer(topology.face(top), TopAbs_EDGE)
    rim = TopoDS.Edge(explorer.Current())
    rounded = Topology(fillet_chamfer(topology.shape, [rim], 1.0).shape)
    found = [f for f in (find_feature(rounded, face_id=i) for i in range(rounded.face_count)) if f and f.kind == "boss"]
    assert found and all(f.top is not None and len(f.rounds) == 1 and len(f.faces) == 3 for f in found)


def test_it_fails_closed_on_what_is_not_a_hole_or_boss():
    assert find_feature(scenes.rounded_edge(), face_id=2) is None  # a partly round cylinder: a fillet
    with pytest.raises(OperationError):
        require_feature(scenes.rounded_edge(), face_id=2)
    with pytest.raises(OperationError):
        require_hole(scenes.boss(), face_id=6)  # a hole tool does not take a boss
    assert find_feature(scenes.plain(), face_id=0) is None  # the block's top with a hole in it is not the hole


def test_split_walls_stand_for_one_hole_and_a_selection_gives_one_feature_per_wall():
    topology = build("split")
    both = selected_features(topology, Selection(faces=[6, 7]))
    assert len(both) == 1 and both[0].kind == "hole" and both[0].chain == [6, 7]
    two = selected_features(scenes.two_pockets(), Selection(faces=[6, 7]))
    assert len(two) == 2
    with pytest.raises(OperationError):
        selected_features(scenes.rounded_edge(), Selection(faces=[2]))


def test_a_rim_edge_leads_to_its_hole():
    topology = scenes.blind()
    info = find_feature(topology, face_id=6).info
    assert find_feature(topology, edge_id=info.rim_edges[0]).faces == [6, 7]


def test_only_the_one_finder_calls_the_hole_search():
    """Every caller goes through feature_finder; the hole search itself is its engine."""
    from pathlib import Path

    import pliable

    root = Path(pliable.__file__).parent
    callers = [p.relative_to(root).as_posix() for p in root.rglob("*.py") if "find_hole(" in p.read_text(encoding="utf-8-sig") and p.name not in ("holes.py", "feature_finder.py")]
    assert callers == []
