# /// script
# requires-python = ">=3.11"
# dependencies = ["truststore>=0.10,<1"]
# ///
"""Writes src/passes.json: what only the replay of a flight needs, from JPL Horizons.

    uv run scripts/passes.py

`ways` are the whole flights of the probes that stay near a planet or the Sun, in AU around the Sun.
`passes` are the hours around a fly-by as seen from the planet, in days and kilometres, and the speed
around the Sun before and after it. `free` is the straight way that the probe would have taken past nothing: its point
nearest to the planet in kilometres, and its direction. How a probe was caught by a planet is told by scripts/orbiters/caught.py.
"""

import json
import math
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

from crafts import J2000, SUN, table, thin

OUT = Path(__file__).parent.parent / "src" / "passes.json"
AU_KM = 149_597_870.7
RADII = {"venus": 6_052, "earth": 6_371, "jupiter": 69_911, "saturn": 58_232, "uranus": 25_362, "neptune": 24_622, "pluto": 1_188}
CENTERS = {"venus": 299, "earth": 399, "jupiter": 599, "saturn": 699, "uranus": 799, "neptune": 899, "pluto": 999}
# In km^3/s^2, from JPL's DE440.
PULL = {
    "mercury": 22_031.87, "venus": 324_858.59, "earth": 398_600.44, "mars": 42_828.37, "jupiter": 126_686_531.9, "saturn": 37_931_206.2, "uranus": 5_793_951.3,
    "neptune": 6_835_099.97, "pluto": 869.6,
}
BODIES = {"pioneer10": "-23", "pioneer11": "-24", "voyager2": "-32", "voyager1": "-31", "newHorizons": "-98", "junoProbe": "-61", "parker": "-96"}
# Whole ways that src/crafts.json does not hold: the first day that Horizons knows, and the step.
WAYS = {"junoProbe": ("2011-08-06", "5d"), "parker": ("2018-08-13", "4h")}
# How fast Parker is when it is closest to the Sun, in kilometres a second.
CLOSE = {"parker": ["2018-11-06 03:27", "2024-12-24 11:53"]}
# Planet, day, and about how fast the probe passes in kilometres a second.
PASSES = {
    "pioneer10": [("jupiter", "1973-12-04", 14)], "pioneer11": [("jupiter", "1974-12-03", 14), ("saturn", "1979-09-01", 14)],
    "voyager1": [("jupiter", "1979-03-05", 14), ("saturn", "1980-11-12", 16)],
    "voyager2": [("jupiter", "1979-07-09", 12), ("saturn", "1981-08-26", 14), ("uranus", "1986-01-24", 16), ("neptune", "1989-08-25", 19)],
    "newHorizons": [("jupiter", "2007-02-28", 20), ("pluto", "2015-07-14", 14)],
    "junoProbe": [("earth", "2013-10-09", 11)],
    "parker": [("venus", "2018-10-03", 20), ("venus", "2024-11-06", 20)],
}
# Half the points of one fly-by that are asked for. Those that are kept lie so many degrees apart, or so much nearer.
HALF, TURN, NEARER = 400, 4, 0.06


def stamp(jd: float) -> str:
    return (datetime(2000, 1, 1, 12, tzinfo=UTC) + timedelta(days=jd - J2000)).strftime("%Y-%m-%d %H:%M:%S")


def sparse(rows: list[list[float]]) -> list[list[float]]:
    kept = rows[:1]
    for row in rows[1:-1]:
        a, b = kept[-1][1:], row[1:]
        far, near = math.hypot(*a), math.hypot(*b)
        angle = math.degrees(math.acos(min(1, sum(p * q for p, q in zip(a, b)) / far / near)))
        if angle > TURN or abs(near / far - 1) > NEARER:
            kept.append(row)
    return [*kept, rows[-1]]


def cross(a: list[float], b: list[float]) -> list[float]:
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def free(row: list[float], planet: str) -> list[float]:
    """The straight line that a hyperbola comes in along: the planet has already bent the way where the table begins."""
    r, v, pull = [x * AU_KM for x in row[1:4]], [x * AU_KM / 86_400 for x in row[4:7]], PULL[planet]
    far, h = math.hypot(*r), cross(r, v)
    swing = [a / pull - b / far for a, b in zip(cross(v, h), r)]
    e, turn = math.hypot(*swing), math.hypot(*h)
    pace = math.sqrt(math.hypot(*v) ** 2 - 2 * pull / far)
    p, up = [x / e for x in swing], [x / turn for x in h]
    way = [a / e + b * math.sqrt(1 - 1 / e**2) for a, b in zip(p, cross(up, p))]
    return [*(round(x * turn / pace) for x in cross(way, up)), *(round(x, 6) for x in way)]


def passed(body: str, planet: str, day: str, speed: float) -> dict[str, object]:
    center, middle = f"500@{CENTERS[planet]}", date.fromisoformat(day)
    near = lambda rows: min(rows, key=lambda row: math.hypot(*row[1:4]))
    jd, step = near(table(body, center, "VECTORS", str(middle - timedelta(1)), str(middle + timedelta(2)), "30m"))[0], 1 / 48
    jd, *_ = closest = near(table(body, center, "VECTORS", stamp(jd - step), stamp(jd + step), "1m"))
    away = math.hypot(*closest[1:4]) * AU_KM
    half = max(22 * RADII[planet], 4 * away) / speed / 86_400
    minutes = max(1, round(half * 1440 / HALF))
    half = minutes * int(half * 1440 / minutes) / 1440
    rows = table(body, center, "VECTORS", stamp(jd - half), stamp(jd + half + 1e-4), f"{minutes}m")
    around = [table(body, SUN, "VECTORS", stamp(at), stamp(at + 0.01), "10m")[0] for at in (jd - half, jd + half)]
    pace = [round(math.hypot(*row[4:7]) * AU_KM / 86_400, 1) for row in around]
    points = sparse([[round(row[0] - jd, 5), *(round(v * AU_KM) for v in row[1:4])] for row in rows])
    print(planet, stamp(jd), round(away), "km", len(rows), "->", len(points), "points", pace, "km/s", flush=True)
    return {"planet": planet, "at": round(jd - J2000, 5), "away": round(away), "half": round(half, 5), "pace": pace, "free": free(rows[0], planet), "points": points}


def main() -> None:
    today = datetime.now(UTC).date().isoformat()
    out: dict[str, dict] = {"ways": {}, "passes": {}}
    for key, body in BODIES.items():
        out["passes"][key] = [passed(body, *one) for one in PASSES[key]]
    for key, (first, step) in WAYS.items():
        rows = table(BODIES[key], SUN, "VECTORS", first, today, step)
        out["ways"][key] = [[round(p[0], 2), *(round(v, 4) for v in p[1:])] for p in thin([[row[0] - J2000, *row[1:4]] for row in rows])]
        print(key, len(rows), "->", len(out["ways"][key]), "points", flush=True)
    for key, days in CLOSE.items():
        for day in days:
            row = table(BODIES[key], SUN, "VECTORS", day, f"{day[:-2]}{int(day[-2:]) + 1:02d}", "1m")[0]
            print(key, day, round(math.hypot(*row[1:4]) * AU_KM), "km", round(math.hypot(*row[4:7]) * AU_KM / 86_400, 1), "km/s")
    OUT.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print(OUT.stat().st_size, "bytes")


main()
