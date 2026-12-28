"""Landers on Venus and Titan."""

import math

import numpy as np
from kit import TAU, Kit
from moon import ringed


def venera() -> Kit:
    """Venera 13, whose ball was built to bear 90 atmospheres."""
    k = Kit(111)
    k.ball("cloth", 0.5, (0, 1.26, 0), sides=52, rows=30)
    for y, r in ((1.26, 0.504), (1.52, 0.432), (1.0, 0.432)):
        k.ring("metal", r, 0.014, (0, y, 0), sides=52, rows=6)
    for s, c, _ in ringed(16):
        k.wire("metal", 0.006, [(0.504 * math.sin(p) * s, 1.26 - 0.504 * math.cos(p), 0.504 * math.sin(p) * c) for p in np.linspace(0.5, 2.6, 8)], sides=5, steps=2)
    # The disc that braked it in the thick air, and the drum with the aerial wound around it.
    k.lathe("metal", [(0.3, 1.86), (0.98, 1.8), (1.06, 1.82), (1.07, 1.86), (1.04, 1.88), (0.98, 1.85), (0.3, 1.91)], sides=72, soft=0.008)
    for s, c, _ in ringed(12, 0.1):
        k.bar("metal", 0.013, (s * 0.44, 1.5, c * 0.44), (s * 0.9, 1.8, c * 0.9), 8)
        k.bar("metal", 0.009, (s * 0.35, 1.91, c * 0.35), (s * 1.0, 1.875, c * 1.0), 6)
    k.tube("rust", 0.35, 0.35, 0.85, (0, 2.3, 0), sides=52, bevel=0.03)
    for y in (1.95, 2.3, 2.66):
        k.ring("metal", 0.362, 0.016, (0, y, 0), sides=52, rows=6)
    for i in range(6):
        k.wire("metal", 0.011, [(0.385 * math.sin(i / 6 * TAU + t * 5), 1.94 + t * 0.74, 0.385 * math.cos(i / 6 * TAU + t * 5)) for t in np.linspace(0, 1, 16)], sides=6, steps=2)
    k.tube("metal", 0.3, 0.24, 0.08, (0, 2.76, 0), sides=40)
    # The hollow ring that it fell on, with teeth that kept it from spinning.
    k.ring("metal", 0.74, 0.115, (0, 0.125, 0), sides=64, rows=16)
    k.ring("metal", 0.74, 0.012, (0, 0.243, 0), sides=64, rows=6)
    for s, c, a in ringed(28):
        with k.turned((0, 0, 0), (0, a, 0)):
            k.plate("metal", [(-0.045, 0.2, 0.84), (-0.02, 0.24, 1.0), (0.02, 0.24, 1.0), (0.045, 0.2, 0.84)], 0.012)
            k.plate("metal", [(-0.012, 0.03, 0.86), (0.012, 0.03, 0.86), (0.012, 0.235, 0.98), (-0.012, 0.235, 0.98)], 0.008)
    for s, c, _ in ringed(12):
        for d in (-0.13, 0.13):
            a = math.atan2(s, c)
            k.bar("metal", 0.017, (s * 0.42, 1.0, c * 0.42), (0.74 * math.sin(a + d), 0.22, 0.74 * math.cos(a + d)), 8)
    for s in (-1, 1):
        with k.turned((0, 0, 0), (0, 90 * s - 90, 0)):
            k.tube("white", 0.075, 0.07, 0.24, (0, 1.38, 0.52), (62, 0, 0), sides=26)
            k.tube("dark", 0.052, 0.052, 0.012, (0, 1.325, 0.63), (62, 0, 0), sides=24)
            k.ring("metal", 0.066, 0.01, (0, 1.327, 0.626), (62, 0, 0), sides=24, rows=6)
    # The arm that pressed on the ground, the strip of colours for the camera, and the cover that it threw off.
    k.bar("metal", 0.018, (0.42, 0.95, 0.42), (0.86, 0.06, 1.12), 10)
    k.box("metal", (0.1, 0.07, 0.1), (0.88, 0.07, 1.14), (0, 40, 0), bevel=0.01)
    k.box("metal", (0.09, 0.03, 0.62), (0.05, 0.27, 0.98), (17, 0, 0), bevel=0.004)
    for i, paint in enumerate(("red", "white", "blue", "white", "orange", "dark", "white", "red")):
        k.box(paint, (0.08, 0.006, 0.055), (0.05, 0.348 - i * 0.0187, 0.768 + i * 0.061), (17, 0, 0), bevel=0)
    k.lathe("white", [(0, 0.08), (0.05, 0.075), (0.085, 0.03), (0.09, 0.0), (0.08, 0.0), (0.07, 0.03), (0, 0.065)], (-0.35, 0.02, 1.35), (8, 0, 12), sides=30)
    k.tube("metal", 0.05, 0.05, 0.5, (-0.5, 1.15, 0.3), sides=20)
    k.box("metal", (0.2, 0.22, 0.14), (0.46, 1.62, -0.28), bevel=0.02)
    k.lathe("metal", [(0.03, 0), (0.11, 0.1), (0.13, 0.34), (0.12, 0.34), (0.1, 0.11), (0, 0.02)], (0.5, 1.92, 0.3), sides=28)
    k.lathe("metal", [(0.03, 0), (0.11, 0.1), (0.13, 0.34), (0.12, 0.34), (0.1, 0.11), (0, 0.02)], (-0.5, 1.92, -0.3), sides=28)
    return k


