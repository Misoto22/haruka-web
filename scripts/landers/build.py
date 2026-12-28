"""Builds the landers that NASA offers no good model of, dresses two that it does, and packs them for the website.

python scripts/landers/build.py [names...]        needs `bpy`, `scipy` and `scikit-image` from PyPI, and npx

The shade in corners is worked out here and kept as a colour of each corner; colours and pictures come from the website, by the names of the paints.
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import apollo  # noqa: E402
import far  # noqa: E402
import mars  # noqa: E402
import moon  # noqa: E402
import nasa  # noqa: E402

OUT = Path(__file__).parents[2] / "public" / "landers"
MODELS = {**apollo.MODELS, **moon.MODELS, **mars.MODELS, **far.MODELS, **nasa.MODELS}
RAYS = 48


def shade(things: list[bpy.types.Object], reach: float, floor: bool, dusty: float, dust: tuple[float, float, float]) -> None:
    """Writes how much of the sky each corner sees, and the dust that settled, as its colour."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = RAYS
    world = bpy.data.worlds.new("sky")
    world.light_settings.distance = reach
    scene.world = world
    ground = None
    if floor:
        bpy.ops.mesh.primitive_plane_add(size=60)
        ground = bpy.context.object
    for thing in things:
        thing.data.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    bpy.ops.object.select_all(action="DESELECT")
    for thing in things:
        thing.select_set(True)
        bpy.context.view_layer.objects.active = thing
    scene.render.bake.target = "VERTEX_COLORS"
    bpy.ops.object.bake(type="AO")
    if ground:
        bpy.data.objects.remove(ground)
    for thing in things:
        mesh = thing.data
        count = len(mesh.loops)
        colour = np.empty(count * 4, np.float32)
        layer = mesh.color_attributes["Color"]
        layer.data.foreach_get("color", colour)
        colour = colour.reshape(-1, 4)
        corner = np.empty(count, np.int32)
        mesh.loops.foreach_get("vertex_index", corner)
        # Rays that start at a sharp edge differ from corner to corner: those that face the same way share theirs.
        place, normal = np.empty(len(mesh.vertices) * 3, np.float32), np.empty(count * 3, np.float32)
        mesh.vertices.foreach_get("co", place)
        mesh.corner_normals.foreach_get("vector", normal)
        place, normal = place.reshape(-1, 3)[corner], normal.reshape(-1, 3)
        _, same = np.unique(np.concatenate([corner[:, None], np.round(normal * 3).astype(int)], 1), axis=0, return_inverse=True)
        same = same.ravel()
        light = (np.bincount(same, colour[:, 0]) / np.bincount(same))[same]
        tone = np.ones(len(mesh.polygons), np.float32)
        if "tone" in mesh.attributes:
            mesh.attributes["tone"].data.foreach_get("value", tone)
        sides = np.empty(len(mesh.polygons), np.int32)
        mesh.polygons.foreach_get("loop_total", sides)
        light = (0.3 + 0.7 * light) * np.repeat(tone, sides)
        high = place[:, 2] + thing.matrix_world.translation.z
        lies = dusty * np.clip(0.25 + 0.75 * normal[:, 2], 0, 1) + dusty * 0.8 * np.exp(-np.clip(high, 0, None) / 0.35)
        cover = 1 - np.clip(lies, 0, 0.8)[:, None] * (1 - np.array(dust))
        colour[:, :3] = np.clip(light[:, None] * cover, 0, 1)
        colour[:, 3] = 1
        mesh.color_attributes.remove(layer)
        if "tone" in mesh.attributes:
            mesh.attributes.remove(mesh.attributes["tone"])
        final = mesh.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
        # Bytes are kept as sRGB; the exporter turns them back.
        final.data.foreach_set("color", colour.ravel())
        mesh.color_attributes.active_color = final


def build(name: str) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    make, more = MODELS[name]
    made = make()
    things = made if isinstance(made, list) else made.objects()
    bpy.context.view_layer.update()
    for thing in things:
        bpy.context.view_layer.objects.active = thing
        for modifier in list(thing.modifiers):
            bpy.ops.object.modifier_apply(modifier=modifier.name)
    shade(things, more.get("reach", 1.2), more.get("floor", True), more.get("dusty", 0.0), more.get("dust", (0.62, 0.6, 0.57)))
    with tempfile.TemporaryDirectory() as folder:
        raw, tidy = Path(folder) / "raw.glb", Path(folder) / "tidy.glb"
        bpy.ops.export_scene.gltf(filepath=str(raw), export_vertex_color="ACTIVE", export_yup=True, export_animations=False, export_materials="EXPORT", export_all_vertex_colors=False, export_image_format="WEBP", export_image_quality=82)
        pack = ["npx", "--yes", "@gltf-transform/cli@4"]
        subprocess.run([*pack, "weld", str(raw), str(tidy)], check=True, capture_output=True)
        subprocess.run([*pack, "meshopt", str(tidy), str(OUT / f"{name}.glb"), "--level", "high", "--quantize-position", "14", "--quantize-normal", "8", "--quantize-color", "8"], check=True, capture_output=True)
    print("made", name, json.dumps({"triangles": sum(len(f.vertices) - 2 for t in things for f in t.data.polygons), "KB": (OUT / f"{name}.glb").stat().st_size // 1024}), flush=True)


if __name__ == "__main__":
    for one in sys.argv[1:] or MODELS:
        build(one)
