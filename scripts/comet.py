# /// script
# requires-python = ">=3.12,<3.14"
# dependencies = ["numpy>=2,<3", "scipy>=1.15,<2", "numba>=0.61,<1", "pillow>=11,<13", "trimesh>=4.5,<5", "embreex>=2.17.7", "fast-simplification>=0.1.9", "xatlas>=0.0.10,<0.1"]
# ///
"""Makes the nucleus of comet 67P out of two models that were measured in Rosetta's pictures.

    uv run scripts/comet.py <folder for the originals and the result>

What is missing in the folder is fetched (750 MB). The result, c67p.glb, still has to be packed:

    npx @gltf-transform/cli meshopt <folder>/c67p.glb public/crafts/c67p.glb
"""

import io
import json
import re
import struct
import sys
import urllib.request
from pathlib import Path

import numpy as np
import trimesh
import xatlas
from fast_simplification import simplify
from numba import njit, prange
from PIL import Image
from scipy import sparse
from scipy.spatial import cKDTree
from trimesh.ray.ray_pyembree import RayMeshIntersector

PDS = "https://pdssbn.astro.umd.edu/holdings/ro-c-multi-5-67p-shape-v2.0/data/triplate/"
# DLR's is sharper, but it was made while the south lay in the dark: there it has large, smooth faces. The other one knows all sides.
SHARP, WHOLE = PDS + "spg_dlr/shap4s/cg_dlr_spg_shap4s_4m.wrl", PDS + "spc_lam_psi/shap5/cg_spc_shap5_003m_cart.wrl"
FACES, SIDE, RAYS = 170_000, 4096, 48


def read(folder: Path, url: str):
    """Points in kilometres and the triangles between them."""
    file = folder / url.rsplit("/", 1)[1]
    if not file.exists():
        urllib.request.urlretrieve(url, file)
    text = re.sub(rb"#[^\n]*", b"", file.read_bytes())
    # The lists of points and of faces are the only ones that begin with a number.
    first, second = (m.start(1) for m in re.finditer(rb"\[\s*(-?[\d.])", text))
    numbers = lambda start, kind: np.array(text[start : text.index(b"]", start)].replace(b",", b" ").split(), kind)
    return numbers(first, np.float64).reshape(-1, 3), numbers(second, np.int64).reshape(-1, 4)[:, :3]


def smoother(count: int, faces):
    """What makes every point the mean of its neighbours."""
    edges = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    near = sparse.coo_matrix((np.ones(len(edges)), (edges[:, 0], edges[:, 1])), shape=(count, count)).tocsr()
    near = ((near + near.T) > 0).astype(np.float64)
    return sparse.diags(1 / np.maximum(1, np.asarray(near.sum(1)).ravel())) @ near


def joined(sharp, whole):
    """The whole one, moved onto the sharp one where that saw the ground. Also: which points of the sharp one did."""
    (v, f), (points, faces) = sharp, whole
    corners = v[f]
    longest = np.linalg.norm(corners - np.roll(corners, 1, 1), axis=2).max(1)
    unseen = np.zeros(len(v))
    np.maximum.at(unseen, f.ravel(), np.repeat((longest > 0.022).astype(float), 3))
    spread = smoother(len(v), f)
    for _ in range(6):
        unseen = np.minimum(1, (spread @ unseen) * 1.6)
    seen = unseen < 0.35
    away, nearest = cKDTree(v[seen]).query(points, workers=-1)
    spread, move, share = smoother(len(points), faces), v[seen][nearest] - points, np.clip((0.075 - away) / 0.035, 0, 1)
    for _ in range(25):
        share = spread @ share
    for _ in range(2):
        move = spread @ move
    points = points + move * share[:, None]
    for _ in range(2):
        points = points + 0.4 * (spread @ points - points)
        points = points - 0.42 * (spread @ points - points)
    return points, seen