def venera7() -> Kit:
    """An egg, as nothing else would bear what it was built for: 180 atmospheres. Its lid is gone, with the parachute."""
    k = Kit(115)
    k.fine = 0.7
    k.lathe("tile", [(0, 0), (0.2, 0.025), (0.36, 0.11), (0.46, 0.25), (0.5, 0.42), (0.5, 0.56)], sides=64, soft=0.02, smooth=60)
    k.lathe("cloth", [(0.5, 0.57), (0.485, 0.74), (0.43, 0.92), (0.35, 1.06), (0.31, 1.11), (0.27, 1.11), (0.27, 0.98), (0, 0.98)], sides=64, soft=0.015, smooth=60)
    k.ring("metal", 0.503, 0.016, (0, 0.565, 0), sides=64, rows=8)
    k.ring("metal", 0.31, 0.014, (0, 1.11, 0), sides=48, rows=8)
    for s, c, _ in ringed(16):
        k.tube("dark", 0.01, 0.01, 0.024, (s * 0.31, 1.125, c * 0.31), sides=8, bevel=0)
    # The box of the parachute stands open; beside it are the aerial and what felt the air.
    k.tube("metal", 0.17, 0.17, 0.12, (-0.05, 1.03, -0.04), sides=36)
    k.tube("dark", 0.15, 0.15, 0.012, (-0.05, 1.094, -0.04), sides=32)
    k.lathe("metal", [(0.012, 0), (0.05, 0.05), (0.075, 0.17), (0.07, 0.17), (0.045, 0.055), (0, 0.012)], (0.17, 1.02, 0.09), sides=24)
    for x, z in ((0.02, 0.2), (0.12, -0.17)):
        k.tube("metal", 0.018, 0.014, 0.14, (x, 1.05, z), sides=12)
    for s, c, _ in ringed(3, 0.4):
        k.wire("metal", 0.006, [(s * 0.27, 1.1, c * 0.27), (s * 0.2, 1.2, c * 0.2), (s * 0.05 - 0.02, 1.24, c * 0.05)], sides=6)
    return k


def huygens() -> Kit:
    k = Kit(113)
    k.fine = 0.7
    k.lathe("gold", [(0, 0.05), (0.3, 0.055), (0.5, 0.12), (0.62, 0.24), (0.645, 0.32)], sides=60, soft=0.03, smooth=50)
    k.lathe("gold", [(0.64, 0.36), (0.6, 0.47), (0.48, 0.58), (0.42, 0.6)], sides=60, soft=0.02, smooth=50)
    k.tube("metal", 0.672, 0.672, 0.035, (0, 0.34, 0), sides=60)
    k.tube("white", 0.44, 0.43, 0.03, (0, 0.61, 0), sides=52)
    for s, c, a in ringed(36):
        with k.turned((0, 0.28, 0), (0, a, 0)):
            # Small wings that turned it as it sank.
            k.box("metal", (0.007, 0.055, 0.06), (0, 0, 0.665), (0, 0, 24), bevel=0)
    for s, c, a in ringed(12):
        k.tube("dark", 0.01, 0.01, 0.012, (s * 0.655, 0.36, c * 0.655), sides=8, bevel=0)
    for _, _, a in ringed(6, 0.3):
        with k.turned((0, 0, 0), (0, a, 0)):
            k.box("metal", (0.07, 0.09, 0.03), (0, 0.42, 0.63), (-18, 0, 0), bevel=0.006)
    k.tube("metal", 0.1, 0.085, 0.1, (0.17, 0.67, 0.08), sides=30)
    k.tube("dark", 0.06, 0.06, 0.012, (0.17, 0.722, 0.08), sides=24)
    k.box("gold", (0.24, 0.11, 0.2), (-0.14, 0.675, -0.12), bevel=0.02)
    k.box("white", (0.14, 0.08, 0.12), (-0.18, 0.66, 0.18), bevel=0.012)
    k.wire("orange", 0.007, [(-0.1, 0.63, 0.1), (0.0, 0.66, 0.18), (0.08, 0.63, 0.2), (0.17, 0.65, 0.16)], sides=6)
    for x, z in ((-0.36, 0.05), (0.34, -0.14)):
        k.tube("metal", 0.024, 0.02, 0.05, (x, 0.64, z), sides=14)
        k.lathe("metal", [(0.004, 0), (0.007, 0.02), (0.007, 0.3), (0, 0.31)], (x, 0.65, z), sides=10)
        for t in range(9):
            k.ring("white", 0.012, 0.0025, (x, 0.7 + t * 0.028, z), sides=12, rows=5)
    for i in range(3):
        k.bar("metal", 0.006, (0.4 * math.sin(i / 3 * TAU + 0.6), 0.62, 0.4 * math.cos(i / 3 * TAU + 0.6)), (0.12 * math.sin(i / 3 * TAU + 0.6), 0.8, 0.12 * math.cos(i / 3 * TAU + 0.6)), 6)
    k.ring("metal", 0.12, 0.009, (0, 0.8, 0), sides=28, rows=6)
    with k.turned((0, 0.42, 0.62)):
        k.box("dark", (0.11, 0.08, 0.07), bevel=0.012)
        k.tube("glass", 0.026, 0.026, 0.01, (0.02, -0.005, 0.037), (90, 0, 0), sides=18)
    # What touched the ground first.
    k.tube("metal", 0.012, 0.018, 0.07, (0.1, 0.03, 0.2), sides=12)
    return k


HAZE = (1.0, 0.8, 0.55)
MODELS = {"venera": (venera, {"reach": 0.8, "dusty": 0.45, "dust": HAZE}), "venera7": (venera7, {"reach": 0.5, "dusty": 0.3, "dust": HAZE}), "huygens": (huygens, {"reach": 0.4, "dusty": 0.3, "dust": HAZE})}
