"""Move/Rotate: one tool moves and turns a body (turn about its own center first, then the move)."""

import math

import pytest
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib

from pliable.protocol import decode_binary
from pliable.server import Session
from pliable.tools import Selection, get_tool
from test_features import volume


def _box(shape):
    box = Bnd_Box()
    BRepBndLib.AddOptimal_s(shape, box, False, False)
    lo, hi = box.CornerMin(), box.CornerMax()
    return (lo.X(), lo.Y(), lo.Z()), (hi.X(), hi.Y(), hi.Z())


def _centre_size(shape):
    lo, hi = _box(shape)
    return [(a + b) / 2 for a, b in zip(lo, hi)], [b - a for a, b in zip(lo, hi)]


def _session():
    s = Session()
    s.handle({"type": "open_demo", "name": "block"})
    s.handle({"type": "tool_commit", "tool": "add_box", "params": {"width": 10, "depth": 20, "height": 30, "x": 100, "new_body": 1}})
    return s


def test_one_tool_moves_and_rotates():
    tool = get_tool("move_body")
    assert tool.label == "Move/Rotate/Scale"
    assert [p.name for p in tool.params] == ["dx", "dy", "dz", "rx", "ry", "rz", "sx", "sy", "sz", "su", "pivot", "px", "py", "pz", "copy"]
    assert not tool.describe()["hidden"]


def test_rotate_then_translate_through_execute():
    s = _session()
    topology = s.document.current
    body = [b.id for b in topology.bodies.bodies][1]
    result = get_tool("move_body").execute(topology, Selection(bodies=[body]), {"rx": 0, "ry": 0, "rz": 90, "dx": 5, "dy": -2, "dz": 7}, preview=False)
    assert volume(result.shape) == pytest.approx(volume(topology.shape))
    # the whole model's box grew to hold the moved body; check the body itself via the second solid
    from pliable.ops import solids_of

    old = _centre_size(solids_of(topology.shape)[1])
    new = _centre_size(solids_of(result.shape)[1])
    assert new[0] == pytest.approx([old[0][0] + 5, old[0][1] - 2, old[0][2] + 7], abs=1e-6)  # center moved by exactly the vector
    assert new[1] == pytest.approx([old[1][1], old[1][0], old[1][2]], abs=1e-6)  # 90 degrees about Z swaps X and Y extents


def test_rotation_is_about_the_body_centre_and_in_x_y_z_order():
    s = _session()
    topology = s.document.current
    from pliable.ops import solids_of

    box = solids_of(topology.shape)[1]
    result = get_tool("move_body").execute(topology, Selection(bodies=[topology.bodies.bodies[1].id]), {"rx": 90, "rz": 90}, preview=False)
    centre0, size0 = _centre_size(box)
    centre1, size1 = _centre_size(solids_of(result.shape)[1])
    assert centre1 == pytest.approx(centre0, abs=1e-6)
    # X by 90 turns (10, 20, 30) into (10, 30, 20); Z by 90 then swaps X and Y: (30, 10, 20)
    assert size1 == pytest.approx([30, 10, 20], abs=1e-6)


def test_session_commit_is_one_undo_step_and_keeps_the_body():
    s = _session()
    volume_before = volume(s.document.current.shape)
    body = s.document.current.bodies.bodies[1].id
    reply = s.handle({"type": "tool_commit", "tool": "move_body", "selection": {"bodies": [body]}, "params": {"rz": 90, "dx": 3}})
    header = decode_binary(reply)[0]
    assert [b["id"] if isinstance(b, dict) else b[0] for b in header["bodies"]][1] == body
    assert volume(s.document.current.shape) == pytest.approx(volume_before)
    s.handle({"type": "undo"})
    from pliable.ops import solids_of

    assert _centre_size(solids_of(s.document.current.shape)[1])[1] == pytest.approx([10, 20, 30], abs=1e-6)


