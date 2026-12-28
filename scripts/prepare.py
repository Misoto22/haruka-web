# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy>=2,<3", "pillow>=11,<13"]
# ///
"""Turns the originals listed in docs/data.md into what the page loads.

    uv run scripts/prepare.py <folder with the planet maps> <blue marble jpg> <land png> <hyg csv.gz> <Stellarium's stars/hip_gaia3>
"""

import csv
import gzip
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from figures import FIGURES

OUT = Path(__file__).parents[1] / "public"
Image.MAX_IMAGE_PIXELS = None  # the Mars mosaic has 266 million
LUMA = np.array([0.30, 0.59, 0.11])

# --- planets ---------------------------------------------------------------


def load(path: Path, widest: int = 4096, grows: bool = False) -> np.ndarray:
    image = Image.open(path).convert("RGB")
    width = widest if grows else min(image.width // 2 * 2, widest)
    m = np.asarray(image.resize((width, width // 2), Image.LANCZOS), dtype=np.float32) / 255
    # Some originals have a black margin, which would show as a seam.
    m[:, :3], m[:, -3:] = m[:, 3:4].copy(), m[:, -4:-3].copy()
    return m


def rgb(code: str) -> np.ndarray:
    return np.array([int(code[i : i + 2], 16) for i in (0, 2, 4)]) / 255


def luma(m):
    return (m @ LUMA)[..., None]


def blur(field, radius):
    """Box blur, three times over; wraps in longitude and stops at the poles."""
    for axis, mode in ((0, "edge"), (1, "wrap")) * 3:
        pad = [(0, 0)] * 3
        pad[axis] = (radius + 1, radius)
        total = np.cumsum(np.pad(field.astype(float), pad, mode=mode), axis=axis)
        window = 2 * radius + 1
        size = field.shape[axis]
        ends = np.take(total, range(window, window + size), axis=axis)
        field = (ends - np.take(total, range(size), axis=axis)) / window
    return field


def fill(m, seen, other=None):
    """Replaces what no spacecraft saw with an average of what is near it, on which the relief of `other` is laid."""
    k = m.shape[1] / 1440
    r = lambda n: max(1, round(n * k))
    seen = (blur(seen[..., None].astype(float), r(6)) > 0.6).astype(float)
    solid = (blur(seen, r(5)) > 0.98).astype(float)
    known = m * solid
    share = 1e-6
    total, weight = share * known.sum((0, 1)) / solid.sum(), share
    for radius, trust in ((8, 1), (24, 0.1), (72, 0.01), (200, 0.001)):
        total = total + trust * blur(known, r(radius))
        weight = weight + trust * blur(solid, r(radius))
    feather = np.clip(blur(solid, r(6)) * 2 - 1, 0, 1)
    near = total / weight
    # All meridians meet at the pole, so what is laid there must not depend on the longitude.
    h = m.shape[0]
    away = 90 - np.abs(90 - (np.arange(h) + 0.5) * 180 / h)[:, None, None]
    even = np.clip(1.5 - away / 16, 0, 1)
    for half in (slice(0, h // 2), slice(h // 2, h)):
        cap = near[half][away[half, 0, 0] < 20].mean((0, 1))
        near[half] = near[half] * (1 - even[half]) + cap * even[half]
    return m * feather + near * (1 if other is None else other) * (1 - feather)


def polar(dark):
    """The part of what is dark that reaches a pole: anything else is a shadow, and belongs there."""
    h, w = dark.shape
    mask = Image.fromarray(np.where(np.pad(dark, 1, constant_values=True), 255, 0).astype(np.uint8)).copy()
    # The rim joins both edges and both poles, but not what is dark in between.
    ImageDraw.floodfill(mask, (0, 0), 128)
    inside = np.asarray(mask)[1:-1, 1:-1] == 128
    return inside & (np.abs(np.arange(h) - h / 2)[:, None] > h * 0.25)


def borrowed(m, lon, lat, depth):
    """Relief for the poles from the same world: ground around one place, laid on as seen from above the pole."""
    light = luma(m)
    relief = (light / np.maximum(blur(light, m.shape[1] // 60), 1e-3) - 1) * depth + 1
    h, w = m.shape[:2]
    away = 90 - np.abs(90 - (np.arange(h) + 0.5) * 180 / h)[:, None]
    turn = ((np.arange(w) + 0.5) * 2 * np.pi / w)[None]
    x = ((lon + away * np.cos(turn) / np.cos(np.radians(lat))) % 360 * w / 360).astype(int) % w
    y = np.clip((90 - lat + away * np.sin(turn)) * h / 180, 0, h - 1).astype(int)
    return np.clip(relief[y, x], 0.3, 1.8)


def tinted(m, color, contrast, own=0.0):
    light = luma(m)
    return rgb(color) * (light / light.mean()) ** contrast * (1 - own) + m * own


def saturn(m):
    # Hubble saw the north and the equator; the south repeats the north's bands.
    rows = m.shape[0]
    last = int(np.flatnonzero(m.mean((1, 2)) > 0.3)[-1]) - 10
    blend = np.clip((np.arange(rows) - last + 38) / 38, 0, 1)[:, None, None]
    return tinted(m * (1 - blend) + m[::-1] * blend, "dcbd85", 1.1, own=0.2)


def ceres(m):
    # Green and yellow mark missing colour data; their relief is real.
    grey = m.max(-1, keepdims=True) * rgb("fffaf4")
    clean = np.clip(1 - (m.max(-1) - m.min(-1)) * 9, 0, 1)[..., None]
    m = m * clean + grey * (1 - clean)
    return fill(m, ~polar(blur(m, 4).max(-1) < 0.1), borrowed(m, 250, -38, 1.1)) * 1.35


def vesta(m):
    # Single bright dots stand in the shadows of the mosaic.
    calm = np.asarray(Image.fromarray((m[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)), dtype=np.float32)[..., None] / 255
    m = np.repeat(np.where(m[..., :1] > calm + 0.06, calm, m[..., :1]), 3, axis=2)
    return fill(m, ~polar(blur(m, 8).max(-1) < 0.09), borrowed(m, 200, 32, 1.5)) * rgb("fff4e6") * 1.7


def mercury(m, grey):
    # Its middle colour holds the brightness, taken under a high sun. The ground's relief comes from the grey mosaic,
    # taken under a low one, and so do the poles and the few gaps, which are white with a black rim. Bright craters are
    # white too, but smaller.
    grey = grey[..., :1]
    relief = np.clip(grey / np.maximum(blur(grey, m.shape[1] // 40), 1e-3), 0.25, 1.9)
    white = Image.fromarray(((m.min(-1) > 0.97) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(27))
    dark = Image.fromarray(((m.max(-1) < 0.06) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))
    seen = ((np.asarray(white) == 0) & (np.asarray(dark) == 0))[..., None]
    # Small gaps get the grey ground in the brightness around them, the poles an even tone with its relief.
    near = blur(seen.astype(float), 40)
    patch = grey * blur(m[..., 1:2] * seen, 40) / np.maximum(blur(grey * seen, 40), 1e-3)
    m = np.where(seen, m[..., 1:2], patch)
    whole = np.repeat(fill(m, (near > 0.3)[..., 0], relief), 3, axis=2)
    fine = np.clip(grey / np.maximum(blur(grey, m.shape[1] // 200), 1e-3), 0.4, 1.7)
    return tinted(whole * fine**0.42, "8f857b", 1.08)


def mars(m):
    # The mosaic is flat: bring the relief out against its surroundings.
    light = luma(m)
    relief = np.clip(light / blur(light, round(m.shape[1] / 170)), 0.5, 1.8) ** 1.1
    return rusty(np.clip(m * relief * (light / light.mean()) ** 0.35 * np.array([1.30, 1.10, 0.95]), 0, 1))


def rusty(m):
    """Viking's filters made the dust orange and the dark ground blue. To the eye the one is butterscotch and the other grey-brown."""
    return shaded(m, (0, 0.2, 0.38, 0.55, 0.8, 1), ("1a1310", "57413a", "ad7550", "d49465", "f0d0b0", "ffffff")) * 0.85 + m * 0.15


def bands(m, deep, pale, belts, clouds):
    """Brings out the belts and clouds of a hazy planet, from Hubble's own picture."""
    seen = three_filters(m)
    light = luma(fill(m, seen))
    # Where a picture of the mosaic ends its light falls off; only what is well inside counts.
    inside = np.clip(blur(seen[..., None].astype(float), 10) * 4 - 3, 0, 1)
    belt = blur(light, 1).mean(1, keepdims=True)
    belt = (belt - belt.mean()) / belt.std()
    wide = 24
    small = blur(light, 1) - blur(light, wide)
    small = small - small.mean(1, keepdims=True)
    small = small / small[inside[..., 0] > 0.9].std() * inside
    level = 0.5 + belts * np.tanh(belt * 0.8) + clouds * np.clip(small, -3, 6)
    # Belts narrower than the broad change from pole to pole.
    narrow = belt - blur(np.repeat(belt, 8, axis=1), 18)[:, :1]
    level = np.clip(level + belts * 0.7 * np.tanh(narrow / narrow.std()), 0, 1)
    return rgb(deep) * (1 - level) + rgb(pale) * level


def pluto(m):
    # What lay in the dark is white in the mosaic. The colours are those the eye would see: tar red-brown, ice like cream.
    south = (m.min(-1) > 0.97) & (np.arange(m.shape[0]) > m.shape[0] * 0.63)[:, None]
    south = np.asarray(Image.fromarray((south * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0
    light = luma(fill(m * ~south[..., None], ~south, borrowed(m, 95, 36, 0.5)))
    light = light * np.clip(light / np.maximum(blur(light, m.shape[1] // 170), 1e-3), 0.6, 1.5) ** 0.35
    return shaded(np.repeat(light, 3, axis=2), (0.03, 0.24, 0.47, 0.76), ("24120d", "694838", "ae9680", "f3e6d2"))


def shaded(m, steps, colors):
    """A colour for every step of brightness."""
    light = m @ LUMA
    shades = np.array([rgb(c) for c in colors])
    return np.stack([np.interp(light, steps, shades[:, i]) for i in range(3)], axis=-1)


def between(m, deep, pale, low, high, power=1.0):
    """Two colours for a grey map: one for its dark ground and one for its bright ground."""
    level = np.clip((luma(m) - low) / (high - low), 0, 1) ** power
    return rgb(deep) * (1 - level) + rgb(pale) * level


def io(m):
    light = luma(m)
    return yellow(np.clip((light + (m - light) * 0.9) * (light / light.mean()) ** 0.2 * np.array([1.27, 1.05, 0.94]), 0, 1))


def yellow(m):
    """The mosaic was taken in infrared, green and violet, which makes sulphur orange; to the eye it is a pale yellow."""
    light = luma(m)
    return (light + (m - light) * 0.85) * np.array([1.0, 1.12, 1.0])


def europa(m):
    # In true colour the ice is nearly white and what came up through its cracks reddish brown.
    whole = fill(m, m.max(-1) > 0.05)
    return between(whole, "5d3520", "f6efe2", 0.30, 0.82)


def ganymede(m):
    # The mosaic is greener than the moon, and its pictures differ in colour.
    return tinted(fill(m, m.max(-1) > 0.05), "93887b", 1.35, own=0.1)


def callisto(m):
    return between(fill(m, m.max(-1) > 0.05), "2c231c", "e9ddcb", 0.10, 0.72, 0.85)


def triton(m):
    # Its colours come from orange, violet and ultraviolet light; to the eye it is grey with a touch of pink.
    whole = fill(m, m.max(-1) > 0.05)
    return between(whole, "57463f", "fbeee8", 0.12, 0.80) * 0.9 + whole * 0.1


def enceladus(m):
    # The whitest world there is. Its colours come from infrared, green and ultraviolet light, which turn the fresh ice
    # along the cracks green; to the eye it is white with a touch of blue. The poles, mapped from afar, keep less contrast.
    light = luma(m)
    fresh = np.clip((m[..., 1:2] - m[..., :1]) * 3.2, 0, 1)
    level = np.clip((light - 0.12) / 0.62, 0, 1) ** 0.8
    ground = rgb("4b5258") * (1 - level) + rgb("fdfbf6") * level
    return ground * (1 - fresh) + ground * rgb("b9dbea") * 1.04 * fresh


def titan(m):
    # Near infrared, in grey: the ground gets the orange that the haze has to the eye.
    return between(m, "4c230b", "ffbe74", 0.12, 0.84, 1.15)


def three_filters(m):
    return m.min(-1) > 0.3


MAPS = {
    "mercury.png": mercury,
    "venus.tif": lambda m: m,
    "moon.tif": lambda m: m,
    "mars.tif": mars,
    "jupiter.jpg": lambda m: m,
    "saturn.tif": saturn,
    "uranus.tif": lambda m: bands(m, "5fa3b4", "e4fbfb", 0.26, 0.030),
    # Only a little bluer than Uranus (Irwin et al. 2024): the deep blue of the well-known pictures was put in to show the clouds.
    "neptune.tif": lambda m: bands(m, "5f9dc0", "dcf0fb", 0.20, 0.045),
    "pluto.png": pluto,
    "io.tif": io,
    "europa.tif": europa,
    "ganymede.tif": ganymede,
    "callisto.tif": callisto,
    "enceladus.tif": enceladus,
    "titan.tif": titan,
    "triton.tif": triton,
    "ceres.jpg": ceres,
    "vesta.png": vesta,
}


def drawn(color, craters, seed, width=1024, largest=0.2):
    random = np.random.default_rng(seed)
    lon, lat = np.meshgrid(np.arange(width) / width * 2 * np.pi, (0.5 - (np.arange(width // 2) + 0.5) / (width // 2)) * np.pi)
    place = np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], -1)
    height, tone = np.zeros(lon.shape), np.zeros(lon.shape)
    for octave in range(1, 8):
        for _ in range(10):
            way = random.normal(size=3)
            wave = np.sin(place @ (way / np.linalg.norm(way)) * 2.3 * 1.8**octave + random.uniform(0, 6.3) + tone * 2)
            tone += wave * 0.035 / octave**0.6
    for _ in range(craters):
        centre = random.normal(size=3)
        size = min(0.012 * random.pareto(1.5) + min(0.012, largest / 3), largest)
        away = np.arccos(np.clip(place @ (centre / np.linalg.norm(centre)), -1, 1)) / size
        height += size * (np.where(away < 1, away**2 - 1, 0) * 0.7 + 0.45 * np.exp(-(((away - 1) / 0.22) ** 2)))
    down, right = np.gradient(height + tone * 0.02)
    slope = (down * 0.8 + right / np.maximum(np.cos(lat), 0.2) * 0.35) * width / 6.3
    return rgb(color)[None, None] * np.clip(1 + tone + 0.45 * np.clip(slope, -1, 1), 0.2, 1.9)[..., None]


def sun(width=1024):
    """Only for the small picture in the lists; the page draws the large one itself."""
    grains = luma(drawn("ffffff", 0, 5, width))
    return rgb("ffa347") * np.clip(grains, 0.65, 1.3) ** 1.4


def ball(m, name, size=96, scale=3, glows=False):
    """A small lit picture of the globe for the lists."""
    n = size * scale
    x, y = np.meshgrid((np.arange(n) + 0.5) / n * 2 - 1, 1 - (np.arange(n) + 0.5) / n * 2)
    inside = x * x + y * y < 1
    z = np.sqrt(np.where(inside, 1 - x * x - y * y, 0))
    rows, columns = m.shape[:2]
    row = np.clip(np.arccos(np.clip(y, -1, 1)) / np.pi * rows, 0, rows - 1).astype(int)
    column = ((np.arctan2(x, z) / (2 * np.pi) + 0.5) * columns).astype(int) % columns
    light = np.clip(0.12 + 1.15 * np.clip(-0.45 * x + 0.5 * y + 0.74 * z, 0, 1), 0, 1.2)[..., None]
    if glows:
        light = (0.55 + 0.6 * z)[..., None]
    pixels = np.dstack([np.clip(m[row, column] * light, 0, 1), inside])
    picture = Image.fromarray((pixels * 255).round().astype(np.uint8), "RGBA").resize((size, size), Image.LANCZOS)
    picture.save(OUT / "maps" / f"{name}-ball.webp", quality=86, method=6)


def small(name, width=1024):
    """What the page shows until its planet is visited."""
    with Image.open(OUT / "maps" / f"{name}.webp") as large:
        large.resize((width, width // 2), Image.LANCZOS).save(OUT / "maps" / f"{name}-small.webp", quality=80, method=6)


def earth(marble, land):
    """Blue Marble in 8192 px: the land of the finer edition, which has black seas, with the sea of the one that shows its floor."""
    wet = np.clip((marble[..., 2] / (np.maximum(marble[..., 0], marble[..., 1]) + 0.004) - 1.2) / 0.3, 0, 1)[..., None]
    # The colour of the sea goes on under the coast, so that no land shines through at its edge.
    sea = (marble * wet + 0.02 * blur(marble * wet, 3)) / (wet + 0.02 * blur(wet, 3) + 1e-6)
    red, green, blue = np.moveaxis(land, -1, 0)
    # Water is dark and has less red than blue, also where it is shallow; woods are dark, but not blue.
    water = np.clip((0.2 - np.maximum(red, green)) / 0.04, 0, 1) * np.clip((blue - red + 0.004) / 0.008, 0, 1) * (blur(wet, 2)[..., 0] > 0.1)
    share = np.clip(blur(water[..., None], 1) * 1.8, 0, 1)
    return land * (1 - share) + sea * share


def save(m, name):
    target = OUT / "maps" / f"{name}.webp"
    pixels = (np.clip(m, 0, 1) * 255).round().astype(np.uint8)
    Image.fromarray(pixels).save(target, quality=82 if m.shape[1] > 1000 else 95, method=6)
    if m.shape[1] > 2000:
        small(name)
    ball(np.clip(m, 0, 1), name)
    print(f"{target.name:14} {m.shape[1]} px {target.stat().st_size // 1024:5} KB")


# --- stars -----------------------------------------------------------------

TILT = np.radians(23.4392911)  # equator to ecliptic, J2000
FARTHEST = 99_999  # the catalogue writes 100000 pc where the parallax is unusable


def figures(places: list, known: dict) -> dict:
    """Pairs of star numbers per constellation; the brightest star wins a shared name."""
    out = {}
    for con, chains in FIGURES.items():
        pairs = []
        for chain in chains:
            keys = [tuple(k.split(":")) if ":" in k else (con, k) for k in chain.split()]
            for a, b in zip(keys, keys[1:]):
                pair = [known[a][1], known[b][1]]
                u, v = (np.array(places[i]) / np.linalg.norm(places[i]) for i in pair)
                apart = np.degrees(np.arccos(np.clip(u @ v, -1, 1)))
                if apart > 17:
                    print(f"  long line: {con} {a[1]}-{b[1]} {apart:.0f} deg")
                pairs.append(pair)
        out[con] = pairs
    return out


NAKED_EYE = 6.5


def planes(values, kind: str) -> bytes:
    """All first bytes, then all second ones: alike bytes side by side pack smaller."""
    return np.ascontiguousarray(values, dtype=kind).view(np.uint8).reshape(len(values), -1).T.tobytes()


def pack(places, ids, light, named: list, lines: dict) -> None:
    """Two files: the stars that the page needs at once, and all the others.

    A direction takes two numbers of 16 bits (off by 0.004 degrees at most), a distance one more on a
    logarithmic scale (off by 0.006 percent at most).
    """
    places, ids, light = np.asarray(places, dtype=np.float64), np.asarray(ids), np.clip(np.asarray(light), 0, 255)
    distance = np.linalg.norm(places, axis=1)
    seen = light[:, 0] / 6 - 17 + 5 * np.log10(distance / 10) <= NAKED_EYE
    seen[[n[0] for n in named] + [i for pairs in lines.values() for pair in pairs for i in pair]] = True
    order = np.concatenate([np.flatnonzero(seen), np.flatnonzero(~seen)])
    number = np.empty(len(order), dtype=int)
    number[order] = np.arange(len(order))
    places, ids, light, distance, near = places[order], ids[order], light[order], distance[order], int(seen.sum())

    # The sphere unfolded into a square.
    x, y, z = (places / np.abs(places).sum(axis=1, keepdims=True)).T
    under = y < 0
    a = np.where(under, (1 - np.abs(z)) * np.where(x < 0, -1, 1), x)
    b = np.where(under, (1 - np.abs(x)) * np.where(z < 0, -1, 1), z)
    low, high = float(np.log(distance.min())), float(np.log(distance.max()))
    columns = [np.round((a + 1) / 2 * 65535), np.round((b + 1) / 2 * 65535), np.round((np.log(distance) - low) / (high - low) * 65535)]
    for name, part in (("near", slice(None, near)), ("far", slice(near, None))):
        blob = b"".join(planes(c[part], "<u2") for c in columns) + planes(ids[part], "<u4") + planes(light[part], "u1")
        packed = gzip.compress(blob, 9, mtime=0)
        (OUT / f"stars-{name}.bin").write_bytes(packed)
        print(f"stars-{name}.bin {len(ids[part])} stars {len(packed) // 1024} KB")
    meta = {
        "count": len(ids), "near": near, "reach": [low, high],
        "named": [[int(number[i]), *rest] for i, *rest in named],
        "figures": {con: [[int(number[i]) for i in pair] for pair in pairs] for con, pairs in lines.items()},
    }
    (OUT / "stars.json").write_text(json.dumps(meta, separators=(",", ":")))


GAIA = np.dtype([("gaia", "<i8"), ("place", "<i4", 3), ("motion", "<i4", 3), ("color", "<i2"), ("magnitude", "<i2"),
                 ("parallax", "<u2"), ("error", "<u2"), ("speed", "<i2"), ("type", "<u2"), ("kind", "u1"), ("hip", "u1", 3)])
# Too bright for Gaia, and off in the old catalogue: the Pleiades, as measured with radio telescopes (Melis et al. 2014).
PLEIADES = dict.fromkeys(("Alcyone", "Atlas", "Electra", "Maia", "Merope", "Taygeta", "Pleione", "Celaeno", "Asterope"), 136.2)


def measured(folder: Path) -> dict[int, float]:
    """Parsecs by Hipparcos number from Stellarium's catalogue, which holds the parallaxes of Gaia.

    Gaia is dazzled by bright stars, so there it only counts where it is very sure.
    """
    out, light = {}, {}
    for file in sorted(folder.glob("stars_[012]_0v0_*.cat")):
        blob = file.read_bytes()
        level = int.from_bytes(blob[16:20], "little")
        table = np.frombuffer(blob[28 + 4 * (20 * 4**level + 1):], GAIA)
        hip = (table["hip"].astype(int) << (0, 8, 16)).sum(axis=1) >> 5
        parallax, error, magnitude = table["parallax"] * 0.02, table["error"] * 0.01, table["magnitude"] / 1000
        sure = np.where(magnitude < 5, 50, 5)
        for i in np.flatnonzero((hip > 0) & (error > 0) & (parallax > sure * error)):
            # Of a pair with one number the brighter one counts.
            if magnitude[i] < light.get(hip[i], 99):
                out[int(hip[i])], light[hip[i]] = 1000 / parallax[i], magnitude[i]
    return out


def stars(source: Path, gaia: Path) -> None:
    better = measured(gaia)
    places, light, ids, named, known = [], [], [], [], {}
    with gzip.open(source, "rt", newline="") as lines:
        for row in csv.DictReader(lines):
            old = float(row["dist"])
            distance = PLEIADES.get(row["proper"]) or better.get(int(row["hip"] or 0), old)
            if row["id"] == "0" or not 0 < distance < FARTHEST:
                continue
            x, y, z = (float(row[k]) * distance / old for k in "xyz")
            # Ecliptic axes, as three.js wants them: y is the ecliptic north.
            north = -y * np.sin(TILT) + z * np.cos(TILT)
            east = y * np.cos(TILT) + z * np.sin(TILT)
            color = float(row["ci"]) if row["ci"] else 0.6
            magnitude = float(row["mag"]) - 5 * np.log10(distance / 10)
            for name in (row["bayer"].split("-")[0], row["flam"]):
                key = (row["con"], name)
                if name and (key not in known or float(row["mag"]) < known[key][0]):
                    known[key] = (float(row["mag"]), len(places))
            if row["proper"]:
                named.append([len(places), row["proper"], row["spect"], row["con"]])
            places.append((x, north, -east))
            light.append((round((magnitude + 17) * 6), round((np.clip(color, -0.4, 2.2) + 0.4) * 98)))
            ids.append(int(row["hip"] or 0))
    pack(places, ids, light, named, figures(places, known))


def main() -> None:
    planets, marble, land, catalogue, gaia = (Path(a) for a in sys.argv[1:6])
    (OUT / "maps").mkdir(parents=True, exist_ok=True)
    stars(catalogue, gaia)
    whole = earth(load(marble, 8192, grows=True), load(land, 8192))
    Image.fromarray((np.clip(whole, 0, 1) * 255).round().astype(np.uint8)).save(OUT / "maps/earth-large.webp", quality=84, method=6)
    save(np.asarray(Image.fromarray((np.clip(whole, 0, 1) * 255).round().astype(np.uint8)).resize((4096, 2048), Image.LANCZOS), dtype=np.float32) / 255, "earth")
    for name, treat in MAPS.items():
        others = [load(planets / "mercury-grey.png")] if name == "mercury.png" else []
        save(treat(load(planets / name, 2048 if name == "ceres.jpg" else 4096), *others), Path(name).stem)
    ball(np.clip(sun(), 0, 1), "sun", glows=True)


if __name__ == "__main__":
    main()
