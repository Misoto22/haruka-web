# /// script
# requires-python = ">=3.11"
# dependencies = ["truststore>=0.10,<1"]
# ///
"""Adds `ways` and `passes` of the orbiters to src/orbiters.json, from JPL Horizons, and prints the orbits that src/crafts.ts holds.

    uv run scripts/orbiters/recorded.py

Magellan and Viking 1 are not in Horizons; computed.py works out their ways. One request at a time.
"""

import json
import math
import re
import sys
from datetime import datetime, timedelta
from pathlib import Path

sys.dont_write_bytecode = True
SCRIPTS = Path(__file__).resolve().parent.parent
OUT = SCRIPTS.parent / "src" / "orbiters.json"
sys.path.insert(0, str(SCRIPTS))
from crafts import J2000, SUN, around, table  # noqa: E402

# passes.py runs when it is imported, so its functions are taken without the last line.
text = (SCRIPTS / "passes.py").read_text().rstrip()
assert text.endswith("\nmain()")
P: dict = {"__file__": str(SCRIPTS / "passes.py"), "__name__": "passes"}
exec(compile(text.removesuffix("main()"), "passes.py", "exec"), P)
P["RADII"] |= {"mercury": 2_440, "mars": 3_390}
P["CENTERS"] |= {"mercury": 199, "mars": 499}

AU_KM = P["AU_KM"]
BODIES = {"messenger": "-236", "lro": "-85", "galileo": "-77", "cassini": "-82", "dawn": "-203"}
# A drawn way may be so far off, in AU.
LOOSE = 0.0014
# From launch to end of mission. From the third date on the way is the planet's own: the loops of Galileo and Cassini
# around it are up to 0.15 AU wide and would fill the way with hundreds of wiggles.
WAYS = {
    "messenger": ("2004-08-03 07:20", "2015-04-30 19:20", None, None),
    "galileo": ("1989-10-19 02:00", "2003-09-21 18:50", "1995-12-08 01:00", "599"),
    "cassini": ("1997-10-15 09:30", "2017-09-15 10:30", "2004-07-01 03:00", "699"),
    "dawn": ("2007-09-27 13:00", "2018-10-31 00:00", None, None),
}
PASSES = {
    "messenger": [("earth", "2005-08-02", 10), ("venus", "2006-10-24", 12), ("venus", "2007-06-05", 13), ("mercury", "2008-01-14", 7)],
    "galileo": [("venus", "1990-02-10", 8), ("earth", "1990-12-08", 13), ("earth", "1992-12-08", 13)],
    "cassini": [("venus", "1998-04-26", 11), ("venus", "1999-06-24", 13), ("earth", "1999-08-18", 18), ("jupiter", "2000-12-30", 11)],
    "dawn": [("mars", "2009-02-17", 5)],
}
# In km^3/s^2, as measured by Dawn (Konopliv et al. 2014 and 2018).
GM = {"2000004": 17.28824, "2000001": 62.62899}
# Craft, body, its centre in Horizons, its mean radius in km, day of the main mapping.
MAPPING = [
    ("messenger", "mercury", "199", 2439.7, "2011-04-15"), ("lro", "moon", "301", 1737.4, "2026-12-20"), ("galileo", "jupiter", "599", 69911, "1997-06-01"),
    ("cassini", "saturn", "699", 58232, "2006-07-01"), ("dawn", "vesta", "2000004", 261.4, "2011-10-15"), ("dawn", "ceres", "2000001", 469.7, "2015-09-15"),
]


def vectors(body: str, start: str, stop: str, step: str) -> list[list[float]]:
    """Begins later where Horizons does."""
    try:
        return table(body, SUN, "VECTORS", start, stop, step)
    except SystemExit as error:
        first = re.search(r"prior to A\.D\. (\S+ \d\d:\d\d)", str(error))
        if not first:
            raise
        print(body, "starts", first[1])
        year, month, rest = first[1].split("-", 2)
        clock = rest.split()[1]
        minutes = int(clock[:2]) * 60 + int(clock[3:]) + 2
        return table(body, SUN, "VECTORS", f"{year}-{month}-{rest.split()[0]} {minutes // 60:02d}:{minutes % 60:02d}", stop, step)


def fits(p: list[list[float]]) -> bool:
    a, b = p[0], p[-1]
    return all(math.dist(q[1:], [v + (q[0] - a[0]) / (b[0] - a[0]) * (w - v) for v, w in zip(a[1:], b[1:])]) < LOOSE for q in p[1:-1])