def test_rotation_arcs_declare_axis_ring_and_degrees():
    s = _session()
    body = s.document.current.bodies.bodies[1].id
    handles = {h["param"]: h for h in s.handle({"type": "tool_handles", "tool": "move_body", "selection": {"bodies": [body]}, "params": {"rz": 30}})["handles"]}
    ring = handles["rz"]
    cx, cy, cz, radius = ring["ring"]
    assert ring["axis"] == [0.0, 0.0, 1.0] and ring["unit"] == "°"
    assert (cx, cy, cz) == pytest.approx((105, 10, 15))  # the body's center
    x, y, z = (a - c for a, c in zip(ring["anchor"], (cx, cy, cz)))
    assert math.hypot(x, y) == pytest.approx(radius) and z == pytest.approx(0)
    assert math.degrees(math.atan2(y, x)) == pytest.approx(-135)  # the middle of the arc: the negative quadrant, opposite the move arrows, whatever the angle now
    assert ring["arc"] and ring["span"] == 80  # 5 degrees clear of each axis it lies between
    assert ring["scale"] == pytest.approx(math.degrees(1 / radius))
    assert ring["direction"][0] * x + ring["direction"][1] * y == pytest.approx(0, abs=1e-9)
    assert handles["dx"]["ring"] is None


def test_moving_chosen_bodies_does_not_measure_the_whole_model(monkeypatch):
    """A move with bodies chosen turns each about its own center; the whole model's box (slow on many bodies) is only for no selection."""
    from pliable.tools import move_body

    calls = []
    real = move_body._body_centre
    monkeypatch.setattr(move_body, "_body_centre", lambda shape: calls.append(shape) or real(shape))
    s = _session()
    topology = s.document.current
    body = topology.bodies.bodies[1].id
    get_tool("move_body").execute(topology, Selection(bodies=[body]), {"rz": 90, "dx": 5}, preview=False)
    assert calls == []  # each chosen body is measured on its own (in shared/bodies.py), the whole model is not
    calls.clear()
    get_tool("move_body").execute(topology, Selection(), {"rz": 90, "dx": 5}, preview=False)
    assert len(calls) == 1  # no selection: the whole model's center, once


# ---- Scale: the combined tool scales, then turns, then moves, about the body's center ----

def _second_body(s):
    from pliable.ops import solids_of

    topology = s.document.current
    return topology, topology.bodies.bodies[1].id, solids_of(topology.shape)[1]


def _scaled(values, selection_of=lambda body: Selection(bodies=[body])):
    s = _session()
    topology, body, box = _second_body(s)
    from pliable.ops import solids_of

    result = get_tool("move_body").execute(topology, selection_of(body), values, preview=False)
    return _centre_size(box), _centre_size(solids_of(result.shape)[1]), volume(box), volume(solids_of(result.shape)[1])


def test_uniform_scale_goes_about_the_body_centre():
    (c0, s0), (c1, s1), v0, v1 = _scaled({"su": 2})
    assert c1 == pytest.approx(c0, abs=1e-6)
    assert s1 == pytest.approx([20, 40, 60], abs=1e-6)
    assert v1 == pytest.approx(8 * v0, rel=1e-6)


def test_each_axis_has_its_own_factor_and_su_multiplies_them():
    (c0, _), (c1, s1), v0, v1 = _scaled({"sx": 2, "sy": 3, "sz": 0.5})
    assert c1 == pytest.approx(c0, abs=1e-6)
    assert s1 == pytest.approx([20, 60, 15], abs=1e-6)
    assert v1 == pytest.approx(3 * v0, rel=1e-6)
    _, (_, s2), _, _ = _scaled({"sx": 2, "su": 1.5})
    assert s2 == pytest.approx([30, 30, 45], abs=1e-6)


