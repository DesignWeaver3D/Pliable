"""Pinned dimensions on round faces: a hole's diameter, a fillet's radius, and distances from a hole's center follow edits."""


import pytest

from pliable import pinneddims, pinrefs
from pliable.dimedit import _fillet_face
from pliable.ops import OperationError, planar_normal
from pliable.protocol import decode_binary
from pliable.server import RequestError, Session


@pytest.fixture
def bracket() -> Session:
    """The bracket sample: four 8 mm holes through its base, one 14 mm hole through its wall, four 6 mm corner fillets."""
    s = Session()
    s.handle({"type": "open_demo", "name": "bracket"})
    return s


def header(reply: bytes) -> dict:
    return decode_binary(reply)[0]


def holes(s: Session, radius: float) -> list[int]:
    return [i for i, f in s.document.current.faces() if (a := pinrefs.axis_of(f)) is not None and a["full"] and a["radius"] == pytest.approx(radius)]


def fillets(s: Session) -> list[int]:
    return [i for i, f in s.document.current.faces() if _fillet_face(s.document.current, f)]


def top_of_base(s: Session) -> int:
    """The flat face the four small holes open on, facing up."""
    return max((i for i, f in s.document.current.faces() if planar_normal(f) is not None and planar_normal(f).Z() > 0.5), key=lambda i: pinneddims._centre(s.document.current.face(i))[2] * -1)


def pin(s: Session, selection: dict) -> dict:
    return header(s.handle({"type": "pin_add", "selection": selection}))["pinned"][-1]


def measured(s: Session, selection: dict) -> list[dict]:
    return s.handle({"type": "measure", "selection": selection})["dimensions"]


def test_a_hole_diameter_can_be_pinned_and_is_drawn_across_the_hole(bracket: Session) -> None:
    hole = holes(bracket, 7)[0]
    assert [(d["kind"], d.get("pinnable")) for d in measured(bracket, {"faces": [hole]})] == [("diameter", True), ("linear", None)]
    pinned = pin(bracket, {"faces": [hole]})
    assert (pinned["kind"], pinned["value"], pinned["intact"]) == ("diameter", pytest.approx(14), True)
    a, b = pinned["points"]
    assert sum((p - q) ** 2 for p, q in zip(a, b)) ** 0.5 == pytest.approx(14)
    assert measured(bracket, {"faces": [hole]})[0]["pinned"] == pinned["id"]


def test_a_pinned_diameter_follows_a_resize_of_its_hole(bracket: Session) -> None:
    hole = holes(bracket, 7)[0]
    pin(bracket, {"faces": [hole]})
    reply = header(bracket.handle({"type": "dimension_edit", "selection": {"faces": [hole]}, "dimension": "hole_diameter", "value": 9, "commit": True}))
    assert reply["pinned"][0]["value"] == pytest.approx(9) and "pinned_note" not in reply
    assert header(bracket.handle({"type": "undo"}))["pinned"][0]["value"] == pytest.approx(14)


def test_the_rim_of_a_hole_pins_the_same_diameter_as_its_wall(bracket: Session) -> None:
    hole = holes(bracket, 7)[0]
    t = bracket.document.current
    rim = next(i for i, e in t.edges() if any(f.IsSame(t.face(hole)) for f in t.edge_faces(e)) and pinneddims.matching(t, pinneddims.Selection(edges=[i]), [pinneddims.make(t, pinneddims.Selection(faces=[hole]), 1)]) == 1)
    pin(bracket, {"faces": [hole]})
    with pytest.raises(RequestError, match="already pinned"):
        bracket.handle({"type": "pin_add", "selection": {"edges": [rim]}})


def test_a_pinned_diameter_follows_a_hole_that_is_moved(bracket: Session) -> None:
    first = holes(bracket, 4)[0]
    pin(bracket, {"faces": [first]})
    before = bracket.document.pinned_list()[0]["ends"][0]["origin"]
    reply = header(bracket.handle({"type": "tool_commit", "tool": "move_hole", "selection": {"faces": [first]}, "params": {"dx": 3, "dy": 0, "dz": 0}}))
    assert reply["pinned"][0]["intact"] and reply["pinned"][0]["value"] == pytest.approx(8)
    assert bracket.document.pinned_list()[0]["ends"][0]["origin"][0] == pytest.approx(before[0] + 3)


def test_a_distance_between_two_hole_centers_follows_a_move_of_one(bracket: Session) -> None:
    a, b = holes(bracket, 4)[:2]
    shown = measured(bracket, {"faces": [a, b]})
    assert [(d["kind"], d["pinnable"]) for d in shown] == [("linear", True)]
    pinned = pin(bracket, {"faces": [a, b]})
    assert (pinned["kind"], pinned["value"]) == ("centres", pytest.approx(35))
    reply = header(bracket.handle({"type": "dimension_edit", "selection": {"faces": [a, b]}, "dimension": "hole_distance", "value": 30, "commit": True}))
    assert reply["pinned"][0]["value"] == pytest.approx(30)
    small = holes(bracket, 4)  # ids change with an edit: one pair of the small holes is the pinned one
    assert [measured(bracket, {"faces": [i, j]})[0]["pinned"] for i in small for j in small if i < j].count(pinned["id"]) == 1


