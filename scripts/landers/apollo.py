"""The lunar module, its crew, their flag and their car, after the photographs of Apollo 11, 15 and 17 and NASA's drawings."""

import math

import bpy
import bmesh  # isort: skip
import numpy as np
from kit import Kit, noise
from skimage.measure import marching_cubes

SEAMS = {"puff": 0.004, "crumple": 0.0035, "cell": 0.2, "tuck": 0.012, "gap": 0.0025}


def wheel_tread(k: Kit, r: float, wide: float):
    """A tyre of woven wire with chevrons of titanium on it."""
    half = wide / 2
    k.lathe("metal", [(r * 0.62, -half * 0.8), (r * 0.8, -half), (r * 0.95, -half * 0.82), (r, -half * 0.4), (r, half * 0.4), (r * 0.95, half * 0.82), (r * 0.8, half), (r * 0.62, half * 0.8)], turn=(0, 0, 90), sides=48, soft=0.01)
    for i in range(24):
        for side in (-1, 1):
            a = (i + 0.25 * side) / 24 * 2 * math.pi
            with k.turned((0, 0, 0), (math.degrees(a), 0, 0)):
                k.box("dark", (half * 0.85, 0.005, 0.022), (side * half * 0.42, r + 0.001, 0), (0, side * 28, side * -7), bevel=0)


