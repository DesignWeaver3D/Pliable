"""Pins what the hole and boss finders report today, seen through the tools and the selection classifier, so the single finder that
replaces them changes none of it. Volumes are of the model after Fill hole / boss, Resize to 8 mm, Move 3 mm in x and a two-copy linear
array of the picked face (None: the tool refuses the face)."""

import pytest

import hole_scenes as scenes
from pliable.hole_selection import classify
from pliable.tools import Selection
from test_features import run, volume
from test_split_holes import split_hole_block

PINS = {   'blind': {   6: ({'kind': 'hole', 'pick': 'wall', 'thread': True, 'wall': 6}, [24000.0, 23597.9, 23773.8, 23547.6]),
                 7: ({'kind': 'hole', 'pick': 'other', 'thread': True, 'wall': 6}, [None, None, None, 31200.0])},
    'boss': {6: ({'kind': 'boss'}, [24000.0, 24502.7, 24785.4, 25570.8])},
    'counterbored': {   6: ({'kind': 'hole', 'pick': 'wall', 'thread': True, 'wall': 6}, [23547.6, 23346.5, 23095.2, 22190.4]),
                        7: ({'kind': 'hole', 'pick': 'wall', 'thread': True, 'wall': 6}, [23547.6, 22743.4, 23095.2, 22190.4]),
                        8: ({'kind': 'hole', 'pick': 'other', 'thread': True, 'wall': 6}, [None, None, None, 31200.0])},
    'countersunk': {   6: ({'kind': 'hole', 'pick': 'other', 'thread': True, 'wall': 7}, [None, None, None, 31200.0]),
                       7: ({'kind': 'hole', 'pick': 'wall', 'thread': True, 'wall': 7}, [23802.1, 23450.2, 23604.2, 23208.3]),
                       8: ({'kind': 'hole', 'pick': 'other', 'thread': True, 'wall': 7}, [None, None, None, 31200.0])},
    'plain': {6: ({'kind': 'hole', 'pick': 'wall', 'thread': True, 'wall': 6}, [24000.0, 22994.7, 23434.5, 22869.0])},
    'rounded_edge': {2: ({'kind': 'none'}, [None, None, None, 31161.4])},
    'split': {   6: ({'kind': 'hole', 'pick': 'cylinder', 'thread': False, 'wall': None}, [24000.0, 22994.7, 23434.5, 22869.0]),
                 7: ({'kind': 'hole', 'pick': 'cylinder', 'thread': False, 'wall': None}, [24000.0, 22994.7, 23434.5, 22869.0])},
    'stepped': {   2: ({'kind': 'hole', 'pick': 'wall', 'thread': True, 'wall': 2}, [23208.3, 23007.3, 22755.9, 21511.9]),
                   3: ({'kind': 'hole', 'pick': 'other', 'thread': True, 'wall': 2}, [None, None, None, 31200.0]),
                   4: ({'kind': 'hole', 'pick': 'wall', 'thread': True, 'wall': 2}, [23095.2, 22492.0, 22755.9, 21511.9]),
                   5: ({'kind': 'hole', 'pick': 'other', 'thread': True, 'wall': 2}, [None, None, None, 31200.0]),
                   6: ({'kind': 'hole', 'pick': 'wall', 'thread': True, 'wall': 2}, [23208.3, 23007.3, 22755.9, 21511.9])},
    'two_pockets': {   6: ({'kind': 'hole', 'pick': 'wall', 'thread': True, 'wall': 6}, [23095.2, 22693.1, 22869.0, 22642.8]),
                       7: ({'kind': 'hole', 'pick': 'wall', 'thread': True, 'wall': 7}, [23773.8, 23371.7, 22869.0, 21964.2]),
                       8: ({'kind': 'hole', 'pick': 'other', 'thread': True, 'wall': 6}, [None, None, None, 31200.0]),
                       9: ({'kind': 'hole', 'pick': 'other', 'thread': True, 'wall': 7}, [None, None, None, 31200.0])}}


