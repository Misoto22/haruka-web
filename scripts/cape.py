# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "pillow", "scipy"]
# ///
"""The ground under the launches: uv run scripts/cape.py

Square pictures around the launch pads, each inside the next larger one, from the USGS (The National Map),
NASA (Blue Marble, by GIBS), and outside the United States from Sentinel-2 cloudless (EOX). They are written to public/launch/, their places to src/cape.json.
"""
import io
import json
import math
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = Path(__file__).parent.parent
OUT = ROOT / "public/launch"
USGS = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?f=image&format=jpg&bboxSR=4326&imageSR=4326&size={px},{px}&bbox={w},{s},{e},{n}"
NASA = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=BlueMarble_NextGeneration&STYLES=&FORMAT=image/jpeg&SRS=EPSG:4326&WIDTH={px}&HEIGHT={px}&BBOX={w},{s},{e},{n}"
EOX = "https://tiles.maps.eox.at/wms?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=s2cloudless&STYLES=&FORMAT=image/jpeg&SRS=EPSG:4326&WIDTH={px}&HEIGHT={px}&BBOX={w},{s},{e},{n}"
CAPE, LC41, LC36 = (28.53, -80.56), (28.58333, -80.58295), (28.4699, -80.5394)
LC39B, SLC37, SITE81, ELA3 = (28.62722, -80.62083), (28.5318, -80.5650), (46.0708, 62.9847), (5.2403, -52.7685)
SLC17, SLC40 = (28.4460, -80.5656), (28.5621, -80.5772)
# Name, middle, kilometres across, pixels, source, and the picture around it.
PATCHES = [
    ("florida", CAPE, 1100, 1536, NASA, None), ("cape", CAPE, 130, 1024, USGS, "florida"),
    ("lc41-coast", LC41, 22, 1024, USGS, "cape"), ("lc41-area", LC41, 4, 1024, USGS, "lc41-coast"), ("lc41-pad", LC41, 0.7, 1024, USGS, "lc41-area"),
    ("lc36-coast", LC36, 22, 1024, USGS, "cape"), ("lc36-area", LC36, 4, 1024, USGS, "lc36-coast"), ("lc36-pad", LC36, 0.7, 1024, USGS, "lc36-area"),
    ("lc39b-coast", LC39B, 22, 1024, USGS, "cape"), ("lc39b-area", LC39B, 4, 1024, USGS, "lc39b-coast"), ("lc39b-pad", LC39B, 0.7, 1024, USGS, "lc39b-area"),
    ("slc37-coast", SLC37, 22, 1024, USGS, "cape"), ("slc37-area", SLC37, 4, 1024, USGS, "slc37-coast"), ("slc37-pad", SLC37, 0.7, 1024, USGS, "slc37-area"),
    ("slc17-coast", SLC17, 22, 1024, USGS, "cape"), ("slc17-area", SLC17, 4, 1024, USGS, "slc17-coast"), ("slc17-pad", SLC17, 0.7, 1024, USGS, "slc17-area"),
    ("slc40-coast", SLC40, 22, 1024, USGS, "cape"), ("slc40-area", SLC40, 4, 1024, USGS, "slc40-coast"), ("slc40-pad", SLC40, 0.7, 1024, USGS, "slc40-area"),
    ("kazakhstan", SITE81, 1100, 1536, NASA, None), ("steppe", SITE81, 130, 1024, EOX, "kazakhstan"),
    ("site81-plain", SITE81, 22, 1024, EOX, "steppe"), ("site81-area", SITE81, 4, 512, EOX, "site81-plain"),
    ("guiana", ELA3, 1100, 1536, NASA, None), ("kourou", ELA3, 130, 1024, EOX, "guiana"),
    ("ela3-coast", ELA3, 22, 1024, EOX, "kourou"), ("ela3-area", ELA3, 4, 512, EOX, "ela3-coast"),
]


def half(middle, km):
    return km / 2 / 110.8, km / 2 / (111.32 * math.cos(math.radians(middle[0])))


