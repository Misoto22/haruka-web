"""Landers and rovers on the Moon, after the photographs and drawings of those who built them."""

import math

import numpy as np
from kit import TAU, Kit

FOIL = {"crumple": 0.03, "puff": 0.02, "cell": 0.085, "tuck": 0.025, "most": 1.3}


def ringed(n: int, turn: float = 0.0):
    """Sine, cosine and angle in degrees of `n` places around the middle, from the front."""
    return [(math.sin(a), math.cos(a), math.degrees(a)) for a in (turn + i / n * TAU for i in range(n))]


def strut_legs(k: Kit, n: int, r: float, high: float, low: float, out: float, pad: float, thick: float, turn: float, paint: str = "metal", brace: float = 0.6, crumpled: bool = False):
    """Legs with a shock absorber each, two braces below it, and a pad."""
    for _, _, angle in ringed(n, turn):
        with k.turned((0, 0, 0), (0, angle, 0)):
            top, foot = np.array((0, high, r)), np.array((0, pad * 0.35, out))
            at = lambda s: tuple(top + (foot - top) * s)
            k.bar(paint, thick, at(0), at(0.62), 16)
            k.bar("metal", thick * 0.68, at(0.6), at(1), 14)
            turned = (-math.degrees(math.atan2(out - r, high - foot[1])), 0, 0)
            for s in (0.02, 0.32, 0.61):
                k.ring("metal", thick * 1.02, thick * 0.2, at(s), turned, sides=18, rows=6)
            if crumpled:
                k.lathe("gold", [(thick * 1.25 + 0.012 * math.sin(j * 2.3), -y) for j, y in enumerate(np.linspace(0.05, 0.55, 14) * np.linalg.norm(foot - top))][::-1], at(0), turned, sides=12, smooth=30)
            for s in (-1, 1):
                k.bar("metal", thick * 0.5, (s * r * brace, low, r * 0.86), at(0.7), 10)
                k.ball("metal", thick * 0.75, (s * r * brace, low, r * 0.86), sides=12, rows=8)
            k.ball("metal", thick * 1.05, tuple(foot), sides=16, rows=10)
            k.foot(pad, (0, 0, out), "metal")


def tanks(k: Kit, n: int, r: float, high: float, size: float, turn: float, paint: str = "silver", tall: float = 1.0):
    for s, c, _ in ringed(n, turn):
        k.ball(paint, size, (s * r, high, c * r), (1, tall, 1), sides=36, rows=20)
        k.ring("metal", size * 1.005, size * 0.03, (s * r, high, c * r), sides=36, rows=6)
        k.tube("metal", size * 0.12, size * 0.1, size * 0.12, (s * r, high + size * tall, c * r), sides=14)


def thrusters(k: Kit, places, r: float = 0.05):
    for x, y, z in places:
        k.box("metal", (r * 2.4, r * 2.4, r * 2.4), (x, y, z), bevel=r * 0.3)
        k.bell(r, 0, r * 2.4, (x, y - r * 1.2, z), (0, 0, 0), sides=14, rows=4)
        out = math.degrees(math.atan2(x, z))
        with k.turned((x, y, z), (0, out, 0)):
            k.bell(r, 0, r * 2.4, (0, 0, r * 1.2), (-90, 0, 0), sides=14, rows=4)


def mast(k: Kit, at, high: float, wide: float = 0.42, paint: str = "white"):
    """A neck with two eyes on a bar."""
    x, y, z = at
    k.tube(paint, 0.05, 0.036, high, (x, y + high / 2, z), sides=20)
    k.tube("metal", 0.062, 0.062, 0.05, (x, y + 0.03, z), sides=20)
    k.tube("metal", 0.05, 0.05, 0.06, (x, y + high, z), sides=20)
    k.box(paint, (wide, 0.075, 0.1), (x, y + high + 0.07, z), bevel=0.012)
    for s in (-1, 1):
        k.box(paint, (0.12, 0.15, 0.15), (x + s * wide * 0.38, y + high + 0.14, z + 0.01), bevel=0.016)
        k.tube("dark", 0.045, 0.05, 0.06, (x + s * wide * 0.38, y + high + 0.145, z + 0.11), (90, 0, 0), sides=22)
        k.tube("glass", 0.036, 0.036, 0.004, (x + s * wide * 0.38, y + high + 0.145, z + 0.142), (90, 0, 0), sides=22)


def mesh_wheel(k: Kit, r: float, wide: float, cleats: int = 20, spokes: int = 8, solid: bool = False):
    """A wheel around x with cleats: a net of wire between hoops, or a drum."""
    half = wide / 2
    with k.turned((0, 0, 0), (0, 0, 90)):
        for y in (-half, 0, half):
            k.ring("metal", r * 0.95, r * 0.05, (0, y, 0), sides=32, rows=6)
        if solid:
            k.lathe("metal", [(r * 0.93, -half), (r * 0.95, 0), (r * 0.93, half), (r * 0.9, half), (r * 0.9, -half), (r * 0.93, -half)], sides=40)
        k.tube("dark", r * 0.3, r * 0.3, wide * 0.8, sides=18)
        for s, c, _ in ringed(spokes):
            for y in (-half * 0.6, half * 0.6):
                k.bar("metal", r * 0.035, (s * r * 0.25, y, c * r * 0.25), (s * r * 0.93, y * 1.4, c * r * 0.93), 6)
    for _, _, angle in ringed(cleats):
        with k.turned((0, 0, 0), (angle, 0, 0)):
            k.box("metal", (wide * 1.04, r * 0.09, r * 0.025), (0, r * 0.985, 0), bevel=0)