def test_scale_comes_first_then_the_turn_then_the_move():
    # Scaling X by 2 and then turning 90 degrees about Z gives extents (20, 20, 30) -> (20, 20, 30) swapped to (20, 20, 30)? use a distinct factor
    (c0, _), (c1, s1), _, _ = _scaled({"sx": 3, "rz": 90, "dx": 5, "dy": -2, "dz": 7})
    # scaled first: (30, 20, 30); turned 90 degrees about Z: X and Y swap -> (20, 30, 30); then shifted
    assert s1 == pytest.approx([20, 30, 30], abs=1e-6)
    assert c1 == pytest.approx([c0[0] + 5, c0[1] - 2, c0[2] + 7], abs=1e-6)  # the scale and the turn keep the center; the move shifts it


def test_uniform_scale_turn_and_move_in_one_transform_is_scale_then_turn_then_move():
    s = _session()
    topology, body, box = _second_body(s)
    from pliable.ops import solids_of

    result = get_tool("move_body").execute(topology, Selection(bodies=[body]), {"su": 2, "rx": 90, "dz": 4}, preview=False)
    centre, size = _centre_size(solids_of(result.shape)[1])
    assert size == pytest.approx([20, 60, 40], abs=1e-6)  # (20, 40, 60) after the scale, X by 90 swaps Y and Z
    assert centre == pytest.approx([_centre_size(box)[0][0], _centre_size(box)[0][1], _centre_size(box)[0][2] + 4], abs=1e-6)
    assert volume(solids_of(result.shape)[1]) == pytest.approx(8 * volume(box), rel=1e-6)


def test_scale_applies_to_the_whole_model_and_to_chosen_faces():
    s = _session()
    topology, body, box = _second_body(s)
    whole = get_tool("move_body").execute(topology, Selection(), {"su": 2}, preview=False)
    assert volume(whole.shape) == pytest.approx(8 * volume(topology.shape), rel=1e-6)
    from pliable.ops import solids_of

    face = topology.face_count - 1  # a face of the added box, the last solid
    result = get_tool("move_body").execute(topology, Selection(faces=[face]), {"su": 2}, preview=False)
    assert volume(solids_of(result.shape)[1]) == pytest.approx(8 * volume(box), rel=1e-6)


def test_a_scale_factor_out_of_range_is_refused():
    from pliable.ops import OperationError

    for values in ({"sx": 0}, {"su": 2000}, {"sz": 0.0001}):
        with pytest.raises(OperationError):
            _scaled(values)


def test_scale_cubes_sit_opposite_the_move_arrows_and_one_is_for_all_axes():
    s = _session()
    body = s.document.current.bodies.bodies[1].id
    handles = {h["param"]: h for h in s.handle({"type": "tool_handles", "tool": "move_body", "selection": {"bodies": [body]}, "params": {"sy": 2}})["handles"]}
    for axis, name in enumerate(("sx", "sy", "sz")):
        cube, arrow = handles[name], handles["d" + "xyz"[axis]]
        assert cube["kind"] == "scale" and cube["unit"] == "x"
        assert cube["direction"][axis] == pytest.approx(-1)  # the negative side, opposite the arrow
        assert arrow["direction"][axis] == pytest.approx(1)
        assert cube["radial"][3] > 0 and cube["radial"][:3] == pytest.approx(handles["rz"]["ring"][:3])  # a fixed screen distance from the center
        assert cube["min"] == 1e-3 and cube["max"] == 1e3
    assert handles["sy"]["value"] == 2 and handles["sx"]["value"] == 1
    assert handles["su"]["radial"][3] == 0 and handles["su"]["kind"] == "scale"  # the all-axes cube is on the center


def test_scale_is_unavailable_for_edges():
    from test_move_edge import _chamfer_top_edge, _chamfered_box

    topology = _chamfered_box()
    edge = _chamfer_top_edge(topology)
    tool = get_tool("move_body")
    handles = tool.handles(topology, Selection(edges=[edge]), {"dx": 0, "dy": 0, "dz": 0, "rx": 0, "ry": 0, "rz": 0, "su": 2})
    assert not [h for h in handles if h.kind == "scale"]  # no cubes
    plain = tool.execute(topology, Selection(edges=[edge]), {"dy": 1}, preview=False)
    scaled = tool.execute(topology, Selection(edges=[edge]), {"dy": 1, "su": 2, "sx": 3}, preview=False)
    assert volume(scaled.shape) == pytest.approx(volume(plain.shape))  # the factors are ignored


