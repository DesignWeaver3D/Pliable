"""A flat face whose plane has a left-handed frame (the kernel makes these when it revolves, chamfers or mirrors) still
reports its outward side, so a tool run on it goes into the material."""

import math

import pytest
from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeFace
from OCP.BRepClass3d import BRepClass3d_SolidClassifier
from OCP.BRepPrimAPI import BRepPrimAPI_MakePrism
from OCP.GeomAbs import GeomAbs_Plane
from OCP.gp import gp_Ax3, gp_Dir, gp_Pln, gp_Pnt, gp_Vec
from OCP.TopAbs import TopAbs_IN, TopAbs_OUT
from OCP.TopoDS import TopoDS

from pliable.demos import load_demo
from pliable.measure import measure_face
from pliable.opsgeom import planar_normal
from pliable.relations import _cylinder_key
from pliable.shared.faces import _plane_axes
from pliable.shared.hole_groups import Hole
from pliable.topology import Topology
from test_features import faces_where, run, volume
from test_holes import top_face


def _left_handed(face) -> bool:
    surface = BRepAdaptor_Surface(face)
    return surface.GetType() == GeomAbs_Plane and not surface.Plane().Direct()


def _points_out(shape, face) -> bool:
    centre, normal, _, _ = _plane_axes(face)
    step = gp_Vec(normal).Multiplied(1e-3)
    outside = BRepClass3d_SolidClassifier(shape, centre.Translated(step), 1e-7).State()
    inside = BRepClass3d_SolidClassifier(shape, centre.Translated(step.Reversed()), 1e-7).State()
    return outside == TopAbs_OUT and inside == TopAbs_IN


def _left_handed_slab():
    """A 10 x 10 x 5 slab pulled down from a square whose plane has a left-handed frame."""
    frame = gp_Ax3(gp_Pnt(0, 0, 0), gp_Dir(0, 0, 1), gp_Dir(1, 0, 0))
    frame.YReverse()
    square = BRepBuilderAPI_MakeFace(gp_Pln(frame), -5, 5, -5, 5).Face()
    return BRepPrimAPI_MakePrism(square, gp_Vec(0, 0, -5)).Shape()


@pytest.mark.parametrize("flip", [False, True])
def test_normal_of_a_face_on_a_left_handed_plane(flip):
    frame = gp_Ax3(gp_Pnt(0, 0, 0), gp_Dir(0, 0, 1), gp_Dir(1, 0, 0))
    frame.YReverse()
    assert not frame.Direct()
    face = BRepBuilderAPI_MakeFace(gp_Pln(frame), -1, 1, -1, 1).Face()
    if flip:
        face = TopoDS.Face(face.Reversed())
    # the surface's own normal is x cross y = (1, 0, 0) x (0, -1, 0) = (0, 0, -1), not the frame's stored axis
    assert planar_normal(face).Z() == pytest.approx(1.0 if flip else -1.0)


def test_every_flat_face_of_a_slab_with_a_left_handed_face_points_out():
    slab = Topology(_left_handed_slab())
    faces = [slab.face(i) for i in range(slab.face_count)]
    assert any(_left_handed(f) for f in faces)
    assert all(_points_out(slab.shape, f) for f in faces)


def test_a_hole_goes_into_a_face_on_a_left_handed_plane():
    slab = Topology(_left_handed_slab())
    top = top_face(slab)
    assert _left_handed(slab.face(top))
    drilled = run("add_hole", slab, faces=[top], diameter=4, depth=2).shape
    assert volume(slab.shape) - volume(drilled) == pytest.approx(math.pi * 4 * 2, rel=1e-6)



def test_the_end_face_of_a_mirrored_body_points_out():
    block = Topology(load_demo("block"))
    side = max(range(block.face_count), key=lambda i: measure_face(block, i, block.face(i))["anchor"][0])
    mirrored = Topology(run("mirror", block, faces=[side]).shape)
    faces = [mirrored.face(i) for i in range(mirrored.face_count)]
    assert any(_left_handed(f) for f in faces)
    assert all(_points_out(mirrored.shape, f) for f in faces)


def test_a_mirrored_hole_is_still_a_hole():
    block = Topology(load_demo("block"))
    part = Topology(run("add_hole", block, faces=[top_face(block)], diameter=6, depth=8, offset_u=-10).shape)
    side = max(range(part.face_count), key=lambda i: measure_face(part, i, part.face(i))["anchor"][0])
    mirrored = Topology(run("mirror", part, faces=[side]).shape)
    walls = [mirrored.face(i) for i in faces_where(mirrored, "Cylinder", Radius=3)]
    assert len(walls) == 2 and any(not BRepAdaptor_Surface(w).Cylinder().Direct() for w in walls)
    assert not any(Hole(w).boss for w in walls)
    assert not any(_cylinder_key(w)[3] for w in walls)