def thin(p: list[list[float]]) -> list[list[float]]:
    """From each point as far on as an even pace comes close enough to everything between."""
    kept, i = [p[0]], 0
    while i < len(p) - 1:
        step = 1
        while i + 2 * step < len(p) and fits(p[i : i + 2 * step + 1]):
            step *= 2
        lo, hi = step, min(2 * step, len(p) - 1 - i)
        while lo < hi:
            mid = (lo + hi + 1) // 2
            lo, hi = (mid, hi) if fits(p[i : i + mid + 1]) else (lo, mid - 1)
        i += lo
        kept.append(p[i])
    return kept


def way(key: str) -> list[list[float]]:
    start, stop, caught, planet = WAYS[key]
    rows = vectors(BODIES[key], start, caught or stop, "6h")
    if caught:
        rows += table(planet, SUN, "VECTORS", caught, stop, "1d")
    end = datetime.fromisoformat(stop)
    rows += table(planet or BODIES[key], SUN, "VECTORS", f"{end - timedelta(minutes=5):%Y-%m-%d %H:%M}", stop, "5m")[-1:]
    points = [[row[0] - J2000, *row[1:4]] for row in rows]
    points = [p for p, n in zip(points, points[1:]) if n[0] - p[0] > 1e-3] + points[-1:]
    kept = thin(points)
    print(key, len(points), "->", len(kept), flush=True)
    return [[round(p[0], 2), *(round(v, 4) for v in p[1:])] for p in kept]


def small(key: str, center: str, day: str) -> list[float]:
    """Horizons has no elements around asteroids for want of a mass; they follow from place and speed."""
    jd, *state = table(BODIES[key], f"500@{center}", "VECTORS", day, f"{day} 00:10", "10m")[0]
    gm = GM[center] * 86_400**2 / AU_KM**3
    r, v = state[:3], state[3:6]
    dot = lambda p, q: sum(a * b for a, b in zip(p, q))
    cross = lambda p, q: [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
    far, h = math.hypot(*r), cross(r, v)
    ev = [a / gm - b / far for a, b in zip(cross(v, h), r)]
    e, a = math.hypot(*ev), 1 / (2 / far - dot(v, v) / gm)
    i, node = math.acos(h[2] / math.hypot(*h)), math.atan2(h[0], -h[1])
    line = [math.cos(node), math.sin(node), 0.0]
    side = cross([c / math.hypot(*h) for c in h], line)
    w, u = math.atan2(dot(ev, side), dot(ev, line)), math.atan2(dot(r, side), dot(r, line))
    ecc = 2 * math.atan2(math.sqrt(1 - e) * math.sin((u - w) / 2), math.sqrt(1 + e) * math.cos((u - w) / 2))
    n, turn = math.degrees(math.sqrt(gm / a**3)), lambda angle: math.degrees(angle) % 360
    return [jd, e, a * (1 - e), turn(i), turn(node), turn(w), 0.0, n, turn(ecc - e * math.sin(ecc)), turn(u - w), a, a * (1 + e), 360 / n]


def elements(key: str, body: str, center: str, radius: float, day: str) -> dict[str, object]:
    row = small(key, center, day) if center in GM else table(BODIES[key], f"500@{center}", "ELEMENTS", day, f"{day} 00:10", "10m")[0]
    jd, e, q, i, node, w, tp, n, mean, _, a, far, days = row[:13]
    km = lambda v: round(v * AU_KM, 1)
    out = {
        "craft": key, "body": body, "date": day, "epoch": round(jd - J2000, 5), "aKm": km(a), "e": round(e, 6), "i": round(i, 4), "node": round(node, 4), "periapsis": round(w, 4),
        "mean": round(mean, 4), "periodHours": round(days * 24, 4), "lowKm": round(q * AU_KM - radius, 1), "highKm": round(far * AU_KM - radius, 1), "orbit": around(row),
    }
    print(out, flush=True)
    return out


def save(**what: dict) -> None:
    """Puts these beside what the file holds already."""
    kept = json.loads(OUT.read_text()) if OUT.exists() else {}
    for name, rows in what.items():
        kept[name] = kept.get(name, {}) | rows
    OUT.write_text(json.dumps(kept, separators=(",", ":")) + "\n")


def main() -> None:
    for key, body, *rest in MAPPING:
        elements(key, body, *rest)
    save(passes={key: [P["passed"](BODIES[key], *one) for one in some] for key, some in PASSES.items()}, ways={key: way(key) for key in WAYS})


if __name__ == "__main__":
    main()
