"""Landers and rovers on Mars, after the photographs and drawings of those who built them."""

import math

import numpy as np
from kit import TAU, Kit, creased, noise
from moon import FOIL, mast, ringed, rover, small, strut_legs, tanks, thrusters


def tianwen() -> Kit:
    """The stage that brought Zhurong, with its rails."""
    k = Kit(91)
    k.wrapped("gold", k.drum(8, 1.32, 0.82, 1.5, math.pi / 8), **FOIL)
    k.box("silver", (1.75, 0.02, 1.75), (0, 1.535, 0), bevel=0.004)
    for s, c, _ in ringed(8, math.pi / 8):
        k.bar("metal", 0.018, (s * 1.34, 0.82, c * 1.34), (s * 1.34, 1.52, c * 1.34), 8)
    k.bell(0.32, 0.86, 0.5)
    strut_legs(k, 4, 1.2, 1.42, 0.88, 2.0, 0.28, 0.075, math.pi / 4, "white", 0.42, crumpled=True)
    tanks(k, 4, 0.8, 0.8, 0.24, 0, "gold", 0.7)
    thrusters(k, [(s * 1.3, 1.2, c * 1.3) for s, c, _ in ringed(4)], 0.045)
    for x in (-0.78, 0.78):
        k.box("metal", (0.24, 0.03, 2.0), (x, 1.58, 0.1), bevel=0.006)
        a, b = np.array((x, 1.57, 1.1)), np.array((x, 0.03, 3.9))
        long, lean = float(np.linalg.norm(b - a)), math.degrees(math.atan2(a[1] - b[1], b[2] - a[2]))
        k.box("metal", (0.24, 0.024, long), tuple((a + b) / 2), (lean, 0, 0), bevel=0.006)
        for s in (-1, 1):
            k.box("metal", (0.018, 0.07, long), tuple((a + b) / 2 + (s * 0.12, 0.025, 0)), (lean, 0, 0), bevel=0.004)
        for i in range(16):
            k.box("dark", (0.21, 0.01, 0.02), tuple(a + (b - a) * (i + 0.5) / 16 + (0, 0.018, 0)), (lean, 0, 0), bevel=0)
    k.box("white", (0.36, 0.2, 0.3), (0, 1.65, -0.85), bevel=0.02)
    k.bar("metal", 0.02, (0.4, 1.54, -0.9), (0.4, 2.0, -0.9), 10)
    k.dish(0.2, (0.4, 2.02, -0.9), (30, 200, 0))
    return k