def rover(kind: str) -> Kit:
    """Yutu and Zhurong: a box in gold on six wheels, with wings of cells and a neck with eyes."""
    mars = kind == "zhurong"
    k = Kit(41 + mars)
    r, tread, base = 0.15, 0.84 if mars else 0.6, 0.8 if mars else 0.55
    y, w, d = (0.7, 0.62, 0.58) if mars else (0.6, 0.5, 0.5)
    for s in (-1, 1):
        for z in (-base, 0, base):
            with k.moving("wheel", (s * tread, r, z)), k.turned((s * tread, r, z)):
                mesh_wheel(k, r, 0.2 if mars else 0.15, 20, solid=mars)
            k.tube("dark", 0.04, 0.045, 0.16, (s * (tread - 0.16), r, z), (0, 0, 90), sides=18)
            k.bar("metal", 0.024, (s * (tread - 0.2), r, z), (s * (tread - 0.2), 0.36, z), 12)
        x = s * (tread - 0.2)
        k.wire("metal", 0.026, [(x, 0.36, base), (x, 0.47, base * 0.55), (s * w * 0.98, y - 0.1, 0.06)], sides=10)
        k.wire("metal", 0.026, [(s * w * 0.98, y - 0.1, 0.06), (x, 0.44, -base * 0.3), (x, 0.38, -base * 0.5)], sides=10)
        k.bar("metal", 0.024, (x, 0.36, 0), (x, 0.36, -base), 12)
        k.tube("metal", 0.05, 0.05, 0.06, (s * w, y - 0.1, 0.06), (0, 0, 90), sides=20)
    k.wrapped("gold", [(sx * a, h, sz * b) for sx in (-1, 1) for sz in (-1, 1) for a, h, b in ((w * 0.86, y - 0.2, d * 0.86), (w, y - 0.1, d), (w, y + 0.19, d))], crumple=0.012, puff=0.012, cell=0.05, tuck=0.015)
    k.box("white", (w * 2.06, 0.025, d * 2.08), (0, y + 0.205, 0), bevel=0.006)
    if mars:
        # Wings like those of a blue butterfly.
        for s in (-1, 1):
            k.cells(0, 0, (s * (w + 0.02), y + 0.24, 0.1), (0, 0, s * 9), corners=[(0, -0.45), (0, 0.5), (s * 1.05, 0.62), (s * 1.12, 0.0), (s * 0.95, -0.38)][:: s], thick=0.02)
            k.cells(0, 0, (s * 0.2, y + 0.24, -d - 0.01), (-7, 0, 0), corners=[(-s * 0.12, 0), (s * 0.5, 0), (s * 0.86, -0.62), (s * 0.5, -0.98), (0, -0.72)][:: -s], thick=0.02)
        k.cells(0.8, 0.5, (0, y + 0.24, -0.28))
        for s in (-1, 1):
            k.tube("dark", 0.2, 0.2, 0.012, (s * 0.24, y + 0.24, 0.2), sides=32)
            k.ring("metal", 0.2, 0.01, (s * 0.24, y + 0.245, 0.2), sides=32, rows=6)
        k.dish(0.18, (0.36, y + 0.42, -0.02), (30, 40, 0), paint="white")
        k.bar("metal", 0.016, (0.36, y + 0.2, -0.02), (0.36, y + 0.42, -0.02), 10)
    else:
        for s in (-1, 1):
            k.cells(0.8, 0.94, (s * (w + 0.42), y + 0.25 + s * 0.02, 0), (0, 0, s * (12 if s > 0 else 9)), thick=0.02)
            k.tube("metal", 0.018, 0.018, 0.7, (s * (w + 0.01), y + 0.21, 0), (90, 0, 0), sides=12)
        k.box("silver", (0.8, 0.014, 0.7), (0, y + 0.224, -0.08), bevel=0.003)
        k.bar("metal", 0.012, (-0.25, y - 0.1, d), (-0.1, y - 0.25, d + 0.3), 8)
        k.tube("metal", 0.03, 0.03, 0.08, (-0.1, y - 0.28, d + 0.32), sides=14)
    mast(k, (0, y + 0.2, d - 0.1), 0.72, 0.42, "white")
    k.dish(0.13, (-0.02, y + 1.14, d - 0.2), (20, 180, 0), paint="gold")
    k.wire("dark", 0.007, [(0.05, y + 0.22, d - 0.1), (0.075, y + 0.5, d - 0.08), (0.04, y + 0.85, d - 0.12)], sides=5)
    for x in (-0.3, 0.3):
        k.box("dark", (0.08, 0.06, 0.05), (x, y - 0.02, d + 0.03), bevel=0.01)
        k.tube("glass", 0.02, 0.02, 0.02, (x, y - 0.02, d + 0.06), (90, 0, 0), sides=14)
        k.bar("metal", 0.006, (x, y + 0.2, -d + 0.05), (x * 1.1, y + 0.95, -d), 6, end=0.003)
    return k


def small(kind: str) -> Kit:
    """Sojourner, and Pragyan of about the same build."""
    k = Kit(47)
    k.fine = 0.4
    r, tread, base, y = 0.065, 0.2, 0.225, 0.2
    for s in (-1, 1):
        for z in (-base, 0, base):
            with k.moving("wheel", (s * tread, r, z)), k.turned((s * tread, r, z)):
                mesh_wheel(k, r, 0.07, 18, solid=True)
            k.bar("metal", 0.007, (s * (tread - 0.045), r, z), (s * (tread - 0.05), r + 0.09, z), 8)
        x = s * (tread - 0.05)
        k.wire("metal", 0.009, [(x, r + 0.09, base), (x, 0.2, base * 0.75), (x * 0.95, 0.2, 0.03)], sides=8)
        k.wire("metal", 0.009, [(x, r + 0.09, -base), (x, r + 0.1, -base * 0.5), (x, r + 0.09, 0)], sides=8)
        k.bar("metal", 0.008, (x, r + 0.1, -base * 0.5), (x * 0.95, 0.2, 0.03), 8)
    k.box("gold" if kind == "sojourner" else "amber", (0.29, 0.115, 0.42), (0, y, 0), bevel=0.012)
    k.box("white", (0.3, 0.012, 0.44), (0, y + 0.062, 0), bevel=0.003)
    if kind == "sojourner":
        k.cells(0.35, 0.6, (0, 0.285, -0.02), thick=0.014, frame=0.008)
        for x in (-0.12, 0.12):
            for z in (-0.18, 0.18):
                k.bar("metal", 0.005, (x, y + 0.06, z), (x, 0.28, z), 6)
        k.bar("metal", 0.0045, (-0.165, 0.285, -0.22), (-0.165, 0.68, -0.22), 8, end=0.003)
        for x in (-0.05, 0.05):
            k.box("dark", (0.032, 0.026, 0.03), (x, 0.24, 0.225), bevel=0.004)
            k.tube("glass", 0.009, 0.009, 0.01, (x, 0.24, 0.243), (90, 0, 0), sides=12)
        k.tube("metal", 0.035, 0.03, 0.05, (0, 0.17, -0.25), (90, 0, 0), sides=18)
    else:
        # Its panel stands up at one side.
        k.cells(0.42, 0.3, (0.17, 0.42, 0), (0, 90, 78), thick=0.012, frame=0.006)
        k.box("metal", (0.012, 0.03, 0.36), (0.155, 0.27, 0), bevel=0.003)
        for x in (-0.07, 0.07):
            k.box("dark", (0.045, 0.04, 0.05), (x, 0.285, 0.18), bevel=0.006)
            k.tube("glass", 0.013, 0.013, 0.01, (x, 0.285, 0.207), (90, 0, 0), sides=12)
        k.bar("metal", 0.004, (-0.12, 0.26, -0.18), (-0.13, 0.62, -0.19), 6)
        k.box("white", (0.1, 0.05, 0.12), (-0.05, 0.285, -0.08), bevel=0.008)
    return k


