"""Sketches attached to a picture: when the picture is moved, put on another plane, shifted or scaled, the sketches attached to it
(a kept sketch's entry has `attached_image`, the picture's id) go with it, so a tracing stays on the picture it traces. A move is
carried over exactly (the sketch's plane is mapped from the picture's old frame to its new one); a scale also scales the sketch's
points, circle radii and length dimensions. No OpenCASCADE here."""

import copy

from .sketch.planes import frame

# dimension kinds whose value is a length (an angle or a yes/no relation does not change with a scale)
LENGTH_DIMENSIONS = {"distance", "horizontal_distance", "vertical_distance", "radius", "diameter", "minor_radius", "point_line_distance", "round_gap"}


def _dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def _mapper(old_plane: dict, new_plane: dict, factor: float):
    """Functions that carry a world point and a world direction from the picture's old frame to its new one (a point is also scaled by `factor` about the picture's center)."""
    o1, x1, y1, n1 = frame(old_plane)
    o2, x2, y2, n2 = frame(new_plane)

    def direction(d):
        c = (_dot(d, x1), _dot(d, y1), _dot(d, n1))
        return tuple(c[0] * x2[k] + c[1] * y2[k] + c[2] * n2[k] for k in range(3))

    def point(p):
        d = direction(tuple(p[k] - o1[k] for k in range(3)))
        return tuple(o2[k] + factor * d[k] for k in range(3))

    return point, direction


def scaled_content(content: dict, factor: float) -> dict:
    """A sketch's content with every length multiplied by `factor` (points, circle radii and length dimensions)."""
    out = copy.deepcopy(content)
    for p in out.get("points", []):
        p["u"] *= factor
        p["v"] *= factor
    for e in out.get("entities", []):
        if e.get("type") == "circle":
            e["radius"] *= factor
    for c in out.get("constraints", []):
        if c.get("type") in LENGTH_DIMENSIONS and isinstance(c.get("value"), (int, float)):
            c["value"] *= factor
    return out


def follow(entries: list[dict], image_id: int, old_plane: dict, new_plane: dict, factor: float = 1.0) -> list[dict]:
    """The sketch entries with those attached to the picture carried along as it went from `old_plane` to `new_plane` (and was scaled by `factor`). Entries not attached are returned as they were."""
    point, direction = _mapper(old_plane, new_plane, factor)
    result = []
    for entry in entries:
        if entry.get("attached_image") != image_id:
            result.append(entry)
            continue
        content = entry["sketch"]
        plane = content["plane"]
        moved = {**plane, "origin": list(point(plane["origin"])), "normal": list(direction(plane["normal"]))}
        if plane.get("xdir"):
            moved["xdir"] = list(direction(plane["xdir"]))
        content = scaled_content(content, factor) if abs(factor - 1.0) > 1e-12 else copy.deepcopy(content)
        content["plane"] = moved
        result.append({**entry, "sketch": content, "rev": entry["rev"] + 1})
    return result


def carried_plane(plane: dict, old_plane: dict, new_plane: dict) -> dict:
    """A plane carried along with a frame that went from `old_plane` to `new_plane` (a picture moving with a sketch traced on it)."""
    point, direction = _mapper(old_plane, new_plane, 1.0)
    return {**plane, "origin": list(point(plane["origin"])), "normal": list(direction(plane["normal"])), "xdir": list(direction(plane["xdir"]))}


def detached(entries: list[dict], image_id: int | None = None, sketch_id: int | None = None) -> list[dict]:
    """The entries with the attachment removed: from one sketch, or from every sketch attached to a picture."""
    out = []
    for e in entries:
        hit = "attached_image" in e and ((sketch_id is not None and e["id"] == sketch_id) or (image_id is not None and e["attached_image"] == image_id))
        out.append({k: v for k, v in e.items() if k != "attached_image"} if hit else e)
    return out