def nest(k: Kit, size: float, bags: bool = True):
    """Three petals around a base, opened like a flower; below them the empty airbags."""
    edge = size / math.sqrt(3) / 2 + 0.02

    def leaf(z0, long, wide, paint, y, slope):
        """A triangle that ends blunt."""
        tip = wide * 0.24
        corners = [(-wide / 2, z0), (-wide / 2 * 0.98, z0 + long * 0.12), (-tip / 2, z0 + long), (tip / 2, z0 + long), (wide / 2 * 0.98, z0 + long * 0.12), (wide / 2, z0)]
        return corners

    base = [(size * 0.62 * math.sin(a + d), size * 0.62 * math.cos(a + d)) for a in (TAU / 6, TAU / 2, TAU * 5 / 6) for d in (-0.16, 0.16)]
    k.plate("dark", [(x, 0.2, z) for x, z in base], 0.09, bevel=0.012)
    for _, _, a in ringed(3):
        with k.turned((0, 0, 0), (0, a, 0)):
            long, wide = size * 0.8, size * 0.98
            corners = leaf(0, long, wide, "cells", 0, 0)
            with k.turned((0, 0.16, edge + 0.05), (3.5, 0, 0)):
                k.cells(0, 0, corners=corners, thick=0.05, back="metal", frame=0.02)
                k.wire("metal", 0.012, [(x, 0.012, z) for x, z in corners], sides=6, steps=2)
                for s in (-1, 1):
                    k.tube("metal", 0.035, 0.035, 0.16, (s * wide * 0.3, 0, -0.02), (0, 0, 90), sides=16)
                    k.box("dark", (0.12, 0.05, 0.16), (s * wide * 0.16, 0.03, long * 0.3), bevel=0.01)
                k.wire("orange", 0.008, [(-0.1, 0.02, 0.02), (-0.12, 0.03, long * 0.2), (0.02, 0.025, long * 0.34), (0.0, 0.03, long * 0.55)], sides=6)
            if bags:
                n, m, points, faces, uv = 64, 18, [], [], []
                rim = np.array([*corners, corners[0]])[1:5]
                steps = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rim, axis=0), axis=1))])
                for i in range(n + 1):
                    t = i / n * steps[-1]
                    x, z = np.interp(t, steps, rim[:, 0]), np.interp(t, steps, rim[:, 1])
                    way = np.array((x * 1.0, z - long * 0.3))
                    way /= np.linalg.norm(way)
                    fall = min(1, 5 * i / n, 5 * (1 - i / n))
                    for j in range(m + 1):
                        b = j / m * TAU
                        r = np.array((0.17, 0.11)) * size * 0.62 * (0.35 + 0.65 * fall)
                        points.append((x + way[0] * (0.02 + r[0] * math.sin(b)), 0.02 + r[1] * (1 + 0.92 * math.cos(b)), edge + 0.05 + z + way[1] * (0.02 + r[0] * math.sin(b))))
                points = np.array(points)
                fold = creased(points * 2.6, 12) * 0.045 + noise(points * 11, 4) * 0.012
                around = np.tile(np.arange(m + 1) / m * TAU, n + 1)
                points[:, 1] = np.maximum(0.004, points[:, 1] + fold * np.cos(around) * size * 0.8)
                points[:, 0] += fold * np.sin(around) * 0.9
                for i in range(n):
                    for j in range(m):
                        q = i * (m + 1) + j
                        faces.append([q, q + 1, q + m + 2, q + m + 1])
                        uv.append(np.array([(i * 0.12, j * 0.09), (i * 0.12, j * 0.09 + 0.09), (i * 0.12 + 0.12, j * 0.09 + 0.09), (i * 0.12 + 0.12, j * 0.09)]))
                k.add("bag", points, faces, uv, smooth=60, tone=1.0)


def pathfinder() -> Kit:
    k = Kit(93)
    nest(k, 1.42)
    k.wrapped("gold", k.drum(6, 0.42, 0.2, 0.42), crumple=0.014, puff=0.012, cell=0.06, tuck=0.016)
    k.box("white", (0.36, 0.12, 0.3), (0, 0.48, 0), bevel=0.02)
    k.dish(0.17, (-0.24, 0.72, -0.14), (28, 200, 0))
    k.bar("metal", 0.016, (-0.24, 0.42, -0.14), (-0.24, 0.72, -0.14), 10)
    # The camera on its mast of springy lattice.
    for i in range(3):
        for j in range(8):
            a, b = i / 3 * TAU + j * 0.5, (i + 1) / 3 * TAU + j * 0.5
            y = 0.5 + j * 0.095
            k.bar("metal", 0.005, (0.12 + 0.05 * math.sin(a), y, 0.05 + 0.05 * math.cos(a)), (0.12 + 0.05 * math.sin(a + 0.5), y + 0.095, 0.05 + 0.05 * math.cos(a + 0.5)), 5)
            k.bar("metal", 0.004, (0.12 + 0.05 * math.sin(a), y, 0.05 + 0.05 * math.cos(a)), (0.12 + 0.05 * math.sin(b), y, 0.05 + 0.05 * math.cos(b)), 5)
    k.tube("white", 0.08, 0.08, 0.1, (0.12, 1.32, 0.05), sides=28)
    k.tube("white", 0.075, 0.075, 0.2, (0.12, 1.43, 0.05), (0, 0, 90), sides=28)
    for s in (-1, 1):
        k.box("dark", (0.034, 0.04, 0.02), (0.12 + s * 0.065, 1.43, 0.125), bevel=0.004)
    k.bar("metal", 0.012, (0.55, 0.18, 0.75), (0.55, 1.2, 0.75), 8, end=0.007)
    for y in (0.55, 0.8, 1.05):
        k.lathe("orange", [(0.0, 0.05), (0.035, -0.04), (0.03, -0.04), (0, 0.04)], (0.55, y, 0.79), (20, 0, 0), sides=14)
    # The ramp on which Sojourner came down.
    for x in (0.86, 1.26):
        k.wire("metal", 0.011, [(x - 0.1, 0.24, 0.35), (x, 0.2, 0.9), (x + 0.02, 0.05, 1.45), (x + 0.02, 0.02, 1.8)], sides=8)
    return k


