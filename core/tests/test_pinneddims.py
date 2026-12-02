"""Pinned dimensions: a pinned distance between two flat faces follows its faces through edits and never stops one."""

import pytest
from OCP.BRepAdaptor import BRepAdaptor_Curve, BRepAdaptor_Surface
from OCP.BRepBuilderAPI import BRepBuilderAPI_Transform
from OCP.GeomAbs import GeomAbs_Cylinder
from OCP.gp import gp_Trsf, gp_Vec

from pliable import pinneddims
from pliable.ops import OperationError, OpResult, planar_normal
from pliable.protocol import decode_binary
from pliable.server import RequestError, Session
from pliable.tools import Selection
from pliable.topology import Topology
from pliable.volume import volume_of

BLOCK_VOLUME = 40 * 30 * 20


@pytest.fixture
def block() -> Session:
    """A 40 x 30 x 20 block centered on the origin."""
    s = Session()
    s.handle({"type": "open_demo", "name": "block"})
    return s


def x_face(s: Session, sign: int) -> int:
    """The id of the flat face whose outward normal is along X in the direction of `sign`."""
    return next(i for i, f in s.document.current.faces() if planar_normal(f) is not None and planar_normal(f).X() * sign > 0.5)


def x_planes(s: Session) -> list[float]:
    return sorted({round(BRepAdaptor_Surface(f).Plane().Location().X(), 6) for _, f in s.document.current.faces() if planar_normal(f) is not None and abs(planar_normal(f).X()) > 0.5})


def pin_width(s: Session) -> dict:
    header = decode_binary(s.handle({"type": "pin_add", "selection": {"faces": [x_face(s, -1), x_face(s, 1)]}}))[0]
    return header["pinned"][0]


def push(s: Session, face: int, distance: float, commit: bool = True) -> dict:
    kind = "tool_commit" if commit else "tool_preview"
    return decode_binary(s.handle({"type": kind, "tool": "push_pull", "selection": {"faces": [face]}, "params": {"distance": distance}}))[0]


def test_pinning_the_width_records_its_value_and_where_to_draw_it(block: Session) -> None:
    pinned = pin_width(block)
    assert pinned["value"] == pytest.approx(40)
    assert pinned["intact"]
    assert abs(pinned["points"][0][0] - pinned["points"][1][0]) == pytest.approx(40)


def top_face(s: Session) -> int:
    return next(i for i, f in s.document.current.faces() if planar_normal(f) is not None and planar_normal(f).Z() > 0.5)


def test_pulling_an_end_takes_the_pinned_dimension_along_and_changes_its_value(block: Session) -> None:
    pin_width(block)
    header = push(block, x_face(block, 1), 5)
    assert x_planes(block) == [-20, 25]
    assert header["pinned"][0]["value"] == pytest.approx(45)
    assert sorted(p[0] for p in header["pinned"][0]["points"]) == pytest.approx([-20, 25])
    header = push(block, x_face(block, -1), -3)
    assert header["pinned"][0]["value"] == pytest.approx(42)
    assert sorted(end["origin"][0] for end in block.document.pinned_list()[0]["ends"]) == pytest.approx([-17, 25])


def test_a_preview_shows_the_pinned_dimension_where_the_edit_would_put_it(block: Session) -> None:
    pin_width(block)
    header = push(block, x_face(block, 1), 5, commit=False)
    assert header["pinned"][0]["value"] == pytest.approx(45)
    assert block.document.pinned_list()[0]["value"] == pytest.approx(40)  # nothing is recorded by a preview


def test_a_face_that_is_not_an_end_leaves_the_pinned_dimension_as_it_is(block: Session) -> None:
    pin_width(block)
    push(block, top_face(block), 5)
    assert volume_of(block.document.current.shape) == pytest.approx(40 * 30 * 25)
    assert block.document.pinned_list()[0]["value"] == pytest.approx(40)


def test_adding_onto_a_pinned_end_leaves_the_dimension_as_it_is(block: Session) -> None:
    pin_width(block)
    block.handle({"type": "tool_commit", "tool": "add_boss", "selection": {"faces": [x_face(block, 1)]}, "params": {"diameter": 8, "height": 6}})
    assert any(BRepAdaptor_Surface(f).GetType() == GeomAbs_Cylinder for _, f in block.document.current.faces())
    assert volume_of(block.document.current.shape) > BLOCK_VOLUME
    assert block.document.pinned_list()[0]["value"] == pytest.approx(40)


