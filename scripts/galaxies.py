"""Turns the catalogue of nearby galaxies named in docs/data.md into what the page loads.

    python3 scripts/galaxies.py <catalogue tsv>
"""

import json
import sys
from pathlib import Path

OUT = Path(__file__).parents[1] / "public" / "galaxies.json"
# The page draws the Milky Way itself, and shows these with a photograph.
SHOWN = {
    "Milky Way", "LMC", "SMC", "MESSIER031", "MESSIER033", "MESSIER081", "MESSIER082", "NGC0253", "NGC5128", "NGC5236", "MESSIER101", "NGC5194", "NGC4594",
}


def degrees(text: str) -> float:
    first, minutes, seconds = text.split()
    size = abs(float(first)) + float(minutes) / 60 + float(seconds) / 3600
    return -size if text.startswith("-") else size


def main() -> None:
    lines = [line.split("\t") for line in Path(sys.argv[1]).read_text().splitlines() if line and not line.startswith("#")]
    names, rows, left = lines[0], [], set(SHOWN)
    for line in lines[3:]:
        row = {name: value.strip() for name, value in zip(names, line)}
        if row["Name"] in SHOWN:
            left.remove(row["Name"])
            continue
        # Without a measured brightness it is taken for a faint dwarf.
        light = float(row["BMag"] or -10)
        rows.append([round(degrees(row["RAJ2000"]) * 15, 3), round(degrees(row["DEJ2000"]), 3), float(row["Dist"]), light, int(row["TT"] or 10)])
    assert not left, f"not in the catalogue: {left}"
    OUT.write_text(json.dumps(rows, separators=(",", ":")) + "\n")
    print(len(rows), "galaxies")


if __name__ == "__main__":
    main()