def merbase() -> Kit:
    k = Kit(95)
    nest(k, 1.75)
    for x in (-0.25, 0.25):
        k.box("metal", (0.06, 0.12, 0.7), (x, 0.26, 0), bevel=0.012)
    k.wire("orange", 0.01, [(-0.2, 0.22, 0.3), (0.05, 0.24, 0.1), (0.22, 0.22, -0.3)], sides=6)
    return k


def bags() -> Kit:
    """Four times six balloons, laced together; about 1 in radius."""
    k = Kit(97)
    for side in ((1, 1, 1), (-1, -1, 1), (-1, 1, -1), (1, -1, -1)):
        n = np.array(side) / math.sqrt(3)
        u = np.cross((0, 1, 0.01), n)
        u /= np.linalg.norm(u)
        v = np.cross(n, u)
        for i in range(6):
            a = i / 6 * TAU
            c = n * 0.52 + (u * math.cos(a) + v * math.sin(a)) * 0.42
            out = c / np.linalg.norm(c)
            turn = np.array((math.degrees(math.acos(np.clip(out[1], -1, 1))), math.degrees(math.atan2(out[0], out[2])), 0))
            with k.turned(tuple(c), (0, turn[1], 0)), k.turned((0, 0, 0), (turn[0], 0, 0)):
                outline = [(0.36 * math.sin(t) * (1 + 0.012 * math.cos(9 * t)), -0.36 * math.cos(t)) for t in np.linspace(0.6, math.pi, 18)]
                outline[-1] = (0, 0.36)
                k.lathe("bag", outline, sides=32, smooth=180)
                for t in range(4):
                    b = t / 4 * TAU
                    k.wire("white", 0.007, [(0.366 * math.sin(p) * math.sin(b), 0.366 * math.cos(p), 0.366 * math.sin(p) * math.cos(b)) for p in np.linspace(0.05, 1.9, 7)], sides=5, steps=3)
                k.tube("orange", 0.03, 0.03, 0.02, (0, 0.366, 0), sides=14)
    return k


