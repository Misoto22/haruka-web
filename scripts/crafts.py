# /// script
# requires-python = ">=3.11"
# dependencies = ["truststore>=0.10,<1"]
# ///
"""Writes src/crafts.json: where spacecraft are and the ways they have come.

Everything is in AU, days and degrees on the ecliptic of J2000, from JPL Horizons,
except the two in low orbits, whose elements come from CelesTrak.
Run it again now and then: low orbits drift away from these numbers within weeks.
"""

import json
import math
import time
import urllib.parse
import urllib.request
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import truststore

truststore.inject_into_ssl()  # the certificates that this computer trusts

OUT = Path(__file__).parent.parent / "src" / "crafts.json"
HORIZONS = "https://ssd.jpl.nasa.gov/api/horizons.api"
CELESTRAK = "https://celestrak.org/NORAD/elements/gp.php"
SUN, EARTH, JUPITER = "500@10", "500@399", "500@599"
J2000 = 2_451_545.0
# Horizons begins a day after some launches.
PROBES = {
    "voyager1": ("-31", "1977-09-06"),
    "voyager2": ("-32", "1977-08-21"),
    "pioneer10": ("-23", "1972-03-04"),
    "pioneer11": ("-24", "1973-04-07"),
    "newHorizons": ("-98", "2006-01-20"),
}
AROUND = {"parker": ("-96", SUN), "junoProbe": ("-61", JUPITER), "chandra": ("-151", EARTH)}
LOW = {"iss": 25544, "hubble": 20580}
# So far a point may lie from the drawn way, as a share of its distance from the Sun.
LOOSE = 0.0015
WEBB_STEP, WEBB_DAYS = 6, 720


def fetch(url: str, query: dict[str, str]) -> str:
    """One request at a time; Horizons turns away whoever asks for more."""
    for wait in (0, 2, 4, 8):
        time.sleep(wait)
        try:
            with urllib.request.urlopen(f"{url}?{urllib.parse.urlencode(query)}", timeout=40) as answer:
                return answer.read().decode()
        except OSError as error:
            problem = error
    raise SystemExit(f"{url}: {problem}")


def table(body: str, center: str, kind: str, start: str, stop: str, step: str) -> list[list[float]]:
    text = fetch(HORIZONS, {
        "format": "text", "COMMAND": f"'{body}'", "MAKE_EPHEM": "YES", "EPHEM_TYPE": kind, "CENTER": f"'{center}'",
        "START_TIME": start, "STOP_TIME": stop, "STEP_SIZE": step, "REF_PLANE": "ECLIPTIC", "OUT_UNITS": "AU-D",
        "VEC_TABLE": "2", "CSV_FORMAT": "YES",
    })
    if "$$SOE" not in text:
        raise SystemExit(f"Horizons has nothing for {body}: {text[-300:]}")
    rows = text.split("$$SOE")[1].split("$$EOE")[0].strip().splitlines()
    return [[float(v) for i, v in enumerate(row.split(",")) if i != 1 and v.strip()] for row in rows]


def thin(points: list[list[float]]) -> list[list[float]]:
    """Leaves out points, each a day and a place, that an even pace between others gives as well."""
    a, b = points[0], points[-1]
    worst, at = 0.0, 0
    for i, p in enumerate(points[1:-1], 1):
        part = (p[0] - a[0]) / (b[0] - a[0])
        off = math.dist(p[1:], [v + part * (w - v) for v, w in zip(a[1:], b[1:])]) / max(1.0, math.hypot(*p[1:]))
        if off > worst:
            worst, at = off, i
    return [a, b] if worst < LOOSE else thin(points[: at + 1])[:-1] + thin(points[at:])


def around(row: list[float]) -> list[float]:
    """Elements as the planets have them: a, e, i, longitude at J2000, perihelion, node, degrees in a century."""
    jd, e, _, i, node, w, _, n, mean, _, a, *_ = row
    longitude = (mean + node + w - n * (jd - J2000)) % 360
    return [round(v, 8) for v in (a, e, i, longitude, (node + w) % 360, node, n * 36_525)]


def low(number: int) -> dict[str, float]:
    """A circle over the Earth's equator, whose node the flattened Earth turns."""
    [gp] = json.loads(fetch(CELESTRAK, {"CATNR": str(number), "FORMAT": "json"}))
    days = (datetime.fromisoformat(gp["EPOCH"]).replace(tzinfo=UTC) - datetime(2000, 1, 1, 12, tzinfo=UTC)).total_seconds() / 86_400
    turns, i = gp["MEAN_MOTION"], gp["INCLINATION"]
    a = (398_600.4418 * (86_400 / turns / math.tau) ** 2) ** (1 / 3)
    return {
        "km": round(a, 1), "i": i, "node": gp["RA_OF_ASC_NODE"], "nodeRate": round(-2.06474e14 * a**-3.5 * math.cos(math.radians(i)), 5),
        "along": round((gp["ARG_OF_PERICENTER"] + gp["MEAN_ANOMALY"]) % 360, 4), "rate": round(turns * 360, 5), "epoch": round(days, 6),
    }


def webb(today: date) -> dict[str, object]:
    """Its loops around the Lagrange point, seen from the Earth: away from the Sun, along the Earth's way, up."""
    span = (today.isoformat(), (today + timedelta(WEBB_DAYS)).isoformat(), f"{WEBB_STEP}d")
    seen = table("-170", EARTH, "VECTORS", *span)
    path = []
    for (_, x, y, z, *_), (_, ex, ey, *_) in zip(seen, table("399", SUN, "VECTORS", *span)):
        r = math.hypot(ex, ey)
        path.append([round(v, 6) for v in ((x * ex + y * ey) / r, (y * ex - x * ey) / r, z)])
    return {"epoch": seen[0][0] - J2000, "step": WEBB_STEP, "path": path}


def main() -> None:
    today = datetime.now(UTC).date()
    probes = {}
    for key, (body, launched) in PROBES.items():
        rows = table(body, SUN, "VECTORS", launched, today.isoformat(), "10d")
        last = rows[-1]
        way = [[round(p[0]), *(round(v, 3) for v in p[1:])] for p in thin([[row[0] - J2000, *row[1:4]] for row in rows])]
        probes[key] = {"epoch": last[0] - J2000, "at": last[1:4], "speed": last[4:7], "way": way}
        print(key, len(way), "points")
    tomorrow = (today + timedelta(1)).isoformat()
    orbits = {key: around(table(body, center, "ELEMENTS", today.isoformat(), tomorrow, "1d")[0]) for key, (body, center) in AROUND.items()}
    out = {"probes": probes, "orbits": orbits, "low": {key: low(number) for key, number in LOW.items()}, "webb": webb(today)}
    OUT.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print(OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
