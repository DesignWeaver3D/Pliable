import base64
import math

import pytest

from pliable import images, projectfile
from pliable.autosave import Autosaver
from pliable.server import RequestError, Session

from test_autosave import die
from test_datums import block_session, z_faces
from test_sketch_store import header, make

# a 2 x 1 pixel PNG (the header and data are valid; only the first bytes and the size the page read matter to the core)
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAD0lEQVR4nGP8z8Dwn4EBAAkGAQFtQ+JQAAAAAElFTkSuQmCC")


def add(session, **extra):
    request = {"type": "image_add", "data": base64.b64encode(PNG).decode(), "px": [2, 1], "plane": "XY", **extra}
    return header(session.handle(request))


def edit(session, kind, image_id=1, **extra):
    return header(session.handle({"type": kind, "image_id": image_id, **extra}))


def test_add_on_a_standard_plane_starts_100_wide_with_the_file_aspect():
    session = block_session()
    h = add(session, offset=5, name="Front view")
    entry = h["images"][0]
    assert h["imageId"] == 1 and entry["name"] == "Front view" and entry["ext"] == "png" and entry["px"] == [2, 1]
    assert entry["plane"]["origin"] == [0, 0, 5] and entry["width"] == 100 and entry["height"] == 50
    assert entry["locked"] is False and entry["flip_u"] is False and entry["flip_v"] is False
    assert add(session)["images"][1]["name"] == "Image 2"


def test_add_on_a_face_sits_on_the_face_plane():
    session = block_session()
    high = z_faces(session)[-1]
    entry = header(session.handle({"type": "image_add", "data": base64.b64encode(PNG).decode(), "px": [2, 1], "face": high[0]}))["images"][0]
    assert entry["plane"]["origin"][2] == pytest.approx(high[1])


def test_files_that_are_not_images_or_are_too_big_are_refused():
    session = block_session()
    for data, px in ((b"not an image at all", [2, 1]), (b"", [2, 1]), (PNG + b"0" * images.MAX_BYTES, [2, 1]), (PNG, [0, 1])):
        with pytest.raises(RequestError):
            session.handle({"type": "image_add", "data": base64.b64encode(data).decode(), "px": px, "plane": "XY"})
    with pytest.raises(RequestError):
        session.handle({"type": "image_add", "data": "###", "px": [2, 1], "plane": "XY"})
    assert session.document.image_list() == []


def test_file_types_come_from_the_first_bytes():
    assert images.file_type(b"\xff\xd8\xff\xe0abc") == "jpg"
    assert images.file_type(b"GIF89a....") == "gif"
    assert images.file_type(b"RIFF\x00\x00\x00\x00WEBPVP8 ") == "webp"
    assert images.file_type(b"BM\x00\x00") == "bmp"
    with pytest.raises(images.ImageError):
        images.file_type(b"<svg></svg>")


def test_scale_makes_two_points_the_typed_distance_apart_about_the_first_point():
    session = block_session()
    add(session)  # 100 x 50 centered on the origin
    h = edit(session, "image_scale", first=[-20, 0], second=[30, 0], distance=200)  # 50 apart become 200: factor 4
    entry = h["images"][0]
    assert entry["width"] == pytest.approx(400) and entry["height"] == pytest.approx(200)
    # the first point (-20, 0) is still at (-20, 0): the center moved to -20 + 4 * 20
    assert entry["plane"]["origin"] == pytest.approx([60, 0, 0])
    # a diagonal pair works the same way, and the picture keeps its shape
    h = edit(session, "image_scale", first=[0, 0], second=[3, 4], distance=10)
    assert h["images"][0]["width"] / h["images"][0]["height"] == pytest.approx(2)


def test_scale_refuses_bad_points_and_distances():
    session = block_session()
    add(session)
    for args in (
        {"first": [0, 0], "second": [0, 0], "distance": 5},  # the same point
        {"first": [0, 0], "second": [10, 0], "distance": 0},
        {"first": [0, 0], "second": [10, 0], "distance": -3},
        {"first": [0, 0], "second": [10, 0], "distance": float("nan")},
        {"first": [0, 0], "second": [999, 0], "distance": 5},  # off the picture
        {"first": [0, 0], "second": [10, 0], "distance": 1e9},  # too large a change
        {"first": [0], "second": [10, 0], "distance": 5},
    ):
        with pytest.raises(RequestError):
            edit(session, "image_scale", **args)
    assert session.document.image_list()[0]["width"] == 100