def phoenix(kind: str = "open") -> Kit:
    k = Kit(99)
    deck, high = 0.76, 1.03
    k.wrapped("gold", k.drum(12, deck * 0.96, 0.8, 0.98), crumple=0.012, puff=0.012, cell=0.06, tuck=0.016)
    k.tube("white", deck, deck, 0.035, (0, high, 0), sides=12, smooth=10)
    k.tube("metal", deck * 1.01, deck * 1.01, 0.014, (0, high - 0.02, 0), sides=12, smooth=10)
    strut_legs(k, 3, 0.68, 0.92, 0.8, 1.02, 0.15, 0.034, 0.0, "white", 0.5)
    for s, c, _ in ringed(12, 0.26):
        k.bell(0.035, 0.82, 0.1, (s * 0.6, 0, c * 0.6), sides=12, rows=4)
    tanks(k, 2, 0.36, 0.72, 0.21, math.pi / 2, "amber")
    for s in (-1, 1):
        if kind == "folded":
            with k.turned((s * 0.7, 1.08, 0), (0, 0, s * 82)):
                k.cells(0, 0, corners=[(0.9 * math.sin(a) * 0.4 + s * 0.4, 0.9 * math.cos(a)) for a in np.linspace(0, TAU, 10, endpoint=False)], thick=0.05)
            continue
        cx = s * 1.72
        ring = [(0.92 * math.sin(a), 0.92 * math.cos(a)) for a in np.linspace(0, TAU, 20, endpoint=False)]
        k.cells(0, 0, (cx, 1.0, 0), corners=ring, thick=0.008, frame=0.03)
        for sn, cs, _ in ringed(10):
            k.box("gold", (0.026, 0.018, 0.92), (cx + sn * 0.46, 1.005, cs * 0.46), (0, math.degrees(math.atan2(sn, cs)), 0), bevel=0.003)
        k.wire("gold", 0.011, [(cx + x, 1.004, z) for x, z in [*ring, ring[0]]], sides=6, steps=2)
        k.tube("metal", 0.05, 0.05, 0.05, (cx, 1.0, 0), sides=20)
        k.bar("metal", 0.024, (s * 0.72, 0.98, 0), (s * 0.95, 1.0, 0), 12)
    k.wrapped("white", [(sx * 0.2 - 0.26, y, sz * 0.13 - 0.2) for sx in (-1, 1) for sz in (-1, 1) for y in (1.05, 1.3)], crumple=0.003, puff=0.006, cell=0.06, tuck=0.012)
    # Small ovens, each with two doors on springs.
    for i in range(4):
        for t in (-1, 1):
            k.box("metal", (0.07, 0.006, 0.12), (-0.41 + i * 0.1 + t * 0.022, 1.36, -0.2), (0, 0, t * 58), bevel=0)
    k.box("white", (0.3, 0.17, 0.24), (0.2, 1.14, 0.12), bevel=0.02)
    k.tube("dark", 0.055, 0.055, 0.02, (0.2, 1.235, 0.12), sides=22)
    k.box("gold", (0.22, 0.13, 0.2), (0.44, 1.11, -0.34), bevel=0.02)
    k.box("cloth", (0.26, 0.1, 0.18), (-0.18, 1.1, 0.42), bevel=0.03, rounds=3)
    for i in range(3):
        for j in range(2):
            k.tube("metal", 0.012, 0.012, 0.02, (-0.45 + i * 0.05, 1.06, 0.3 + j * 0.05), sides=10)
    if kind == "open":
        mast(k, (0.3, 1.05, -0.35), 0.72, 0.24)
        k.bar("metal", 0.012, (-0.52, 1.05, 0.2), (-0.52, 2.25, 0.2), 10, end=0.007)
        for y in (1.35, 1.7, 2.22):
            k.box("metal", (0.05, 0.012, 0.03), (-0.5, y, 0.2), bevel=0.003)
        k.lathe("orange", [(0.02, 0.05), (0.028, -0.05), (0.024, -0.05), (0.016, 0.05)], (-0.52, 2.17, 0.24), sides=12)
        k.tube("metal", 0.06, 0.06, 0.12, (0.38, 1.1, 0.5), sides=20)
        k.bar("white", 0.026, (0.38, 1.13, 0.5), (0.62, 1.62, 1.22), 14)
        k.tube("metal", 0.042, 0.042, 0.11, (0.62, 1.62, 1.22), (0, 0, 90), sides=18)
        k.bar("white", 0.022, (0.62, 1.62, 1.22), (0.8, 0.42, 1.92), 14)
        k.tube("metal", 0.034, 0.034, 0.09, (0.8, 0.42, 1.92), (0, 0, 90), sides=16)
        k.box("dark", (0.08, 0.06, 0.07), (0.77, 0.62, 1.78), bevel=0.01)
        k.plate("metal", [(0.72, 0.38, 1.98), (0.72, 0.22, 2.0), (0.88, 0.22, 2.0), (0.88, 0.38, 1.98)], 0.012)
        for x in (0.725, 0.875):
            k.plate("metal", [(x, 0.38, 1.99), (x, 0.38, 1.9), (x, 0.22, 1.86), (x, 0.22, 2.01)], 0.006)
        k.plate("metal", [(0.72, 0.225, 1.86), (0.88, 0.225, 1.86), (0.88, 0.225, 2.01), (0.72, 0.225, 2.01)], 0.01)
    else:
        k.box("white", (0.24, 0.16, 0.18), (0.3, 1.14, -0.35), bevel=0.02)
    k.lathe("white", [(0.02, 0), (0.03, 0.02), (0.025, 0.28), (0, 0.29)], (0.1, 1.05, -0.5), sides=16)
    k.dish(0.09, (0.55, 1.2, 0.0), (40, 60, 0))
    return k