def change_body(k: Kit):
    """What all the Chang'e landers share: an octagon in gold, four legs, one engine that can be throttled."""
    k.wrapped("gold", k.drum(8, 1.68, 1.15, 2.28, math.pi / 8), paints=lambda n, m: "gold" if n.y < 0.5 else "amber", **FOIL)
    k.bell(0.42, 1.2, 0.72)
    k.tube("dark", 0.62, 0.62, 0.04, (0, 1.12, 0), sides=36)
    strut_legs(k, 4, 1.5, 2.12, 1.22, 2.45, 0.32, 0.085, math.pi / 4, "white", 0.42, crumpled=True)
    tanks(k, 4, 1.02, 1.08, 0.3, 0, "gold", 0.7)
    thrusters(k, [(s * 1.62, 1.95, c * 1.62) for s, c, _ in ringed(4)], 0.055)
    for s, c, a in ringed(8, math.pi / 8):
        k.bar("metal", 0.02, (s * 1.7, 1.16, c * 1.7), (s * 1.7, 2.3, c * 1.7), 8)


def change() -> Kit:
    """Chang'e 3 and 4, with the rails for Yutu."""
    k = Kit(51)
    change_body(k)
    k.box("silver", (1.9, 0.02, 1.9), (0, 2.315, 0), bevel=0.004)
    for s in (-1, 1):
        k.cells(1.45, 1.75, (s * 2.36, 2.56, 0), (0, 0, s * 17), thick=0.03)
        k.tube("metal", 0.035, 0.035, 1.3, (s * 1.62, 2.34, 0), (90, 0, 0), sides=14)
        for z in (-0.5, 0.5):
            k.bar("metal", 0.018, (s * 1.62, 2.1, z), (s * 2.35, 2.54, z), 8)
    k.box("gold", (0.62, 0.36, 0.5), (-0.55, 2.52, 0.4), bevel=0.03)
    k.box("white", (0.5, 0.3, 0.42), (0.5, 2.48, -0.62), bevel=0.02)
    k.box("cloth", (0.44, 0.26, 0.4), (-0.6, 2.46, -0.5), bevel=0.05, rounds=3)
    k.bar("metal", 0.03, (0.1, 2.3, -0.9), (0.1, 2.85, -0.9), 12)
    k.dish(0.36, (0.1, 2.9, -0.9), (38, 200, 0), paint="white")
    mast(k, (0.72, 2.32, 0.72), 0.8, 0.3)
    # The three long aerials that listen for the long waves of the sky.
    for x, z, a, b in ((-1.1, 0.9, -1.2, 1.2), (-1.1, -0.9, -1.5, -1.3), (1.15, -0.95, 1.4, -1.2)):
        k.tube("metal", 0.05, 0.05, 0.16, (x, 2.36, z), sides=16)
        k.bar("metal", 0.013, (x, 2.4, z), (x + a * 0.9, 4.3, z + b * 0.9), 8, end=0.006)
    for x in (-0.42, 0.42):
        a, b = np.array((x, 1.95, 1.55)), np.array((x, 0.03, 4.1))
        k.box("metal", (0.13, 0.03, float(np.linalg.norm(b - a))), tuple((a + b) / 2), (math.degrees(math.atan2(a[1] - b[1], b[2] - a[2])), 0, 0), bevel=0.008)
        for s in (-1, 1):
            k.bar("metal", 0.013, tuple(a + (s * 0.065, 0.04, 0)), tuple(b + (s * 0.065, 0.03, 0)), 8)
        k.bar("metal", 0.02, (x, 2.25, 1.5), (x, 1.5, 2.15), 8)
    for t in (0.2, 0.5, 0.8):
        k.bar("metal", 0.016, tuple(np.array((-0.42, 1.93, 1.55)) + np.array((0, -1.92, 2.55)) * t), tuple(np.array((0.42, 1.93, 1.55)) + np.array((0, -1.92, 2.55)) * t), 8)
    return k


def change_return() -> Kit:
    """Chang'e 5 and 6: on top stands the rocket that took the ground home."""
    k = Kit(53)
    change_body(k)
    k.box("silver", (1.7, 0.02, 1.7), (0, 2.315, 0), bevel=0.004)
    k.lathe("silver", [(0.95, 2.3), (0.98, 2.36), (0.72, 2.66), (0.7, 2.7)], sides=40)
    for s, c, _ in ringed(12):
        k.bar("metal", 0.016, (s * 0.98, 2.36, c * 0.98), (s * 0.72, 2.68, c * 0.72), 6)
    k.wrapped("gold", k.drum(8, 0.84, 2.72, 3.5, math.pi / 8), crumple=0.018, puff=0.015, cell=0.07, tuck=0.02)
    tanks(k, 4, 0.72, 3.02, 0.36, 0, "silver")
    k.tube("white", 0.44, 0.4, 0.42, (0, 3.72, 0), sides=40, bevel=0.03)
    k.tube("metal", 0.3, 0.3, 0.1, (0, 3.97, 0), sides=32)
    k.ring("metal", 0.27, 0.022, (0, 4.03, 0), sides=32, rows=8)
    thrusters(k, [(s * 0.84, 3.4, c * 0.84) for s, c, _ in ringed(4, math.pi / 4)], 0.035)
    for s in (-1, 1):
        ring = [(1.08 * math.sin(a), 1.08 * math.cos(a)) for a in np.linspace(0, TAU, 14, endpoint=False)]
        k.cells(0, 0, (s * 2.6, 2.42, 0), (0, 0, s * 7), corners=ring[::1], thick=0.025)
        for a in np.linspace(0, TAU, 7, endpoint=False):
            k.bar("metal", 0.011, (s * 2.6, 2.44, 0), (s * 2.6 + 1.07 * math.sin(a), 2.445 + 1.07 * math.sin(a) * s * 0.122, 1.07 * math.cos(a)), 6)
        k.bar("metal", 0.04, (s * 1.45, 2.24, 0), (s * 2.55, 2.4, 0), 12)
    # The arm that dug, with its scoop; the drill stands at the side.
    k.tube("metal", 0.09, 0.09, 0.16, (1.15, 2.4, 1.0), sides=20)
    k.bar("white", 0.055, (1.15, 2.42, 1.0), (1.95, 3.0, 1.75), 16)
    k.tube("metal", 0.075, 0.075, 0.18, (1.95, 3.0, 1.75), (0, 0, 90), sides=18)
    k.bar("white", 0.05, (1.95, 3.0, 1.75), (2.55, 0.72, 2.45), 16)
    k.tube("metal", 0.065, 0.065, 0.16, (2.55, 0.72, 2.45), (0, 0, 90), sides=18)
    k.box("dark", (0.16, 0.22, 0.16), (2.57, 0.55, 2.47), bevel=0.02)
    k.lathe("metal", [(0.075, 0), (0.09, 0.02), (0.09, 0.17), (0.08, 0.17), (0.075, 0.03), (0, 0.03)], (2.58, 0.27, 2.48), sides=20)
    k.box("metal", (0.14, 1.9, 0.12), (-1.62, 1.55, 0.72), bevel=0.015)
    k.tube("dark", 0.05, 0.05, 1.4, (-1.76, 1.2, 0.72), sides=16)
    k.dish(0.26, (-0.95, 2.72, -0.85), (40, 210, 0))
    k.bar("metal", 0.022, (-0.95, 2.3, -0.85), (-0.95, 2.7, -0.85), 10)
    # The flag, beside the camera, with its stars as flat buttons.
    k.box("red", (0.48, 0.32, 0.008), (0.34, 1.5, 1.66), bevel=0)
    for x, y, r in ((-0.16, 0.08, 0.034), (-0.08, 0.128, 0.013), (-0.05, 0.096, 0.013), (-0.05, 0.05, 0.013), (-0.08, 0.018, 0.013)):
        k.tube("yellow", r, r, 0.004, (0.34 + x, 1.5 + y, 1.665), (90, 0, 0), sides=10, bevel=0)
    return k