# ---- A picked base point is the pivot, and the whole gizmo is centered on it ----

def test_scale_about_a_picked_base_point():
    s = _session()
    topology, body, box = _second_body(s)
    from pliable.ops import solids_of

    c0 = _centre_size(box)[0]
    pivot = [c0[0] + 30, c0[1] - 10, c0[2] + 5]  # away from the body's center
    result = get_tool("move_body").execute(topology, Selection(bodies=[body]), {"su": 2, "pivot": 1, "px": pivot[0], "py": pivot[1], "pz": pivot[2]}, preview=False)
    c1, size = _centre_size(solids_of(result.shape)[1])
    assert size == pytest.approx([20, 40, 60], abs=1e-6)
    assert c1 == pytest.approx([pivot[k] + 2 * (c0[k] - pivot[k]) for k in range(3)], abs=1e-6)  # the body's center moves away from the pivot by the factor
    centred = get_tool("move_body").execute(topology, Selection(bodies=[body]), {"su": 2}, preview=False)
    assert _centre_size(solids_of(centred.shape)[1])[0] == pytest.approx(c0, abs=1e-6)  # no base point: about the body's own center


def test_turn_about_a_picked_base_point():
    s = _session()
    topology, body, box = _second_body(s)
    from pliable.ops import solids_of

    c0 = _centre_size(box)[0]
    pivot = [c0[0] + 20, c0[1], c0[2]]
    result = get_tool("move_body").execute(topology, Selection(bodies=[body]), {"rz": 90, "pivot": 1, "px": pivot[0], "py": pivot[1], "pz": pivot[2]}, preview=False)
    c1, _ = _centre_size(solids_of(result.shape)[1])
    assert c1 == pytest.approx([pivot[0], c0[1] - 20, c0[2]], abs=1e-6)  # (-20, 0) from the pivot turned 90 degrees about Z is (0, -20)


def test_the_gizmo_is_centered_on_the_picked_base_point_and_moves_with_the_body():
    s = _session()
    body = s.document.current.bodies.bodies[1].id
    params = {"pivot": 1, "px": 7, "py": 8, "pz": 9, "dx": 4}
    handles = {h["param"]: h for h in s.handle({"type": "tool_handles", "tool": "move_body", "selection": {"bodies": [body]}, "params": params})["handles"]}
    here = [11, 8, 9]  # the base point moved by the move
    assert handles["dx"]["anchor"] == pytest.approx(here)  # the arrows start at the center of the gizmo
    assert handles["rz"]["ring"][:3] == pytest.approx(here)
    assert handles["sx"]["radial"][:3] == pytest.approx(here) and handles["su"]["radial"][:3] == pytest.approx(here)


# ---- Apply to Copy: the original stays and a new body carries the change ----

def _commit_copy(s, body, **params):
    reply = s.handle({"type": "tool_commit", "tool": "move_body", "selection": {"bodies": [body]}, "params": {"copy": 1, **params}})
    return decode_binary(reply)[0]


def test_copy_leaves_the_original_and_adds_one_body_with_the_change():
    from pliable.ops import solids_of

    s = _session()
    topology = s.document.current
    body = topology.bodies.bodies[1].id
    before = solids_of(topology.shape)
    header = _commit_copy(s, body, dx=50, rz=90, su=2)
    now = s.document.current
    solids = solids_of(now.shape)
    assert len(now.bodies.bodies) == len(topology.bodies.bodies) + 1 and len(solids) == len(before) + 1
    assert all(a.IsSame(b) for a, b in zip(before, solids))  # every original solid is the very same shape
    box = _centre_size(before[1])
    centre, size = _centre_size(solids[-1])
    assert size == pytest.approx([40, 20, 60], abs=1e-6)  # scaled first (20, 40, 60), then 90 degrees about Z swaps X and Y
    assert centre == pytest.approx([box[0][0] + 50, box[0][1], box[0][2]], abs=1e-6)
    assert now.bodies.bodies[-1].name == f"{topology.bodies.bodies[1].name} copy"  # named as Duplicate names it
    assert header["selection"]["bodies"] == [now.bodies.bodies[-1].id]  # the copy is selected afterwards


