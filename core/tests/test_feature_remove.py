"""Remove in the Hole Editor and the Boss Editor, and the Boss Editor's one form for diameter and position."""

import math

import pytest

import hole_scenes as scenes
from pliable.hole_selection import classify
from pliable.ops import OperationError
from pliable.tools import Selection
from test_features import run, volume
from test_hole_finder_pins import build

BLOCK = 40 * 30 * 20


@pytest.mark.parametrize("name, face", [("plain", 6), ("blind", 7), ("counterbored", 8), ("countersunk", 8), ("stepped", 3), ("split", 6)])
def test_remove_fills_the_whole_hole_from_any_of_its_faces(name, face):
    result = run("remove_feature", build(name), faces=[face])
    assert volume(result.shape) == pytest.approx(BLOCK, rel=1e-6)


def test_remove_fills_only_the_picked_hole_of_two_coaxial_pockets():
    topology = scenes.two_pockets()
    result = run("remove_feature", topology, faces=[6])
    assert volume(result.shape) - volume(topology.shape) == pytest.approx(math.pi * 9 * 8, rel=1e-3)


def test_remove_cuts_a_boss_back_flush_from_its_wall_or_its_top():
    topology = scenes.boss()
    for face in (6, 7, 8):
        assert volume(run("remove_feature", topology, faces=[face]).shape) == pytest.approx(BLOCK, rel=1e-6)


def test_remove_cuts_a_rounded_boss_back_flush():
    from OCP.TopAbs import TopAbs_EDGE
    from OCP.TopExp import TopExp_Explorer
    from OCP.TopoDS import TopoDS

    from pliable.feature_finder import find_feature
    from pliable.ops import fillet_chamfer
    from pliable.topology import Topology

    topology = scenes.boss()
    rim = TopoDS.Edge(TopExp_Explorer(topology.face(find_feature(topology, face_id=6).top), TopAbs_EDGE).Current())
    rounded = Topology(fillet_chamfer(topology.shape, [rim], 1.0).shape)
    wall = next(i for i in range(rounded.face_count) if (f := find_feature(rounded, face_id=i)) and f.kind == "boss")
    assert volume(run("remove_feature", rounded, faces=[wall]).shape) == pytest.approx(BLOCK, rel=1e-6)


def test_remove_refuses_what_is_not_a_hole_or_boss_and_takes_several():
    with pytest.raises(OperationError):
        run("remove_feature", scenes.rounded_edge(), faces=[2])
    with pytest.raises(OperationError):
        run("remove_feature", scenes.plain(), faces=[0])
    topology = scenes.two_pockets()
    assert volume(run("remove_feature", topology, faces=[6, 7, 8]).shape) == pytest.approx(BLOCK, rel=1e-6)


def test_the_boss_editor_form_resizes_and_moves_together_and_takes_bosses_only():
    topology = scenes.boss()
    both = run("edit_boss", topology, faces=[6], diameter=14, dx=8)
    assert volume(both.shape) - BLOCK == pytest.approx(math.pi * 49 * 10, rel=1e-3)
    assert both.tracked_faces  # the boss stays selected
    assert volume(run("edit_boss", topology, faces=[6]).shape) == pytest.approx(volume(topology.shape))
    from pliable.tools import get_tool

    assert get_tool("edit_boss").applies(topology, Selection(faces=[6]))
    assert not get_tool("edit_boss").applies(scenes.plain(), Selection(faces=[6]))
    assert not get_tool("edit_boss").applies(scenes.rounded_edge(), Selection(faces=[2]))


def test_the_card_is_told_what_was_found():
    assert classify(scenes.counterbored(), Selection(faces=[6]))["detected"] == "Through hole, 6 mm diameter, counterbore 12 mm x 4 mm"
    assert classify(scenes.blind(), Selection(faces=[6]))["detected"] == "Blind hole, 6 mm diameter, 8 mm deep"
    boss = classify(scenes.boss(), Selection(faces=[6]))
    assert boss == {"kind": "boss", "count": 1, "detected": "Boss, 10 mm diameter, 10 mm tall, flat top"}
    assert classify(scenes.two_pockets(), Selection(faces=[6, 7]))["detected"] == "2 holes"


def test_a_hole_with_a_boss_or_a_mixed_selection_opens_neither_editor():
    from pliable.feature_finder import find_feature
    from pliable.topology import Topology

    both = Topology(run("add_cylinder", scenes.plain(), diameter=6, height=5, x=12, y=0, z=10).shape)
    walls = {find_feature(both, face_id=i).kind: i for i in range(both.face_count) if find_feature(both, face_id=i) and find_feature(both, face_id=i).wall}
    assert set(walls) == {"hole", "boss"}
    assert classify(both, Selection(faces=[walls["hole"], walls["boss"]]))["kind"] == "none"
    assert classify(both, Selection(faces=[walls["boss"], 0]))["kind"] == "none"