def test_place_puts_the_picture_on_another_plane_and_forgets_a_move():
    session = block_session()
    add(session)
    edit(session, "image_flip", axis="u")
    header(session.handle({"type": "image_move", "image_id": 1, "params": {"dx": 7, "rx": 30}, "commit": True}))
    entry = edit(session, "image_place", plane="XZ", offset=4)["images"][0]
    assert entry["plane"]["origin"] == pytest.approx([0, -4, 0])
    assert entry["flip_u"] is True and entry["width"] == 100
    entry = edit(session, "image_place", origin=[1, 2, 3], normal=[0, 0, 1])["images"][0]
    assert entry["plane"]["origin"] == [1, 2, 3] and entry["plane"]["normal"] == pytest.approx([0, 0, 1])
    high = z_faces(session)[-1]
    assert edit(session, "image_place", face=high[0])["images"][0]["plane"]["origin"][2] == pytest.approx(high[1])
    with pytest.raises(RequestError):
        edit(session, "image_place", plane="AB")
    edit(session, "image_lock", locked=True)
    with pytest.raises(RequestError):
        edit(session, "image_place", plane="XY")
    assert header(session.handle({"type": "undo"}))["images"][0]["locked"] is False


def test_shift_and_opacity_and_a_picked_plane_with_an_offset():
    session = block_session()
    add(session)
    header(session.handle({"type": "image_move", "image_id": 1, "params": {"rx": 90}, "commit": True}))  # stands up: normal now along -Y or +Y
    before = session.document.image_list()[0]["plane"]
    entry = edit(session, "image_shift", distance=5)["images"][0]
    moved = [entry["plane"]["origin"][k] - before["origin"][k] for k in range(3)]
    assert moved == pytest.approx([5 * before["normal"][k] for k in range(3)], abs=1e-9)
    assert entry["plane"]["xdir"] == before["xdir"]
    with pytest.raises(RequestError):
        edit(session, "image_shift", distance=float("nan"))
    assert edit(session, "image_opacity", opacity=0.3)["images"][0]["opacity"] == pytest.approx(0.3)
    assert edit(session, "image_opacity", opacity=0)["images"][0]["opacity"] == pytest.approx(images.MIN_OPACITY)
    edit(session, "image_lock", locked=True)
    assert edit(session, "image_opacity", opacity=1)["images"][0]["opacity"] == 1  # display, so a locked picture may change it
    with pytest.raises(RequestError):
        edit(session, "image_shift", distance=1)
    edit(session, "image_lock", locked=False)
    entry = edit(session, "image_place", origin=[0, 0, 1], normal=[0, 0, 1], offset=4)["images"][0]
    assert entry["plane"]["origin"] == pytest.approx([0, 0, 5])


def test_flip_toggles_one_axis_and_is_undoable():
    session = block_session()
    add(session)
    assert edit(session, "image_flip", axis="u")["images"][0]["flip_u"] is True
    assert edit(session, "image_flip", axis="v")["images"][0]["flip_v"] is True
    assert edit(session, "image_flip", axis="u")["images"][0]["flip_u"] is False
    with pytest.raises(RequestError):
        edit(session, "image_flip", axis="w")
    assert header(session.handle({"type": "undo"}))["images"][0]["flip_u"] is True


def test_rename_duplicate_delete_and_undo_keep_the_bytes():
    session = block_session()
    add(session, name="A")
    assert edit(session, "image_rename", name="Top")["images"][0]["name"] == "Top"
    with pytest.raises(RequestError):
        edit(session, "image_rename", name="  ")
    h = edit(session, "image_duplicate")
    assert [e["name"] for e in h["images"]] == ["Top", "Top copy"] and h["imageId"] == 2
    assert h["images"][1]["blob"] == h["images"][0]["blob"]
    assert [e["id"] for e in edit(session, "image_delete", image_id=1)["images"]] == [2]
    with pytest.raises(RequestError):
        edit(session, "image_delete", image_id=1)
    assert len(header(session.handle({"type": "undo"}))["images"]) == 2  # the first one is back
    assert base64.b64decode(session.handle({"type": "image_data", "blob": h["images"][0]["blob"]})["data"]) == PNG
    assert add(session)["imageId"] == 3  # ids are never reused
    with pytest.raises(RequestError):
        session.handle({"type": "image_data", "blob": "nope"})


def test_a_locked_image_refuses_edits_but_can_be_renamed_and_unlocked():
    session = block_session()
    add(session)
    assert edit(session, "image_lock", locked=True)["images"][0]["locked"] is True
    for kind, extra in (("image_flip", {"axis": "u"}), ("image_scale", {"first": [0, 0], "second": [10, 0], "distance": 5}), ("image_delete", {})):
        with pytest.raises(RequestError):
            edit(session, kind, **extra)
    with pytest.raises(RequestError):
        session.handle({"type": "image_move", "image_id": 1, "params": {"dx": 1}})
    assert edit(session, "image_rename", name="Kept")["images"][0]["name"] == "Kept"
    assert edit(session, "image_lock", locked=False)["images"][0]["locked"] is False
    assert edit(session, "image_flip", axis="u")["images"][0]["flip_u"] is True


