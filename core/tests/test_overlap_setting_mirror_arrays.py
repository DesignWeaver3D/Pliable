"""Mirror and the array tools take the body interaction setting: the default ("others", Merge or cut) fuses the copies into every open body they overlap;
"this" (Leave alone) fuses them only into the body they come from. Hidden and locked bodies are skipped both ways."""
import pytest

from pliable.document import Document
from pliable.demos import load_demo
from pliable.ops import solids_of
from pliable.tools import Selection, get_tool
from pliable.volume import volume_of

# tool id, params, the second body (x, y, z, width, depth, height) that only the copies overlap, extra selection
CASES = {
    "mirror": ("mirror", dict(plane=3, offset=20), (25, -5, -5, 10, 10, 10), {}),
    "linear_array": ("linear_array", dict(count=2, rows=1, dx=40), (25, -5, -5, 10, 10, 10), {}),
    "circular_array": ("circular_array", dict(count=2, angle=90), (-5, 16, -5, 10, 3, 10), {}),
    "concentric_array": ("concentric_array", dict(count=6, rings=1), (20, -5, -5, 30, 10, 10), {}),
    "path_array": ("path_array", dict(count=2), (25, -5, -5, 10, 10, 10), {"edge": True}),
}


def make(case):
    tool_id, params, box, extra = CASES[case]
    document = Document(load_demo("block"))
    x, y, z, w, d, h = box
    add = get_tool("add_box")
    values = {p.name: p.default for p in add.params} | dict(new_body=1, x=x, y=y, z=z, width=w, depth=d, height=h)
    document.commit(add.execute(document.current, Selection(), values, preview=False).shape, "Body")
    return document, tool_id, params, extra


def run(document, tool_id, params, extra, interact=None):
    topology = document.current
    topology.hidden_bodies = getattr(topology, "hidden_bodies", frozenset())
    topology.interact = interact
    edges = []
    if extra.get("edge"):
        from OCP.BRepAdaptor import BRepAdaptor_Curve

        edges = [next(i for i in range(topology.edge_count) if abs(BRepAdaptor_Curve(topology.edge(i)).Line().Direction().X()) > 0.9)]
    tool = get_tool(tool_id)
    values = {p.name: p.default for p in tool.params} | params
    result = tool.execute(topology, Selection(faces=[1], edges=edges), values, preview=False)
    return sorted(round(abs(volume_of(s))) for s in solids_of(result.shape))


@pytest.mark.parametrize("case", CASES)
def test_default_fuses_into_the_second_body_and_leave_alone_does_not(case):
    document, tool_id, params, extra = make(case)
    assert get_tool(tool_id).interaction == "others"
    default = run(document, tool_id, params, extra)
    assert run(document, tool_id, params, extra, "others") == default
    leave = run(document, tool_id, params, extra, "this")
    box = {"circular_array": 300, "concentric_array": 3000}.get(case, 1000)
    assert box in leave  # the second body is left as it was
    assert len(default) < len(leave) or box not in default  # merged into the copies by default


@pytest.mark.parametrize("case", CASES)
def test_hidden_and_locked_bodies_are_skipped_both_ways(case):
    document, tool_id, params, extra = make(case)
    box = {"circular_array": 300, "concentric_array": 3000}.get(case, 1000)
    second = document.current.bodies.bodies[1].id
    document.current.hidden_bodies = frozenset({second})
    for interact in (None, "this", "others"):
        assert box in run(document, tool_id, params, extra, interact)
    document.current.hidden_bodies = frozenset()
    document.set_body_locked(second, True)
    for interact in (None, "this", "others"):
        assert box in run(document, tool_id, params, extra, interact)
