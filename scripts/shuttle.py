"""Puts the Space Shuttle together from NASA's models of its parts: orbiter, tank, one booster, used twice,
the closed doors of the cargo bay, which stay shut until orbit, and the engines.

    blender -b -P scripts/shuttle.py -- <folder with the parts named below, each a .glb> <out.glb>

The parts are measured in inches. In the result, y is up, in metres, the tank stands on the axis and the boosters on y = 0.
Offsets between the parts are those of the real stack.
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

folder, out = Path(sys.argv[-2]), sys.argv[-1]
INCH = 0.0254
bpy.ops.wm.read_factory_settings(use_empty=True)


def bring(name: str, place: Matrix) -> None:
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(folder / f"{name}.glb"))
    bpy.context.view_layer.update()
    for part in [o for o in bpy.context.scene.objects if o not in before]:
        if part.type != "MESH":
            continue
        world = place @ part.matrix_world
        # The orbiter's file moves it about, which would undo its place.
        part.animation_data_clear()
        part.parent = None
        part.matrix_world = world


def stood(rows: tuple, at: tuple) -> Matrix:
    """The long axis (x) upwards; Blender's z is up. `rows` tells where x, y and z of the part go."""
    turn = Matrix((Vector(rows[0]), Vector(rows[1]), Vector(rows[2]))).transposed().to_4x4()
    return Matrix.Translation(at) @ turn @ Matrix.Scale(INCH, 4)


# The port side goes to -x: any other way round would be a mirror image.
UP, OUT, SIDE = (0, 0, 1), (0, 1, 0), (-1, 0, 0)
# Blender's -y becomes +z of the file, which is where the orbiter hangs.
ORBITER = stood((UP, OUT, SIDE), (0, -8.55, 2.1 + 706 * INCH))
for name in ("orbiter", "door-port", "door-starboard"):
    bring(name, ORBITER)


def engine(name: str, back: float, side: float, height: float, pitch: float, yaw: float) -> None:
    """`back`, `side` and `height` are Shuttle coordinates in inches, the angles the resting tilt of the nozzle, up and outwards."""
    tilt = Matrix.Rotation(math.radians(pitch), 4, "Z") @ Matrix.Rotation(math.radians(math.copysign(yaw, side) if side else 0), 4, "Y")
    bring(name, ORBITER @ Matrix.Translation((1006 - back, 398 - height, side)) @ tilt)


engine("engine", 1445, 0, 443, 16, 0)
for y in (-53, 53):
    engine("engine", 1468.17, y, 342.64, 10, 3.5)
for y in (-88, 88):
    engine("manoeuvre", 1518, y, 492, 15.8, 6.5)
bring("tank", stood((UP, OUT, SIDE), (0, 0, 56.1 - 940 * INCH)))
for x in (-6.36, 6.36):
    bring("booster", stood((UP, OUT, SIDE), (x, 0, 891 * INCH)))

# Two faces of the port side, where "United States" is written, have the paint of a door latch. They get that of the side,
# which is laid on flat: the faces around them tell where each point of the picture goes.
for part in [o for o in bpy.context.scene.objects if o.name.startswith("shut.")]:
    shape = bmesh.new()
    shape.from_mesh(part.data)
    names = [m.name for m in part.data.materials]
    over = [f for f in shape.faces if names[f.material_index] == "bay stb doorlatc" and min(v.co.z for v in f.verts) > 100 and f.calc_area() > 500]
    if over:
        side, uv = names.index("side prt"), shape.loops.layers.uv.active
        known = [(loop.vert.co, loop[uv].uv) for f in shape.faces if f.material_index == side for loop in f.loops]
        flat, *_ = np.linalg.lstsq(np.array([(*co, 1) for co, _ in known]), np.array([tuple(at) for _, at in known]), rcond=None)
        for face in over:
            face.material_index = side
            for loop in face.loops:
                loop[uv].uv = np.array((*loop.vert.co, 1)) @ flat
    shape.to_mesh(part.data)
    shape.free()

# NASA's file names a picture for the doors but does not hold it: white blankets, sewn in squares, on five segments.
WIDE, HIGH = 1024, 256
grain = np.random.default_rng(1).normal(0, 0.008, (HIGH, WIDE))
shade = 0.83 + grain
shade[:, ::16] -= 0.03
shade[::16, :] -= 0.03
for seam in range(1, 5):
    shade[:, seam * WIDE // 5 - 1 : seam * WIDE // 5 + 2] = 0.42
cloth = bpy.data.images.new("doors", WIDE, HIGH)
cloth.pixels[:] = np.dstack([shade, shade, shade * 0.985, np.ones_like(shade)]).astype(np.float32).ravel()
cloth.pack()
for material in bpy.data.materials:
    if material.name.startswith("shut-doors"):
        nodes, links = material.node_tree.nodes, material.node_tree.links
        picture = nodes.new("ShaderNodeTexImage")
        picture.image = cloth
        paint = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
        links.new(picture.outputs["Color"], paint.inputs["Base Color"])
        paint.inputs["Roughness"].default_value = 0.75
for other in [o for o in bpy.context.scene.objects if o.type != "MESH"]:
    bpy.data.objects.remove(other)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=True)
