# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy>=2,<3", "pillow>=11,<13"]
# ///
"""Cuts the photographs of far objects to squares for the page.

    uv run scripts/deep.py <folder with the originals listed in docs/data.md> [names]
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).parents[1] / "public" / "deep"
# Name on the page: original, and the part of its shorter side that is kept.
PICTURES = {
    "sgra": ("eso2208-eht-mwa", 1),
    "m42": ("heic0601a", 1),
    "m16": ("eso0926a", 1),
    "m1": ("heic0515a", 1),
    "carina": ("eso1250a", 1),
    "tuc47": ("eso1302a", 0.6),
    "omegacen": ("eso0844a", 1),
    "m13": ("opo0840a", 1),
    "m54": ("potw1145a", 1),
    "lmc": ("eso1914a", 1),
    "smc": ("eso1714a", 1),
    # Wider than the picture is high; what is missing is black after `alone`.
    "m31": ("heic1112f", 1.2),
    "m33": ("eso1424a", 1.15),
    "m82": ("heic0604a", 1.2),
    "m81": ("heic0710a", 1.35),
    "cena": ("eso1221a", 0.75),
    "ngc253": ("eso1025a", 1.25),
    "m83": ("eso0825a", 0.85),
    "m101": ("heic0602a", 1),
    "m51": ("heic0506a", 1.35),
    "m104": ("opo0328a", 1.55),
    "m87": ("heic0815f", 1),
}

# Smooth clouds of gas show the marks of compression sooner than stars do.
CLOUDS = {"m42", "m16", "m1", "carina", "m31", "m81", "m82", "m87", "m104"}

Image.MAX_IMAGE_PIXELS = None  # Andromeda has 293 million


def alone(square: Image.Image) -> Image.Image:
    """Keeps the Andromeda Galaxy and its companion M110; the stars around them belong to the Milky Way."""
    size = 512
    mask = Image.new("L", (size, size))
    ellipse = Image.new("L", (size, size))
    middle = size / 2
    ImageDraw.Draw(ellipse).ellipse((middle - 187, middle - 62, middle + 187, middle + 62), fill=255)
    mask.paste(ellipse.rotate(-52, Image.BICUBIC, center=(middle, middle)))
    ImageDraw.Draw(mask).ellipse((middle + 47 - 13, middle - 48 - 22, middle + 47 + 13, middle - 48 + 22), fill=255)
    soft = np.asarray(mask.filter(ImageFilter.GaussianBlur(11)).resize(square.size, Image.BICUBIC), dtype=np.float32) / 255
    # Dust and sky leave a brown haze, which would show where the picture ends.
    light = np.clip(np.asarray(square, dtype=np.float32) - 10, 0, None) * (255 / 245)
    return Image.fromarray((light * soft[..., None]).round().astype(np.uint8))


def faded(image: Image.Image) -> Image.Image:
    """Darkens the upper and lower edge of a picture that is less high than its square."""
    rows = np.arange(image.height, dtype=np.float32) / image.height
    soft = np.clip(np.minimum(rows, 1 - rows) / 0.14, 0, 1)
    soft = soft * soft * (3 - 2 * soft)
    return Image.fromarray((np.asarray(image, dtype=np.float32) * soft[:, None, None]).round().astype(np.uint8))


def main() -> None:
    """Names after the folder limit the work to those."""
    source = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[2:] or PICTURES:
        original, part = PICTURES[name]
        with Image.open(source / f"{original}.jpg") as image:
            half = min(image.size) * part / 2
            x, y = image.width / 2, image.height / 2
            whole = image.convert("RGB")
            if part > 1 and name != "m31":
                whole = faded(whole)
            square = whole.crop((round(x - half), round(y - half), round(x + half), round(y + half)))
        if name == "m31":
            square = alone(square.resize((2048, 2048), Image.LANCZOS))
        # The black hole is drawn by the page; its photograph is only seen from afar.
        if name != "sgra":
            square.resize((2048, 2048), Image.LANCZOS).save(OUT / f"{name}.webp", quality=86 if name in CLOUDS else 76, method=4)
        square.resize((160, 160), Image.LANCZOS).save(OUT / f"{name}-ball.webp", quality=86, method=6)


if __name__ == "__main__":
    main()