def test_move_previews_without_changing_then_commits_or_copies():
    session = block_session()
    add(session)
    before = session.document.image_list()
    preview = session.handle({"type": "image_move", "image_id": 1, "params": {"dx": 10, "dy": 5, "dz": 2}})
    assert preview["plane"]["origin"] == pytest.approx([10, 5, 2]) and preview["handles"]
    assert session.document.image_list() == before
    h = header(session.handle({"type": "image_move", "image_id": 1, "params": {"dx": 10, "dy": 5, "dz": 2}, "commit": True}))
    assert h["images"][0]["plane"]["origin"] == pytest.approx([10, 5, 2]) and h["images"][0]["width"] == 100
    # turning 90 degrees about X stands the picture up (its normal was +Z)
    h = header(session.handle({"type": "image_move", "image_id": 1, "params": {"rx": 90}, "commit": True}))
    assert abs(h["images"][0]["plane"]["normal"][2]) < 1e-9
    h = header(session.handle({"type": "image_move", "image_id": 1, "params": {"dx": 100, "copy": 1}, "commit": True}))
    assert [e["name"] for e in h["images"]] == ["Image 1", "Image 1 copy"] and h["imageId"] == 2
    assert h["images"][0]["plane"]["origin"][0] == pytest.approx(10)  # the original stayed
    assert h["images"][1]["plane"]["origin"][0] == pytest.approx(110)


def test_images_survive_save_load_and_a_core_restart(tmp_path):
    session = block_session(tmp_path)
    add(session, name="Side", plane="XZ")
    edit(session, "image_flip", axis="v")
    saved = session.handle({"type": "save_project"})
    other = Session()
    h = header(other.handle({"type": "open_project", "data": saved["data"]}))
    assert h["images"] == session.document.image_list() and h["images"][0]["flip_v"] is True
    assert base64.b64decode(other.handle({"type": "image_data", "blob": h["images"][0]["blob"]})["data"]) == PNG
    assert other.document.new_image_id() == 2
    session.autosaver.flush()
    die(session.autosaver)
    restarted = Session(Autosaver(tmp_path))
    h = header(restarted.handle({"type": "restore_session"}))
    assert h["images"] == session.document.image_list()
    assert base64.b64decode(restarted.handle({"type": "image_data", "blob": h["images"][0]["blob"]})["data"]) == PNG
    assert header(restarted.handle({"type": "undo"}))["images"][0]["flip_v"] is False


def test_the_project_file_stores_each_picture_file_once_and_never_the_undo_history():
    import io
    import zipfile

    session = block_session()
    add(session)
    edit(session, "image_duplicate")  # two entries, one file
    data = base64.b64decode(session.handle({"type": "save_project"})["data"])
    names = zipfile.ZipFile(io.BytesIO(data)).namelist()
    assert [n for n in names if n.startswith("images/")] == [f"images/{session.document.image_list()[0]['blob']}.png"]
    project = projectfile.unpack(data)
    assert len(project.images) == 2 and project.image_next == 3 and list(project.image_blobs.values()) == [PNG]


def test_a_project_without_images_opens_with_none_and_a_missing_file_is_refused():
    session = block_session()
    saved = session.handle({"type": "save_project"})
    other = Session()
    assert header(other.handle({"type": "open_project", "data": saved["data"]}))["images"] == []
    add(session)
    raw = base64.b64decode(session.handle({"type": "save_project"})["data"])
    import io
    import zipfile

    src = zipfile.ZipFile(io.BytesIO(raw))
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        for n in src.namelist():
            if not n.startswith("images/"):
                z.writestr(n, src.read(n))
    with pytest.raises(RequestError):
        Session().handle({"type": "open_project", "data": base64.b64encode(out.getvalue()).decode()})


def test_scaled_helper_keeps_the_first_point_fixed():
    entry = images.new_entry(1, "x", {"origin": [0, 0, 0], "normal": [0, 0, 1], "xdir": [1, 0, 0]}, "h", "png", (2, 1))
    result = images.scaled(entry, (-20, 10), (30, 10), 100)  # 50 apart become 100: factor 2
    ox, oy, _ = result["plane"]["origin"]
    # the first point in plane coordinates from the new center must be (-20, 10) * factor away from it
    assert (-20 - ox, 10 - oy) == pytest.approx((-40, 20))
    assert math.isclose(result["width"], 200)