def mars3() -> Kit:
    k = Kit(101)
    k.ball("polish", 0.48, (0, 0.55, 0), sides=52, rows=30)
    for y, r in ((0.55, 0.483), (0.86, 0.372)):
        k.ring("metal", r, 0.014, (0, y, 0), sides=52, rows=6)
    for _, _, a in ringed(4, math.pi / 4):
        with k.turned((0, 0, 0), (0, a, 0)):
            wide, long = 0.62, 0.72
            points, net = [], []
            for j in range(11):
                t = j / 10
                for i in range(11):
                    u = i / 5 - 1
                    w = wide / 2 * math.sqrt(max(0.0, 1 - (t * 0.94) ** 3))
                    points.append((u * w, 0.42 - 0.37 * math.sin(min(1, t * 1.2) * math.pi / 2) + 0.06 * u * u * (1 - t) + 0.05 * t * t, 0.4 + long * t))
            net = [[j * 11 + i, j * 11 + i + 11, j * 11 + i + 12, j * 11 + i + 1] for j in range(10) for i in range(10)]
            k.add("metal", points, net, smooth=180)
            k.add("cloth", [(x, y - 0.01, z) for x, y, z in points], [f[::-1] for f in net], smooth=180)
            k.wire("metal", 0.009, [points[j * 11] for j in range(11)] + [points[j * 11 + 10] for j in range(10, -1, -1)], sides=6, steps=2)
            for x in (-0.18, 0.18):
                k.tube("metal", 0.022, 0.022, 0.1, (x, 0.42, 0.41), (0, 0, 90), sides=14)
                k.bar("metal", 0.01, (x, 0.62, 0.4), (x, 0.2, 0.7), 8)
    k.tube("white", 0.2, 0.17, 0.08, (0, 1.06, 0), sides=36)
    for x in (-0.09, 0.09):
        k.tube("metal", 0.05, 0.045, 0.2, (x, 1.18, 0), sides=24)
        k.box("dark", (0.03, 0.07, 0.02), (x, 1.2, 0.042), bevel=0.004)
        k.tube("white", 0.052, 0.04, 0.03, (x, 1.295, 0), sides=24)
    for s, c, _ in ringed(4):
        k.tube("metal", 0.02, 0.014, 0.08, (s * 0.24, 0.98, c * 0.24), sides=12)
        k.bar("metal", 0.0075, (s * 0.24, 1.0, c * 0.24), (s * 0.66, 1.85, c * 0.66), 8, end=0.003)
    for s, c, a in ringed(8, 0.39):
        with k.turned((0, 0.55, 0), (0, a, 0)):
            k.box("dark", (0.07, 0.05, 0.02), (0, 0.22, 0.435), (-26, 0, 0), bevel=0.006)
    return k


def beagle() -> Kit:
    """At least three of its four panels opened, as its glints show, and maybe not the last one, which kept the aerial covered."""
    k = Kit(103)
    k.fine = 0.5
    k.lathe("dark", [(0, 0.0), (0.24, 0.005), (0.38, 0.05), (0.45, 0.13), (0.46, 0.19), (0.43, 0.2), (0.41, 0.15), (0, 0.13)], sides=52, soft=0.008)
    k.ring("metal", 0.455, 0.008, (0, 0.19, 0), sides=52, rows=6)
    k.box("gold", (0.3, 0.08, 0.24), (-0.1, 0.19, -0.05), bevel=0.012)
    k.box("white", (0.16, 0.09, 0.14), (0.14, 0.19, 0.12), bevel=0.01)
    k.box("white", (0.12, 0.06, 0.18), (-0.22, 0.2, 0.18), bevel=0.01)
    for i in range(12):
        k.tube("metal", 0.013, 0.013, 0.03, (0.16 + 0.075 * math.sin(i / 12 * TAU), 0.245, -0.16 + 0.075 * math.cos(i / 12 * TAU)), sides=10)
    k.wire("orange", 0.006, [(-0.25, 0.17, -0.2), (-0.1, 0.24, -0.18), (0.05, 0.19, 0.0), (0.2, 0.24, 0.05)], sides=6)
    # The arm with its instruments lies folded.
    k.bar("metal", 0.018, (0.28, 0.24, 0.2), (-0.05, 0.27, 0.32), 12)
    k.bar("metal", 0.016, (-0.05, 0.27, 0.32), (-0.3, 0.26, 0.05), 12)
    k.tube("white", 0.06, 0.05, 0.09, (-0.3, 0.27, 0.02), sides=24)
    for angle, up in ((38, -3), (128, -3), (218, -3), (308, 62)):
        with k.turned((0, 0, 0), (0, angle, 0)), k.turned((0, 0.2, 0.44), (-up, 0, 0)):
            ring = [(0.285 * math.sin(a), 0.3 + 0.285 * math.cos(a)) for a in np.linspace(0, TAU, 40, endpoint=False)]
            k.cells(0, 0, corners=ring, thick=0.022, frame=0.012, size=0.5)
            for x in (-0.06, 0.06):
                k.tube("metal", 0.014, 0.014, 0.05, (x, -0.01, 0.005), (0, 0, 90), sides=12)
    return k


