# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy>=2,<3", "numba>=0.61,<1", "pillow>=11,<13"]
# ///
"""Paints the seven planets of TRAPPIST-1. Nobody has seen them: their sizes, their light and how warm they are is measured, the ground is imagined to fit that.

    uv run scripts/worlds.py [folder for a quick look] [planet …]

Each always turns the same side to its star. That side is the middle of the map.
"""

import sys
from pathlib import Path

import numpy as np
from numba import njit, prange
from PIL import Image

OUT = Path(__file__).parents[1] / "public" / "maps"
WIDE = 4096

# --- noise on the ball -----------------------------------------------------


@njit(fastmath=True, inline="always")
def corner(i, j, k, seed):
    n = (i * 374761393 + j * 668265263 + k * 1274126177 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n = ((n ^ (n >> 16)) * 2246822519) & 0xFFFFFFFF
    return n ^ (n >> 15)


@njit(fastmath=True, inline="always")
def lean(h, x, y, z):
    h &= 15
    u = x if h < 8 else y
    v = y if h < 4 else (x if h in (12, 14) else z)
    return (u if h & 1 == 0 else -u) + (v if h & 2 == 0 else -v)


@njit(fastmath=True, inline="always")
def eased(t):
    return t * t * t * (t * (t * 6 - 15) + 10)


@njit(fastmath=True)
def noise(x, y, z, seed):
    """Gradient noise from about -1 to 1."""
    i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
    x, y, z = x - i, y - j, z - k
    u, v, w = eased(x), eased(y), eased(z)
    total = 0.0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                share = (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w)
                total += share * lean(corner(i + a, j + b, k + c, seed), x - a, y - b, z - c)
    return total


@njit(fastmath=True, inline="always")
def twisted(x, y, z, by):
    """The next octave lies askew: noise likes to run along its own grid, and shores would come out as straight lines where the grids agree."""
    return by * (0.36 * x + 0.48 * y - 0.8 * z) + 1.7, by * (-0.8 * x + 0.6 * y) - 3.1, by * (0.48 * x + 0.64 * y + 0.6 * z) + 0.9


@njit(fastmath=True)
def fbm(x, y, z, octaves, seed, gain=0.5):
    total, share = 0.0, 1.0
    for n in range(octaves):
        total += share * noise(x, y, z, seed + n)
        x, y, z = twisted(x, y, z, 2.03)
        share *= gain
    return total


@njit(fastmath=True)
def ridges(x, y, z, octaves, seed, gain=0.5):
    """Sharp crests, up to about 1."""
    total, share, last = 0.0, 1.0, 1.0
    for n in range(octaves):
        crest = (1 - abs(noise(x, y, z, seed + n))) ** 3
        total += share * crest * last
        last = crest
        x, y, z = twisted(x, y, z, 2.07)
        share *= gain
    return total * (1 - gain)


@njit(fastmath=True)
def cells(x, y, z, seed):
    """Distance to the nearest edge between two plates."""
    i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
    first = second = 9.0
    for a in range(i - 1, i + 2):
        for b in range(j - 1, j + 2):
            for c in range(k - 1, k + 2):
                h = corner(a, b, c, seed)
                dx, dy, dz = a + (h & 1023) / 1023 - x, b + (h >> 10 & 1023) / 1023 - y, c + (h >> 20 & 1023) / 1023 - z
                d = np.sqrt(dx * dx + dy * dy + dz * dz)
                if d < first:
                    first, second = d, first
                elif d < second:
                    second = d
    return second - first


def ball_of(wide):
    """The place on the ball of every point of the map, as `SphereGeometry` lays it."""
    high = wide // 2
    lat = np.pi / 2 - (np.arange(high) + 0.5) * np.pi / high
    turn = (np.arange(wide) + 0.5) * 2 * np.pi / wide
    x = -np.cos(turn)[None] * np.cos(lat)[:, None]
    y = np.repeat(np.sin(lat)[:, None], wide, 1)
    z = np.sin(turn)[None] * np.cos(lat)[:, None]
    return np.stack([x, y, z], -1).astype(np.float32)


@njit(parallel=True, fastmath=True)
def field(at, kind, scale, octaves, seed, gain, bend):
    """One value for every point: 0 is soft, 1 has crests, 2 has the edges of plates; `bend` pulls it out of shape."""
    high, wide, _ = at.shape
    out = np.empty((high, wide), np.float32)
    # Waves shorter than a few points of the map would only be grit. Crests are sharper than waves and need more room.
    octaves = max(1, min(octaves, 1 + int(np.log2(wide / (2 * np.pi) / scale / (3.6 if kind == 1 else 2.2)))))
    for r in prange(high):
        for c in range(wide):
            x, y, z = twisted(at[r, c, 0] * scale, at[r, c, 1] * scale, at[r, c, 2] * scale, 1.0)
            if bend:
                dx, dy, dz = fbm(x * 0.7, y * 0.7, z * 0.7, 5, seed + 50), fbm(x * 0.7 + 9, y * 0.7, z * 0.7, 5, seed + 60), fbm(x * 0.7, y * 0.7 + 9, z * 0.7, 5, seed + 70)
                x, y, z = x + bend * dx, y + bend * dy, z + bend * dz
            out[r, c] = fbm(x, y, z, octaves, seed, gain) if kind == 0 else ridges(x, y, z, octaves, seed, gain) if kind == 1 else cells(x, y, z, seed)
    return out


@njit(fastmath=True)
def pits(high, wide, count, least, most, steep, seed, worn):
    """Craters, many small and a few large, the older ones worn down: height, and how much bright dust they threw out."""
    np.random.seed(seed)
    height, dust = np.zeros((high, wide), np.float32), np.zeros((high, wide), np.float32)
    for n in range(count):
        r = least * (1 - np.random.random() * (1 - (least / most) ** steep)) ** (-1 / steep)
        y = 2 * np.random.random() - 1
        turn, flat = 2 * np.pi * np.random.random(), np.sqrt(1 - y * y)
        x, z = -np.cos(turn) * flat, np.sin(turn) * flat
        age = np.random.random()
        fresh, deep = age > 0.965, r ** 0.72 * (1 - worn * (1 - age))
        reach = r * (9 if fresh else 2.4)
        # A rim narrower than a point of the map would come out as a row of steps.
        rim = max(0.19, 7 / wide / r)
        lip = 0.21 * 0.15 / rim
        lat, spin = np.arcsin(y), np.random.random() * 6.28
        top, low = max(0, int((np.pi / 2 - lat - reach) / np.pi * high)), min(high, int((np.pi / 2 - lat + reach) / np.pi * high) + 2)
        # A point that leads east, and one that leads north, to tell the directions apart.
        ex, ez = np.sin(turn), np.cos(turn)
        nx, ny, nz = -y * x / max(flat, 1e-6), flat, -y * z / max(flat, 1e-6)
        for row in range(top, low):
            la = np.pi / 2 - (row + 0.5) * np.pi / high
            cl, sl = np.cos(la), np.sin(la)
            if cl * flat > 1e-6:
                cut = (np.cos(min(reach, 3.1)) - sl * y) / (cl * flat)
                half = np.pi if cut < -1 else (0.0 if cut > 1 else np.arccos(cut))
            else:
                half = np.pi
            span = int(half / (2 * np.pi) * wide) + 1
            middle = int(turn / (2 * np.pi) * wide)
            for c in range(middle - min(span, wide // 2), middle + min(span, wide // 2 - 1) + 1):
                col = c % wide
                tu = (col + 0.5) * 2 * np.pi / wide
                px, pz = -np.cos(tu) * cl, np.sin(tu) * cl
                dx, dy, dz = px - x, sl - y, pz - z
                d = np.sqrt(dx * dx + dy * dy + dz * dz) / r
                if d * r > reach:
                    continue
                e, m = dx * ex + dz * ez, dx * nx + dy * ny + dz * nz
                way = np.arctan2(m, e)
                # No rim is quite round.
                d *= 1 + 0.03 * np.sin(way * 2 + spin) + 0.018 * np.sin(way * 5 + spin * 3) + 0.01 * np.sin(way * 11 + spin * 5) + 0.006 * np.sin(way * 23 + spin * 7)
                if d < 1:
                    # Large ones have a flat floor, the largest a hill in the middle.
                    h = max(-0.62, 0.95 * (d * d - 1)) if r > 0.02 else d * d - 1
                    if r > 0.035:
                        h += 0.38 * np.exp(-((d / 0.17) ** 2))
                    h += lip * np.exp(-(((d - 1) / rim) ** 2))
                else:
                    h = lip * np.exp(-(((d - 1) / rim) ** 2)) + 0.13 * np.exp(-(d - 1) * 3.2)
                height[row, col] += deep * h
                if fresh:
                    ray = 0.5 + 0.5 * np.sin(way * 9 + 2.5 * np.sin(way * 4 + spin) + spin)
                    ray = ray ** 3 * np.exp(-(d - 1) * 0.42) if d > 1 else 0.75
                    dust[row, col] = max(dust[row, col], ray * (1 - (d * r / reach) ** 2) + 0.8 * np.exp(-max(d - 1, 0) * 2.2))
    return height, dust


# --- from numbers to pictures ----------------------------------------------


def softened(slope, times=1):
    for _ in range(times):
        slope = (np.roll(slope, 1, 1) + 2 * slope + np.roll(slope, -1, 1)) / 4
        above = np.pad(slope, ((1, 1), (0, 0)), "edge")
        slope = (above[:-2] + 2 * slope + above[2:]) / 4
    return slope


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rgb(code):
    """Linear light, as the colours are mixed in it."""
    v = np.array([int(code[i : i + 2], 16) for i in (0, 2, 4)]) / 255
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


def mixed(a, b, share):
    share = share[..., None]
    return a * (1 - share) + b * share


def soft(v, radius):
    """Three box blurs; the longitude goes round."""
    for axis, mode in ((0, "edge"), (1, "wrap")) * 3:
        pad = [(0, 0), (0, 0)]
        pad[axis] = (radius + 1, radius)
        total = np.cumsum(np.pad(v.astype(np.float64), pad, mode=mode), axis=axis)
        width, size = 2 * radius + 1, v.shape[axis]
        v = (np.take(total, range(width, width + size), axis=axis) - np.take(total, range(size), axis=axis)) / width
    return v.astype(np.float32)


class World:
    def __init__(self, seed, wide):
        self.wide, self.seed, self.at = wide, seed, ball_of(wide)
        self.noon = self.at[..., 0]

    def __call__(self, scale, octaves=8, salt=0, gain=0.5, bend=0.0, kind=0):
        return field(self.at, kind, scale, octaves, self.seed * 1000 + salt * 100, gain, bend)

    def pits(self, count, least=0.004, most=0.2, steep=1.9, worn=0.7, salt=0):
        return pits(self.wide // 2, self.wide, count, least, most, steep, self.seed * 77 + salt, worn)

    def hollow(self, height, amount):
        """Hollows lie in their own shade, crests are swept bare."""
        k = self.wide / 4096
        near, far = height - soft(height, max(1, round(5 * k))), height - soft(height, max(2, round(40 * k)))
        return 1 + np.clip(amount * (near / (near.std() + 1e-9) * 0.3 + far / (far.std() + 1e-9) * 0.35), -0.4, 0.4)


def b(w):
    """The innermost: dark rock at 230 °C by day, without air (Greene et al. 2023). Plains of old lava between worn highlands."""
    land = w(1.7, 9, 1, bend=0.6)
    flow = w(2.6, 8, 2, bend=1.3)
    plain = smooth(-0.02, 0.16, -land + 0.35 * flow)
    height, dust = w.pits(5200, least=0.0045, most=0.16, steep=2.0)
    young, _ = w.pits(900, least=0.004, most=0.03, salt=5)
    fine, crest = w(26, 7, 3, gain=0.6), w(5.5, 7, 4, kind=1, bend=0.5)
    # Seams along which the thin lava came up, as the tide of the star kneads the ground.
    seams = smooth(0.055, 0.0, w(3.1, 1, 6, kind=2, bend=0.9)) * smooth(-0.1, 0.25, flow)
    relief = 0.12 * land + (1 - 0.86 * plain) * (2.2 * height + 0.05 * crest) + 2 * young + 0.01 * fine - 0.04 * seams
    rock = mixed(rgb("57463c"), rgb("7e6654"), smooth(-0.5, 0.6, w(4.2, 9, 5, bend=0.8)))
    lava = mixed(rgb("241d1b"), rgb("3a2c27"), smooth(-0.4, 0.5, w(6, 9, 7, bend=1.2)))
    color = mixed(rock, lava, plain)
    color = mixed(color, rgb("7d4b34") * 0.8, 0.5 * smooth(0.15, 0.6, w(2.2, 9, 8, bend=1.5)) * (1 - 0.5 * plain))
    color = mixed(color, rgb("120e0e"), 0.75 * seams)
    color = mixed(color, rgb("a08c7a"), 0.55 * np.clip(dust, 0, 1))
    return color * (1 + 0.22 * fine)[..., None], relief, 1.0


def c(w):
    """A little like Venus in its light, but with hardly any air (Zieba et al. 2023): old, rusted ground."""
    land = w(1.5, 9, 1, bend=0.8)
    height, dust = w.pits(9000, least=0.0042, most=0.22, steep=2.05)
    crest = w(3.4, 8, 2, kind=1, bend=0.8)
    fine = w(30, 7, 3, gain=0.6)
    belts = smooth(0.42, 0.8, crest) * smooth(-0.15, 0.3, w(1.1, 5, 4))
    relief = 0.12 * land + 2.2 * height * (1 - 0.4 * belts) + 0.14 * belts * crest + 0.01 * fine
    color = mixed(rgb("7d5a3f"), rgb("b98a5e"), smooth(-0.45, 0.5, land + 0.4 * w(7, 9, 5, bend=1.0)))
    color = mixed(color, rgb("5a3d2e"), 0.8 * smooth(0.05, 0.42, w(2.3, 9, 6, bend=1.4)))
    color = mixed(color, rgb("cfae86"), 0.55 * belts)
    color = mixed(color, rgb("e6cfae"), 0.7 * np.clip(dust, 0, 1))
    return color * (1 + 0.2 * fine)[..., None], relief, 1.0


def d(w):
    """Small, as light as if a part of it were ice; no air like ours was found (Piaulet-Ghorayeb et al. 2025). Dry basins with pale salt on the day side."""
    land = w(1.6, 9, 1, bend=0.9)
    height, dust = w.pits(4200, least=0.0045, most=0.2, steep=1.95)
    fine = w(28, 7, 3, gain=0.6)
    gorges = smooth(0.62, 0.95, w(3.0, 7, 2, kind=1, bend=1.1)) * smooth(-0.25, 0.15, land)
    basin = smooth(0.02, 0.3, -land)
    cold = smooth(0.1, -0.55, w.noon + 0.22 * w(3, 8, 7, bend=1.0))
    relief = 0.16 * np.maximum(land, -0.22) + 2.2 * height * (1 - 0.65 * basin) - 0.09 * gorges + 0.01 * fine
    color = mixed(rgb("9a7a5a"), rgb("c9a77e"), smooth(-0.3, 0.55, land + 0.5 * w(6.5, 9, 5, bend=0.9)))
    color = mixed(color, rgb("6b4a36"), 0.75 * smooth(0.08, 0.45, w(2.7, 9, 6, bend=1.6)))
    shore = basin * smooth(-0.35, 0.35, w(5, 9, 8, bend=1.5) + 0.25)
    color = mixed(color, rgb("eadfca"), 0.72 * shore)
    color = mixed(color, rgb("5e4031"), 0.55 * gorges)
    color = mixed(color, rgb("dfe3e6"), 0.62 * cold * smooth(-0.35, 0.3, w(9, 8, 9, bend=1.0) + 0.5 * land))
    color = mixed(color, rgb("f0e4d0"), 0.6 * np.clip(dust, 0, 1))
    return color * (1 + 0.17 * fine)[..., None], relief, 1.0


def turned(at, count, seed, least=0.14, most=0.5, strong=3.4):
    """The places from which the wind has carried the clouds: turned around the middle of each storm, one way in the north and the other in the south."""
    any_ = np.random.default_rng(seed)
    for _ in range(count):
        middle = any_.normal(size=3)
        middle /= np.linalg.norm(middle)
        reach = any_.uniform(least, most)
        far = np.linalg.norm(at - middle.astype(np.float32), axis=-1) / reach
        turn = (np.sign(middle[1]) * any_.uniform(0.6, 1) * strong * np.exp(-1.7 * far**1.25))[..., None].astype(np.float32)
        axis = middle.astype(np.float32)
        at = at * np.cos(turn) + np.cross(np.broadcast_to(axis, at.shape), at) * np.sin(turn) + axis * (at @ axis)[..., None] * (1 - np.cos(turn))
    return at


def clouds(w, salt, storms, stretch=1.7):
    """Bands and spirals that thin out into wisps, from about -0.6 to 0.6; and how lumpy they are on top."""
    drawn = turned(w.at, storms, w.seed + salt)
    drawn = drawn * np.array([1, stretch, 1], np.float32)
    n = w.seed * 1000 + salt * 100
    whole = field(drawn, 0, 2.1, 10, n, 0.56, 0.9)
    wisps = field(drawn * np.array([1, 1.5, 1], np.float32), 1, 5.5, 7, n + 100, 0.6, 1.5)
    puffs = field(drawn, 0, 19.0, 6, n + 200, 0.62, 0.8)
    return whole + 0.5 * (wisps - 0.36) + 0.14 * puffs, puffs


def e(w):
    """The one most like the Earth in size and light. Whether it has air is open (Webb, 2025); if it does, a sea may be open on the day side under a shield of clouds, and frozen everywhere else."""
    land = w(1.35, 10, 1, bend=0.75) + 0.05
    height, _ = w.pits(260, least=0.006, most=0.08)
    fine, crest = w(30, 7, 3, gain=0.6), w(4.6, 9, 2, kind=1, bend=0.6)
    dry = smooth(0.1, 0.125, land)
    far = np.arccos(np.clip(w.noon, -1, 1)) + 0.16 * w(2.4, 9, 4, bend=1.0) + 0.05 * w(12, 7, 5, bend=1.0)
    ice = smooth(1.12, 1.2, far - 0.1 * dry)
    floes = smooth(1.0, 1.16, far) * smooth(0.05, 0.12, w(24, 1, 6, kind=2, bend=0.7))
    sea = mixed(rgb("0b1f2c"), rgb("28525a"), 0.8 * smooth(-0.12, 0.11, land) ** 3)
    color = mixed(rgb("54443a"), rgb("8b7660"), smooth(0.1, 0.6, land + 0.35 * crest))
    color = mixed(color, rgb("3f3326"), 0.75 * smooth(0.0, 0.4, w(3.8, 9, 7, bend=1.0)))
    color = mixed(color, rgb("d8d2c8"), smooth(0.5, 0.75, land + 0.3 * crest))
    color = mixed(sea, color * (1 + 0.25 * fine)[..., None], dry)
    leads = smooth(0.05, 0.0, w(4.2, 1, 8, kind=2, bend=1.3)) * (1 - dry)
    sheet = mixed(rgb("c4d3dc"), rgb("eef1f0"), smooth(-0.4, 0.4, w(6, 9, 9, bend=1.0)))
    sheet = mixed(sheet, rgb("6f97a8"), 0.7 * leads) * (1 + 0.1 * fine)[..., None]
    color = mixed(color, sheet, np.maximum(ice, 0.8 * floes * (1 - dry)))
    high = 0.14 * smooth(0.1, 0.32, land) * (np.maximum(land - 0.1, 0) * 2 + crest * 0.24 + 0.3 * height) + 0.006 * ice * (fine + 2 * crest) - 0.009 * leads * ice
    # Warm air rises where the star stands overhead; the clouds spread from there and are drawn out by the wind.
    swirl, puffs = clouds(w, 11, 16)
    under = np.exp(-((np.arccos(np.clip(w.noon, -1, 1)) / 0.7) ** 2))
    much = swirl + 0.34 * under - 0.16 * smooth(1.2, 2.0, far)
    thick = smooth(-0.02, 0.62, much) ** 1.35
    shade = 1 - 0.28 * smooth(0.1, 0.9, np.roll(thick, -max(1, w.wide // 800), 1))
    top = mixed(rgb("bfc3c6"), rgb("fbfaf7"), smooth(0.0, 0.8, much + 0.3 * puffs))
    color = mixed(color * shade[..., None], top, 0.94 * thick)
    return color, high * (1 - thick) + 0.012 * thick * (much + 0.5 * puffs), 0.6


def f(w):
    """A quarter less light than Mars gets; so light for its size that deep water may lie on it. Its ice is torn by the tide, and brown where the sea came up."""
    base = w(2.0, 9, 1, bend=0.9)
    height, _ = w.pits(420, least=0.0045, most=0.05)
    fine = w(34, 7, 3, gain=0.62)
    cracks = np.zeros_like(base)
    for n, (scale, wide, share) in enumerate(((1.7, 0.02, 1.0), (2.9, 0.022, 0.9), (5.2, 0.028, 0.7), (9.5, 0.035, 0.5))):
        cracks = np.maximum(cracks, share * smooth(wide, 0, w(scale, 1, 20 + n, kind=2, bend=0.55)))
    halo = np.maximum(smooth(0.11, 0, w(1.7, 1, 20, kind=2, bend=0.55)), 0.8 * smooth(0.12, 0, w(2.9, 1, 21, kind=2, bend=0.55)))
    broken = smooth(0.12, 0.42, w(1.9, 7, 6, bend=1.2))
    rafts = smooth(0.0, 0.09, w(22, 1, 7, kind=2, bend=0.4))
    color = mixed(rgb("a9b8c2"), rgb("e4e6e2"), smooth(-0.5, 0.5, base + 0.4 * w(8, 8, 4, bend=0.8)))
    color = mixed(color, rgb("8fa9ba"), 0.6 * smooth(0.05, 0.5, w(3.3, 9, 5, bend=1.4)))
    color = mixed(color, rgb("a5784f"), 0.42 * halo * smooth(-0.4, 0.3, w(2.2, 7, 8)))
    color = mixed(color, rgb("8c5f41"), 0.75 * broken * (1 - 0.65 * rafts))
    color = mixed(color, rgb("5f3b2a"), 0.85 * cracks)
    relief = 0.05 * base + height * 1.6 + 0.007 * fine - 0.01 * cracks + 0.012 * halo + 0.012 * broken * rafts
    return color * (1 + 0.13 * fine)[..., None], relief, 0.5


def g(w):
    """The largest, and cold: ice under a thin haze, with broad veils of cloud."""
    base = w(1.6, 9, 1, bend=1.0)
    fine = w(24, 7, 3, gain=0.6)
    hills = w(3.6, 8, 2, kind=1, bend=0.9)
    height, _ = w.pits(300, least=0.006, most=0.09)
    rifts = smooth(0.03, 0, w(2.2, 1, 5, kind=2, bend=0.8))
    color = mixed(rgb("7f9fb4"), rgb("cfdbe0"), smooth(-0.45, 0.5, base + 0.5 * hills - 0.2))
    color = mixed(color, rgb("4f7590"), 0.6 * smooth(0.05, 0.5, w(2.4, 9, 6, bend=1.5)))
    color = mixed(color, rgb("35566d"), 0.7 * rifts) * (1 + 0.12 * fine)[..., None]
    relief = 0.08 * base + 0.06 * hills + height * 1.6 - 0.011 * rifts + 0.008 * fine
    # Wind that blows around the whole world draws its clouds out into bands.
    band, puffs = clouds(w, 15, 7, stretch=3.6)
    veil = smooth(-0.1, 0.72, band + 0.1 * w.noon)
    color = mixed(color, mixed(rgb("bccad1"), rgb("f3f0ea"), smooth(0.1, 0.9, veil + 0.2 * puffs)), 0.88 * veil)
    return color, relief * (1 - 0.85 * veil) + 0.006 * veil * (band + 0.3 * puffs), 0.5


def h(w):
    """The outermost and coldest, at about -100 °C: frost over dark, reddish ground."""
    land = w(1.7, 9, 1, bend=1.0)
    height, dust = w.pits(3600, least=0.0045, most=0.19, steep=1.9)
    fine, crest = w(30, 7, 3, gain=0.6), w(4.0, 8, 2, kind=1, bend=0.9)
    frost = smooth(-0.14, 0.12, land + 0.35 * w(5, 9, 4, bend=1.4) - 0.24 * w.noon)
    smoothed = frost * smooth(0.05, 0.4, w(1.4, 6, 5))
    relief = 0.11 * land + 2.2 * height * (1 - 0.7 * smoothed) + 0.06 * crest * (1 - smoothed) + 0.01 * fine
    ground = mixed(rgb("4b342b"), rgb("866251"), smooth(-0.4, 0.5, w(4.4, 9, 6, bend=1.2)))
    pale = mixed(rgb("c9b3a1"), rgb("eae0d4"), smooth(-0.4, 0.4, w(3.7, 9, 7, bend=1.0)))
    pale = mixed(pale, rgb("b9c4cc"), 0.45 * smooth(0.0, 0.5, w(2.0, 8, 8, bend=1.0)))
    seams = smooth(0.05, 0.0, w(7.0, 1, 9, kind=2, bend=0.5)) * smoothed
    color = mixed(ground, pale, 0.86 * frost)
    color = mixed(color, rgb("a58a78"), 0.5 * seams)
    color = mixed(color, rgb("f7f1e8"), 0.5 * np.clip(dust, 0, 1))
    return color * (1 + 0.15 * fine)[..., None], relief - 0.012 * seams, 1.0


WORLDS = {"b": b, "c": c, "d": d, "e": e, "f": f, "g": g, "h": h}
SEEDS = {"b": 3, "c": 11, "d": 23, "e": 41, "f": 47, "g": 59, "h": 71}
#: Their star is an ember of 2,300 °C. Its light leaves white ice the colour of candlelight; eyes would get used to a part of that.
LIGHT = np.array([1.06, 0.93, 0.78])


def paint(name, wide):
    w = World(SEEDS[name], wide)
    color, relief, rough = WORLDS[name](w)
    color = color * w.hollow(relief, 0.13 * rough)[..., None] * LIGHT
    # How steep the ground is: towards the east and towards the north, in heights of one radius of the ball. The heights above are drawn, not measured.
    step, flat = 2 * np.pi / wide, np.maximum(np.sqrt(1 - w.at[..., 1] ** 2), 0.02)
    steep = 0.085 * rough
    east = (np.roll(relief, -1, 1) - np.roll(relief, 1, 1)) / (2 * step * flat)
    north = -np.gradient(relief, step, axis=0)
    # An edge as sharp as one point of the map would look like stairs close up.
    east, north = softened(east), softened(north)
    slopes = np.clip(np.concatenate([east, north]) * steep, -1, 1)
    shown = np.where(color <= 0.0031308, color * 12.92, 1.055 * np.clip(color, 0, 1) ** (1 / 2.4) - 0.055)
    return np.clip(shown, 0, 1), slopes


def picture(m):
    return Image.fromarray((m * 255 + 0.5).astype(np.uint8))


def lit(color, slopes, size, turn, sun):
    """The ball as the page draws it, for a look at it here."""
    v, u = np.mgrid[1 : -1 : size * 1j, -1 : 1 : size * 1j]
    inside = u * u + v * v < 1
    z = np.sqrt(np.clip(1 - u * u - v * v, 0, 1))
    # The middle of the map stands `turn` away from the middle of the picture.
    x, zz = z * np.cos(turn) + u * np.sin(turn), -u * np.cos(turn) + z * np.sin(turn)
    high, wide = color.shape[:2]
    col = (((np.arctan2(zz, -x) / (2 * np.pi)) % 1) * wide).astype(int) % wide
    row = np.clip(((np.pi / 2 - np.arcsin(np.clip(v, -1, 1))) / np.pi * high).astype(int), 0, high - 1)
    e_, n_ = slopes[:high][row, col], slopes[high:][row, col]
    px, py, pz = x, v, zz
    flat = np.maximum(np.sqrt(px * px + pz * pz), 1e-6)
    ex, ez = pz / flat, -px / flat
    nx, ny, nz = py * ez, pz * ex - px * ez, -py * ex
    g_ = np.stack([px - 1.6 * (e_ * ex + n_ * nx), py - 1.6 * n_ * ny, pz - 1.6 * (e_ * ez + n_ * nz)], -1)
    g_ /= np.linalg.norm(g_, axis=-1, keepdims=True)
    day = smooth(-0.32, 0.95, g_ @ np.array(sun))[..., None]
    linear = np.where(color[row, col] <= 0.04045, color[row, col] / 12.92, ((color[row, col] + 0.055) / 1.055) ** 2.4)
    out = linear * (0.012 + 1.25 * day * day) * 1.3 * inside[..., None]
    return np.clip(1.055 * np.clip(out, 0, 1) ** (1 / 2.4) - 0.055, 0, 1)


def small_ball(color, slopes, size=96, scale=4):
    turn = 0.75
    m = lit(color, slopes, size * scale, turn, (np.cos(0.0) * 0.96, 0.2, 0.18))
    v, u = np.mgrid[1 : -1 : size * scale * 1j, -1 : 1 : size * scale * 1j]
    solid = np.clip((1 - np.sqrt(u * u + v * v)) * size * scale / 2, 0, 1)
    return Image.fromarray((np.dstack([m, solid]) * 255 + 0.5).astype(np.uint8), "RGBA").resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    look = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    names = sys.argv[2:] or list(WORLDS)
    for name in names:
        color, slopes = paint(name, 2048 if look else WIDE)
        key = f"trappist1{name}"
        if look:
            look.mkdir(parents=True, exist_ok=True)
            sun = np.array([1.0, 0.12, 0.0]) / np.linalg.norm([1.0, 0.12, 0.0])
            sides = [picture(lit(color, slopes, 900, turn, sun)) for turn in (0.35, 1.15)]
            both = Image.new("RGB", (1800, 900))
            for i, side in enumerate(sides):
                both.paste(side, (900 * i, 0))
            both.save(look / f"{key}.jpg", quality=90)
        else:
            whole = picture(color)
            whole.save(OUT / f"{key}.webp", quality=80, method=6)
            whole.resize((1024, 512), Image.LANCZOS).save(OUT / f"{key}-small.webp", quality=80, method=6)
            picture(slopes * 0.5 + 0.5).save(OUT / f"{key}-relief.webp", quality=72, method=6)
            small_ball(color, slopes).save(OUT / f"{key}-ball.webp", quality=86, method=6)
        print(key)