def test_typing_a_value_into_a_pinned_dimension_changes_it(block: Session) -> None:
    pin_width(block)
    block.handle({"type": "dimension_edit", "selection": {"faces": [x_face(block, -1), x_face(block, 1)]}, "dimension": "face_distance", "value": 50, "commit": True})
    assert x_planes(block)[1] - x_planes(block)[0] == pytest.approx(50)
    assert block.document.pinned_list()[0]["value"] == pytest.approx(50)


def test_an_edit_that_tilts_a_pinned_end_drops_the_dimension_and_says_so(block: Session) -> None:
    pin_width(block)
    header = decode_binary(block.handle({"type": "tool_commit", "tool": "draft", "selection": {"faces": [x_face(block, 1)]}, "params": {"angle": 5}}))[0]
    assert header["pinned"] == []
    assert header["pinned_note"] == "1 pinned dimension was removed with its face."
    assert decode_binary(block.handle({"type": "undo"}))[0]["pinned"][0]["value"] == pytest.approx(40)


def test_a_preview_of_such_an_edit_says_nothing_and_records_nothing(block: Session) -> None:
    pin_width(block)
    header = decode_binary(block.handle({"type": "tool_preview", "tool": "draft", "selection": {"faces": [x_face(block, 1)]}, "params": {"angle": 5}}))[0]
    assert header["pinned"] == [] and "pinned_note" not in header
    assert len(block.document.pinned_list()) == 1


def test_faces_that_cannot_be_told_apart_after_an_edit_drop_the_dimension() -> None:
    bracket = Session()
    bracket.handle({"type": "open_demo", "name": "bracket"})
    for edge, _ in bracket.document.current.edges():
        try:
            bracket.handle({"type": "pin_add", "selection": {"edges": [edge]}})
        except (OperationError, RequestError):
            continue
        if bracket.document.pinned_list()[0]["value"] == pytest.approx(10):
            break
        bracket.handle({"type": "pin_remove", "pin_id": bracket.document.pinned_list()[0]["id"]})
    header = decode_binary(bracket.handle({"type": "tool_commit", "tool": "offset_body", "selection": {}, "params": {"distance": 1}}))[0]
    assert header["pinned"] == []
    assert "pinned dimension was removed" in header["pinned_note"]


def test_undo_and_redo_carry_the_pinned_dimension(block: Session) -> None:
    pin_width(block)
    block.handle({"type": "tool_commit", "tool": "move_body", "selection": {"bodies": [1]}, "params": {"dx": 7}})
    block.handle({"type": "undo"})
    assert sorted(end["origin"][0] for end in block.document.pinned_list()[0]["ends"]) == pytest.approx([-20, 20])
    block.handle({"type": "undo"})
    assert block.document.pinned_list() == []
    block.handle({"type": "redo"})
    assert len(block.document.pinned_list()) == 1


def test_a_removed_pin_is_gone_and_the_model_is_untouched(block: Session) -> None:
    pinned = pin_width(block)
    header = decode_binary(block.handle({"type": "pin_remove", "pin_id": pinned["id"]}))[0]
    assert header["pinned"] == []
    assert x_planes(block) == [-20, 20]
    with pytest.raises(RequestError):
        block.handle({"type": "pin_remove", "pin_id": pinned["id"]})


def test_an_edge_length_is_pinned_as_the_distance_between_its_end_faces(block: Session) -> None:
    t = block.document.current
    edge = next(i for i, e in t.edges() if all(abs(planar_normal(f).X()) < 0.5 for f in t.edge_faces(e)))
    header = decode_binary(block.handle({"type": "pin_add", "selection": {"edges": [edge]}}))[0]
    assert header["pinned"][0]["value"] == pytest.approx(40)
    start, end = header["pinned"][0]["points"]
    curve = BRepAdaptor_Curve(t.edge(edge))
    ends = [curve.Value(p) for p in (curve.FirstParameter(), curve.LastParameter())]
    drawn = [c for point in sorted([start, end]) for c in point]
    assert drawn == pytest.approx([c for point in sorted([p.X(), p.Y(), p.Z()] for p in ends) for c in point])  # drawn along the edge it was pinned on
    assert push(block, x_face(block, 1), 5)["pinned"][0]["value"] == pytest.approx(45)


