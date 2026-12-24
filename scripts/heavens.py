# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy>=2,<3", "pillow>=11,<13", "OpenEXR>=3.3"]
# ///
"""The lights of the cities at night and the Milky Way as seen from here.

    uv run scripts/heavens.py <milkyway_2020_4k.exr>

The first comes from NASA's Black Marble (GIBS), the second is a file of NASA's Deep Star Maps 2020.
"""

import io
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import OpenEXR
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


def milky_way(path):
    with OpenEXR.File(path) as file:
        m = np.asarray(file.channels()["RGB"].pixels, dtype=np.float32)
    # The sky away from the band is left black. It was put together from counted stars, so what is faint
    # is grainy: the fainter, the softer it is made.
    dark, bright = np.percentile(m, 55), np.percentile(m, 99.95)
    m = np.clip((m - dark * 0.8) / (bright - dark), 0, 1) ** (1 / 2.2)
    sharp = Image.fromarray((m * 255 + 0.5).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)).resize((3072, 1536), Image.LANCZOS)
    soft = sharp.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(12))
    keep = soft.convert("L").point(lambda v: min(255, max(0, (v - 62) * 4)))
    Image.composite(sharp, soft, keep).save(MAPS / "milky-way.webp", quality=82, method=6)


if __name__ == "__main__":
    lights()
    milky_way(sys.argv[1])
