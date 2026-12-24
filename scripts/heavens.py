# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy>=2,<3", "pillow>=11,<13"]
# ///
"""The lights of the cities at night and the Milky Way as seen from here.

    uv run scripts/heavens.py <eso0932a.jpg>

The first comes from NASA's Black Marble (GIBS), the second is ESO's panorama of the
whole sky, photographed by Serge Brunier (eso0932a).
"""

import io
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image, ImageFilter

MAPS = Path(__file__).parents[1] / "public/maps"
GIBS = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=VIIRS_Black_Marble&TIME=2016-01-01&STYLES=&FORMAT=image/png&SRS=EPSG:4326&WIDTH=1024&HEIGHT=1024&BBOX={},{},{},{}"


def tile(place):
    west, north = place[0] * 45 - 180, 90 - place[1] * 45
    with urlopen(GIBS.format(west, north - 45, west + 45, north), timeout=40) as answer:
        return place, Image.open(io.BytesIO(answer.read())).convert("RGB")


def lights():
    whole = Image.new("RGB", (8192, 4096))
    with ThreadPoolExecutor(8) as pool:
        for (i, j), picture in pool.map(tile, [(i, j) for i in range(8) for j in range(4)]):
            whole.paste(picture, (i * 1024, j * 1024))
    m = np.asarray(whole, dtype=np.float32) / 255
    # Moonlit land and ice are blue; what is warm or bright is lamps.
    lamp = np.clip((m[..., 0] - 0.2) / 0.62, 0, 1) * np.clip((m[..., 0] - m[..., 2]) / 0.04, 0, 1)
    Image.fromarray((lamp * 255).astype(np.uint8)).resize((4096, 2048), Image.BOX).convert("RGB").save(MAPS / "earth-night.webp", quality=78, method=6)


# From the equator of J2000 to the plane of the Galaxy, as the Hipparcos catalogue defines it.
GALAXY = np.array([[-0.0548755604, -0.8734370902, -0.4838350155],
                   [0.4941094279, -0.4448296300, 0.7469822445],
                   [-0.8676661490, -0.1980763734, 0.4559837762]])


def turned(m, width):
    """The panorama, whose middle row is the Galaxy's plane, on a map of right ascension (0h in the middle, growing to the left)."""
    turn = np.pi - (np.arange(width) + 0.5) / width * 2 * np.pi
    up = (np.pi / 2 - (np.arange(width // 2) + 0.5) / width * 2 * np.pi)[:, None]
    way = np.stack([np.cos(up) * np.cos(turn), np.cos(up) * np.sin(turn), np.sin(up) * np.ones_like(turn)])
    x, y, z = np.tensordot(GALAXY, way, 1)
    rows, columns = m.shape[:2]
    down = np.clip((0.5 - np.arcsin(np.clip(z, -1, 1)) / np.pi) * rows - 0.5, 0, rows - 1.001)
    across = (0.5 - np.arctan2(y, x) / (2 * np.pi)) * columns - 0.5
    i, j = down.astype(int), np.floor(across).astype(int)
    u, v = (down - i)[..., None], (across - j)[..., None]
    at = lambda a, b: m[i + a, (j + b) % columns]
    return (at(0, 0) * (1 - v) + at(0, 1) * v) * (1 - u) + (at(1, 0) * (1 - v) + at(1, 1) * v) * u, np.degrees(np.arcsin(np.clip(z, -1, 1)))


def milky_way(path):
    photo = Image.open(path).convert("RGB")
    # The stars are drawn by the page: what stands out of its surroundings as a dot goes.
    calm = np.asarray(photo.filter(ImageFilter.MedianFilter(9)), dtype=np.float32)
    wide = np.asarray(photo.filter(ImageFilter.MedianFilter(5)), dtype=np.float32)
    m = np.minimum(wide, calm * 1.12 + 2) / 255
    m, height = turned(m, 3072)
    # The planets of those months, and other galaxies, which are drawn as well, lie away from the band; the Magellanic Clouds stay.
    broad = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize((768, 384), Image.BOX).filter(ImageFilter.MedianFilter(11)).resize((3072, 1536), Image.BICUBIC), dtype=np.float32) / 255
    near = np.clip((13 - np.abs(height)) / 5, 0, 1)[..., None]
    m = m * near + np.minimum(m, broad * 1.05) * (1 - near)
    dark, bright = np.percentile(m, 60), np.percentile(m, 99.9)
    m = np.clip((m - dark * 1.15) / (bright - dark), 0, 1) ** 1.05
    Image.fromarray((m * 255 + 0.5).astype(np.uint8)).save(MAPS / "milky-way.webp", quality=84, method=6)


if __name__ == "__main__":
    lights()
    milky_way(sys.argv[1])
