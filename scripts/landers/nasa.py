"""Two of NASA's own models, given the paints and the shade of the others."""

import subprocess
import tempfile
import urllib.request
import zipfile
from pathlib import Path

import bpy
from kit import axle
from mathutils import Matrix, Vector

MODELS_AT = "https://assets.science.nasa.gov/content/dam/science/cds/3d/resources/model/"
KEPT = Path(tempfile.gettempdir()) / "nasa-landers"


def fetched(path: str) -> Path:
    KEPT.mkdir(exist_ok=True)
    out = KEPT / path.rsplit("/", 1)[1].replace("%20", "-")
    if not out.exists():
        urllib.request.urlretrieve(MODELS_AT + path, out)
    return out


def settled(things, matrix: Matrix):
    """Lays the place of each into its mesh, but for what turns."""
    bpy.context.view_layer.update()
    worlds = [matrix @ thing.matrix_world for thing in things]
    for thing, world in zip(things, worlds):
        # They move in the file; without this they would jump back.
        thing.animation_data_clear()
        thing.parent = None
        for own in list(thing.constraints):
            thing.constraints.remove(own)
        thing.data = thing.data.copy()
        at = Matrix.Translation(world.translation) if thing.name.startswith("wheel") else Matrix.Identity(4)
        thing.data.transform(at.inverted() @ world)
        thing.matrix_world = Matrix.Identity(4)
        if thing.name.startswith("wheel"):
            x, y, z = world.translation
            axle(thing, {"name": "wheel", "at": (x, z, -y)})


def viking() -> list[bpy.types.Object]:
    paints = {"blinn10SG": "gold", "blinn2SG": "amber", "blinn12SG": "orange", "blinn4SG": "white", "blinn11SG": "cloth", "blinn6SG": "dark", "blinn8SG": "metal", "blinn9SG": "dark", "initialShadingGr": "metal"}
    plain = KEPT / "viking.glb"
    subprocess.run(["npx", "--yes", "@gltf-transform/cli@4", "copy", str(fetched("viking-lander/Viking%20Lander.glb")), str(plain)], check=True, capture_output=True)
    bpy.ops.import_scene.gltf(filepath=str(plain))
    things = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    size = 4.3
    for thing in things:
        thing.modifiers.new("fewer", "DECIMATE").ratio = 0.5
    settled(things, Matrix.Translation((-2.4 / size, -0.8 / size, -0.21 / size)) @ Matrix.Scale(1 / size, 4))
    for thing in things:
        mesh = thing.data
        for i, own in enumerate(mesh.materials):
            name = paints[own.name.split(".")[0]]
            mesh.materials[i] = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        while mesh.uv_layers:
            mesh.uv_layers.remove(mesh.uv_layers[0])
        uv = mesh.uv_layers.new(name="UVMap")
        for face in mesh.polygons:
            n = [abs(v) for v in face.normal]
            a, b = [(1, 2), (0, 2), (0, 1)][n.index(max(n))]
            for corner in face.loop_indices:
                co = mesh.vertices[mesh.loops[corner].vertex_index].co
                uv.uv[corner].vector = (co[a] / 0.7, co[b] / 0.7)
    # The struts end a little below the body; each gets a fitting that reaches into it.
    for x, y in ((-1.37, -0.38), (-1.06, -0.86), (-0.85, 0.65), (-0.27, 0.65), (0.05, -0.88), (0.34, -0.38)):
        low = Vector((x, y, 0.46))
        way = Vector(((-0.53 - x) * 0.14, (-0.2 - y) * 0.14, 0.16))
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.04, depth=way.length, location=low + way / 2, rotation=way.to_track_quat("Z", "Y").to_euler())
        fitting = bpy.context.object
        fitting.data.materials.append(bpy.data.materials["metal"])
        things.append(fitting)
    return things


def mer() -> list[bpy.types.Object]:
    pack = zipfile.ZipFile(fetched("mars-exploration-rover---spirit-and-opportunity/Mars%20Exploration%20Rover%20-%20Spirit%20and%20Opportunity.zip"))
    blend = KEPT / "mer.blend"
    blend.write_bytes(pack.read(next(n for n in pack.namelist() if n.endswith(".blend"))))
    bpy.ops.wm.open_mainfile(filepath=str(blend))
    # Boxes without a paint only held the joints together.
    things = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.data.materials]
    for thing in things:
        thing.hide_set(False)
        thing.hide_viewport = thing.hide_render = False
        if thing.name.endswith("_wheel"):
            thing.name = "wheel-" + thing.name
    settled(things, Matrix.Translation((0, 0.5, 0.0)))
    for own in bpy.data.materials:
        nodes = own.node_tree.nodes if own.node_tree else []
        shader = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
        picture = next((n for n in nodes if n.type == "TEX_IMAGE" and n.image), None)
        if not picture:
            own.name = "metal"
            continue
        side = 1024 if any(part in own.name for part in ("body", "panels")) else 512
        image = picture.image
        image.scale(side, side)
        slopes = bpy.data.images.get(image.name.rsplit(".", 1)[0] + "_n.png")
        links = own.node_tree.links
        links.new(picture.outputs["Color"], shader.inputs["Base Color"])
        for link in list(shader.inputs["Alpha"].links):
            links.remove(link)
        shader.inputs["Alpha"].default_value = 1
        shader.inputs["Metallic"].default_value = 0.1
        shader.inputs["Roughness"].default_value = 0.35 if "panels" in own.name else 0.6
        if slopes:
            slopes.scale(side, side)
            slopes.colorspace_settings.name = "Non-Color"
            map_, normal = own.node_tree.nodes.new("ShaderNodeTexImage"), own.node_tree.nodes.new("ShaderNodeNormalMap")
            map_.image = slopes
            links.new(map_.outputs["Color"], normal.inputs["Color"])
            links.new(normal.outputs["Normal"], shader.inputs["Normal"])
    axles = [thing.parent for thing in things if thing.parent]
    for thing in list(bpy.context.scene.objects):
        if thing not in things and thing not in axles:
            bpy.data.objects.remove(thing)
    return things


RED = (1.0, 0.7, 0.5)
MODELS = {"viking": (viking, {"dusty": 0.3, "dust": RED}), "mer": (mer, {"reach": 0.5, "dusty": 0.25, "dust": RED})}