def fewer(points, faces):
    """Fewer triangles, laid out flat: places, directions, places in the picture, triangles."""
    v, f = simplify(points.astype(np.float32), faces.astype(np.int32), target_count=FACES, agg=3)
    mesh = trimesh.Trimesh(v, f, process=True)
    v, f, n = np.asarray(mesh.vertices, np.float32), np.asarray(mesh.faces, np.uint32), np.asarray(mesh.vertex_normals, np.float32)
    atlas, charts, pack = xatlas.Atlas(), xatlas.ChartOptions(), xatlas.PackOptions()
    atlas.add_mesh(v, f, n)
    charts.max_iterations, charts.max_cost = 2, 6.0
    pack.resolution, pack.padding, pack.bilinear, pack.bruteForce = SIDE, 6, True, False
    atlas.generate(charts, pack)
    old, index, uv = atlas[0]
    return v[old].astype(np.float64), n[old].astype(np.float64), uv.astype(np.float64), index.astype(np.int64)


@njit
def raster(f, uv, side):
    """Which triangle lies on each point of the picture, and where in it."""
    face, at = np.full((side, side), -1, np.int32), np.zeros((side, side, 2), np.float32)
    for k in range(len(f)):
        a, b, c = uv[f[k, 0]] * side - 0.5, uv[f[k, 1]] * side - 0.5, uv[f[k, 2]] * side - 0.5
        area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(area) < 1e-12:
            continue
        left, right = int(max(0, np.floor(min(a[0], b[0], c[0])))), int(min(side - 1, np.ceil(max(a[0], b[0], c[0]))))
        low, high = int(max(0, np.floor(min(a[1], b[1], c[1])))), int(min(side - 1, np.ceil(max(a[1], b[1], c[1]))))
        for y in range(low, high + 1):
            for x in range(left, right + 1):
                s = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area
                t = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area
                if s >= 0 and t >= 0 and s + t <= 1:
                    face[y, x], at[y, x, 0], at[y, x, 1] = k, s, t
    return face, at


@njit(parallel=True)
def bled(image, on):
    """One point wider all round, so that no gap shows at a seam."""
    high, wide = on.shape
    out, more = image.copy(), on.copy()
    for y in prange(high):
        for x in range(wide):
            if on[y, x]:
                continue
            total, count = np.zeros(image.shape[2]), 0
            for b in range(max(0, y - 1), min(high, y + 2)):
                for a in range(max(0, x - 1), min(wide, x + 2)):
                    if on[b, a]:
                        total += image[b, a]
                        count += 1
            if count:
                out[y, x], more[y, x] = total / count, True
    return out, more


unit = lambda a: a / np.linalg.norm(a, axis=1, keepdims=True)
dot = lambda a, b: (a * b).sum(1, keepdims=True)


def slopes(places, normals, sharp, seen, whole):
    """The direction of the ground in the originals at each place."""
    found, have = normals.copy(), np.zeros(len(places), bool)
    for (v, f), reach in (((sharp[0], sharp[1][seen[sharp[1]].all(1)]), 0.035), (whole, 0.05)):
        mesh = trimesh.Trimesh(v, f, process=False)
        turned, rays, left = np.array(mesh.vertex_normals), RayMeshIntersector(mesh), np.flatnonzero(~have)
        for start in range(0, len(left), 2_000_000):
            some = left[start : start + 2_000_000]
            hits, which, face = rays.intersects_location(places[some] + normals[some] * reach, -normals[some], multiple_hits=False)
            near = np.linalg.norm(hits - places[some][which], axis=1) < reach * 1.05
            hits, which, face = hits[near], some[which[near]], face[near]
            inside = trimesh.triangles.points_to_barycentric(v[f[face]], hits)
            normal = unit((turned[f[face]] * inside[..., None]).sum(1))
            outward = (normal * normals[which]).sum(1) > 0.05
            found[which[outward]], have[which[outward]] = normal[outward], True
    return found