def test_copy_does_not_merge_with_a_body_it_overlaps_and_undo_removes_it_in_one_step():
    from pliable.ops import solids_of

    s = _session()
    body = s.document.current.bodies.bodies[1].id
    count = len(s.document.current.bodies.bodies)
    _commit_copy(s, body, dx=2)  # lies mostly on its original
    assert len(solids_of(s.document.current.shape)) == count + 1
    s.handle({"type": "undo"})
    assert len(s.document.current.bodies.bodies) == count and len(solids_of(s.document.current.shape)) == count


def test_copy_of_a_locked_body_is_allowed_and_the_original_stays_locked_and_in_place():
    from pliable.ops import solids_of

    s = _session()
    body = s.document.current.bodies.bodies[1].id
    s.handle({"type": "set_body_locked", "body": body, "locked": True})
    before = solids_of(s.document.current.shape)
    _commit_copy(s, body, dy=30)
    now = s.document.current
    assert now.bodies.bodies[1].locked and not now.bodies.bodies[-1].locked
    assert before[1].IsSame(solids_of(now.shape)[1])
    # without Copy the same move is refused
    with pytest.raises(Exception):
        s.handle({"type": "tool_commit", "tool": "move_body", "selection": {"bodies": [body]}, "params": {"dy": 30}})


def test_copy_of_a_hidden_body_is_made_like_any_other():
    from pliable.ops import solids_of

    s = _session()
    body = s.document.current.bodies.bodies[1].id
    count = len(s.document.current.bodies.bodies)
    s.handle({"type": "tool_commit", "tool": "move_body", "hidden": [body], "selection": {"bodies": [body]}, "params": {"copy": 1, "dx": 40}})
    assert len(solids_of(s.document.current.shape)) == count + 1


def test_the_default_is_still_the_original_and_edges_ignore_copy():
    from test_move_edge import _chamfer_top_edge, _chamfered_box

    s = _session()
    body = s.document.current.bodies.bodies[1].id
    count = len(s.document.current.bodies.bodies)
    s.handle({"type": "tool_commit", "tool": "move_body", "selection": {"bodies": [body]}, "params": {"dx": 40}})
    assert len(s.document.current.bodies.bodies) == count
    topology = _chamfered_box()
    edge = _chamfer_top_edge(topology)
    result = get_tool("move_body").execute(topology, Selection(edges=[edge]), {"dy": 1, "copy": 1}, preview=False)
    assert not result.copies


def test_copy_with_nothing_selected_copies_the_whole_one_body_model():
    from pliable.ops import solids_of

    s = Session()
    s.handle({"type": "open_demo", "name": "block"})
    topology = s.document.current
    assert len(topology.bodies.bodies) == 1
    before = solids_of(topology.shape)
    reply = s.handle({"type": "tool_commit", "tool": "move_body", "selection": {}, "params": {"copy": 1, "dx": 200}})
    now = s.document.current
    solids = solids_of(now.shape)
    assert len(now.bodies.bodies) == 2 and len(solids) == 2
    assert before[0].IsSame(solids[0])  # the original is the very same shape, in place
    c0, _ = _centre_size(before[0])
    c1, _ = _centre_size(solids[1])
    assert c1 == pytest.approx([c0[0] + 200, c0[1], c0[2]], abs=1e-6)
    assert now.bodies.bodies[1].name == f"{topology.bodies.bodies[0].name} copy"
    assert decode_binary(reply)[0]["selection"]["bodies"] == [now.bodies.bodies[1].id]