def lem() -> Kit:
    k = Kit(11)
    arm, flat, low, high = 0.72, 2.1, 1.55, 3.15
    ring = [(arm, flat), (flat, arm), (flat, -arm), (arm, -flat), (-arm, -flat), (-flat, -arm), (-flat, arm), (-arm, flat)]
    band = 2.42

    def descent(normal, middle):
        square = max(abs(normal.x), abs(normal.z)) > 0.9
        if abs(normal.y) > 0.9:
            return "black" if normal.y > 0 else "gold"
        return ("black" if square else "gold") if middle.y > band else "gold"

    for a, b, crumple in ((low, band, 0.05), (band, high, 0.03)):
        k.wrapped("gold", [(x, y, z) for x, z in ring for y in (a, b)], paints=lambda n, m, a=a: None if (n.y > 0.9 and a == low) or (n.y < -0.9 and a != low) else descent(n, m), crumple=crumple, puff=0.03, cell=0.09, tuck=0.03, most=1.5)
    # Black covers with a frame on the slanted sides, one of them with the flag.
    for i, turn in enumerate((45, 135, 225, 315)):
        with k.turned((0, 0, 0), (0, turn, 0)):
            out = (arm + flat) / math.sqrt(2)
            k.blanket("black" if i % 2 else "amber", [(-0.8, 2.5, out + 0.045), (0.8, 2.5, out + 0.045), (0.8, 3.08, out + 0.045), (-0.8, 3.08, out + 0.045)], crumple=0.012, puff=0.01, cell=0.08, tuck=0.045)
            if i == 0:
                k.plate("metal", [(0.1, 2.58, out + 0.09), (0.62, 2.58, out + 0.09), (0.62, 2.98, out + 0.09), (0.1, 2.98, out + 0.09)], 0.02)
                k.add("flag", [(0.13, 2.68, out + 0.093), (0.59, 2.68, out + 0.093), (0.59, 2.95, out + 0.093), (0.13, 2.95, out + 0.093)], [[0, 1, 2, 3]], [np.array([(0, 0), (1, 0), (1, 1), (0, 1)], float)], smooth=1)
            for x in (-0.95, 0.95):
                k.bar("metal", 0.022, (x, high, out - 0.02), (x, low + 0.05, out - 0.01), 8)
    k.bell(0.74, 1.62, 1.12)
    k.tube("dark", 0.82, 0.82, 0.05, (0, 1.53, 0))

    for i in range(4):
        with k.turned((0, 0, 0), (0, 90 * i, 0)):
            knee, pad, top = np.array((0, 1.62, 3.36)), np.array((0, 0.26, 4.2)), np.array((0, 3.02, 2.5))
            way = (pad - top) / np.linalg.norm(pad - top)
            at = lambda s: tuple(top + way * s)
            long = float(np.linalg.norm(pad - top))
            # The outer cylinder is wrapped in crumpled foil, the inner one slides into it.
            turn = (-math.degrees(math.atan2(pad[2] - top[2], top[1] - pad[1])), 0, 0)
            with k.turned(at(long * 0.36), turn):
                bumps = [(0.088 + 0.016 * abs(math.sin(j * 2.1)) + 0.008 * math.sin(j * 5.3), y) for j, y in enumerate(np.linspace(-long * 0.34, long * 0.36, 34))]
                k.lathe("gold", [(0, -long * 0.34), *bumps, (0, long * 0.36)], sides=14, smooth=30)
            k.bar("gold", 0.062, at(long * 0.66), tuple(pad), 14)
            k.ring("metal", 0.075, 0.016, at(long * 0.7), turn, sides=20, rows=6)
            k.ball("metal", 0.1, tuple(top), sides=20, rows=12)
            for x in (-arm, arm):
                k.bar("black", 0.052, (x, 3.05, flat), tuple(top), 12)
                k.bar("black", 0.045, (x, 2.28, flat + 0.02), tuple(top - (0, 0.08, 0)), 12)
                k.bar("gold", 0.058, (x * 1.15, 1.72, flat), tuple(knee), 12)
                k.ball("metal", 0.07, (x * 1.15, 1.72, flat), sides=14, rows=8)
            k.ring("metal", 0.1, 0.03, tuple(knee), turn, sides=20, rows=8)
            with k.turned((0, 0, 4.2)):
                k.lathe("gold", [(0, 0.0), (0.3, 0.0), (0.455, 0.09), (0.47, 0.17), (0.45, 0.175), (0.28, 0.06), (0.1, 0.07), (0.09, 0.2), (0, 0.24)], sides=36, soft=0.02)
                k.ball("metal", 0.075, (0, 0.24, 0), sides=16, rows=10)
            if i:
                # A feeler told the crew that it was time to switch the engine off; they bent as it came down.
                k.wire("metal", 0.012, [(0.05, 0.05, 4.55), (0.08, 0.16, 4.8), (0.14, 0.05, 5.4), (0.3, 0.03, 5.95)], steps=5)
            else:
                out = np.array((0, 0.1, 0.17))
                for x in (-0.24, 0.24):
                    k.bar("metal", 0.018, tuple(np.array(at(0.12)) + out + (x, 0, 0)), tuple(np.array(at(long * 0.75)) + out + (x, 0, 0)), 8)
                    for s in (0.3, 0.68):
                        k.bar("metal", 0.012, tuple(np.array(at(long * s)) + out + (x, 0, 0)), at(long * s), 6)
                for j in range(9):
                    c = np.array(at(0.2 + j * 0.235)) + out
                    k.bar("metal", 0.016, tuple(c - (0.24, 0, 0)), tuple(c + (0.24, 0, 0)), 8)
    # The porch above the ladder.
    for x in np.linspace(-0.36, 0.36, 9):
        k.box("metal", (0.05, 0.018, 0.95), (x, 3.24, 2.26), bevel=0.004)
    for z in (1.8, 2.26, 2.72):
        k.box("metal", (0.84, 0.03, 0.04), (0, 3.215, z), bevel=0.004)
    for x in (-0.42, 0.42):
        k.wire("metal", 0.016, [(x, 3.24, 2.72), (x * 1.06, 3.5, 2.7), (x * 1.06, 3.58, 2.5), (x * 1.06, 3.56, 2.0), (x, 3.42, 1.8)], sides=8)
        k.bar("metal", 0.02, (x, 3.2, 2.7), (x * 0.6, 2.75, 2.2), 8)

    # --- the ascent stage ---
    def plates(normal, middle):
        if normal.y < -0.75:
            return "gold"
        return "black" if k.dice.random() < (0.5 if normal.y < 0.25 and middle.z > 0.6 else 0.16) else "plate"

    round_ = [(1.2 * math.sin(a), 4.82 + 1.2 * math.cos(a)) for a in np.radians(np.arange(18, 360, 36))]
    eye = [(0.42, 5.95, 1.32), (0.48, 4.42, 1.78), (0.5, 3.72, 1.6)]
    k.wrapped("plate", [(x, y, z) for x, y in round_ for z in (-0.05, 1.02)] + [(s * x, y, z) for x, y, z in eye for s in (-1, 1)], paints=plates, most=0.85, **SEAMS)
    for s in (-1, 1):
        # The two windows are triangles that lean in, so that the crew could look down at the ground.
        a, b, c = (np.array(p) * (s, 1, 1) for p in ((0.42, 5.95, 1.32), (0.48, 4.42, 1.78), (round_[1][0] if round_[1][0] > 0 else 1.14, round_[1][1], 1.02)))
        c = np.array((s * 1.141, 5.19, 1.02))
        normal = np.cross(b - a, c - a)
        normal *= math.copysign(1, normal[2]) / np.linalg.norm(normal)
        middle = (a + b + c) / 3
        for scale, lift, paint, thick in ((0.8, 0.028, "metal", 0.03), (0.66, 0.034, "glass", 0.012)):
            corners = [tuple(middle + (p - middle) * scale + normal * lift) for p in ((a, b, c) if s < 0 else (a, b, c)[::-1])]
            if np.dot(np.cross(np.subtract(corners[1], corners[0]), np.subtract(corners[2], corners[0])), normal) < 0:
                corners = corners[::-1]
            k.plate(paint, corners, thick)
    k.wrapped("plate", [(s * x, y, z) for s in (-1, 1) for x, y, z in ((0.5, 3.42, 1.0), (0.5, 4.5, 1.0), (0.47, 3.45, 1.93), (0.47, 4.38, 1.93), (0.38, 4.75, 1.6))], paints=plates, most=1.6, **SEAMS)
    k.box("black", (0.84, 0.82, 0.03), (0, 3.93, 1.945), bevel=0.012)
    k.box("plate", (0.76, 0.74, 0.03), (0, 3.93, 1.958), bevel=0.012)
    k.wire("metal", 0.011, [(0.2, 3.8, 1.97), (0.2, 3.83, 2.02), (0.2, 4.0, 2.02), (0.2, 4.03, 1.97)])
    for y in (3.62, 4.24):
        k.tube("metal", 0.02, 0.02, 0.14, (-0.39, y, 1.97), sides=10)
    k.wrapped("plate", [(s * x, y, z) for s in (-1, 1) for x, y, z in ((0.44, 5.6, 0.3), (0.36, 6.25, 0.3), (0.4, 5.55, 1.45), (0.3, 6.2, 1.38), (0.36, 5.9, 1.5))], paints=plates, **SEAMS)
    k.wrapped("plate", [(s * x, y, z) for s in (-1, 1) for z in (-1.42, 0.0) for x, y in ((1.0, 3.38), (1.22, 3.7), (1.22, 5.5), (0.72, 6.12))], paints=plates, most=0.85, **SEAMS)
    k.wrapped("plate", [(s * x, y, z) for s in (-1, 1) for z in (-2.28, -1.62) for x, y in ((0.72, 3.82), (1.12, 4.25), (1.12, 5.5), (0.75, 5.95))], paints=lambda n, m: "black" if abs(n.z) < 0.5 and k.dice.random() < 0.6 else "plate", most=0.8, **SEAMS)
    k.box("gold", (1.7, 1.6, 0.2), (0, 4.9, -1.52), bevel=0.05)
    for s, big in ((-1, 1.0), (1, 0.9)):
        middle, faces = np.array((1.12, 4.18, -0.3)), ((1.02, 0.36, 0.34), (0.62, 0.8, 0.4), (0.62, 0.4, 0.78), (0.0, 0.92, 0.5), (0.0, 0.5, 0.95))
        k.wrapped("plate", [tuple((middle + np.array((x, y * a, z * b)) * big) * (s, 1, 1)) for x, y, z in faces for a in (-1, 1) for b in (-1, 1)], paints=plates, most=0.8, **SEAMS)
    for x in (-1, 1):
        for z in (1, -1):
            c = np.array((x * 1.66, 4.62, z * 1.52 + (0 if z > 0 else -0.05)))
            k.box("plate", (0.19, 0.24, 0.19), tuple(c), (0, 45, 0), bevel=0.02)
            for way, turn in (((0, 1, 0), (180, 0, 0)), ((0, -1, 0), (0, 0, 0)), ((x, 0, 0), (0, 0, x * 90)), ((0, 0, z), (-z * 90, 0, 0))):
                k.bell(0.072, 0, 0.19, tuple(c + np.array(way) * 0.12), turn, "nozzle", 14, 4)
            for dy in (-0.09, 0.09):
                k.bar("metal", 0.02, tuple(c + (0, dy, 0)), (x * 1.0, 4.62 + dy * 5, z * 0.8 - (0.3 if z < 0 else 0)), 8)
            # Sheets that keep the flames of the small engines off the lower stage.
            with k.turned((c[0] * 1.02, 0, c[2] * 1.02), (0, math.degrees(math.atan2(c[0], c[2])), 0)):
                k.lathe("dark", [(0.36, 4.05), (0.25, 3.6), (0.22, 3.1), (0.21, 3.1), (0.24, 3.6), (0.35, 4.05)], (0, 0, 0.1), (0, 115, 0), sides=14, arc=math.pi * 0.72)
                k.bar("metal", 0.018, (0.1, 3.6, -0.1), (0.3, 3.15, -0.7), 8)
                k.bar("metal", 0.018, (-0.1, 3.6, -0.1), (-0.3, 3.15, -0.7), 8)
    # On top: the way to the command module, aerials and the radar that found it again.
    k.tube("plate", 0.46, 0.44, 0.3, (0, 6.2, -0.45), sides=40)
    k.ring("metal", 0.42, 0.028, (0, 6.36, -0.45))
    k.tube("dark", 0.37, 0.37, 0.02, (0, 6.36, -0.45))
    k.tube("white", 0.1, 0.1, 0.02, (0.62, 6.15, 0.1), sides=24)
    with k.turned((0, 6.32, 1.42), (0, 0, 0)):
        k.box("white", (0.2, 0.26, 0.22), (0, 0.05, 0), bevel=0.03)
        k.dish(0.3, (0, 0.2, 0.14), (72, 0, 0), deep=0.35, feed=0.6)
    k.bar("metal", 0.03, (0.75, 5.85, 0.9), (0.98, 6.5, 1.02), 10)
    k.box("white", (0.13, 0.16, 0.13), (0.98, 6.52, 1.02))
    k.dish(0.33, (1.02, 6.6, 1.1), (50, 20, 0), deep=0.3, feed=0.7)
    for x in (-0.85, 0.85):
        with k.turned((x, 6.02, -1.15), (0, 0, -x * 18)):
            k.tube("white", 0.035, 0.02, 0.4, (0, 0.2, 0), sides=12)
            for a in range(4):
                k.bar("metal", 0.007, (0, 0.38, 0), (0.26 * math.cos(a * 1.571), 0.46, 0.26 * math.sin(a * 1.571)), 5)
    k.bar("metal", 0.012, (-0.55, 6.1, -0.2), (-0.6, 7.0, -0.25), 6, end=0.005)
    k.bar("metal", 0.012, (0.3, 6.2, -1.0), (0.32, 6.75, -1.02), 6, end=0.006)
    for x in (-0.62, 0.62):
        k.tube("white", 0.03, 0.05, 0.1, (x, 5.98, 1.1), sides=12)
    for x in (-1, 1):
        for z in (-0.9, 0.7):
            for dx in (-0.25, 0.25):
                k.bar("metal", 0.026, (x * 1.05 + dx * 0.4, 3.45, z), (x * 1.2 + dx, 3.12, z * 1.2), 8)
    return k