def fetch(patch):
    _, middle, km, px, source, _ = patch
    dy, dx = half(middle, km)
    url = source.format(px=px, w=middle[1] - dx, e=middle[1] + dx, s=middle[0] - dy, n=middle[0] + dy)
    for left in (2, 1, 0):
        try:
            with urlopen(url, timeout=60) as answer:
                return np.asarray(Image.open(io.BytesIO(answer.read())).convert("RGB"), "f4") / 255
        except OSError:
            if not left:
                raise


def grid(patch):
    _, middle, km, px, *_ = patch
    dy, dx = half(middle, km)
    step = (np.arange(px) + 0.5) / px * 2 - 1
    return np.meshgrid(middle[0] - step * dy, middle[1] + step * dx, indexing="ij")


def sample(picture, y, x):
    return np.stack([map_coordinates(picture[..., c], [y, x], order=1, mode="nearest") for c in range(3)], -1)


def soft(picture, size):
    return np.stack([gaussian_filter(picture[..., c], size, mode="nearest") for c in range(3)], -1)


PADS = ("lc41", "lc36", "lc39b", "slc37", "slc17", "slc40", "site81", "ela3")


def nested(pad):
    """The pictures of one pad, the widest first."""
    outer = {name: into for name, *_, into in PATCHES}
    chain = [[name for name in outer if name.startswith(pad)][-1]]
    while into := outer[chain[-1]]:
        chain.append(into)
    return chain[::-1]


def main():
    OUT.mkdir(exist_ok=True)
    with ThreadPoolExecutor(8) as pool:
        raw = dict(zip([p[0] for p in PATCHES], pool.map(fetch, PATCHES)))
    earth = np.asarray(Image.open(ROOT / "public/maps/earth.webp").convert("RGB"), "f4") / 255
    done, places = {}, {}
    for patch in PATCHES:
        name, middle, km, px, _, outer = patch
        lat, lon = grid(patch)
        if outer:
            around, mid, wide = done[outer], *places[outer]
            dy, dx = half(mid, wide)
            n = len(around)
            behind = sample(around, ((mid[0] - lat) / dy + 1) / 2 * n - 0.5, ((lon - mid[1]) / dx + 1) / 2 * n - 0.5)
        else:
            behind = sample(earth, (90 - lat) / 180 * earth.shape[0] - 0.5, (lon + 180) / 360 * earth.shape[1] - 0.5)
        picture = raw[name]
        # Over the open sea there are no photographs from the air, only white.
        blank = gaussian_filter((picture.min(-1) > 0.985).astype("f4"), px / 200) > 0.5 if outer else np.zeros((px, px), bool)
        # Well inside the last photographs, or the white would shine through.
        blank = gaussian_filter(blank.astype("f4"), px / 60) > 0.01
        there = gaussian_filter(1 - blank.astype("f4"), px / 25)
        there = np.clip((there - 0.5) * 2, 0, 1)[..., None] if blank.any() else np.ones((px, px, 1), "f4")
        filled = picture * there + behind * (1 - there)
        if not outer:
            # The deep sea ends in hard steps here; the map of the whole Earth has it smooth.
            sea = (picture[..., 0] < np.where(picture[..., 2] > picture[..., 1] + 0.02, 0.09, 0.05)).astype("f4")
            sea = np.clip(gaussian_filter(sea, px / 400) * 2 - 0.7, 0, 1)[..., None]
            filled = filled * (1 - sea) + behind * sea
        # Towards its rim each picture takes on the colours of the one around it.
        step = np.abs((np.arange(px) + 0.5) / px * 2 - 1)
        rim = np.clip((np.maximum(*np.meshgrid(step, step)) - 0.25) / 0.65, 0, 1)[..., None] ** 1.5
        size = px / 14
        ratio = np.clip((soft(behind, size) + 0.02) / (soft(filled, size) + 0.02), 0.2, 4)
        result = np.clip(filled * ratio ** (rim if outer else 1), 0, 1)
        done[name], places[name] = result, (middle, km)
        Image.fromarray((result * 255 + 0.5).astype("u1")).save(OUT / f"{name}.webp", quality=80, method=6)
    lists = {pad: [[name, *middle, *half(middle, km)] for name in nested(pad)
             for middle, km in [places[name]]] for pad in PADS}
    (ROOT / "src/cape.json").write_text(json.dumps(lists, indent=1) + "\n")


main()