def keep_attached(session, image_id=1):
    reply = session.handle({"type": "sketch_keep", "sketch": make(session, w=10), "attach_image": image_id})
    return header(reply)["sketchId"]


def plane_of(session, sketch_id):
    return next(e for e in session.document.sketches if e["id"] == sketch_id)["sketch"]["plane"]


def test_a_sketch_kept_with_attach_image_follows_the_picture_and_can_let_go():
    session = block_session()
    add(session)
    sid = keep_attached(session)
    assert header(session.handle({"type": "sketch_keep", "sketch": make(session)}))["sketches"][-1].get("attached_image") is None
    assert [s.get("attached_image") for s in session.document.sketch_list()][0] == 1
    header(session.handle({"type": "image_move", "image_id": 1, "params": {"dx": 10, "dy": 5}, "commit": True}))
    assert plane_of(session, sid)["origin"] == pytest.approx([10, 5, 0])
    edit(session, "image_shift", distance=3)
    assert plane_of(session, sid)["origin"] == pytest.approx([10, 5, 3])
    edit(session, "image_place", plane="XZ")  # onto another plane: the sketch is stood up with it
    assert plane_of(session, sid)["normal"] == pytest.approx([0, -1, 0])
    assert plane_of(session, sid)["origin"] == pytest.approx([0, 0, 0])
    assert header(session.handle({"type": "undo"}))["sketches"][0]["attached_image"] == 1  # one undo step for both
    assert plane_of(session, sid)["origin"] == pytest.approx([10, 5, 3])
    header(session.handle({"type": "sketch_detach", "sketch_id": sid}))
    assert "attached_image" not in session.document.sketches[0]
    edit(session, "image_shift", distance=1)
    assert plane_of(session, sid)["origin"] == pytest.approx([10, 5, 3])  # no longer follows
    with pytest.raises(RequestError):
        session.handle({"type": "sketch_detach", "sketch_id": sid})


def test_scaling_a_picture_scales_the_attached_sketch_with_it():
    session = block_session()
    add(session)  # 100 x 50 centered on the origin
    sid = keep_attached(session)
    before = next(e for e in session.document.sketches if e["id"] == sid)["sketch"]
    edit(session, "image_scale", first=[0, 0], second=[10, 0], distance=30)  # factor 3 about the center
    after = next(e for e in session.document.sketches if e["id"] == sid)["sketch"]
    assert [(p["u"], p["v"]) for p in after["points"]] == pytest.approx([(3 * p["u"], 3 * p["v"]) for p in before["points"]])


def test_deleting_a_picture_lets_its_sketches_go_and_an_unknown_image_is_ignored():
    session = block_session()
    add(session)
    keep_attached(session)
    edit(session, "image_delete")
    assert "attached_image" not in session.document.sketches[0]
    assert "attached_image" not in session.document.sketches[0] and keep_attached(session, 99) and "attached_image" not in session.document.sketches[-1]


def test_attachment_is_saved_with_the_project(tmp_path):
    session = block_session(tmp_path)
    add(session)
    keep_attached(session)
    saved = session.handle({"type": "save_project"})
    other = Session()
    header(other.handle({"type": "open_project", "data": saved["data"]}))
    assert other.document.sketch_list()[0]["attached_image"] == 1


def test_moving_an_attached_sketch_moves_its_picture_and_the_other_sketches_on_it():
    session = block_session()
    add(session)
    first = keep_attached(session)
    second = keep_attached(session)
    header(session.handle({"type": "sketch_move", "sketch_id": first, "params": {"dx": 10, "dy": 5}, "commit": True}))
    assert session.document.image_list()[0]["plane"]["origin"] == pytest.approx([10, 5, 0])
    assert plane_of(session, second)["origin"] == pytest.approx([10, 5, 0])
    assert plane_of(session, first)["origin"] == pytest.approx([10, 5, 0])
    header(session.handle({"type": "undo"}))  # one undo step for all of it
    assert session.document.image_list()[0]["plane"]["origin"] == pytest.approx([0, 0, 0])
    header(session.handle({"type": "sketch_detach", "sketch_id": first}))
    header(session.handle({"type": "sketch_move", "sketch_id": first, "params": {"dx": 4}, "commit": True}))
    assert session.document.image_list()[0]["plane"]["origin"] == pytest.approx([0, 0, 0])  # let go: moves alone
    edit(session, "image_lock", locked=True)
    with pytest.raises(RequestError):
        session.handle({"type": "sketch_move", "sketch_id": second, "params": {"dx": 1}, "commit": True})