def vikram() -> Kit:
    """Chandrayaan-2 and 3; the ramp for Pragyan is let down in front."""
    k = Kit(57)
    w, low, high = 1.0, 0.9, 1.82
    k.wrapped("gold", [(sx * a, y, sz * a) for sx in (-1, 1) for sz in (-1, 1) for a, y in ((w, low), (w, high - 0.12), (w * 0.93, high))], paints=lambda n, m: "gold" if n.y < 0.9 else None, **FOIL)
    k.box("silver", (w * 1.86, 0.025, w * 1.86), (0, high + 0.01, 0), bevel=0.005)
    for s in (-1, 1):
        k.cells(0.86, 1.86, (s * (w + 0.085), 1.36, 0), (0, 0, -s * 90), thick=0.03)
        for z in (-0.7, 0.7):
            k.box("metal", (0.05, 0.04, 0.06), (s * (w + 0.01), high - 0.04, z), bevel=0.008)
    k.cells(1.86, 0.86, (0, 1.36, -w - 0.085), (-90, 0, 0), thick=0.03)
    # The opening behind the ramp is dark.
    k.box("dark", (0.98, 0.74, 0.1), (0, 1.36, w + 0.03), bevel=0.01)
    k.box("metal", (1.06, 0.03, 0.05), (0, 0.97, w + 0.075), bevel=0.006)
    a, b = np.array((0, 0.98, w + 0.1)), np.array((0, 0.05, w + 1.62))
    long, lean = float(np.linalg.norm(b - a)), math.degrees(math.atan2(a[1] - b[1], b[2] - a[2]))
    k.box("silver", (0.94, 0.025, long), tuple((a + b) / 2), (lean, 0, 0), bevel=0.006)
    for x in (-0.46, 0.46):
        k.box("metal", (0.03, 0.06, long), tuple((a + b) / 2 + (x, 0.02, 0)), (lean, 0, 0), bevel=0.006)
    for i in range(11):
        k.box("metal", (0.88, 0.012, 0.018), tuple(a + (b - a) * (i + 0.5) / 11 + (0, 0.02, 0)), (lean, 0, 0), bevel=0)
    for x, z in ((-0.42, -0.42), (0.42, -0.42), (-0.42, 0.42), (0.42, 0.42)):
        k.bell(0.15, 0.92, 0.34, (x, 0, z), sides=24)
    strut_legs(k, 4, 1.18, 1.62, 0.96, 1.82, 0.23, 0.06, math.pi / 4, "gold", 0.32)
    tanks(k, 2, 0.5, 0.86, 0.24, math.pi / 2, "gold", 0.8)
    thrusters(k, [(s * 1.32, 1.66, c * 1.32) for s, c, _ in ringed(4, math.pi / 4)], 0.04)
    k.dish(0.22, (0.55, 2.16, -0.5), (35, 30, 0))
    k.bar("metal", 0.02, (0.55, high, -0.5), (0.55, 2.14, -0.5), 10)
    k.box("gold", (0.4, 0.2, 0.34), (-0.42, high + 0.12, 0.25), bevel=0.025)
    k.box("white", (0.26, 0.16, 0.3), (0.2, high + 0.1, 0.4), bevel=0.015)
    k.tube("white", 0.12, 0.09, 0.22, (0.62, high + 0.13, 0.42), sides=24)
    k.tube("metal", 0.05, 0.05, 0.3, (-0.6, high + 0.16, -0.55), sides=16)
    k.bar("metal", 0.008, (-0.6, high + 0.3, -0.55), (-0.6, 2.95, -0.55), 6, end=0.004)
    k.bar("metal", 0.014, (-0.96, 1.35, 0.9), (-1.62, 0.5, 1.5), 8)
    k.tube("dark", 0.02, 0.012, 0.42, (-1.64, 0.27, 1.52), sides=12)
    return k


def slim() -> Kit:
    """Lies around its own middle, with its engines at -z. The website puts it on its nose."""
    k = Kit(59)
    corners = [(sx * a, sy * b, z) for sx in (-1, 1) for sy in (-1, 1) for a, b, z in ((0.85, 0.62, -1.1), (0.85, 0.72, -0.9), (0.85, 0.72, 0.8), (0.62, 0.5, 1.2))]
    k.wrapped("gold", corners, paints=lambda n, m: "gold" if n.y < 0.9 else None, **FOIL)
    k.cells(1.62, 1.66, (0, 0.745, -0.05), thick=0.02)
    for z in (-0.5, 0.4):
        k.ball("silver", 0.5, (0, -0.42, z), (1, 0.75, 0.86), sides=36, rows=18)
        k.ring("metal", 0.5, 0.014, (0, -0.42, z), sides=36, rows=6)
    for x in (-0.42, 0.42):
        k.bell(0.24, 0, 0.52, (x, 0, -1.12), (90, 0, 0), sides=32)
    # Feet of printed aluminium foam, made to be crushed.
    for x in (-0.62, 0.62):
        for z in (-0.78, 0.66):
            k.ball("metal", 0.19, (x, -0.76, z), (1, 0.7, 1), sides=24, rows=14)
            k.ring("metal", 0.15, 0.02, (x, -0.68, z), sides=24, rows=6)
    k.ball("metal", 0.17, (0, -0.72, 0.98), (1, 0.8, 1), sides=24, rows=14)
    for x in (-0.7, 0.7):
        for z in (-0.86, 0.78):
            k.bell(0.045, 0, 0.11, (x, -0.58, z), (0, 0, 0), sides=14, rows=4)
            k.bell(0.045, 0, 0.11, (x * 1.24, 0.3, z), (0, 0, math.copysign(90, x)), sides=14, rows=4)
    k.box("white", (0.3, 0.22, 0.2), (0.45, 0.3, 1.16), (-24, 0, 0), bevel=0.02)
    k.tube("dark", 0.06, 0.07, 0.14, (0.45, 0.33, 1.3), (80, 0, 0), sides=20)
    k.dish(0.15, (-0.4, 0.42, 1.12), (70, 0, 0))
    k.box("dark", (0.34, 0.2, 0.012), (0, 0.02, 1.225), bevel=0.003)
    for x in (-0.55, 0.55):
        k.bar("metal", 0.007, (x, 0.6, 0.9), (x * 1.1, 0.95, 1.3), 6)
    return k