def test_a_measurement_of_a_pinned_dimension_names_its_pin(block: Session) -> None:
    pinned = pin_width(block)
    dims = block.handle({"type": "measure", "selection": {"faces": [x_face(block, -1), x_face(block, 1)]}})["dimensions"]
    assert [d["pinned"] for d in dims if (d.get("edit") or {}).get("kind") == "face_distance"] == [pinned["id"]]


def rib_x_faces(s: Session) -> list[int]:
    """The two X faces of a 10 mm cube joined onto the top of the block."""
    return [i for i, f in s.document.current.faces() if planar_normal(f) is not None and abs(planar_normal(f).X()) > 0.5 and abs(abs(BRepAdaptor_Surface(f).Plane().Location().X()) - 20) > 1]


@pytest.fixture
def ribbed(block: Session) -> Session:
    """The block with a 10 mm cube joined onto its top, the cube's width along X pinned."""
    block.handle({"type": "tool_commit", "tool": "add_box", "selection": {}, "params": {"width": 10, "depth": 10, "height": 10, "x": 0, "y": 0, "z": 15, "new_body": 1}})
    block.handle({"type": "tool_commit", "tool": "body_boolean", "selection": {"bodies": [b.id for b in block.document.current.bodies.bodies]}, "params": {"mode": 0}})
    assert len(block.document.current.bodies.bodies) == 1
    assert len(rib_x_faces(block)) == 2
    block.handle({"type": "pin_add", "selection": {"faces": rib_x_faces(block)}})
    assert block.document.pinned_list()[0]["value"] == pytest.approx(10)
    return block


def test_a_stretch_of_one_end_takes_the_pinned_dimension_along(ribbed: Session) -> None:
    ribbed.handle({"type": "tool_commit", "tool": "stretch", "selection": {"faces": rib_x_faces(ribbed)[:1]}, "params": {"dx": 3}})
    assert len(ribbed.document.pinned_list()) == 1
    assert ribbed.document.pinned_list()[0]["value"] == pytest.approx(distance_between(ribbed, rib_x_faces(ribbed)))


def distance_between(s: Session, faces: list[int]) -> float:
    a, b = [BRepAdaptor_Surface(s.document.current.face(i)).Plane().Location().X() for i in faces]
    return abs(a - b)


def test_faces_that_move_together_take_the_dimension_along_at_the_same_value(block: Session) -> None:
    """The rule itself, on a result in which both ends moved by the same amount (as a stretch of both would leave them)."""
    before = block.document.current
    pinned = [pinneddims.make(before, Selection(faces=[x_face(block, -1), x_face(block, 1)]), 1)]
    shift = gp_Trsf()
    shift.SetTranslation(gp_Vec(3, 0, 0))
    after = Topology(BRepBuilderAPI_Transform(before.shape, shift, True).Shape())
    held = pinneddims.follow(before, after, OpResult(after.shape, []), pinned)
    assert sorted(end["origin"][0] for end in held[0]["ends"]) == pytest.approx([-17, 23])
    assert held[0]["value"] == pytest.approx(40)
    assert pinneddims.intact(after, held[0])


def test_pinning_the_same_dimension_twice_is_refused(block: Session) -> None:
    pin_width(block)
    with pytest.raises(RequestError):
        pin_width(block)


def test_moving_the_whole_body_carries_the_pinned_dimension(block: Session) -> None:
    pin_width(block)
    block.handle({"type": "tool_commit", "tool": "move_body", "selection": {"bodies": [1]}, "params": {"dx": 7}})
    assert sorted(end["origin"][0] for end in block.document.pinned_list()[0]["ends"]) == pytest.approx([-13, 27])
    assert block.document.pinned_list()[0]["anchor"][0] == pytest.approx(-13)
    assert x_planes(block) == [-13, 27]


def test_turning_the_whole_body_turns_the_pinned_dimension(block: Session) -> None:
    pin_width(block)
    block.handle({"type": "tool_commit", "tool": "move_body", "selection": {"bodies": [1]}, "params": {"rz": 90}})
    pinned = block.document.pinned_list()[0]
    assert all(abs(end["normal"][1]) == pytest.approx(1) for end in pinned["ends"])
    assert decode_binary(block.handle({"type": "undo"}))[0]["pinned"][0]["intact"]
