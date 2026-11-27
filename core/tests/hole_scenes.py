"""Models with one of each kind of hole and boss, for the tests of the hole and boss finder."""

from pliable.demos import load_demo
from pliable.ops import fillet_chamfer
from pliable.topology import Topology
from test_features import run
from test_holes import top_face


def block():
    return Topology(load_demo("block"))  # 40 x 30 x 20, top at z = 10


def bottom_face(topology):
    from pliable.measure import measure
    from pliable.tools import Selection

    return next(i for i in range(topology.face_count) if measure(topology, Selection(faces=[i]))["items"][0]["rows"][3]["value"] == [0.0, 0.0, -1.0])


def after(topology, tool, face, **params):
    return Topology(run(tool, topology, faces=[face], **params).shape)


def plain():
    b = block()
    return after(b, "add_hole", top_face(b), diameter=6, depth=0)


def blind():
    b = block()
    return after(b, "add_hole", top_face(b), diameter=6, depth=8)


def counterbored():
    b = block()
    return after(b, "add_counterbore", top_face(b), diameter=6, depth=0, bore_diameter=12, bore_depth=4)


def countersunk():
    b = block()
    return after(b, "add_countersink", top_face(b), diameter=6, depth=10, sink_diameter=12, sink_angle=90)


def stepped():
    """A through hole with a counterbore at each end."""
    t = counterbored()
    return after(t, "add_counterbore", bottom_face(t), diameter=6, depth=0, bore_diameter=12, bore_depth=4)


def two_pockets():
    """Two blind round pockets of different size on one axis from opposite faces, a web between them: two holes, not a counterbore."""
    b = block()
    t = after(b, "add_hole", top_face(b), diameter=6, depth=8)
    return after(t, "add_hole", bottom_face(t), diameter=12, depth=8)


def boss():
    return Topology(run("add_cylinder", block(), diameter=10, height=10, x=0, y=0, z=10).shape)


def rounded_edge():
    b = block()
    return Topology(fillet_chamfer(b.shape, [b.edge(0)], 3).shape)