def blue_ghost() -> Kit:
    k = Kit(61)
    k.wrapped("black", k.drum(8, 1.45, 0.72, 1.62, math.pi / 8), under="metal", crumple=0.01, puff=0.012, cell=0.09, tuck=0.02, most=1.2)
    k.tube("metal", 1.42, 1.42, 0.05, (0, 1.66, 0), sides=8, turn=(0, 22.5, 0), smooth=10)
    k.tube("metal", 1.42, 1.42, 0.05, (0, 0.68, 0), sides=8, turn=(0, 22.5, 0), smooth=10)
    for s, c, _ in ringed(8, math.pi / 8):
        k.bar("metal", 0.03, (s * 1.44, 0.68, c * 1.44), (s * 1.44, 1.68, c * 1.44), 10)
    tanks(k, 4, 0.72, 1.98, 0.44, 0, "amber")
    k.tube("silver", 0.3, 0.3, 0.7, (0, 2.0, 0), sides=28)
    k.bell(0.3, 0.74, 0.44, sides=32)
    for s, c, _ in ringed(8, 0.2):
        k.bell(0.07, 0.72, 0.18, (s * 0.8, 0, c * 0.8), sides=16, rows=5)
    strut_legs(k, 4, 1.38, 1.5, 0.78, 1.95, 0.42, 0.085, math.pi / 4, "dark", 0.3)
    k.box("metal", (1.5, 0.04, 1.5), (0, 2.46, 0), bevel=0.01)
    k.cells(1.42, 1.42, (0, 2.5, 0), thick=0.02)
    for s in (-1, 1):
        k.cells(1.2, 1.35, (s * 1.72, 1.42, 0), (0, 0, -s * 68), thick=0.03)
        for z in (-0.4, 0.4):
            k.bar("metal", 0.016, (s * 1.36, 1.6, z), (s * 1.66, 1.5, z), 8)
    k.tube("white", 0.045, 0.045, 0.9, (0.55, 2.95, -0.55), sides=18)
    k.box("white", (0.34, 0.34, 0.06), (0.55, 3.5, -0.52), (-12, 0, 0), bevel=0.012)
    k.box("metal", (0.1, 0.12, 0.1), (0.55, 3.4, -0.58), bevel=0.012)
    k.box("gold", (0.36, 0.3, 0.32), (-0.45, 1.84, 1.18), bevel=0.025)
    k.box("white", (0.3, 0.22, 0.26), (0.42, 1.8, 1.2), bevel=0.02)
    for x in (-0.3, 0.35):
        k.tube("dark", 0.045, 0.05, 0.08, (x, 1.86, 1.38), (90, 0, 0), sides=18)
    # A drill that blew its way down, and a hose that picked up dust.
    k.bar("metal", 0.03, (1.25, 0.9, 0.9), (1.25, 0.05, 0.9), 12)
    k.wire("white", 0.022, [(-1.2, 0.9, 0.95), (-1.35, 0.6, 1.15), (-1.3, 0.2, 1.2), (-1.3, 0.04, 1.2)], sides=10)
    return k


def beresheet() -> Kit:
    k = Kit(63)
    k.wrapped("gold", k.drum(8, 0.86, 0.5, 0.98, math.pi / 8), crumple=0.02, puff=0.014, cell=0.06, tuck=0.02)
    tanks(k, 4, 0.5, 1.2, 0.34, math.pi / 4, "gold")
    k.tube("metal", 0.6, 0.6, 0.04, (0, 1.0, 0), sides=8, turn=(0, 22.5, 0), smooth=10)
    k.tube("silver", 0.17, 0.17, 0.6, (0, 1.3, 0), sides=24)
    k.bell(0.2, 0.54, 0.34, sides=28)
    strut_legs(k, 4, 0.8, 0.92, 0.54, 1.2, 0.17, 0.034, 0.0, "metal", 0.4)
    for s, c, a in ringed(3, 0.55):
        with k.turned((s * 0.99, 1.2, c * 0.99), (0, a, 0)):
            k.cells(0.78, 0.66, (0, 0, 0), (62, 0, 0), thick=0.018)
            for x in (-0.25, 0.25):
                k.bar("metal", 0.01, (x, -0.05, -0.02), (x, -0.2, -0.32), 6)
    thrusters(k, [(s * 0.86, 0.72, c * 0.86) for s, c, _ in ringed(4, math.pi / 4)], 0.028)
    k.box("white", (0.16, 0.12, 0.14), (0, 1.06, 0.78), bevel=0.012)
    k.tube("dark", 0.034, 0.038, 0.06, (0, 1.06, 0.87), (90, 0, 0), sides=16)
    k.bar("metal", 0.006, (0.1, 1.6, 0), (0.1, 2.0, 0), 6)
    return k


def luna25() -> Kit:
    k = Kit(65)
    k.wrapped("silver", k.drum(8, 0.82, 0.72, 1.2, math.pi / 8), crumple=0.014, puff=0.012, cell=0.06, tuck=0.02)
    tanks(k, 4, 0.56, 1.3, 0.35, 0, "gold")
    k.bell(0.22, 0.76, 0.42, sides=28)
    strut_legs(k, 4, 0.78, 1.15, 0.76, 1.42, 0.2, 0.04, math.pi / 4, "metal", 0.4)
    k.wrapped("cloth", k.drum(8, 0.6, 1.62, 2.5, math.pi / 8, 0.46), crumple=0.01, puff=0.014, cell=0.07, tuck=0.02)
    for _, _, a in ringed(4, math.pi / 4):
        with k.turned((0, 0, 0), (0, a, 0)):
            k.cells(0.82, 0.98, (0, 2.08, 0.72), (84, 0, 0), thick=0.024)
            for x in (-0.3, 0.3):
                k.bar("metal", 0.012, (x, 1.75, 0.5), (x, 1.75, 0.72), 8)
                k.bar("metal", 0.012, (x, 2.35, 0.45), (x, 2.35, 0.66), 8)
    k.tube("metal", 0.3, 0.3, 0.05, (0, 2.54, 0), sides=28)
    k.dish(0.2, (0.05, 2.7, 0), (25, 40, 0))
    k.bar("metal", 0.03, (0.62, 1.2, 0.62), (1.05, 1.5, 0.95), 12)
    k.bar("metal", 0.026, (1.05, 1.5, 0.95), (1.45, 0.45, 1.3), 12)
    k.box("dark", (0.1, 0.14, 0.1), (1.45, 0.4, 1.3), bevel=0.012)
    thrusters(k, [(s * 0.84, 0.98, c * 0.84) for s, c, _ in ringed(4)], 0.03)
    return k


