"""Parts that landers are put together from, in metres, standing on y = 0 and facing +z, as on the website.

Every part gets rounded edges, creases where it is foil, and coordinates for the pictures that the website lays on it by the name of its paint.
"""

import math
import random
from contextlib import contextmanager

import bpy  # Before bmesh, which comes with it.
import bmesh  # isort: skip
import numpy as np
from mathutils import Matrix, Vector
from scipy.spatial import ConvexHull, Delaunay

TAU = 2 * math.pi
# How far apart the picture of a paint repeats, in metres.
TILE = {"gold": 0.9, "amber": 0.9, "silver": 0.9, "black": 0.9, "cloth": 0.6, "suit": 0.25, "cells": 1.0}


def noise(points: np.ndarray, seed: int) -> np.ndarray:
    """Soft random hills between about -1 and 1 at places in space."""
    base = np.floor(points).astype(np.int64)
    part = points - base
    soft = part * part * (3 - 2 * part)
    total = np.zeros(len(points))
    for corner in range(8):
        step = np.array([(corner >> axis) & 1 for axis in range(3)])
        at = base + step
        h = (at[:, 0] * 374761393 + at[:, 1] * 668265263 + at[:, 2] * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
        h = ((h ^ (h >> 13)) * 1103515245) & 0xFFFFFFFF
        value = ((h ^ (h >> 16)) & 0xFFFF) / 32767.5 - 1
        total += value * np.prod(np.where(step, soft, 1 - soft), axis=1)
    return total


def creased(points: np.ndarray, seed: int) -> np.ndarray:
    """Sharp folds between flat places, as in foil that was crumpled and smoothed again."""
    return sum(share * (1 - 2 * np.abs(noise(points * size, seed + i))) for i, (size, share) in enumerate(((3.1, 0.6), (7.3, 0.4))))


def axle(thing: bpy.types.Object, node: dict) -> None:
    """Hangs a part on a point that it turns around; packing moves the middle of the part itself."""
    if "axle" not in node:
        node["axle"] = bpy.data.objects.new(node["name"], None)
        x, y, z = node["at"]
        node["axle"].location = (x, -z, y)
        bpy.context.collection.objects.link(node["axle"])
    thing.parent = node["axle"]


class Kit:
    def __init__(self, seed: int = 1):
        self.dice = random.Random(seed)
        self.seed = seed
        self.nodes: dict[str, dict] = {"body": {"at": (0, 0, 0), "name": "body", "faces": {}}}
        self.node = "body"
        # Pictures are laid on smaller where the whole thing is small.
        self.fine = 1.0
        self.frames = [Matrix.Identity(4)]

    # --- where parts go ---
    @contextmanager
    def turned(self, at=(0, 0, 0), turn=(0, 0, 0)):
        """Everything inside is built around another place; `turn` is about x, y and z in this order, in degrees."""
        frame = Matrix.Translation(at)
        for axis, angle in zip("XYZ", turn):
            frame = frame @ Matrix.Rotation(math.radians(angle), 4, axis)
        self.frames.append(self.frames[-1] @ frame)
        try:
            yield
        finally:
            self.frames.pop()

    @contextmanager
    def moving(self, name: str, at):
        """Parts that the website turns around `at`; there may be several of one name."""
        place = self.frames[-1] @ Vector(at)
        key = f"{name}#{len(self.nodes)}"
        self.nodes[key] = {"at": tuple(place), "name": name, "faces": {}}
        before, self.node = self.node, key
        try:
            yield
        finally:
            self.node = before

    def add(self, paint: str, points, faces, uv=None, tone=None, smooth=35.0, turn: Matrix | None = None):
        """Takes a part in its own frame. Without `uv` the picture is laid on from the side that each face looks to."""
        points = np.asarray(points, float)
        tile = TILE.get(paint, 1.0) * self.fine
        tone = 1 + (self.dice.random() - 0.5) * 0.07 if tone is None else tone
        shift = np.array([self.dice.random(), self.dice.random()])
        if uv is None:
            uv = []
            for face in faces:
                ring = points[list(face)]
                normal = np.abs(np.cross(ring[1] - ring[0], ring[2] - ring[0]) if len(ring) == 3 else np.cross(ring[2] - ring[0], ring[3 % len(ring)] - ring[1]))
                axes = [(2, 1), (0, 2), (0, 1)][int(np.argmax(normal))]
                uv.append(ring[:, axes] / tile + shift)
        frame = self.frames[-1] @ turn if turn else self.frames[-1]
        matrix = np.array(frame)
        placed = points @ matrix[:3, :3].T + matrix[:3, 3] - np.array(self.nodes[self.node]["at"])
        self.nodes[self.node]["faces"].setdefault(paint, []).append((placed, [tuple(f) for f in faces], uv, tone, smooth))

    def mesh(self, paint: str, shape: bmesh.types.BMesh, **more):
        shape.verts.ensure_lookup_table()
        shape.verts.index_update()
        self.add(paint, [tuple(v.co) for v in shape.verts], [[v.index for v in f.verts] for f in shape.faces], **more)
        shape.free()

    # --- parts ---
    def box(self, paint, size, at=(0, 0, 0), turn=(0, 0, 0), bevel=None, rounds=2, **more):
        shape = bmesh.new()
        bmesh.ops.create_cube(shape, size=1, matrix=Matrix.Diagonal((*size, 1)))
        edge = min(min(size) * 0.18, 0.02) if bevel is None else min(bevel, min(size) * 0.49)
        if edge > 0:
            bmesh.ops.bevel(shape, geom=shape.edges[:], offset=edge, segments=rounds, profile=0.5, affect="EDGES")
        with self.turned(at, turn):
            self.mesh(paint, shape, **more)

    def lathe(self, paint, outline, at=(0, 0, 0), turn=(0, 0, 0), sides=32, arc=TAU, soft=0.0, **more):
        """Turns an outline of (radius, height) around y. `soft` rounds its corners by so much."""
        line = [np.array(p, float) for p in outline]
        if soft:
            out = [line[0]]
            for a, b, c in zip(line, line[1:], line[2:]):
                near, far = (b + (end - b) / max(np.linalg.norm(end - b), 1e-9) * min(soft, np.linalg.norm(end - b) * 0.45) for end in (a, c))
                out += [near, (near + far) / 4 + b / 2, far]
            line = [*out, line[-1]]
        whole = arc >= TAU - 1e-6
        spokes = sides if whole else sides + 1
        points, faces, uv = [], [], []
        tile = TILE.get(paint, 1.0) * self.fine
        length = np.concatenate([[0], np.cumsum([np.linalg.norm(b - a) for a, b in zip(line, line[1:])])])
        wide = max(p[0] for p in line)
        around = max(1, round(wide * arc / tile)) if whole else wide * arc / tile
        for r, y in line:
            for i in range(spokes):
                a = i / sides * arc
                points.append((r * math.sin(a), y, r * math.cos(a)))
        for j in range(len(line) - 1):
            for i in range(sides):
                k = (i + 1) % spokes
                ring = [j * spokes + i, j * spokes + k, (j + 1) * spokes + k, (j + 1) * spokes + i]
                low, high = line[j][0] < 1e-6, line[j + 1][0] < 1e-6
                keep = [0, 1, 2, 3] if not (low or high) else [0, 2, 3] if low else [0, 1, 2]
                if low and high:
                    continue
                corner = [(i / sides * around, length[j] / tile), ((i + 1) / sides * around, length[j] / tile), ((i + 1) / sides * around, length[j + 1] / tile), (i / sides * around, length[j + 1] / tile)]
                faces.append([ring[n] for n in keep])
                uv.append(np.array([corner[n] for n in keep]))
        with self.turned(at, turn):
            self.add(paint, points, faces, uv, **more)

    def tube(self, paint, foot, top, high, at=(0, 0, 0), turn=(0, 0, 0), sides=32, bevel=None, open=False, **more):
        """A drum or a cone, whose middle is at `at`."""
        edge = min(high * 0.2, max(foot, top) * 0.12, 0.02) if bevel is None else bevel
        h = high / 2
        if open:
            self.lathe(paint, [(foot, -h), (top, h)], at, turn, sides, **more)
        else:
            self.lathe(paint, [(0, -h), (foot, -h), (top, h), (0, h)], at, turn, sides, soft=edge, **more)

    def ball(self, paint, r, at=(0, 0, 0), scale=(1, 1, 1), sides=36, rows=20, **more):
        outline = [(r * math.sin(a), -r * math.cos(a)) for a in np.linspace(0, math.pi, rows + 1)]
        outline[0], outline[-1] = (0, -r), (0, r)
        self.frames.append(self.frames[-1] @ Matrix.Translation(at) @ Matrix.Diagonal((*scale, 1)))
        self.lathe(paint, outline, sides=sides, **more)
        self.frames.pop()

    def ring(self, paint, r, thick, at=(0, 0, 0), turn=(0, 0, 0), sides=40, rows=10, arc=TAU, flat=1.0, **more):
        """A tyre around y."""
        outline = [(r + thick * math.cos(a), thick * flat * math.sin(a)) for a in np.linspace(0, -TAU, rows + 1)]
        self.lathe(paint, outline[::-1], at, turn, sides, arc=arc, **more)

    def bar(self, paint, r, a, b, sides=10, end=None, **more):
        """A strut from one place to another."""
        a, b = Vector(a), Vector(b)
        way = b - a
        long = way.length
        turn = Matrix.Translation(a) @ way.to_track_quat("Y", "Z").to_matrix().to_4x4()
        self.frames.append(self.frames[-1] @ turn)
        end = r if end is None else end
        self.lathe(paint, [(0, 0), (r, 0), (end, long), (0, long)], sides=sides, soft=min(r, end) * 0.3, **more)
        self.frames.pop()

    def wire(self, paint, r, places, sides=6, steps=6, **more):
        """A cable or a bent tube through some places."""
        p = [np.array(q, float) for q in places]
        p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
        line = []
        for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
            for i in range(steps):
                t = i / steps
                line.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
        line.append(p[-2])
        points, faces, uv, up = [], [], [], np.array([0.13, 0.97, 0.21])
        length = 0.0
        for i, q in enumerate(line):
            way = line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]
            way /= max(np.linalg.norm(way), 1e-9)
            side = np.cross(up, way)
            side /= max(np.linalg.norm(side), 1e-9)
            up = np.cross(way, side)
            points += [q + r * (math.cos(a) * side + math.sin(a) * up) for a in np.linspace(0, TAU, sides, endpoint=False)]
            if i:
                step = float(np.linalg.norm(q - line[i - 1]))
                for j in range(sides):
                    k, m = (i - 1) * sides, (j + 1) % sides
                    faces.append([k + j, k + m, k + sides + m, k + sides + j])
                    uv.append(np.array([(j / sides, length), ((j + 1) / sides, length), ((j + 1) / sides, length + step), (j / sides, length + step)]))
                length += step
        self.add(paint, points, faces, uv, smooth=80, **more)

    def plate(self, paint, corners, thick, bevel=None, **more):
        """A flat plate with any outline, `thick` along its normal; `corners` go around against the clock seen from outside."""
        shape = bmesh.new()
        ring = [Vector(c) for c in corners]
        normal = sum(((ring[i] - ring[0]).cross(ring[i + 1] - ring[0]) for i in range(1, len(ring) - 1)), Vector()).normalized()
        outside = [shape.verts.new(c) for c in ring]
        inside = [shape.verts.new(c - normal * thick) for c in ring]
        shape.faces.new(outside)
        shape.faces.new(inside[::-1])
        for i in range(len(ring)):
            j = (i + 1) % len(ring)
            shape.faces.new([outside[j], outside[i], inside[i], inside[j]])
        edge = thick * 0.3 if bevel is None else bevel
        if edge:
            bmesh.ops.bevel(shape, geom=shape.edges[:], offset=edge, segments=2, profile=0.5, affect="EDGES")
        self.mesh(paint, shape, **more)

    def blanket(self, paint, corners, puff=0.012, crumple=0.012, cell=0.09, tuck=0.02, gap=0.004, tone=None):
        """Foil or cloth stretched over a flat side: creased, a little full, and tucked in along its edges."""
        ring = np.array([tuple(c) for c in corners], float)
        middle = ring.mean(0)
        normal = sum(np.cross(ring[i] - ring[0], ring[i + 1] - ring[0]) for i in range(1, len(ring) - 1))
        normal /= np.linalg.norm(normal)
        x = ring[1] - ring[0]
        x /= np.linalg.norm(x)
        y = np.cross(normal, x)
        flat = np.stack([(ring - middle) @ x, (ring - middle) @ y], 1)
        lines = []
        for i in range(len(flat)):
            a, b = flat[i], flat[(i + 1) % len(flat)]
            way = (b - a) / max(np.linalg.norm(b - a), 1e-9)
            lines.append((np.array([-way[1], way[0]]), a))
        inside = lambda p: np.min([(p - a) @ n for n, a in lines], axis=0)
        low, high = flat.min(0), flat.max(0)
        dice = np.random.default_rng(self.dice.randrange(1 << 30))
        rows = [np.arange(low[i], high[i] + cell, cell) for i in (0, 1)]
        grid = np.stack(np.meshgrid(*rows), -1).reshape(-1, 2)
        grid[:, 0] += (np.round((grid[:, 1] - low[1]) / cell).astype(int) % 2) * cell / 2
        grid += dice.uniform(-0.22, 0.22, grid.shape) * cell
        grid = grid[inside(grid) > gap + cell * 0.55]
        edge, hem = [], min(0.012, cell * 0.3)
        for depth in (gap, gap + hem):
            for i in range(len(flat)):
                a, b = flat[i], flat[(i + 1) % len(flat)]
                n = max(1, round(np.linalg.norm(b - a) / cell))
                edge += [a + (b - a) * j / n for j in range(n)]
            count = len(edge) // (1 if depth == gap else 2)
        edge = np.array(edge)
        # Both hems run along the outline, pulled in towards the middle by the distance to each side.
        for start, depth in ((0, gap), (count, gap + hem)):
            for _ in range(3):
                for n, a in lines:
                    off = (edge[start:start + count] - a) @ n
                    edge[start:start + count] += np.clip(depth - off, 0, None)[:, None] * n
        dots = np.concatenate([edge, grid])
        net = Delaunay(dots).simplices
        centre = dots[net].mean(1)
        a, b, c = dots[net[:, 0]], dots[net[:, 1]], dots[net[:, 2]]
        area = (b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]
        net = net[(np.abs(area) > 1e-9) & (inside(centre) > 0)]
        area = area[(np.abs(area) > 1e-9) & (inside(centre) > 0)]
        net[area < 0] = net[area < 0][:, ::-1]
        away = np.clip(inside(dots) - gap, 0, None)
        full = 1 - np.exp(-away / 0.05)
        solid = middle + dots[:, :1] * x + dots[:, 1:] * y
        height = full * puff + crumple * creased(solid * 1.3, self.seed + 7) * full
        height[:count] = -tuck
        points = solid + height[:, None] * normal
        tile = TILE.get(paint, 1.0) * self.fine
        shift = dice.uniform(0, 1, 2)
        self.add(paint, points, net.tolist(), [dots[f] / tile + shift for f in net], tone=tone, smooth=50 if crumple < 0.006 else 24)

    def solid(self, points) -> list[list[Vector]]:
        """The flat sides of the smallest body around some places, each as its corners seen from outside."""
        points = np.array(points, float)
        hull = ConvexHull(points)
        sides: dict[tuple, set[int]] = {}
        for face, plane in zip(hull.simplices, hull.equations):
            sides.setdefault(tuple(np.round(plane, 3)), set()).update(face)
        out = []
        for plane, corners in sides.items():
            normal, spots = np.array(plane[:3]), points[list(corners)]
            middle = spots.mean(0)
            x = spots[0] - middle
            x /= np.linalg.norm(x)
            y = np.cross(normal, x)
            turn = np.arctan2((spots - middle) @ y, (spots - middle) @ x)
            out.append([Vector(spots[i]) for i in np.argsort(turn)])
        return out

    def split(self, side, most):
        """Cuts a flat side into pieces no longer than `most`, as sheets come in sizes."""
        ring = [Vector(c) for c in side]
        a, b = max(((p, q) for p in ring for q in ring), key=lambda pair: (pair[0] - pair[1]).length)
        if (a - b).length < most * 1.35:
            return [ring]
        # Along the longest side, so that seams stand square on it.
        p, q = max(zip(ring, ring[1:] + ring[:1]), key=lambda pair: (pair[0] - pair[1]).length)
        way = (q - p).normalized()
        along = [c.dot(way) for c in ring]
        middle = (min(along) + max(along)) / 2 + (self.dice.random() - 0.5) * 0.12 * most
        halves = ([], [])
        for i, c in enumerate(ring):
            d, n = ring[(i + 1) % len(ring)], (along[i] - middle, along[(i + 1) % len(ring)] - middle)
            for half, sign in zip(halves, (-1, 1)):
                if n[0] * sign >= 0:
                    half.append(c)
                if n[0] * n[1] < 0:
                    half.append(c.lerp(d, n[0] / (n[0] - n[1])))
        return [piece for half in halves if len(half) > 2 for piece in (self.split(half, most) if max((x - y).length for x in half for y in half) < (a - b).length * 0.98 else [half])]

    def wrapped(self, paint, points, under="dark", paints=None, most=None, **more):
        """A body around some places with a blanket on each side; `paints(normal, middle)` may choose another paint for a side, or None to leave it bare."""
        sides = self.solid(points)
        for side in sides:
            middle = sum(side, Vector()) / len(side)
            normal = (side[1] - side[0]).cross(side[2] - side[0]).normalized()
            inner = [c - normal * 0.022 + (middle - c).normalized() * 0.004 for c in side]
            self.add(under, [tuple(c) for c in inner], [list(range(len(inner)))], smooth=1)
            own = paints(normal, middle) if paints else paint
            for piece in (self.split(side, most) if most else [side]) if own else []:
                self.blanket(own, piece, **more)

    def drum(self, sides, r, low, high, turn=0.0, top=None):
        """Corners of an upright body with flat sides. `r` is the distance of its corners."""
        top = r if top is None else top
        return [(rr * math.sin(turn + i / sides * TAU), y, rr * math.cos(turn + i / sides * TAU)) for rr, y in ((r, low), (top, high)) for i in range(sides)]

    def cells(self, wide, deep, at=(0, 0, 0), turn=(0, 0, 0), thick=0.022, back="metal", corners=None, frame=0.012, size=1.0):
        """A panel of solar cells that looks up along y. `corners` in x and z replace the rectangle; `size` scales the cells."""
        w, d = wide / 2, deep / 2
        ring = corners or [(-w, -d), (-w, d), (w, d), (w, -d)]
        with self.turned(at, turn):
            self.plate(back, [(x, 0, z) for x, z in ring], thick, bevel=min(0.004, thick * 0.3))
            middle = np.mean(ring, 0)
            inner = []
            for x, z in ring:
                way = middle - (x, z)
                inner.append(np.array((x, z)) + way / np.linalg.norm(way) * frame * 1.4)
            self.add("cells", [(x, 0.0025, z) for x, z in inner], [list(range(len(inner)))], [np.array([((x - ring[0][0]) / size, (z - ring[0][1]) / size) for x, z in inner])], smooth=1)

    def bell(self, r, top, long, at=(0, 0, 0), turn=(0, 0, 0), paint="nozzle", sides=36, rows=8):
        """An engine whose throat is at `top` and which opens downwards, with an inner side."""
        curve = [(r * (0.24 + 0.76 * math.sqrt(t)), -t * long) for t in np.linspace(0, 1, rows + 1)]
        thick = max(r * 0.03, 0.004)
        outline = [(max(q - thick, 0.001), y) for q, y in curve][:1] + [(q - thick, y) for q, y in curve] + [(q + thick * 0.4, y) for q, y in curve[::-1]]
        with self.turned((at[0], at[1] + top, at[2]), turn):
            self.lathe(paint, outline[1:], sides=sides)
            if rows > 5:
                self.ring(paint, r * 1.0, thick * 1.2, (0, -long, 0), sides=sides, rows=6)
                self.ring(paint, r * 0.72, thick, (0, -long * 0.38, 0), sides=sides, rows=6)
            self.lathe("dark", [(0, -long * 0.02), (r * 0.26, -long * 0.02)], sides=16)
            self.tube("metal", r * 0.3, r * 0.42, r * 0.5, (0, r * 0.22, 0), sides=min(sides, 20))

    def dish(self, r, at=(0, 0, 0), turn=(0, 0, 0), paint="white", deep=0.3, feed=0.75, back=None):
        """An aerial that looks up along y, with its feed on three rods."""
        curve = [(t * r, t * t * r * deep) for t in np.linspace(0, 1, 10)]
        thick = max(0.004, r * 0.012)
        with self.turned(at, turn):
            self.lathe(paint, [*[(q, y - thick) for q, y in curve], *curve[::-1]], sides=48)
            self.ring(back or paint, r, thick * 1.6, (0, r * deep, 0), sides=48, rows=6)
            for i in range(3):
                a = i / 3 * TAU
                self.bar("metal", r * 0.014, (math.sin(a) * r * 0.75, r * deep * 0.56, math.cos(a) * r * 0.75), (0, r * feed, 0), 6)
            self.tube("metal", r * 0.05, r * 0.1, r * 0.12, (0, r * feed, 0), sides=16)
            self.tube("metal", r * 0.16, r * 0.2, r * 0.12, (0, -r * 0.05, 0), sides=20)

    def bolts(self, paint, r, places, high=0.006):
        for place in places:
            self.tube(paint, r, r * 0.85, high, place, sides=8, bevel=0)

    def foot(self, r, at, paint="metal"):
        """A dished pad with a rolled rim on the ground."""
        with self.turned(at):
            self.lathe(paint, [(0, 0.0), (r * 0.62, 0.0), (r * 0.93, r * 0.16), (r, r * 0.3), (r * 0.94, r * 0.3), (r * 0.6, r * 0.09), (r * 0.18, r * 0.09), (r * 0.16, r * 0.24), (0, r * 0.26)], sides=36, soft=r * 0.05)

    # --- the whole ---
    def objects(self) -> list[bpy.types.Object]:
        made = []
        paints = {}
        for node in self.nodes.values():
            for paint, parts in node["faces"].items():
                points = np.concatenate([p for p, *_ in parts])
                faces, uv, tones, limits, start = [], [], [], [], 0
                for p, own, places, tone, smooth in parts:
                    faces += [[start + i for i in f] for f in own]
                    uv += list(places)
                    tones += [tone] * len(own)
                    limits += [smooth] * len(own)
                    start += len(p)
                # The website has y up, Blender z.
                points = np.stack([points[:, 0], -points[:, 2], points[:, 1]], 1)
                mesh = bpy.data.meshes.new(node["name"])
                mesh.from_pydata(points.tolist(), [], faces)
                layer = mesh.uv_layers.new(name="UVMap")
                layer.uv.foreach_set("vector", np.concatenate(uv).astype(np.float32).ravel())
                tone = mesh.attributes.new("tone", "FLOAT", "FACE")
                tone.data.foreach_set("value", np.array(tones, np.float32))
                shape = bmesh.new()
                shape.from_mesh(mesh)
                shape.edges.ensure_lookup_table()
                shape.faces.ensure_lookup_table()
                for face in shape.faces:
                    face.smooth = True
                for edge in shape.edges:
                    if len(edge.link_faces) != 2:
                        edge.smooth = len(edge.link_faces) == 1
                    else:
                        edge.smooth = math.degrees(edge.calc_face_angle(0)) < limits[edge.link_faces[0].index]
                shape.to_mesh(mesh)
                shape.free()
                mesh.validate()
                if paint not in paints:
                    paints[paint] = bpy.data.materials.get(paint) or bpy.data.materials.new(paint)
                mesh.materials.append(paints[paint])
                thing = bpy.data.objects.new(node["name"], mesh)
                bpy.context.collection.objects.link(thing)
                if node["name"] != "body":
                    axle(thing, node)
                heavy = thing.modifiers.new("even", "WEIGHTED_NORMAL")
                heavy.keep_sharp = True
                heavy.weight = 80
                made.append(thing)
        return made