def disc() -> Kit:
    """Schiaparelli without its shields, which it had dropped higher up: a table on a bottom made to be crushed."""
    k = Kit(105)
    k.lathe("plate", [(0, 0), (0.42, 0.01), (0.66, 0.07), (0.8, 0.2), (0.825, 0.3), (0.81, 0.35), (0.5, 0.36), (0, 0.36)], sides=64, soft=0.012)
    for y, r in ((0.07, 0.665), (0.2, 0.805)):
        k.ring("metal", r, 0.006, (0, y - 0.004, 0), sides=64, rows=6)
    k.wrapped("gold", k.drum(10, 0.5, 0.36, 0.62), crumple=0.012, puff=0.01, cell=0.055, tuck=0.015)
    k.tube("white", 0.56, 0.56, 0.03, (0, 0.65, 0), sides=40)
    tanks(k, 3, 0.56, 0.5, 0.15, 0.5, "gold")
    for s, c, a in ringed(3, 0.5 + math.pi / 3):
        with k.turned((s * 0.6, 0.46, c * 0.6), (0, a, 0)):
            for x in (-0.08, 0, 0.08):
                k.bell(0.035, 0, 0.1, (x, 0, 0), (0, 0, x * 100), sides=14, rows=4)
            k.box("metal", (0.24, 0.05, 0.06), (0, 0.03, 0), bevel=0.008)
    k.box("white", (0.28, 0.12, 0.2), (0.12, 0.73, 0.1), bevel=0.015)
    k.box("gold", (0.2, 0.14, 0.2), (-0.2, 0.74, -0.12), bevel=0.015)
    k.bar("metal", 0.008, (-0.05, 0.66, 0.25), (-0.05, 1.05, 0.25), 8)
    k.tube("white", 0.04, 0.05, 0.08, (0.25, 0.71, -0.25), sides=18)
    return k


def mars2() -> Kit:
    """In its brake shield, a cone of 120 degrees, out of which it never came."""
    k = Kit(109)
    k.lathe("tile", [(0, 0), (0.22, 0.05), (1.5, 0.78), (1.6, 0.86), (1.6, 0.92), (1.5, 0.9), (0.3, 0.26), (0, 0.22)], sides=80, soft=0.015)
    for y, r in ((0.36, 0.77), (0.6, 1.19)):
        k.ring("tile", r, 0.008, (0, y - 0.006, 0), sides=80, rows=6)
    for s, c, _ in ringed(12):
        k.bar("metal", 0.016, (s * 0.5, 0.42, c * 0.5), (s * 1.48, 0.95, c * 1.48), 8)
    k.ball("cloth", 0.6, (0, 0.86, 0), sides=48, rows=28)
    # The ring around it holds the parachute and the engine that should have braked it.
    k.ring("metal", 0.62, 0.11, (0, 1.12, 0), sides=60, rows=16)
    for s, c, _ in ringed(8, 0.2):
        k.bar("metal", 0.018, (s * 0.62, 1.1, c * 0.62), (s * 1.1, 0.72, c * 1.1), 8)
    for s, c, _ in ringed(3, 0.5):
        k.ball("gold", 0.13, (s * 0.92, 0.86, c * 0.92), sides=24, rows=14)
    k.tube("metal", 0.3, 0.3, 0.34, (0, 1.56, 0), sides=40)
    k.lathe("nozzle", [(0.06, 1.72), (0.2, 1.96), (0.19, 1.96), (0.05, 1.73)], sides=26)
    return k