def hakuto() -> Kit:
    k = Kit(67)
    k.wrapped("white", k.drum(8, 0.98, 0.62, 1.8, math.pi / 8), under="metal", crumple=0.002, puff=0.004, cell=0.2, tuck=0.012)
    for _, _, a in ringed(8):
        with k.turned((0, 0, 0), (0, a, 0)):
            k.cells(0.64, 1.02, (0, 1.22, 0.925), (90, 0, 0), thick=0.018)
    for s, c, _ in ringed(8, math.pi / 8):
        k.bar("metal", 0.022, (s * 0.985, 0.6, c * 0.985), (s * 0.985, 1.82, c * 0.985), 10)
    k.tube("dark", 0.97, 0.97, 0.05, (0, 1.84, 0), sides=8, turn=(0, 22.5, 0), smooth=10)
    k.wrapped("silver", k.drum(8, 0.78, 1.88, 2.2, math.pi / 8, 0.5), crumple=0.006, puff=0.01, cell=0.07, tuck=0.015)
    k.tube("metal", 0.42, 0.42, 0.05, (0, 2.24, 0), sides=32)
    k.bell(0.26, 0.64, 0.42, sides=30)
    for s, c, _ in ringed(6, 0.3):
        k.bell(0.06, 0.62, 0.16, (s * 0.55, 0, c * 0.55), sides=14, rows=4)
    strut_legs(k, 4, 0.94, 1.5, 0.68, 1.42, 0.21, 0.045, math.pi / 4, "white", 0.36)
    k.dish(0.14, (0.3, 2.34, 0.1), (30, 60, 0))
    k.box("white", (0.16, 0.14, 0.16), (-0.25, 2.33, 0.2), bevel=0.014)
    k.tube("dark", 0.035, 0.04, 0.06, (-0.25, 2.33, 0.31), (90, 0, 0), sides=16)
    return k


def luna9() -> Kit:
    k = Kit(71)
    k.ball("polish", 0.27, (0, 0.3, 0), sides=44, rows=26)
    k.ring("metal", 0.272, 0.013, (0, 0.27, 0), sides=44, rows=8)
    for s, c, a in ringed(4, math.pi / 4):
        with k.turned((0, 0, 0), (0, a, 0)):
            rows = [(0.17 * (1 - 0.35 * t), 0.26 - 0.235 * math.sin(min(1, t * 1.35) * math.pi / 2) + 0.03 * max(0, t - 0.6), 0.2 + 0.52 * t) for t in np.linspace(0, 1, 9)]
            points = [(x * u, y - 0.03 * (1 - u * u) * 0.5, z) for x, y, z in rows for u in np.linspace(-1, 1, 7)]
            net = [[j * 7 + i, j * 7 + i + 1, j * 7 + i + 8, j * 7 + i + 7][::-1] for j in range(8) for i in range(6)]
            k.add("metal", points, net, smooth=180)
            k.add("metal", [(x, y - 0.006, z) for x, y, z in points], [f[::-1] for f in net], smooth=180)
            for i in (0, 6):
                k.wire("metal", 0.006, points[i::7], sides=6, steps=2)
            k.tube("metal", 0.016, 0.016, 0.2, (0, 0.27, 0.235), (0, 0, 90), sides=12)
    k.tube("metal", 0.1, 0.085, 0.05, (0, 0.57, 0), sides=28)
    k.tube("white", 0.055, 0.048, 0.17, (0, 0.67, 0), sides=26)
    k.box("dark", (0.035, 0.075, 0.02), (0, 0.69, 0.047), bevel=0.004)
    k.tube("metal", 0.04, 0.04, 0.025, (0, 0.765, 0), sides=22)
    for s, c, _ in ringed(4):
        k.tube("metal", 0.014, 0.011, 0.05, (s * 0.12, 0.54, c * 0.12), sides=10)
        k.bar("metal", 0.0045, (s * 0.12, 0.55, c * 0.12), (s * 0.3, 1.25, c * 0.3), 6, end=0.0025)
    for s, c, _ in ringed(3, 0.4):
        k.wire("metal", 0.003, [(s * 0.09, 0.62, c * 0.09), (s * 0.2, 0.7, c * 0.2), (s * 0.26, 0.6, c * 0.26)], sides=5)
        k.box("metal", (0.02, 0.05, 0.02), (s * 0.26, 0.58, c * 0.26), bevel=0.003)
    return k


