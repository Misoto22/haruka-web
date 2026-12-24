# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "embreex"]
# ///
"""Marks the faces that somebody outside can see: uv run hidden.py <folder with parts.json, *.points and *.faces>.

From four places on every face 96 rays leave in all directions; one that meets nothing is enough.
Materials with holes in them hide nothing.
"""
import json
import sys
from pathlib import Path

import numpy as np
from embreex import rtcore_scene
from embreex.mesh_construction import TriangleMesh

folder = Path(sys.argv[1])
parts = json.loads((folder / "parts.json").read_text())
points, faces, owner, offset = [], [], [], 0
for i in range(len(parts)):
    place = np.fromfile(folder / f"{i}.points", "f4").reshape(-1, 3)
    face = np.fromfile(folder / f"{i}.faces", "u4").reshape(-1, 3).astype(np.int64)
    points.append(place)
    faces.append(face + offset)
    owner.append(np.full(len(face), i))
    offset += len(place)
points, faces, owner = map(np.concatenate, (points, faces, owner))
corners = points[faces]

scene = rtcore_scene.EmbreeScene()
TriangleMesh(scene, corners[~np.array([part["holes"] for part in parts])[owner]].astype("f4"))
normals = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-20)

RAYS, OFF = 96, 2e-4
n = np.arange(RAYS) + 0.5
z, turn = 1 - 2 * n / RAYS, n * 2.399963
ways = np.stack([np.sqrt(1 - z * z) * np.cos(turn), np.sqrt(1 - z * z) * np.sin(turn), z], 1).astype("f4")

seen = np.zeros(len(faces), bool)
for share in ((1 / 3, 1 / 3, 1 / 3), (0.9, 0.05, 0.05), (0.05, 0.9, 0.05), (0.05, 0.05, 0.9)):
    middle = np.tensordot(corners, share, (1, 0))
    for way in ways:
        left = np.nonzero(~seen)[0]
        slope = normals[left] @ way
        left, slope = left[np.abs(slope) > 0.02], slope[np.abs(slope) > 0.02]
        start = (middle[left] + normals[left] * np.sign(slope)[:, None] * OFF).astype("f4")
        hit = scene.run(start, np.broadcast_to(way, start.shape).astype("f4").copy(), query="OCCLUDED")
        seen[left[np.asarray(hit) == -1]] = True

# A face that touches seen ones along an edge stays too, so that no small holes open.
corner = np.unique(np.round(points / OFF * 4).astype(np.int64), axis=0, return_inverse=True)[1].ravel()[faces]
touched = np.zeros(corner.max() + 1, bool)
touched[corner[seen].ravel()] = True
kept = seen | (touched[corner].sum(1) >= 2)
for i in range(len(parts)):
    kept[owner == i].astype("u1").tofile(folder / f"{i}.kept")
print(f"{kept.sum()} of {len(kept)} faces can be seen")