# --- people ---
def reach(p, a, b, ra, rb):
    """Distance from a limb with two ends of different width, how far along it a place is, and around it."""
    a, b = np.array(a, float), np.array(b, float)
    way = b - a
    long = np.linalg.norm(way)
    t = np.clip((p - a) @ way / long**2, 0, 1)
    off = p - a - t[:, None] * way
    side = np.cross(way / long, (0.21, 0.13, 0.97))
    side /= np.linalg.norm(side)
    around = np.arctan2(off @ side, off @ np.cross(way / long, side))
    return np.linalg.norm(off, axis=1) - (ra + (rb - ra) * t), t * long, around


def folds(s, around, seed, deep, fine=26.0):
    """Cloth that is pushed together: ridges that run around a limb and break off."""
    q = np.stack([s * fine, np.cos(around) * 1.1, np.sin(around) * 1.1], 1)
    return deep * 1.5 * (1 - 2.4 * np.abs(noise(q, seed))) + deep * 0.7 * noise(q * 2.1, seed + 3)


def melt(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def egg(p, at, size):
    q = (p - np.array(at)) / np.array(size)
    r = np.linalg.norm(q, axis=1)
    return (r - 1) * min(size)


def carve(k: Kit, paint: str, distance, low, high, step: float, faces: int):
    axes = [np.arange(a, b + step, step) for a, b in zip(low, high)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
    field = distance(grid.reshape(-1, 3)).reshape(grid.shape[:3])
    points, net, _, _ = marching_cubes(field, 0, spacing=(step,) * 3)
    points += low
    mesh = bpy.data.meshes.new("carved")
    mesh.from_pydata(points.tolist(), [], net[:, ::-1].tolist())
    thing = bpy.data.objects.new("carved", mesh)
    bpy.context.collection.objects.link(thing)
    if len(net) > faces:
        fewer = thing.modifiers.new("fewer", "DECIMATE")
        fewer.ratio = faces / len(net)
    shape = bmesh.new()
    shape.from_mesh(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh())
    bmesh.ops.recalc_face_normals(shape, faces=shape.faces[:])
    bpy.data.objects.remove(thing)
    k.mesh(paint, shape, smooth=70, tone=1.0)


def person(elbows, wrists, fingers, knees=((-0.14, 0.55, 0.05), (0.14, 0.55, 0.05)), feet=((-0.16, 0.1, 0.0), (0.16, 0.1, 0.02)), seed=3) -> Kit:
    """An Apollo suit of 1969, 1.9 m tall with its helmet. Left and right are the viewer's."""
    k = Kit(seed)
    hips, shoulders = ((-0.105, 0.98, 0.0), (0.105, 0.98, 0.0)), ((-0.235, 1.47, -0.01), (0.235, 1.47, -0.01))

    def suit(p):
        chest, _, _ = reach(p, (0, 1.2, -0.01), (0, 1.42, -0.01), 0.17, 0.175)
        q = p * (0.76, 1, 1.12)
        trunk, s, around = reach(q, (0, 1.0, 0), (0, 1.43, 0), 0.158, 0.17)
        body = melt(trunk + folds(s, around, 5, 0.007, 17), chest, 0.05)
        body = melt(body, egg(p, (0, 0.97, 0), (0.2, 0.14, 0.165)), 0.06)
        for i in (0, 1):
            thigh, s, around = reach(p, hips[i], knees[i], 0.122, 0.102)
            crease = 0.4 + 0.9 * np.exp(-(((s - 0.4) / 0.1) ** 2)) + 0.7 * np.exp(-((s / 0.1) ** 2))
            body = melt(body, thigh + folds(s, around, 11 + i, 0.008) * crease, 0.045)
            ankle = np.array(feet[i]) + (0, 0.1, -0.01)
            shin, s, around = reach(p, knees[i], ankle, 0.104, 0.084)
            crease = 0.55 + 0.8 * np.exp(-((s / 0.09) ** 2)) + 0.8 * np.exp(-(((s - 0.33) / 0.08) ** 2))
            body = melt(body, shin + folds(s, around, 21 + i, 0.009) * crease, 0.03)
            upper, s, around = reach(p, shoulders[i], elbows[i], 0.106, 0.084)
            crease = 0.5 + 0.8 * np.exp(-(((s - 0.26) / 0.08) ** 2))
            body = melt(body, upper + folds(s, around, 31 + i, 0.007) * crease, 0.045)
            sleeve = np.array(wrists[i]) - 0.05 * (np.array(wrists[i]) - elbows[i]) / np.linalg.norm(np.array(wrists[i]) - elbows[i])
            lower, s, around = reach(p, elbows[i], sleeve, 0.084, 0.05)
            crease = 0.6 + 0.8 * np.exp(-((s / 0.08) ** 2))
            body = melt(body, lower + folds(s, around, 41 + i, 0.007) * crease, 0.025)
        # Pockets, and straps that pull the cloth in.
        body = melt(body, np.max(np.abs(p - np.array(knees[1]) * (1.42, 1, 0) - (0, 0.2, 0.0)) - (0.03, 0.09, 0.075), axis=1), 0.018)
        return body

    ends = np.array([*hips, *shoulders, *knees, *feet, *elbows, *wrists])
    low, high = ends.min(0) - 0.24, ends.max(0) + 0.24
    carve(k, "suit", suit, low, (high[0], 1.68, high[2]), 0.0085, 12_000)

    def boots(p):
        out = np.full(len(p), 9.0)
        for x, y, z in feet:
            shaft, s, around = reach(p, (x, y + 0.02, z - 0.02), (x, y + 0.09, z - 0.01), 0.1, 0.112)
            toe, _, _ = reach(p, (x, y - 0.035, z - 0.05), (x * 1.12, y - 0.04, z + 0.15), 0.07, 0.074)
            one = melt(shaft + folds(s, around, 51, 0.005), toe, 0.05)
            sole = np.maximum(one - 0.013, np.abs(p[:, 1] - (y - 0.083)) - 0.017)
            # Ribs below, which left the famous prints.
            one = np.maximum(one, y - 0.09 - p[:, 1])
            out = np.minimum(out, np.minimum(one, sole))
        return out

    spot = np.array(feet)
    carve(k, "boot", boots, spot.min(0) - (0.16, 0.12, 0.2), spot.max(0) + (0.18, 0.24, 0.27), 0.0075, 3_000)

    for i in (0, 1):
        a, b = np.array(elbows[i], float), np.array(wrists[i], float)
        way = (b - a) / np.linalg.norm(b - a)
        palm = np.array(fingers[i][0], float)
        palm = palm - way * (palm @ way)
        palm /= np.linalg.norm(palm)
        across, curl = np.cross(way, palm), fingers[i][1]
        thumb = -1 if i else 1

        def glove(p):
            cuff, s, around = reach(p, b - way * 0.08, b + way * 0.015, 0.072, 0.05)
            hand = melt(cuff + folds(s, around, 61, 0.003), egg((p - b) @ np.stack([across, palm, way], 1), (0, 0, 0.06), (0.047, 0.028, 0.058)), 0.02)
            for f in range(4):
                root = b + way * 0.1 + across * (f - 1.5) * 0.024
                joint = root + way * 0.042 * math.cos(curl * 0.5) + palm * 0.042 * math.sin(curl * 0.5)
                tip = joint + way * 0.036 * math.cos(curl * 1.3) + palm * 0.036 * math.sin(curl * 1.3)
                hand = melt(hand, np.minimum(reach(p, root, joint, 0.0145, 0.0135)[0], reach(p, joint, tip, 0.0135, 0.012)[0]), 0.008)
            root = b + way * 0.04 + across * thumb * 0.038
            return melt(hand, reach(p, root, root + way * 0.05 + across * thumb * 0.02 + palm * 0.03, 0.017, 0.013)[0], 0.012)

        spots = np.array([b - way * 0.1, b + way * 0.2])
        carve(k, "glove", glove, spots.min(0) - 0.1, spots.max(0) + 0.1, 0.0055, 2_000)

    # The helmet: a white cover with a gold mirror behind shutters.
    with k.turned((0, 1.735, 0.012), (4, 0, 0)):
        shell = [(0.172 * math.sin(a), 0.192 * -math.cos(a)) for a in np.linspace(0.55, math.pi, 18)]
        shell[-1] = (0, 0.192)
        points = bmesh.new()
        spokes = 40
        rings = [[points.verts.new((r * math.sin(i / spokes * 2 * math.pi), y, r * 1.04 * math.cos(i / spokes * 2 * math.pi))) for i in range(spokes)] for r, y in shell[:-1]]
        cap = points.verts.new((0, 0.192, 0))
        for a, b in zip(rings, rings[1:]):
            for i in range(spokes):
                j = (i + 1) % spokes
                face = [a[i], a[j], b[j], b[i]]
                c = sum((v.co for v in face), start=face[0].co * 0) / 4
                # The opening for the face.
                if c.z > 0.05 and ((c.x / 0.142) ** 2 + ((c.y - 0.0) / 0.122) ** 2) < 1:
                    continue
                points.faces.new(face)
        for i in range(spokes):
            points.faces.new([rings[-1][i], rings[-1][(i + 1) % spokes], cap])
        solid = bmesh.ops.solidify(points, geom=points.faces[:], thickness=0.009)
        bmesh.ops.recalc_face_normals(points, faces=points.faces[:])
        k.mesh("white", points, smooth=50, tone=1.0)
        k.ball("visor", 0.158, (0, 0, 0.004), (1, 1.06, 1.05), sides=36, rows=20, tone=1.0, smooth=180)
        # The rim around the mirror.
        rim = [(0.148 * math.cos(a), 0.127 * math.sin(a), 0.004 + 1.08 * math.sqrt(max(0.0, 0.17**2 - (0.148 * math.cos(a)) ** 2 - (0.125 * math.sin(a)) ** 2 * 0.8))) for a in np.linspace(0, 2 * math.pi, 41)]
        k.wire("white", 0.0085, rim, sides=8, steps=2)
        for s in (-1, 1):
            k.tube("white", 0.036, 0.03, 0.022, (s * 0.176, -0.01, 0.02), (0, 0, -s * 90), sides=20)
            k.box("white", (0.016, 0.09, 0.075), (s * 0.166, 0.09, 0.05), (0, s * 12, s * 24), bevel=0.006)
        k.box("white", (0.13, 0.02, 0.06), (0, 0.176, 0.085), (42, 0, 0), bevel=0.008)
    k.ring("metal", 0.128, 0.017, (0, 1.565, 0.005), sides=40, rows=10)
    k.ring("suit", 0.135, 0.03, (0, 1.54, 0.0), sides=40, rows=10, flat=0.9)

    # What he breathed from, and the reserve on top of it.
    with k.turned((0, 1.33, -0.305), (3, 0, 0)):
        k.box("suit", (0.5, 0.66, 0.25), bevel=0.05, rounds=4, tone=1.0)
        k.box("suit", (0.46, 0.62, 0.02), (0, 0, -0.125), bevel=0.009, tone=0.96)
        for y in (-0.2, 0.03, 0.22):
            k.box("suit", (0.506, 0.012, 0.256), (0, y, 0), bevel=0.004, tone=0.8)
        k.box("dark", (0.12, 0.05, 0.004), (0, 0.26, -0.137), bevel=0)
        k.box("suit", (0.47, 0.2, 0.2), (0, 0.44, 0.005), bevel=0.045, rounds=4, tone=0.98)
        k.box("suit", (0.475, 0.02, 0.206), (0, 0.44, 0.005), bevel=0.004, tone=0.8)
        k.bar("metal", 0.004, (0.19, 0.5, -0.02), (0.2, 0.86, -0.03), 6, end=0.002)
        for x in (-0.18, 0.18):
            k.tube("metal", 0.02, 0.02, 0.04, (x, -0.34, 0.02), sides=12)
    # Its controls on the chest, with the camera in front.
    with k.turned((0, 1.36, 0.215), (-6, 0, 0)):
        k.box("white", (0.28, 0.19, 0.1), bevel=0.018, rounds=3)
        k.box("dark", (0.09, 0.03, 0.004), (0.07, 0.07, 0.051), bevel=0)
        k.box("metal", (0.05, 0.035, 0.02), (-0.08, 0.1, 0.0), bevel=0.004)
        for x in (-0.1, -0.03, 0.04, 0.11):
            k.tube("red" if x > 0.1 else "metal", 0.012, 0.012, 0.03, (x, 0.105, 0.03), sides=10)
        k.box("metal", (0.1, 0.075, 0.075), (0, -0.03, 0.09), bevel=0.008)
        k.box("dark", (0.075, 0.05, 0.05), (0, -0.03, 0.135), bevel=0.006)
        k.tube("dark", 0.028, 0.026, 0.05, (0, -0.03, 0.175), (90, 0, 0), sides=20)
    for i, (x, y) in enumerate(((-0.075, 1.2), (0.075, 1.2), (-0.075, 1.12), (0.075, 1.12))):
        z = 0.186 - 0.02 * (i > 1)
        k.tube("red" if x > 0 else "blue", 0.024, 0.021, 0.03, (x, y, z), (90, 0, 0), sides=16)
        k.tube("metal", 0.018, 0.018, 0.05, (x, y, z + 0.015), (90, 0, 0), sides=14)
        s = math.copysign(1, x)
        k.wire("suit", 0.0165, [(x, y, z + 0.03), (x + s * 0.06, y - 0.05, z + 0.055), (s * (0.24 + 0.03 * (i > 1)), y - 0.06, 0.09), (s * (0.29 + 0.02 * (i > 1)), y - 0.02, -0.06), (s * 0.22, y - 0.05, -0.2)], sides=8, steps=6, tone=0.93)
    for s in (-1, 1):
        k.wire("suit", 0.013, [(s * 0.13, 1.42, 0.2), (s * 0.165, 1.53, 0.13), (s * 0.17, 1.575, 0.0), (s * 0.17, 1.55, -0.18)], sides=8, tone=0.85)
        k.wire("suit", 0.013, [(s * 0.13, 1.28, 0.2), (s * 0.235, 1.18, 0.1), (s * 0.24, 1.12, -0.06), (s * 0.2, 1.08, -0.2)], sides=8, tone=0.85)
    # The flag on the left shoulder.
    a, b = np.array(shoulders[1]), np.array(elbows[1], float)
    way = (b - a) / np.linalg.norm(b - a)
    out = np.array((0.9, 0.15, 0.45))
    out -= way * (out @ way)
    out /= np.linalg.norm(out)
    side = np.cross(out, way)
    n, corners, net, uv = 6, [], [], []
    for j in range(n + 1):
        for i in range(n + 1):
            u, v = (i / n - 0.5), (j / n - 0.5)
            turn = u * 0.95
            corners.append(a + way * (0.12 + v * -0.058) + (out * math.cos(turn) + side * math.sin(turn)) * 0.106)
    for j in range(n):
        for i in range(n):
            ring = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            ids = [q * (n + 1) + p for p, q in ring]
            face = np.array([corners[q] for q in ids])
            uv.append(np.array([(p / n, q / n) for p, q in ring]))
            net.append(ids)
            if np.cross(face[1] - face[0], face[2] - face[0]) @ out < 0:
                net[-1], uv[-1] = ids[::-1], uv[-1][::-1]
    k.add("flag", corners, net, uv, tone=1.0, smooth=180)
    return k


def standing() -> Kit:
    return person(((-0.36, 1.22, -0.03), (0.37, 1.24, -0.02)), ((-0.37, 1.0, 0.08), (0.2, 1.13, 0.24)), (((0.9, 0, 0.3), 0.9), ((-0.3, -0.6, -0.6), 1.0)))


def saluting() -> Kit:
    return person(((-0.44, 1.42, 0.12), (0.35, 1.22, -0.03)), ((-0.2, 1.64, 0.2), (0.37, 1.0, 0.06)), (((0.2, -0.9, -0.3), 0.15), ((-0.9, 0, 0.3), 0.8)), knees=((-0.13, 0.55, 0.04), (0.13, 0.55, 0.05)), feet=((-0.15, 0.1, 0.0), (0.15, 0.1, 0.0)), seed=8)


def flag() -> Kit:
    """Held out by a rod along its top, as nothing blows there."""
    k = Kit(5)
    k.bar("metal", 0.0125, (0, 0, 0), (0, 2.18, 0), 12)
    k.bar("metal", 0.009, (0, 2.165, 0), (1.47, 2.165, 0), 10)
    k.ball("metal", 0.018, (0, 2.19, 0), sides=12, rows=8)
    wide, high, n, m = 1.45, 0.88, 72, 36
    points, faces, uv = [], [], []
    for j in range(m + 1):
        for i in range(n + 1):
            u, v = i / n, j / m
            # The rod never locked at its full length, so the cloth hangs in waves.
            loose = 0.35 + 0.65 * v
            z = (0.034 * math.sin(u * 19 + 1.5 * v) + 0.016 * math.sin(u * 41 + 2 - 3 * v)) * loose + 0.012 * math.sin(v * 9 + u * 6) * v
            points.append((0.012 + u * wide * (1 - 0.012 * v), 2.165 - v * high - 0.02 * v * math.sin(u * 3.1), z))
    for j in range(m):
        for i in range(n):
            a = j * (n + 1) + i
            faces.append([a, a + n + 1, a + n + 2, a + 1])
            uv.append(np.array([(i / n, 1 - j / m), (i / n, 1 - (j + 1) / m), ((i + 1) / n, 1 - (j + 1) / m), ((i + 1) / n, 1 - j / m)]))
    k.add("flag", points, faces, uv, tone=1.0, smooth=180)
    return k


def car() -> Kit:
    """The Lunar Roving Vehicle; it drives towards +z."""
    k = Kit(17)
    for x in (-0.915, 0.915):
        s = math.copysign(1, x)
        for z in (-1.145, 1.145):
            front = math.copysign(1, z)
            with k.turned((x, 0.41, z)):
                wheel_tread(k, 0.41, 0.23)
                k.lathe("metal", [(0, 0.05), (0.13, 0.05), (0.2, 0.015), (0.275, 0.05), (0.285, -0.05), (0.2, -0.03), (0, -0.03)], turn=(0, 0, -s * 90), sides=36, soft=0.012)
                k.tube("plate", 0.095, 0.085, 0.12, (-s * 0.07, 0, 0), (0, 0, 90), sides=24)
                with k.turned((0, 0, 0), (0, 0, 90)):
                    k.lathe("orange", [(0.455, -0.17), (0.485, -0.14), (0.492, 0.14), (0.465, 0.17), (0.458, 0.165), (0.482, 0.135), (0.476, -0.135), (0.45, -0.165)], (0, 0, 0), (0, 32 if front > 0 else 14, 0), sides=22, arc=math.radians(134), soft=0.004)
            for dy, inner in ((0.07, 0.5), (-0.07, 0.4)):
                k.bar("metal", 0.017, (s * 0.52, inner, z - front * 0.12), (x - s * 0.15, 0.41 + dy, z), 8)
                k.bar("metal", 0.017, (s * 0.52, inner, z + front * 0.12), (x - s * 0.15, 0.41 + dy, z), 8)
            k.bar("dark", 0.024, (s * 0.52, 0.62, z), (x - s * 0.17, 0.44, z), 10)
    for x in (-0.52, 0.52):
        k.box("metal", (0.045, 0.075, 3.0), (x, 0.46, 0), bevel=0.01)
    for z in (-1.48, -0.8, -0.1, 0.62, 1.48):
        k.box("metal", (1.06, 0.06, 0.045), (0, 0.46, z), bevel=0.01)
    k.box("plate", (1.0, 0.012, 1.4), (0, 0.505, -0.1), bevel=0.003)
    for i in range(11):
        k.box("metal", (0.98, 0.008, 0.02), (0, 0.514, -0.72 + i * 0.125), bevel=0)
    # In front lie the batteries and what steers, below blankets that mirror the Sun away.
    k.wrapped("cloth", [(s * x, y, z) for s in (-1, 1) for x, y, z in ((0.5, 0.52, 0.72), (0.5, 0.52, 1.5), (0.46, 0.74, 0.78), (0.46, 0.7, 1.46))], crumple=0.014, puff=0.02, cell=0.06, tuck=0.02)
    k.box("silver", (0.4, 0.02, 0.6), (-0.22, 0.765, 1.1), (1, 0, 0), bevel=0.004)
    k.box("silver", (0.36, 0.02, 0.6), (0.22, 0.765, 1.1), (1, 0, 0), bevel=0.004)
    k.box("gold", (0.26, 0.16, 0.3), (0.24, 0.84, 1.36), bevel=0.02)
    for x in (-0.4, 0.4):
        # Garden chairs of tube and nylon.
        for dx in (-0.24, 0.24):
            k.wire("metal", 0.012, [(x + dx, 0.5, 0.02), (x + dx, 0.8, 0.06), (x + dx, 0.82, 0.02), (x + dx, 0.79, -0.42), (x + dx, 0.84, -0.47), (x + dx, 1.36, -0.58)], sides=8)
            k.bar("metal", 0.012, (x + dx, 0.5, -0.4), (x + dx, 0.79, -0.42), 8)
        k.bar("metal", 0.012, (x - 0.24, 1.36, -0.58), (x + 0.24, 1.36, -0.58), 8)
        for i in range(6):
            k.box("cloth", (0.48, 0.007, 0.062), (x, 0.815 - i * 0.003, 0.02 - i * 0.077), bevel=0.002)
            k.box("cloth", (0.48, 0.075, 0.007), (x, 0.92 + i * 0.082, -0.487 - i * 0.0165), (-12, 0, 0), bevel=0.002)
        for i in range(4):
            k.box("cloth", (0.06, 0.007, 0.44), (x - 0.18 + i * 0.12, 0.822, -0.18), (-1, 0, 0), bevel=0.002)
        k.box("white", (0.3, 0.03, 0.12), (x, 0.56, 0.52), (-20, 0, 0), bevel=0.01)
    k.box("white", (0.36, 0.3, 0.16), (0, 1.02, 0.5), (-14, 0, 0), bevel=0.018)
    k.box("dark", (0.31, 0.24, 0.006), (0, 1.03, 0.412), (-14, 0, 0), bevel=0)
    k.tube("white", 0.045, 0.045, 0.006, (-0.07, 1.08, 0.4), (76, 0, 0), sides=20)
    k.tube("white", 0.032, 0.032, 0.006, (0.07, 1.08, 0.4), (76, 0, 0), sides=20)
    k.bar("metal", 0.03, (0, 0.5, 0.3), (0, 0.88, 0.5), 12)
    k.box("cloth", (0.09, 0.05, 0.34), (0, 0.9, 0.02), bevel=0.02)
    k.bar("dark", 0.014, (0, 0.92, 0.16), (0, 1.03, 0.17), 8)
    k.box("dark", (0.05, 0.03, 0.03), (0, 1.04, 0.17), bevel=0.008)
    # Television camera, and the umbrella that sent its pictures to the Earth.
    k.bar("metal", 0.016, (-0.42, 0.7, 1.42), (-0.42, 1.36, 1.42), 10)
    k.box("gold", (0.14, 0.13, 0.3), (-0.42, 1.45, 1.44), bevel=0.012)
    k.tube("dark", 0.042, 0.05, 0.12, (-0.42, 1.45, 1.63), (90, 0, 0), sides=24)
    k.box("white", (0.18, 0.012, 0.34), (-0.42, 1.525, 1.45), bevel=0.003)
    k.bar("metal", 0.02, (0.4, 0.7, 1.42), (0.4, 1.98, 1.42), 12)
    with k.turned((0.4, 2.02, 1.42), (24, 0, -30)):
        k.dish(0.48, deep=0.34, feed=0.62, paint="mesh")
        for i in range(12):
            a = i / 12 * 2 * math.pi
            k.wire("metal", 0.0055, [(math.sin(a) * r, r * r / 0.48 * 0.34 + 0.007, math.cos(a) * r) for r in (0.03, 0.16, 0.32, 0.48)], sides=5, steps=3)
        k.box("white", (0.07, 0.12, 0.07), (0, -0.07, 0), bevel=0.01)
    k.bar("metal", 0.011, (0.12, 1.15, 0.6), (0.12, 1.75, 0.62), 8)
    k.tube("white", 0.05, 0.06, 0.14, (0.12, 1.8, 0.62), sides=18)
    # Behind the seats: rakes, tongs, bags for rocks.
    k.box("metal", (1.02, 0.03, 0.5), (0, 0.53, -1.2), bevel=0.006)
    for x in (-0.48, 0, 0.48):
        k.bar("metal", 0.013, (x, 0.54, -1.28), (x, 1.32, -1.28), 8)
    for y in (0.75, 1.02, 1.3):
        k.bar("metal", 0.01, (-0.48, y, -1.28), (0.48, y, -1.28), 8)
    k.box("cloth", (0.4, 0.42, 0.2), (-0.25, 0.78, -1.14), bevel=0.05, rounds=4)
    k.box("cloth", (0.36, 0.34, 0.18), (0.24, 0.74, -1.14), bevel=0.05, rounds=4)
    k.box("white", (0.3, 0.2, 0.18), (0.26, 1.04, -1.16), bevel=0.02)
    for i, x in enumerate((-0.38, -0.24, 0.02, 0.4)):
        k.bar("metal", 0.009, (x, 0.6, -1.36), (x + 0.02, 1.5 + 0.08 * (i % 2), -1.38), 8)
    k.box("metal", (0.2, 0.1, 0.02), (-0.36, 1.58, -1.38), (20, 0, 0), bevel=0.004)
    k.wire("cloth", 0.03, [(-0.45, 0.6, -0.9), (-0.2, 0.62, -0.86), (0.1, 0.58, -0.88), (0.42, 0.61, -0.9)], sides=8)
    return k


MODELS = {
    "lem": (lem, {"reach": 1.6, "dusty": 0.35}),
    "astronaut": (standing, {"reach": 0.45, "dusty": 0.5}),
    "salute": (saluting, {"reach": 0.45, "dusty": 0.5}),
    "flag": (flag, {"reach": 0.2}),
    "car": (car, {"reach": 0.7, "dusty": 0.45}),
}