def leaned(target, normals, v, uv, f, face):
    """The same as a picture holds it: against the two directions of the picture on the ground, the way three.js finds them."""
    a, b, c = (v[f[:, i]] for i in range(3))
    p, q, r = (uv[f[:, i]] for i in range(3))
    across = np.cross(b - a, c - a)
    across /= dot(across, across) + 1e-30
    one, two = np.cross(c - a, across), np.cross(across, b - a)
    along = [(one * (q - p)[:, i : i + 1] + two * (r - p)[:, i : i + 1])[face] for i in (0, 1)]
    along = [side - normals * dot(side, normals) for side in along]
    size = np.sqrt(np.maximum(dot(along[0], along[0]), dot(along[1], along[1])))
    s, t = along[0] / size, along[1] / size
    ss, st, tt, to_s, to_t = dot(s, s), dot(s, t), dot(t, t), dot(target, s), dot(target, t)
    area = ss * tt - st * st + 1e-9
    return unit(np.concatenate([(to_s * tt - to_t * st) / area, -(to_t * ss - to_s * st) / area, np.clip(dot(target, normals), 0.05, 1)], 1))


def sky(places, normals, mesh):
    """How much of the sky each place sees, from 0 to 1."""
    rays, rng, free = RayMeshIntersector(mesh), np.random.default_rng(1), np.zeros(len(places))
    aside = np.where(abs(normals[:, 2:]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]])
    s = unit(np.cross(aside, normals))
    t = np.cross(normals, s)
    for ray in range(RAYS):
        out, turn = (ray + rng.random(len(places))) / RAYS, 2 * np.pi * rng.random(len(places))
        way = s * (np.sqrt(out) * np.cos(turn))[:, None] + t * (np.sqrt(out) * np.sin(turn))[:, None] + normals * np.sqrt(1 - out)[:, None]
        free += ~rays.intersects_any(places + normals * 0.012, way)
    return free / RAYS


@njit(parallel=True)
def rubble(places, metres, octaves):
    """Noise from -1 to 1 in space, so that no seam shows: the largest lumps are so many metres wide, each octave half as wide."""
    out = np.zeros(len(places))
    for i in prange(len(places)):
        size, share, total = metres / 1000, 0.5, 0.0
        for octave in range(octaves):
            p = places[i] / size + 100.0 + octave * 17.3
            cell = np.floor(p)
            q = p - cell
            q = q * q * (3 - 2 * q)
            value = 0.0
            for corner in range(8):
                x, y, z = corner & 1, corner >> 1 & 1, corner >> 2
                key = (int(cell[0]) + x) * 73856093 ^ (int(cell[1]) + y) * 19349663 ^ (int(cell[2]) + z) * 83492791
                key = (key ^ key >> 13) * 1274126177 & 0x7FFFFFFF
                key = (key ^ key >> 16) & 0xFFFF
                value += key / 32767.5 * (q[0] if x else 1 - q[0]) * (q[1] if y else 1 - q[1]) * (q[2] if z else 1 - q[2])
            total += share * (value - 1)
            size, share = size / 2, share * 0.62
        out[i] = total
    return out


def rough(places, normals):
    """What the measured slopes are too coarse for: a little rubble on them, finer than ten metres. It is drawn, not measured."""
    step, height = 0.0012, 0.0011
    here = rubble(places, 9.0, 3)
    lean = np.stack([rubble(places + way, 9.0, 3) - here for way in np.eye(3) * step], 1) * (height / step)
    # Dust lies smooth, rubble lies in patches.
    lean *= (0.35 + 0.65 * np.clip(rubble(places, 260.0, 3) * 2.2 + 0.5, 0, 1))[:, None]
    return unit(normals - (lean - normals * dot(lean, normals)))


def webp(values, quality: int) -> bytes:
    out = io.BytesIO()
    Image.fromarray(np.clip(values + 0.5, 0, 255).astype(np.uint8)).save(out, "WEBP", quality=quality, method=6, use_sharp_yuv=True)
    return out.getvalue()


