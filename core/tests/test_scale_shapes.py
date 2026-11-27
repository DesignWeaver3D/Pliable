"""Scaling with a different factor per axis works on ordinary models, not only on simple ones: boxes, cylinders, holes, fillets, the demo bracket,
bodies that were moved or turned first (a location, which the general transform mishandled) and an imported STEP file, through Move/Rotate/Scale and Scale body."""

import base64

import pytest
from build123d import Box, Cylinder, fillet
from OCP.BRepCheck import BRepCheck_Analyzer

from pliable.ops import solids_of
from pliable.server import Session
from pliable.tools import Selection, get_tool
from pliable.topology import Topology
from pliable.volume import volume_of


def _box_with_hole():
    return (Box(40, 40, 20) - Cylinder(5, 30)).wrapped


def _filleted():
    box = Box(40, 40, 20)
    return fillet(box.edges().filter_by(lambda e: e.length > 0)[:4], 3).wrapped


SHAPES = {
    "box": lambda: Box(10, 20, 30).wrapped,
    "cylinder": lambda: Cylinder(5, 20).wrapped,
    "box with a hole": _box_with_hole,
    "box with fillets": _filleted,
}


def _combined(shape, **values):
    return get_tool("move_body").execute(Topology(shape), Selection(), values, preview=False).shape


def _bracket():
    session = Session()
    session.handle({"type": "open_demo", "name": "bracket"})
    return session.document.current.shape


@pytest.mark.parametrize("name", SHAPES)
@pytest.mark.parametrize("factors", [{"sx": 2}, {"sy": 3}, {"sx": 2, "sz": 0.5}, {"sx": 1.5, "sy": 2, "sz": 3}])
def test_non_uniform_scale_of_ordinary_shapes(name, factors):
    shape = SHAPES[name]()
    result = _combined(shape, **factors)
    assert BRepCheck_Analyzer(result).IsValid()
    assert volume_of(result) == pytest.approx(volume_of(shape) * factors.get("sx", 1) * factors.get("sy", 1) * factors.get("sz", 1), rel=2e-2)


@pytest.mark.parametrize("factors", [{"sx": 2}, {"sy": 0.5, "sz": 2}])
def test_non_uniform_scale_of_the_demo_bracket(factors):
    shape = _bracket()
    result = _combined(shape, **factors)
    assert BRepCheck_Analyzer(result).IsValid()
    assert volume_of(result) == pytest.approx(volume_of(shape) * factors.get("sx", 1) * factors.get("sy", 1) * factors.get("sz", 1), rel=2e-2)


def test_scale_body_shares_the_fix():
    shape = _bracket()
    result = get_tool("scale_body").execute(Topology(shape), Selection(), {"scaling": 1, "factor": 2, "factor_y": 1, "factor_z": 1}, preview=False).shape
    assert volume_of(result) == pytest.approx(volume_of(shape) * 2, rel=2e-2)


def test_a_body_that_was_moved_and_turned_can_be_scaled_per_axis():
    session = Session()
    session.handle({"type": "open_demo", "name": "bracket"})
    session.handle({"type": "tool_commit", "tool": "move_body", "params": {"dx": 30, "rz": 40}})  # placed by a location
    before = volume_of(session.document.current.shape)
    session.handle({"type": "tool_commit", "tool": "move_body", "params": {"sx": 2, "sy": 1.5}})
    assert volume_of(session.document.current.shape) == pytest.approx(before * 3, rel=2e-2)
    assert all(BRepCheck_Analyzer(s).IsValid() for s in solids_of(session.document.current.shape))


def test_an_imported_step_file_scales_per_axis():
    source = Session()
    source.handle({"type": "open_demo", "name": "bracket"})
    data = source.handle({"type": "export_cad", "format": "step"})["data"]
    base64.b64decode(data)
    target = Session()
    target.handle({"type": "import_step", "name": "x.step", "extension": "step", "data": data})
    before = volume_of(target.document.current.shape)
    target.handle({"type": "tool_commit", "tool": "move_body", "params": {"sz": 2, "sx": 1.25}})
    assert volume_of(target.document.current.shape) == pytest.approx(before * 2.5, rel=2e-2)