def crane() -> Kit:
    """What let the two large rovers down on ropes. Its middle is at y = 0."""
    k = Kit(107)
    k.wrapped("white", k.drum(8, 1.08, -0.12, 0.14, math.pi / 8), under="metal", crumple=0.002, puff=0.004, cell=0.12, tuck=0.012)
    k.tube("dark", 0.98, 0.98, 0.05, (0, -0.15, 0), sides=40)
    for i in range(4):
        with k.turned((0, 0, 0), (0, 45 + 90 * i, 0)):
            # Two engines on each of four arms, tilted away so that they would not blow on the rover.
            for s in (-1, 1):
                k.bar("metal", 0.034, (s * 0.4, 0.05, 0.95), (s * 0.16, 0.02, 1.62), 12)
                k.bar("metal", 0.024, (s * 0.4, 0.32, 0.8), (s * 0.16, 0.05, 1.6), 10)
            k.box("metal", (0.56, 0.12, 0.14), (0, 0.03, 1.66), bevel=0.02)
            for s in (-1, 1):
                k.bell(0.15, 0, 0.44, (s * 0.2, -0.05, 1.68), (-9, 0, s * 5), sides=26, rows=7)
                k.tube("metal", 0.055, 0.055, 0.18, (s * 0.2, 0.14, 1.66), sides=18)
                k.wire("metal", 0.014, [(s * 0.2, 0.22, 1.66), (s * 0.24, 0.3, 1.45), (s * 0.3, 0.2, 1.15), (s * 0.25, 0.2, 0.9)], sides=8)
    tanks(k, 3, 0.62, 0.36, 0.36, 0.0, "amber")
    for s, c, _ in ringed(2, math.pi / 3):
        k.ball("dark", 0.24, (s * 0.68, 0.42, c * 0.68), sides=30, rows=18)
    k.box("white", (0.62, 0.36, 0.5), (0, 0.42, -0.78), bevel=0.03)
    k.box("gold", (0.5, 0.3, 0.4), (0.5, 0.36, 0.72), bevel=0.03)
    k.dish(0.17, (-0.6, 0.62, 0.6), (30, 0, 20))
    k.tube("white", 0.09, 0.11, 0.24, (0, 0.72, 0.1), sides=26)
    # The drum of the ropes.
    k.tube("metal", 0.17, 0.17, 0.2, (0, -0.24, 0), sides=30)
    for s, c, _ in ringed(6):
        k.tube("dark", 0.13, 0.15, 0.03, (s * 0.72, -0.2, c * 0.72), sides=24)
    return k


RED = (1.0, 0.66, 0.45)
MODELS = {
    "zhurong": (tianwen, {"dusty": 0.4, "dust": RED}), "zhurongRover": (lambda: rover("zhurong"), {"reach": 0.6, "dusty": 0.4, "dust": RED}),
    "pathfinder": (pathfinder, {"reach": 0.6, "dusty": 0.4, "dust": RED}), "sojourner": (lambda: small("sojourner"), {"reach": 0.25, "dusty": 0.4, "dust": RED}), "merBase": (merbase, {"reach": 0.6, "dusty": 0.5, "dust": RED}),
    "bags": (bags, {"reach": 0.4, "floor": False}), "phoenix": (phoenix, {"reach": 0.8, "dusty": 0.35, "dust": RED}), "phoenixFolded": (lambda: phoenix("folded"), {"reach": 0.8, "floor": False}),
    "mars3": (mars3, {"reach": 0.6, "dusty": 0.4, "dust": RED}), "beagle": (beagle, {"reach": 0.4, "dusty": 0.45, "dust": RED}), "disc": (disc, {"reach": 0.5, "floor": False}), "mars2": (mars2, {"reach": 0.8, "floor": False}), "crane": (crane, {"floor": False}),
}