def write(file: Path, v, n, uv, f, relief: bytes, colour: bytes):
    # The pole of the comet points up here.
    up = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1).astype(np.float32)
    v, n = up(v), up(n)
    parts, views, blob = [v.tobytes(), n.tobytes(), uv.astype(np.float32).tobytes(), f.astype(np.uint32).tobytes(), relief, colour], [], b""
    for i, part in enumerate(parts):
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(part)} | ({"target": 34963 if i == 3 else 34962} if i < 4 else {}))
        blob += part + b"\0" * (-len(part) % 4)
    picture = lambda i: {"extensions": {"EXT_texture_webp": {"source": i}}}
    words = json.dumps({
        "asset": {"version": "2.0", "copyright": "ESA/Rosetta/MPS for OSIRIS Team; DLR; LAM/PSI"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0, "name": "67P"}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2}, "indices": 3, "material": 0}]}],
        "materials": [{"name": "nucleus", "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 1, "baseColorTexture": {"index": 1}}, "normalTexture": {"index": 0}}],
        "textures": [picture(0), picture(1)], "images": [{"bufferView": 4, "mimeType": "image/webp", "name": "relief"}, {"bufferView": 5, "mimeType": "image/webp", "name": "colour"}],
        "extensionsUsed": ["EXT_texture_webp"], "extensionsRequired": ["EXT_texture_webp"], "buffers": [{"byteLength": len(blob)}], "bufferViews": views,
        "accessors": [
            {"bufferView": 0, "componentType": 5126, "count": len(v), "type": "VEC3", "min": v.min(0).tolist(), "max": v.max(0).tolist()},
            {"bufferView": 1, "componentType": 5126, "count": len(v), "type": "VEC3"},
            {"bufferView": 2, "componentType": 5126, "count": len(v), "type": "VEC2"},
            {"bufferView": 3, "componentType": 5125, "count": f.size, "type": "SCALAR"},
        ],
    }).encode()
    words += b" " * (-len(words) % 4)
    file.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(words) + len(blob)) + struct.pack("<I4s", len(words), b"JSON") + words + struct.pack("<I4s", len(blob), b"BIN\0") + blob)


def main(folder: Path):
    folder.mkdir(parents=True, exist_ok=True)
    sharp, whole = read(folder, SHARP), read(folder, WHOLE)
    points, seen = joined(sharp, whole)
    v, n, uv, f = fewer(points, whole[1])
    face, at = raster(f, uv, SIDE)
    on = face >= 0
    face, at = face[on], at[on].astype(np.float64)
    inside = np.stack([1 - at.sum(1), at[:, 0], at[:, 1]], 1)[..., None]
    places, normals = (v[f[face]] * inside).sum(1), unit((n[f[face]] * inside).sum(1))
    print(len(f), "triangles,", len(places), "points of the picture")

    relief = np.zeros((SIDE, SIDE, 3), np.float32)
    relief[..., 2] = 1
    relief[on] = leaned(rough(places, slopes(places, normals, sharp, seen, whole)), normals, v, uv, f, face)
    full = on
    for _ in range(8):
        relief, full = bled(relief, full)

    # The ground is nearly the same dark grey everywhere. Hollows are darker; the small differences besides are drawn.
    rows, columns = np.nonzero(on)
    some = np.flatnonzero((rows % 2 == 0) & (columns % 2 == 0))
    shade, full = np.zeros((SIDE // 2, SIDE // 2, 1), np.float32), np.zeros((SIDE // 2, SIDE // 2), bool)
    spot = rows[some] // 2, columns[some] // 2
    stains = 1 + 0.30 * rubble(places[some], 420.0, 6) + 0.16 * rubble(places[some], 14.0, 2)
    free = sky(places[some], normals[some], trimesh.Trimesh(points, whole[1], process=False))
    shade[spot], full[spot] = ((0.28 + 0.36 * np.clip((free - 0.25) / 0.75, 0, 1) ** 0.8) * stains)[:, None], True
    for _ in range(6):
        shade, full = bled(shade, full)
    shade[~full] = 0.5
    light = shade * np.array([1.0, 0.965, 0.92])
    colour = 255 * np.where(light <= 0.0031308, light * 12.92, 1.055 * light ** (1 / 2.4) - 0.055)
    write(folder / "c67p.glb", v, n, uv, f, webp(relief * 127.5 + 127.5, 88), webp(colour, 70))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
