"""Images placed on a plane, for tracing: the entry model, the checks on a file's bytes, and the scale and flip arithmetic.

An image is a flat picture on a plane, built like a datum plane: a per-state list in the document, saved in the project
file. Its entry is a plain dict: `id`, `name`, `plane` ({origin, normal, xdir}; `origin` is the picture's center, its
width runs along `xdir`, its height along normal x xdir), `width` and `height` (model units), `flip_u` and `flip_v`
(the picture is mirrored across its own middle line), `locked`, `opacity` (0.05 to 1; older entries have none, read as 1), `blob` (SHA-256 hex of the file's bytes), `ext` and
`px` (the size in pixels as the page read it). The bytes live once per document (`Document.image_blobs`), not in the
entries. No OpenCASCADE here.
"""

import hashlib
import math

from .sketch.planes import frame

MAX_BYTES = 15 * 1024 * 1024  # an imported file larger than this is refused
START_WIDTH = 100.0  # model units; a new picture is this wide until it is scaled
MIN_OPACITY = 0.05  # a picture can be made faint but never invisible
MAX_SCALE = 1e4  # one Scale image may not change the size by more than this factor either way
EDGE_TOLERANCE = 1e-6  # how far outside the picture a picked point may lie (model units)


class ImageError(ValueError):
    """The file or the request cannot make an image."""


def file_type(data: bytes) -> str:
    """The extension of an image file from its first bytes (never from its name); raises when it is not an image this release reads."""
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[:2] == b"BM":
        return "bmp"
    raise ImageError("That file is not a PNG, JPEG, WebP, GIF or BMP image")


def checked_bytes(data: bytes) -> tuple[str, str]:
    """The content hash and the extension of an image file's bytes, after the size and type checks."""
    if not data:
        raise ImageError("The image file is empty")
    if len(data) > MAX_BYTES:
        raise ImageError(f"The image file is larger than {MAX_BYTES // (1024 * 1024)} MB")
    return hashlib.sha256(data).hexdigest(), file_type(data)


def new_entry(image_id: int, name: str, plane: dict, blob: str, ext: str, px: tuple[int, int]) -> dict:
    """A picture START_WIDTH wide with the file's aspect ratio, centered on the plane's origin."""
    if px[0] < 1 or px[1] < 1:
        raise ImageError("The image has no size")
    return {
        "id": image_id,
        "name": name,
        "plane": {"origin": list(plane["origin"]), "normal": list(plane["normal"]), "xdir": list(plane["xdir"])},
        "width": START_WIDTH,
        "height": START_WIDTH * px[1] / px[0],
        "flip_u": False,
        "flip_v": False,
        "locked": False,
        "opacity": 1.0,
        "blob": blob,
        "ext": ext,
        "px": [int(px[0]), int(px[1])],
    }


def content_of(entry: dict) -> dict:
    """The picture described as a sketch's content: its plane and the four corners as points, so the Move tool's arithmetic for kept sketches (sketchmove.py) moves it."""
    w, h = entry["width"] / 2, entry["height"] / 2
    corners = ((-w, -h), (w, -h), (w, h), (-w, h))
    return {"plane": entry["plane"], "points": [{"id": i, "u": u, "v": v} for i, (u, v) in enumerate(corners)]}


def scaled(entry: dict, first: tuple[float, float], second: tuple[float, float], distance: float) -> dict:
    """The entry scaled so two picked points (plane coordinates from the picture's center, model units) are `distance` apart.
    The scaling is uniform and about the first point, which stays where it is."""
    if not distance > 0 or not math.isfinite(distance):
        raise ImageError("The distance must be larger than zero")
    for u, v in (first, second):
        if abs(u) > entry["width"] / 2 + EDGE_TOLERANCE or abs(v) > entry["height"] / 2 + EDGE_TOLERANCE:
            raise ImageError("Pick both points on the picture")
    current = math.hypot(second[0] - first[0], second[1] - first[1])
    if current < 1e-9:
        raise ImageError("The two points are the same point")
    factor = distance / current
    if not 1 / MAX_SCALE < factor < MAX_SCALE:
        raise ImageError("That scale is too large or too small")
    _, x, y, _ = frame(entry["plane"])
    shift = [(1 - factor) * (first[0] * x[k] + first[1] * y[k]) for k in range(3)]  # the first point's place stays: the center moves toward or away from it
    plane = {**entry["plane"], "origin": [entry["plane"]["origin"][k] + shift[k] for k in range(3)]}
    return {**entry, "plane": plane, "width": entry["width"] * factor, "height": entry["height"] * factor}


def flipped(entry: dict, axis: str) -> dict:
    """The entry with its picture mirrored: axis "u" across its vertical middle line, "v" across its horizontal one."""
    key = {"u": "flip_u", "v": "flip_v"}.get(axis)
    if key is None:
        raise ImageError("Flip across u (horizontally) or v (vertically)")
    return {**entry, key: not entry[key]}

