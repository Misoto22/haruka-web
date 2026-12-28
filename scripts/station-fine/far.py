# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2,<3", "numba>=0.61,<1", "pillow>=11,<13", "xatlas>=0.0.10,<0.1"]
# ///
"""The space station as it is seen from afar, second half: puts all its pictures into one.

    uv run far.py <folder that far.mjs filled> <result.glb>
"""

import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
import xatlas
from numba import njit
from PIL import Image

SIDE, MARGIN = 2048, 3
# Where each point of the picture is looked at, from its middle.
STEPS = (-0.375, -0.125, 0.125, 0.375)
# Faces that meet at less than this belong to one round surface.
CREASE = np.cos(np.radians(35))


def weld(points):
    _, same = np.unique(np.round(points * 5e3).astype(np.int64), axis=0, return_inverse=True)
    return same.ravel()


@njit
def smooth(faces, flat, area, first, around, crease):
    """A direction for every corner: of its face and of those around the same point that turn little from it."""
    out = np.zeros((len(faces), 3, 3), np.float32)
    for f in range(len(faces)):
        for k in range(3):
            n = np.zeros(3)
            for at in range(first[faces[f, k]], first[faces[f, k] + 1]):
                g = around[at]
                if (flat[f] * flat[g]).sum() >= crease:
                    n += flat[g] * area[g]
            out[f, k] = n / max(np.sqrt((n * n).sum()), 1e-12)
    return out


@njit
def raster(f, uv, side):
    """Which triangle lies on each point of the picture, and where in it."""
    face, at = np.full((side, side), -1, np.int32), np.zeros((side, side, 2), np.float32)
    for i in range(len(f)):
        a, b, c = uv[f[i, 0]] * side - 0.5, uv[f[i, 1]] * side - 0.5, uv[f[i, 2]] * side - 0.5
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-12:
            continue
        for y in range(max(0, int(np.ceil(min(a[1], b[1], c[1]) - 0.5))), min(side - 1, int(max(a[1], b[1], c[1]) + 0.5)) + 1):
            for x in range(max(0, int(np.ceil(min(a[0], b[0], c[0]) - 0.5))), min(side - 1, int(max(a[0], b[0], c[0]) + 0.5)) + 1):
                v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d
                w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
                least = min(v, w, 1 - v - w)
                # Half a point beyond the edge counts too, unless another face really lies there.
                if least >= 0 or (least > -0.6 and face[y, x] < 0):
                    face[y, x], at[y, x] = i, (min(max(v, 0), 1), min(max(w, 0), 1))
    return face, at


def sample(picture, uv):
    """Its colours, blended between four points; it repeats beyond its edges."""
    high, wide = picture.shape[:2]
    x, y = uv[:, 0] * wide - 0.5, uv[:, 1] * high - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    u, v = (x - x0)[:, None], (y - y0)[:, None]
    get = lambda i, j: picture[j % high, i % wide].astype(np.float32)
    return (get(x0, y0) * (1 - u) + get(x0 + 1, y0) * u) * (1 - v) + (get(x0, y0 + 1) * (1 - u) + get(x0 + 1, y0 + 1) * u) * v


def bled(colour, full):
    """Carries what lies at the edges one point farther out."""
    total, count = np.zeros_like(colour), np.zeros(full.shape, np.float32)
    for y, x in [(0, 1), (0, -1), (1, 0), (-1, 0)]:
        count += np.roll(full, (y, x), (0, 1))
        total += np.roll(colour * full[..., None], (y, x), (0, 1))
    new = ~full & (count > 0)
    colour[new] = total[new] / count[new][:, None]
    return colour, full | new


def write(path, v, n, uv, f, picture):
    chunks, views, accessors = [], [], []
    for data, kind, code, target in [(f.astype(np.uint32).ravel(), "SCALAR", 5125, 34963), (v.astype(np.float32), "VEC3", 5126, 34962), (n.astype(np.float32), "VEC3", 5126, 34962), (uv.astype(np.float32), "VEC2", 5126, 34962)]:
        accessors.append({"bufferView": len(views), "componentType": code, "count": len(data), "type": kind} | ({"min": data.min(0).tolist(), "max": data.max(0).tolist()} if len(accessors) == 1 else {}))
        views.append({"buffer": 0, "byteOffset": sum(map(len, chunks)), "byteLength": data.nbytes, "target": target})
        chunks.append(data.tobytes())
    views.append({"buffer": 0, "byteOffset": sum(map(len, chunks)), "byteLength": len(picture)})
    chunks.append(picture + b"\0" * (-len(picture) % 4))
    body = b"".join(chunks)
    head = json.dumps({
        "asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"name": "station", "mesh": 0}], "buffers": [{"byteLength": len(body)}], "bufferViews": views, "accessors": accessors,
        "meshes": [{"name": "station", "primitives": [{"indices": 0, "attributes": {"POSITION": 1, "NORMAL": 2, "TEXCOORD_0": 3}, "material": 0}]}],
        "materials": [{"name": "station", "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0.25, "roughnessFactor": 0.45}}],
        "extensionsUsed": ["EXT_texture_webp"], "extensionsRequired": ["EXT_texture_webp"],
        "textures": [{"extensions": {"EXT_texture_webp": {"source": 0}}}], "images": [{"name": "station", "mimeType": "image/webp", "bufferView": 4}],
    }).encode()
    head += b" " * (-len(head) % 4)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(body)) + struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(body), b"BIN\0") + body)