def classified(topology, selection):
    """The selection answer without the card's description of what was found (tested with the editors)."""
    answer = classify(topology, selection)
    return {k: v for k, v in answer.items() if k not in ("detected", "count") or answer["kind"] == "holes" and k == "count"}


def build(name):
    return split_hole_block() if name == "split" else getattr(scenes, name)()


@pytest.mark.parametrize("name", list(PINS))
def test_selection_and_tools_see_each_face_as_before(name):
    topology = build(name)
    assert {i for i in range(topology.face_count) if classified(topology, Selection(faces=[i]))["kind"] != "new"} == set(PINS[name])
    for face, (kind, volumes) in PINS[name].items():
        assert classified(topology, Selection(faces=[face])) == kind
        for (tool, params), expected in zip(TOOLS, volumes):
            if expected is None:
                with pytest.raises(Exception):
                    run(tool, topology, faces=[face], **params)
            else:
                assert volume(run(tool, topology, faces=[face], **params).shape) == pytest.approx(expected, abs=0.2)


TOOLS = [("fill_hole", {}), ("resize_hole", {"diameter": 8}), ("move_hole", {"dx": 3, "dy": 0, "dz": 0}), ("linear_array", {"count": 2, "rows": 1, "dx": 12})]


def _finders(topology, face):
    """(the hole's description, its round wall as a solid, the walls of its whole cut) of a face; None where the finder does not report it."""
    from pliable.feature_finder import find_feature, wall_of
    from pliable.ops import OperationError

    feature = find_feature(topology, face_id=face)
    h = feature.info if feature is not None else None
    found = None if h is None else (h.faces, round(h.diameter, 3), round(h.depth, 3), h.through, h.bottom, [s["type"] for s in h.stages], [s["type"] for s in h.end_stages], round(h.pass_length, 3))
    try:
        w = wall_of(topology, face)
        wall = (w.boss, round(w.radius, 3), round(w.length, 3))
    except OperationError:
        wall = None
    cut = feature.cutter if feature is not None else None
    return found, wall, None if cut is None else sorted(cut[1])


FINDERS = {
    ("plain", 6): (([6], 6.0, 20.0, True, "through", [], [], 20.0), (False, 3.0, 20.0), [6]),
    ("blind", 6): (([6, 7], 6.0, 8.0, False, "flat", [], [], 20.0), (False, 3.0, 8.0), [6]),
    ("blind", 7): (([6, 7], 6.0, 8.0, False, "flat", [], [], 20.0), None, None),
    ("counterbored", 6): (([6, 7, 8], 6.0, 20.0, True, "through", ["counterbore"], [], 20.0), (False, 6.0, 4.0), [6, 7]),
    ("counterbored", 8): (([6, 7, 8], 6.0, 20.0, True, "through", ["counterbore"], [], 20.0), None, None),
    ("countersunk", 6): (([6, 7, 8], 6.0, 10.0, False, "flat", ["countersink"], [], 20.0), None, [6, 7]),
    ("stepped", 4): (([2, 3, 4, 5, 6], 6.0, 20.0, True, "through", ["counterbore"], ["counterbore"], 20.0), (False, 3.0, 12.0), [2, 4, 6]),
    ("two_pockets", 6): (([6, 8], 6.0, 8.0, False, "flat", [], [], 12.0), (False, 3.0, 8.0), [6]),
    ("two_pockets", 7): (([7, 9], 12.0, 8.0, False, "flat", [], [], 12.0), (False, 6.0, 8.0), [7]),
    ("boss", 6): (None, (True, 5.0, 10.0), None),  # a boss has no hole cut

    ("rounded_edge", 2): (None, None, None),  # a fillet is not reported at all
}


@pytest.mark.parametrize("key", list(FINDERS))
def test_the_three_finders_answer_as_before(key):
    name, face = key
    assert _finders(build(name), face) == FINDERS[key]
