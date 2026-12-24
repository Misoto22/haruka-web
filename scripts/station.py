"""Makes NASA's 94 MB model of the space station small: fewer triangles, 220 pictures baked into one.

blender -b --python scripts/station.py -- <International Space Station (ISS).glb> <out.glb>
"""

import sys

import bpy

SOURCE, OUT = sys.argv[sys.argv.index("--") + 1 :]
FACES, SIDE = 50_000, 2048

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SOURCE)
scene, view = bpy.context.scene, bpy.context.view_layer
# Handrails are thinner than a pixel, and a third of all triangles.
for thing in [o for o in scene.objects if o.type == "MESH" and "handrail" in o.name.lower()]:
    bpy.data.objects.remove(thing)
meshes = [o for o in scene.objects if o.type == "MESH"]
total = sum(len(o.data.polygons) for o in meshes)
print("INFO faces", total)
for thing in meshes:
    thing.data = thing.data.copy()
    count = len(thing.data.polygons)
    # Small parts keep a larger share, or they would fall apart.
    # The masts of the solar wings would crumble.
    least = 0.3 if "Array" in thing.name or "IROSA" in thing.name else FACES / total
    share = min(1.0, max(least, 60 / max(count, 1)))
    if share < 1:
        thing.modifiers.new("fewer", "DECIMATE").ratio = share
bpy.ops.object.select_all(action="DESELECT")
for thing in meshes:
    thing.select_set(True)
view.objects.active = meshes[0]
bpy.ops.object.convert(target="MESH")
bpy.ops.object.join()
station = view.objects.active
print("INFO left", len(station.data.polygons), [round(v, 1) for v in station.dimensions])

layer = station.data.uv_layers.new(name="baked")
station.data.uv_layers.active = layer
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.0006)
bpy.ops.object.mode_set(mode="OBJECT")

image = bpy.data.images.new("station", SIDE, SIDE)
for slot in station.material_slots:
    nodes = slot.material.node_tree.nodes
    shader = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    if shader:  # metal has no diffuse colour to bake
        for link in list(shader.inputs["Metallic"].links):
            slot.material.node_tree.links.remove(link)
        shader.inputs["Metallic"].default_value = 0
    target = nodes.new("ShaderNodeTexImage")
    target.image = image
    nodes.active = target
scene.render.engine = "CYCLES"
scene.cycles.samples = 1
scene.render.bake.margin = 3
bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"})

paint = bpy.data.materials.new("station")
paint.use_nodes = True
nodes, links = paint.node_tree.nodes, paint.node_tree.links
picture = nodes.new("ShaderNodeTexImage")
picture.image = image
shader = nodes["Principled BSDF"]
links.new(picture.outputs["Color"], shader.inputs["Base Color"])
shader.inputs["Metallic"].default_value, shader.inputs["Roughness"].default_value = 0.25, 0.45
station.data.materials.clear()
station.data.materials.append(paint)
for polygon in station.data.polygons:
    polygon.material_index = 0
for tint in list(station.data.color_attributes):
    station.data.color_attributes.remove(tint)
for other in [u for u in station.data.uv_layers if u.name != "baked"]:
    station.data.uv_layers.remove(other)
bpy.ops.object.select_all(action="DESELECT")
station.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_apply=True)
print("INFO written", OUT)