def main(folder, result):
    parts = json.loads((folder / "parts.json").read_text())
    read = lambda i, what, kind, wide: np.fromfile(folder / f"{i}.{what}", kind).reshape(-1, wide)
    points, spots, faces, whose, start = [], [], [], [], 0
    for i in range(len(parts)):
        p, f = read(i, "points", np.float32, 3), read(i, "faces", np.uint32, 3)
        points.append(p), spots.append(read(i, "spots", np.float32, 2)), faces.append(f + start), whose.append(np.full(len(f), i))
        start += len(p)
    points, spots, faces, whose = map(np.concatenate, (points, spots, faces, whose))

    same = weld(points)[faces]
    cross = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]]).astype(np.float64)
    area = np.linalg.norm(cross, axis=1)
    keep = area > 1e-12
    faces, whose, same, cross, area = faces[keep], whose[keep], same[keep], cross[keep], area[keep]
    flat = cross / area[:, None]
    around = np.repeat(np.arange(len(faces)), 3)[np.argsort(same.ravel(), kind="stable")]
    first = np.concatenate([[0], np.cumsum(np.bincount(same.ravel()))])
    normals = smooth(same, flat, area, first, around, CREASE)

    # One corner for each place, direction and spot on a picture.
    corners = np.concatenate([points[faces].reshape(-1, 3), normals.reshape(-1, 3), spots[faces].reshape(-1, 2), np.repeat(whose, 3)[:, None]], 1).astype(np.float32)
    corners, index = np.unique(np.round(corners, 5), axis=0, return_inverse=True)
    index = index.reshape(-1, 3).astype(np.uint32)

    atlas, charts, pack = xatlas.Atlas(), xatlas.ChartOptions(), xatlas.PackOptions()
    atlas.add_mesh(corners[:, :3].copy(), index, corners[:, 3:6].copy())
    charts.max_iterations, charts.max_cost = 1, 8.0
    pack.resolution, pack.padding, pack.bilinear, pack.bruteForce = SIDE, 1, True, False
    atlas.generate(charts, pack)
    old, index, uv = atlas[0]
    print(f"{len(index)} faces, {len(old)} corners, {atlas.chart_count} patches, {atlas.atlas_count} pictures, {atlas.utilization}")
    corners = corners[old]

    face, at = raster(index.astype(np.int64), uv.astype(np.float64), SIDE)
    full, colour = face >= 0, np.zeros((SIDE, SIDE, 3), np.float32)
    hit, (v, w) = face[full], at[full].T
    ends = corners[index[hit]][:, :, 6:8]
    spot = sum(ends[:, k] * share[:, None] for k, share in enumerate((1 - v - w, v, w)))
    # How far one goes on the original picture with a step to the right and a step down on this one.
    (ux, uy), (vx, vy) = (((uv[index[hit, k]] - uv[index[hit, 0]]) * SIDE).T for k in (1, 2))
    size = ux * vy - vx * uy
    size[np.abs(size) < 1e-9] = np.inf
    first, second = ends[:, 1] - ends[:, 0], ends[:, 2] - ends[:, 0]
    right, down = (first * vy[:, None] - second * uy[:, None]) / size[:, None], (second * ux[:, None] - first * vx[:, None]) / size[:, None]
    own, found = corners[index[hit, 0], 8].astype(int), np.zeros((len(hit), 3), np.float32)
    encoded = lambda c: 255 * np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - 0.055)
    for i, part in enumerate(parts):
        mine = own == i
        if part["picture"]:
            picture = np.asarray(Image.open(folder / f"{i}.png").convert("RGBA"))
            # A point of the result covers several of these; holes have no colour.
            total = np.zeros((mine.sum(), 4), np.float32)
            for y in STEPS:
                for x in STEPS:
                    seen = sample(picture, spot[mine] + right[mine] * x + down[mine] * y)
                    share = np.maximum(seen[:, 3:], 1) / 255
                    total += np.concatenate([seen[:, :3] * share, share], 1)
            found[mine] = total[:, :3] / total[:, 3:] * np.array(part["colour"][:3], np.float32) ** (1 / 2.2)
        else:
            found[mine] = encoded(np.array(part["colour"][:3]))
    colour[full] = found
    for _ in range(MARGIN):
        colour, full = bled(colour, full)
    colour[~full] = 128
    out = io.BytesIO()
    Image.fromarray(np.clip(colour + 0.5, 0, 255).astype(np.uint8)).save(out, "WEBP", quality=88, method=6)
    write(result, corners[:, :3], corners[:, 3:6], uv, index, out.getvalue())


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
