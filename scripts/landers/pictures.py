"""Draws the pictures that all landers share: creased foil, stitched blankets and woven cloth as slopes, and solar cells in colour.

uv run --with numpy --with scipy --with pillow scripts/landers/pictures.py
"""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter
from scipy.spatial import Delaunay

OUT = Path(__file__).parents[2] / "public" / "landers"
dice = np.random.default_rng(3)
SIDE = 512
Y, X = np.mgrid[0:SIDE, 0:SIDE] / SIDE


def facets(count: int) -> np.ndarray:
    """Flat places with sharp folds between them, which repeat at the sides."""
    dots, high = dice.random((count, 2)), dice.normal(size=count)
    around = np.array([(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)])
    many = (dots[None] + around[:, None]).reshape(-1, 2)
    return LinearNDInterpolator(Delaunay(many), np.tile(high, 9))(np.stack([X, Y], -1))


def slopes(high: np.ndarray, steep: float, name: str) -> None:
    dx = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) * SIDE / 2 * steep
    dy = (np.roll(high, -1, 0) - np.roll(high, 1, 0)) * SIDE / 2 * steep
    normal = np.stack([-dx, dy, np.ones_like(dx)], -1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    Image.fromarray(np.uint8(np.round((normal * 0.5 + 0.5) * 255))).save(OUT / name, quality=88, method=6)


foil = facets(60) * 0.05 + facets(260) * 0.026 + facets(1_100) * 0.011
slopes(gaussian_filter(foil, 0.7, mode="wrap"), 0.62, "foil.webp")

# Four pads across, with a seam sunk between them and wrinkles that run out from the seams.
pad = np.abs(np.sin(X * 4 * np.pi) * np.sin(Y * 4 * np.pi))
slopes(gaussian_filter(pad**0.35 * 0.02 + facets(200) * 0.007 + facets(700) * 0.004, 1.2, mode="wrap"), 0.55, "quilt.webp")

THREADS = 64
over = (np.floor(X * THREADS) + np.floor(Y * THREADS)) % 2
thread = np.where(over, np.abs(np.sin(X * THREADS * np.pi)), np.abs(np.sin(Y * THREADS * np.pi)))
soft = gaussian_filter(dice.normal(size=(SIDE, SIDE)), 26, mode="wrap")
slopes(gaussian_filter(thread * 0.0016, 0.8, mode="wrap") + soft / soft.std() * 0.0012, 0.8, "weave.webp")

# A metre of cells of 8 by 4 cm, each with its thin silver fingers and two broad ones.
u, v = X * 24 % 1, Y * 12 % 1
kind = dice.normal(size=(12, 24))[np.floor(Y * 12).astype(int), np.floor(X * 24).astype(int)]
colour = np.array([20, 27, 62.0]) * (1 + 0.16 * kind[..., None]) + np.array([4, 0, 10.0]) * np.sin(X * 60)[..., None]
finger = np.abs((v * 12) % 1 - 0.5) > 0.44
colour[finger] = colour[finger] * 0.8 + np.array([110, 118, 135]) * 0.2
corner = np.minimum(u, 1 - u) + np.minimum(v, 1 - v) * 2 < 0.16
gap = (np.minimum(u, 1 - u) < 0.045) | (np.minimum(v, 1 - v) < 0.024) | corner
colour[gap] = (150, 148, 142)
colour[(np.abs(u - 0.5) < 0.03) & ~gap] = (138, 143, 152)
Image.fromarray(np.uint8(np.clip(colour, 0, 255))).save(OUT / "cells.webp", quality=90, method=6)

# The flag of the United States, whose stars stand in rows of six and five.
high, wide = 416, 768
colour = np.full((high, wide, 3), (242, 239, 232), np.uint8)
row = np.arange(high) * 13 // high
colour[row % 2 == 0] = (178, 34, 52)
blue = colour[: high * 7 // 13, : wide * 2 // 5]
blue[:] = (44, 50, 98)
b, a = np.mgrid[0 : blue.shape[0], 0 : blue.shape[1]]
for j in range(9):
    for i in range(6 - j % 2):
        x, y = a - (i + 0.5 + j % 2 / 2) * blue.shape[1] / 6, b - (j + 0.75) * blue.shape[0] / 9.5
        angle, away = np.arctan2(x, -y), np.hypot(x, y)
        point = np.abs((angle + np.pi / 5) % (2 * np.pi / 5) - np.pi / 5)
        blue[away * np.cos(np.pi / 5 + 0 * point) < 9.6 * np.sin(np.pi / 10) / np.sin(np.pi / 10 + point) * np.cos(np.pi / 5)] = (242, 239, 232)
Image.fromarray(colour).save(OUT / "flag.webp", quality=90, method=6)