def test_a_distance_from_a_hole_center_to_a_face_follows_a_pull_of_the_face(bracket: Session) -> None:
    hole = holes(bracket, 4)[0]
    t = bracket.document.current
    side = next(i for i, f in t.faces() if planar_normal(f) is not None and planar_normal(f).Y() < -0.5)
    assert [(d["kind"], d.get("pinnable")) for d in measured(bracket, {"faces": [hole, side]})] == [("linear", True)]
    pinned = pin(bracket, {"faces": [hole, side]})
    assert pinned["kind"] == "centre_face"
    reply = header(bracket.handle({"type": "tool_commit", "tool": "push_pull", "selection": {"faces": [side]}, "params": {"distance": 2}}))
    assert reply["pinned"][0]["value"] == pytest.approx(pinned["value"] + 2)


def test_a_fillet_radius_can_be_pinned_and_follows_a_new_radius(bracket: Session) -> None:
    fillet = fillets(bracket)[0]
    assert [(d["kind"], d.get("pinnable")) for d in measured(bracket, {"faces": [fillet]})] == [("radius", True)]
    pinned = pin(bracket, {"faces": [fillet]})
    assert (pinned["kind"], pinned["value"]) == ("radius", pytest.approx(6))
    reply = header(bracket.handle({"type": "dimension_edit", "selection": {"faces": [fillet]}, "dimension": "fillet_radius", "value": 4, "commit": True}))
    assert [p["value"] for p in reply["pinned"]] == [pytest.approx(4)]


def test_growing_the_whole_body_takes_a_pinned_diameter_along(bracket: Session) -> None:
    pin(bracket, {"faces": holes(bracket, 7)[:1]})
    reply = header(bracket.handle({"type": "tool_commit", "tool": "offset_body", "selection": {}, "params": {"distance": 1}}))
    assert [p["value"] for p in reply["pinned"]] == [pytest.approx(12)]


def test_filling_a_pinned_hole_drops_its_dimension_and_says_so(bracket: Session) -> None:
    hole = holes(bracket, 7)[0]
    pin(bracket, {"faces": [hole]})
    reply = header(bracket.handle({"type": "tool_commit", "tool": "fill_hole", "selection": {"faces": [hole]}, "params": {}}))
    assert reply["pinned"] == [] and reply["pinned_note"] == "1 pinned dimension was removed with its face."
    assert len(header(bracket.handle({"type": "undo"}))["pinned"]) == 1


def test_moving_the_whole_body_carries_a_pinned_diameter(bracket: Session) -> None:
    pin(bracket, {"faces": holes(bracket, 7)[:1]})
    before = bracket.document.pinned_list()[0]["ends"][0]["origin"]
    body = bracket.document.current.bodies.bodies[0].id
    reply = header(bracket.handle({"type": "tool_commit", "tool": "move_body", "selection": {"bodies": [body]}, "params": {"dz": 5}}))
    assert reply["pinned"][0]["intact"]
    assert bracket.document.pinned_list()[0]["ends"][0]["origin"][2] == pytest.approx(before[2] + 5)


def test_dimensions_with_nothing_to_follow_cannot_be_pinned(bracket: Session) -> None:
    flat = top_of_base(bracket)
    assert not any(d.get("pinnable") for d in measured(bracket, {"faces": [flat]}))
    with pytest.raises(OperationError, match="cannot be pinned"):
        bracket.handle({"type": "pin_add", "selection": {"faces": [flat]}})


def test_round_pins_are_saved_and_opened_with_the_project(bracket: Session) -> None:
    a, b = holes(bracket, 4)[:2]
    for selection in ({"faces": holes(bracket, 7)[:1]}, {"faces": [a, b]}, {"faces": fillets(bracket)[:1]}):
        pin(bracket, selection)
    saved = bracket.handle({"type": "save_project"})
    other = Session()
    reply = header(other.handle({"type": "open_project", "data": saved["data"]}))
    assert other.document.pinned_list() == bracket.document.pinned_list()
    assert [(p["kind"], p["intact"]) for p in reply["pinned"]] == [("diameter", True), ("centres", True), ("radius", True)]


def test_a_saved_pin_whose_ends_do_not_fit_its_kind_is_refused() -> None:
    plane = {"origin": [0, 0, 0], "normal": [0, 0, 1]}
    with pytest.raises(ValueError):
        pinneddims.from_json([{"id": 1, "kind": "diameter", "value": 4, "anchor": [0, 0, 0], "ends": [plane]}])
    with pytest.raises(KeyError):
        pinneddims.from_json([{"id": 1, "kind": "angle", "value": 4, "anchor": [0, 0, 0], "ends": [plane, plane]}])
    assert pinneddims.from_json([{"id": 1, "value": 4, "anchor": [0, 0, 0], "ends": [plane, plane]}])[0]["kind"] == "distance"  # a file from before kinds existed