def lunokhod() -> Kit:
    k = Kit(73)
    k.lathe("polish", [(0, 0.6), (0.5, 0.61), (0.66, 0.68), (0.84, 0.86), (1.0, 1.12), (1.075, 1.3), (1.08, 1.37), (1.04, 1.4), (0, 1.4)], sides=56, soft=0.02)
    for y, r in ((0.86, 0.845), (1.13, 1.008), (1.34, 1.082)):
        k.ring("metal", r, 0.013, (0, y, 0), sides=56, rows=6)
    for s, c, _ in ringed(24):
        k.wire("metal", 0.0065, [(s * r, y, c * r) for r, y in ((0.67, 0.68), (0.85, 0.86), (1.012, 1.12), (1.086, 1.3))], sides=5, steps=2)
    k.tube("dark", 0.99, 0.99, 0.012, (0, 1.405, 0), sides=56)
    r = 0.255
    for s in (-1, 1):
        for i in range(4):
            z = (i - 1.5) * 0.565
            with k.moving("wheel", (s * 0.88, r, z)), k.turned((s * 0.88, r, z)):
                for x in (-0.1, 0, 0.1):
                    k.ring("metal", r * 0.95, 0.009, (x, 0, 0), (0, 0, 90), sides=36, rows=6)
                for _, _, a in ringed(28):
                    with k.turned((0, 0, 0), (a, 0, 0)):
                        k.box("metal", (0.205, 0.012 if a % 40 > 13 else 0.03, 0.004), (0, r * 0.965, 0), bevel=0)
                for sn, cs, _ in ringed(16):
                    k.bar("metal", 0.0035, (0.05 * -s, sn * 0.06, cs * 0.06), (0.1 * -s, sn * r * 0.93, cs * r * 0.93), 5)
                    k.bar("metal", 0.0035, (-0.05 * -s, sn * 0.06, cs * 0.06), (-0.1 * -s, sn * r * 0.93, cs * r * 0.93), 5)
                k.tube("metal", 0.065, 0.065, 0.13, turn=(0, 0, 90), sides=20)
            k.box("silver", (0.1, 0.3, 0.13), (s * 0.68, 0.44, z), (0, 0, s * 8), bevel=0.02)
            k.tube("dark", 0.05, 0.05, 0.12, (s * 0.76, r, z), (0, 0, 90), sides=18)
            k.bar("metal", 0.018, (s * 0.5, 0.64, z * 0.86), (s * 0.68, 0.56, z), 10)
        k.box("metal", (0.05, 0.06, 1.75), (s * 0.66, 0.58, 0), bevel=0.012)
    # The lid, open to the Sun, with cells on its inner side.
    with k.turned((0, 1.42, -1.03), (-22, 0, 0)):
        k.lathe("polish", [(0, -0.05), (0.98, -0.05), (1.07, 0.0), (1.075, 0.05), (1.03, 0.055), (1.02, 0.03), (0, 0.03)], (0, 0, -1.08), sides=56, soft=0.01)
        k.cells(0, 0, (0, 0.034, -1.08), corners=[(1.0 * math.sin(a), 1.0 * math.cos(a)) for a in np.linspace(0, TAU, 48, endpoint=False)], thick=0.006, frame=0.004)
        for x in (-0.35, 0.35):
            k.tube("metal", 0.035, 0.035, 0.16, (x, 0, 0), (0, 0, 90), sides=16)
    for x in (-0.2, 0.2):
        k.tube("dark", 0.075, 0.08, 0.14, (x, 1.2, 1.02), (82, 0, 0), sides=28)
        k.ring("metal", 0.078, 0.01, (x, 1.21, 1.09), (82, 0, 0), sides=28, rows=6)
        k.tube("glass", 0.062, 0.062, 0.006, (x, 1.21, 1.094), (82, 0, 0), sides=28)
    for s in (-1, 1):
        for y, z in ((1.2, 0.55), (0.98, 0.62)):
            x = s * (1.02 if y > 1 else 0.86)
            k.tube("white", 0.055, 0.05, 0.16, (x, y, z), (0, 0, s * 70), sides=20)
            k.box("dark", (0.03, 0.06, 0.04), (x + s * 0.05, y, z + 0.045), bevel=0.006)
    k.tube("metal", 0.07, 0.07, 0.12, (0.5, 1.46, 0.55), sides=20)
    k.bar("metal", 0.024, (0.5, 1.45, 0.55), (0.5, 1.92, 0.7), 12)
    k.lathe("white", [(0, 0), (0.06, 0), (0.16, 0.42), (0.15, 0.42), (0.05, 0.02), (0, 0.02)], (0.5, 1.94, 0.7), (18, 0, 0), sides=28)
    k.wire("metal", 0.006, [(0.5 + 0.09 * math.sin(a) * (1 - a / 40), 2.0 + a * 0.017, 0.72 + 0.09 * math.cos(a) * (1 - a / 40)) for a in np.linspace(0, 25, 60)], sides=5, steps=2)
    k.bar("metal", 0.009, (-0.62, 1.38, 0.45), (-0.95, 2.6, 0.7), 8, end=0.004)
    k.bar("metal", 0.009, (0.72, 1.38, -0.2), (1.2, 2.5, -0.1), 8, end=0.004)
    # Its stove of polonium hangs behind; the ninth wheel measured the way.
    k.lathe("metal", [(0, -0.2), (0.15, -0.2), (0.17, -0.15), (0.17, 0.15), (0.15, 0.2), (0, 0.2)], (0, 1.0, -1.12), (90, 0, 0), sides=32, soft=0.01)
    for a in range(8):
        k.box("metal", (0.38, 0.008, 0.3), (0, 1.0, -1.12), (0, 0, a * 22.5), bevel=0)
    k.box("white", (0.24, 0.05, 0.12), (0, 0.98, 1.0), (-28, 0, 0), bevel=0.01)
    k.bar("metal", 0.012, (0.25, 0.62, -0.95), (0.25, 0.14, -1.25), 8)
    k.ring("metal", 0.1, 0.008, (0.25, 0.11, -1.27), (0, 0, 90), sides=24, rows=6)
    return k


def luna17() -> Kit:
    """The stage that brought a Lunokhod, with its rails."""
    k = Kit(75)
    tanks(k, 4, 1.0, 1.0, 0.56, math.pi / 4, "gold")
    for s, c, a in ringed(4):
        k.tube("silver", 0.3, 0.3, 1.0, (s * 0.92, 1.05, c * 0.92), sides=28, bevel=0.1)
    k.ring("metal", 1.12, 0.06, (0, 1.52, 0), sides=48, rows=8)
    k.tube("silver", 1.02, 1.02, 0.05, (0, 1.52, 0), sides=48)
    for a in range(4):
        k.box("metal", (2.2, 0.06, 0.08), (0, 1.57, 0), (0, a * 45, 0), bevel=0.01)
    k.bell(0.4, 0.8, 0.5, sides=32)
    strut_legs(k, 4, 1.35, 1.35, 0.72, 2.05, 0.27, 0.06, math.pi / 4, "metal", 0.4)
    for x in (-0.88, 0.88):
        for z in (-1, 1):
            a, b = np.array((x, 1.58, z * 0.95)), np.array((x, 0.04, z * 3.7))
            long, lean = float(np.linalg.norm(b - a)), z * math.degrees(math.atan2(a[1] - b[1], 2.75))
            k.box("metal", (0.22, 0.025, long), tuple((a + b) / 2), (lean, 0, 0), bevel=0.005)
            for dx in (-0.11, 0.11):
                k.box("metal", (0.016, 0.06, long), tuple((a + b) / 2 + (dx, 0.02, 0)), (lean, 0, 0), bevel=0.003)
            for i in range(14):
                k.box("metal", (0.2, 0.012, 0.015), tuple(a + (b - a) * (i + 0.5) / 14 + (0, 0.018, 0)), (lean, 0, 0), bevel=0)
        k.box("metal", (0.22, 0.03, 1.9), (x, 1.58, 0), bevel=0.006)
    for s, c, _ in ringed(4, math.pi / 4):
        k.ball("silver", 0.16, (s * 0.45, 0.75, c * 0.45), sides=24, rows=14)
    return k


def sphere() -> Kit:
    """Luna 2."""
    k = Kit(77)
    k.ball("polish", 0.45, (0, 0.45, 0), sides=56, rows=32)
    k.ring("metal", 0.458, 0.022, (0, 0.45, 0), sides=56, rows=8)
    k.tube("metal", 0.485, 0.485, 0.02, (0, 0.45, 0), sides=56)
    for s, c, _ in ringed(28):
        k.tube("dark", 0.009, 0.009, 0.034, (s * 0.472, 0.45, c * 0.472), sides=6, bevel=0)
    k.lathe("metal", [(0, 0.86), (0.17, 0.86), (0.16, 0.92), (0.12, 0.95), (0.11, 1.02), (0, 1.03)], sides=32, soft=0.008)
    k.bar("metal", 0.014, (0, 1.0, 0), (0, 1.22, 0), 10)
    k.tube("white", 0.03, 0.03, 0.08, (0, 1.24, 0), sides=16)
    for s, c, _ in ringed(4, 0.5):
        k.tube("metal", 0.024, 0.016, 0.07, (s * 0.21, 0.87, c * 0.21), (0, 0, 0), sides=12)
        k.bar("metal", 0.0075, (s * 0.21, 0.88, c * 0.21), (s * 0.78, 1.85, c * 0.78), 8, end=0.003)
    for s, c, a in ringed(5, 0.2):
        with k.turned((0, 0.45, 0), (0, a, 0)):
            k.tube("dark", 0.045, 0.045, 0.02, (0, 0.2, 0.402), (64, 0, 0), sides=20)
    return k


def ranger() -> Kit:
    k = Kit(79)
    k.wrapped("gold", k.drum(6, 0.76, 0.42, 0.78), crumple=0.012, puff=0.012, cell=0.06, tuck=0.016)
    for s, c, _ in ringed(6):
        k.bar("metal", 0.02, (s * 0.77, 0.4, c * 0.77), (s * 0.77, 0.8, c * 0.77), 8)
        k.bar("metal", 0.014, (s * 0.77, 0.8, c * 0.77), (s * 0.5, 1.1, c * 0.5), 8)
    # A tower of polished aluminium with rings around it, in which the six cameras stood.
    rings = [(0.62, 0.84), (0.56, 1.0), (0.45, 1.45), (0.36, 1.9), (0.27, 2.4), (0.215, 2.78), (0.2, 2.95), (0, 2.97)]
    k.lathe("polish", rings, sides=40, soft=0.01)
    for r, y in rings[1:6]:
        k.ring("metal", r, 0.013, (0, y, 0), sides=40, rows=6)
    with k.turned((0, 1.6, 0.4), (-12, 0, 0)):
        k.box("dark", (0.24, 0.32, 0.05), (0, 0, 0), bevel=0.02)
        for x in (-0.06, 0.06):
            for y in (-0.09, 0.0, 0.09):
                k.tube("metal", 0.035, 0.035, 0.03, (x, y, 0.03), (90, 0, 0), sides=16)
                k.tube("glass", 0.026, 0.026, 0.004, (x, y, 0.046), (90, 0, 0), sides=16)
    k.tube("white", 0.14, 0.14, 0.1, (0, 3.02, 0), sides=28)
    for s in (-1, 1):
        k.cells(1.55, 0.74, (s * 1.62, 0.6, 0), (22, 0, 0), thick=0.025)
        k.bar("metal", 0.026, (s * 0.7, 0.6, 0), (s * 0.95, 0.6, 0), 12)
        for z in (-0.25, 0.25):
            k.bar("metal", 0.012, (s * 0.7, 0.46, z), (s * 1.3, 0.56, z), 6)
    k.dish(0.6, (0, 0.22, -0.72), (205, 0, 0), paint="metal")
    k.bar("metal", 0.03, (0, 0.42, -0.4), (0, 0.26, -0.7), 10)
    k.bell(0.12, 0.42, 0.22, sides=20, rows=6)
    return k


def stage() -> Kit:
    """The upper stage of a rocket, spent."""
    k = Kit(81)
    k.lathe("white", [(0, 0.05), (0.7, 0.08), (1.35, 0.3), (1.72, 0.66), (1.83, 1.05), (1.83, 10.7), (0, 10.7)], sides=64, soft=0.06)
    k.lathe("dark", [(1.832, 10.62), (1.835, 10.7), (1.835, 11.55), (1.8, 11.62), (1.72, 11.6), (1.72, 11.0), (0, 11.0)], sides=64)
    for y in (1.05, 2.9, 4.75, 6.6, 8.45, 10.3):
        k.ring("white", 1.832, 0.012, (0, y, 0), sides=64, rows=6)
    for s, c, a in ringed(18):
        with k.turned((0, 0, 0), (0, a, 0)):
            k.box("dark", (0.09, 0.85, 0.03), (0, 11.12, 1.79), bevel=0.006)
    for a, wide in ((20, 0.2), (200, 0.14)):
        with k.turned((0, 0, 0), (0, a, 0)):
            k.box("white", (wide, 9.3, 0.09), (0, 5.85, 1.85), bevel=0.03)
            for y in np.linspace(1.6, 10, 8):
                k.box("metal", (wide * 1.2, 0.05, 0.1), (0, y, 1.85), bevel=0.01)
    k.bell(1.3, 0.12, 2.5, sides=56, rows=14)
    for s, c, _ in ringed(8, 0.2):
        k.bar("metal", 0.035, (s * 1.1, 0.24, c * 1.1), (s * 0.4, -0.35, c * 0.4), 8)
    for s, c, _ in ringed(3, 0.8):
        k.ball("dark", 0.26, (s * 0.95, -0.1, c * 0.95), sides=24, rows=14)
    k.wire("metal", 0.05, [(0.5, 0.1, 0.3), (0.62, -0.3, 0.35), (0.42, -0.5, 0.1), (0.35, -0.62, -0.1)], sides=10)
    for y, r in ((-0.3, 0.75), (-1.2, 1.1)):
        k.ring("metal", r, 0.022, (0, y, 0), sides=48, rows=6)
    for x in (-1, 1):
        with k.turned((0, 0, 0), (0, 90 + 90 * x, 0)):
            k.box("white", (0.5, 0.36, 0.2), (0, 10.35, 1.86), bevel=0.06)
            for dx in (-0.12, 0.12):
                k.bell(0.05, 0, 0.12, (dx, 10.35, 1.96), (-90, 0, 0), sides=14, rows=4)
    return k


MODELS = {
    "change": (change, {"dusty": 0.25}), "changeReturn": (change_return, {"dusty": 0.25}), "yutu": (lambda: rover("yutu"), {"reach": 0.6, "dusty": 0.4}),
    "vikram": (vikram, {"dusty": 0.25}), "pragyan": (lambda: small("pragyan"), {"reach": 0.25, "dusty": 0.3}), "slim": (slim, {"floor": False}), "blueGhost": (blue_ghost, {"dusty": 0.2}),
    "beresheet": (beresheet, {"reach": 0.8}), "luna25": (luna25, {"reach": 0.8}), "hakuto": (hakuto, {"reach": 0.8}), "luna9": (luna9, {"reach": 0.4, "dusty": 0.35}),
    "lunokhod": (lunokhod, {"reach": 0.8, "dusty": 0.35}), "luna17": (luna17, {"dusty": 0.2}), "sphere": (sphere, {"reach": 0.4, "floor": False}), "ranger": (ranger, {"floor": False}), "stage": (stage, {"floor": False, "reach": 1.5}),
}
