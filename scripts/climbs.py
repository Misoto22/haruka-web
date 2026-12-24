# /// script
# requires-python = ">=3.11"
# dependencies = ["truststore>=0.10,<1"]
# ///
"""Writes src/climbs.json: the way of each craft from its launch pad until it has left the Earth behind.

    uv run scripts/climbs.py

`ways` holds, for each craft, seconds since launch and the place around the Earth in kilometres, in the axes of the
ecliptic. JPL Horizons knows the probes from the first hour on. Before that the way is worked out: the first known
place and speed lead back to where the last stage let go, and from the pad to there the rocket went around the Earth
in the same plane, as close above it as such orbits are.

`loops` is the way of the Webb telescope since then, as seen from the Earth: away from the Sun, along the Earth's way, up.
"""

import json
import math
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

from crafts import J2000, SUN, table

OUT = Path(__file__).parent.parent / "src" / "climbs.json"
ORBITERS = OUT.with_name("orbiters.json")
R, MU, TILT, DAY, AU_KM = 6_371.0, 398_600.4418, math.radians(23.4393), 86_400, 149_597_870.7
EARTH = "500@399"
# Horizons number, pad, launch in universal time, minutes until Horizons knows it, days to follow it.
CRAFTS = {
    "webb": ("-170", 5.2403, -52.7685, "2021-12-25T12:20", 60, 30),
    "parker": ("-96", 28.5318, -80.565, "2018-08-12T07:31", 60, 14),
    "junoProbe": ("-61", 28.58345, -80.58297, "2011-08-05T16:25", 60, 14),
    "pioneer10": ("-23", 28.47155, -80.5383, "1972-03-03T01:49", 20, 14),
    "pioneer11": ("-24", 28.4683, -80.5411, "1973-04-06T02:11", 20, 14),
    "voyager2": ("-32", 28.58345, -80.58297, "1977-08-20T14:29", 90, 14),
    "voyager1": ("-31", 28.58345, -80.58297, "1977-09-05T12:56", 90, 14),
    "newHorizons": ("-98", 28.58345, -80.58297, "2006-01-19T19:00", 60, 14),
    "messenger": ("-236", 28.446, -80.5656, "2004-08-03T06:16", 80, 14),
    "dawn": ("-203", 28.446, -80.5656, "2007-09-27T11:34", 95, 14),
    "cassini": ("-82", 28.5621, -80.5772, "1997-10-15T08:43", 65, 14),
    "galileo": ("-77", 28.62722, -80.62083, "1989-10-18T16:54", 560, 14),
    "lro": ("-85", 28.58345, -80.58297, "2009-06-18T21:32", 60, 4.5),
}
# Horizons does not know these. `scripts/orbiters/computed.py` works out the speed that is left when the Earth is far behind.
FREE = {"viking1": (28.58345, -80.58297, "1975-08-20T21:22"), "magellan": (28.62722, -80.62083, "1989-05-04T18:47")}
CHANDRA = ("-151", 28.62722, -80.62083, "1999-07-23T04:31")
# Chandra left the Shuttle's orbit in steps, at the lowest or highest point each time: height there and opposite, and turns made.
# In truth it went around several times between them.
SHUTTLE = 280
STEPS = [((330, 72_000), 0.5), ((3_464, 72_000), 0.5), ((3_464, 139_180), 0.5), (None, 1.5)]
# The climb itself, as src/launch.ts tells it: seconds, height, way along the ground.
CLIMB = [(249, 125, 260), (499, 175, 1_350)]
# Points are kept where the way has turned by so many degrees or the distance has changed by such a share.
TURN, NEARER = 3, 0.05
LOOP_STEP = 6

Vec = tuple[float, float, float]


def dot(a: Vec, b: Vec) -> float:
    return sum(p * q for p, q in zip(a, b))


def cross(a: Vec, b: Vec) -> Vec:
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def add(*parts: tuple[float, Vec]) -> Vec:
    return tuple(sum(k * v[i] for k, v in parts) for i in range(3))


def unit(a: Vec) -> Vec:
    return add((1 / math.hypot(*a), a))


def above(lat: float, lon: float, at: datetime) -> Vec:
    """Straight up from a place on the turning Earth."""
    days = (at - datetime(2000, 1, 1, 12, tzinfo=UTC)).total_seconds() / DAY
    s, la = math.radians(280.46061837 + 360.98564736629 * days + lon), math.radians(lat)
    x, y, z = math.cos(la) * math.cos(s), math.cos(la) * math.sin(s), math.sin(la)
    return (x, y * math.cos(TILT) + z * math.sin(TILT), z * math.cos(TILT) - y * math.sin(TILT))


def asked(*args: str) -> list[list[float]]:
    """Days, kilometres and kilometres a second."""
    return [[r[0], *(v * AU_KM for v in r[1:4]), *(v * AU_KM / DAY for v in r[4:7])] for r in table(*args)]


class Orbit:
    """A way around the Earth without any engine, through one place with one speed."""

    def __init__(self, p: Vec, v: Vec) -> None:
        r, h = math.hypot(*p), cross(p, v)
        self.pole = unit(h)
        reach = add((1 / MU, cross(v, h)), (-1 / r, p))
        self.e = math.hypot(*reach)
        self.low = unit(reach)
        self.a = 1 / (2 / r - dot(v, v) / MU)
        # Seconds since the lowest point.
        x = (1 - r / self.a) / self.e
        way = 1 if dot(p, v) > 0 else -1
        if self.e > 1:
            f = way * math.acosh(x)
            self.since = (self.e * math.sinh(f) - f) * math.sqrt(-self.a**3 / MU)
        else:
            f = way * math.acos(max(-1, min(1, x)))
            self.since = (f - self.e * math.sin(f)) * math.sqrt(self.a**3 / MU)

    def at(self, seconds: float) -> Vec:
        """So long after the lowest point."""
        a, e = self.a, self.e
        mean = seconds * math.sqrt(MU / abs(a) ** 3)
        f = math.asinh(mean / e) if e > 1 else mean
        for _ in range(60):
            f -= (e * math.sinh(f) - f - mean) / (e * math.cosh(f) - 1) if e > 1 else (f - e * math.sin(f) - mean) / (1 - e * math.cos(f))
        side = cross(self.pole, self.low)
        if e > 1:
            return add((a * (math.cosh(f) - e), self.low), (-a * math.sqrt(e * e - 1) * math.sinh(f), side))
        return add((a * (math.cos(f) - e), self.low), (a * math.sqrt(1 - e * e) * math.sin(f), side))


def hermite(a: float, b: float, da: float, db: float, u: float) -> float:
    return a * (2 * u**3 - 3 * u**2 + 1) + da * (u**3 - 2 * u**2 + u) + b * (3 * u**2 - 2 * u**3) + db * (u**3 - u**2)


def parked(up: Vec, orbit_low: Vec, pole: Vec, low: float, pace: float, arrive: float, turns: int = 0) -> list[list[float]]:
    """From the pad around the Earth to where the last engine burns: `arrive` seconds after launch, `low` km from the middle,
    where it turns by `pace` radians a second."""
    off = math.asin(dot(up, pole))
    start = unit(add((1, up), (-dot(up, pole), pole)))
    whole = math.atan2(dot(cross(start, orbit_low), pole), dot(start, orbit_low)) % math.tau + turns * math.tau
    side = cross(pole, start)
    (s0, h0, w0), (s1, h1, w1) = CLIMB
    rows = []
    ground = math.sqrt(MU / (R + h1) ** 3)
    for i in range(121):
        s = s0 + (arrive - s0) * i / 120
        if s < s1:
            u = (s - s0) / (s1 - s0)
            angle = hermite(w0 / R, w1 / R, 2.2 / R * (s1 - s0), ground * (s1 - s0), u)
            high = R + hermite(h0, h1, 0.35 * (s1 - s0), 0.03 * (s1 - s0), u)
        else:
            u = (s - s1) / (arrive - s1)
            angle = hermite(w1 / R, whole, ground * (arrive - s1), pace * (arrive - s1), u)
            high = hermite(R + h1, low, 0.03 * min(600, arrive - s1), 0, u)
        # The pad lies a little beside the plane of the way.
        left = off * (1 - min(1, angle / min(whole, 1.2))) ** 2
        flat = add((math.cos(angle), start), (math.sin(angle), side))
        rows.append([s, *add((high * math.cos(left), flat), (high * math.sin(left), pole))])
    return rows


def sparse(rows: list[list[float]]) -> list[list[float]]:
    kept = rows[:1]
    for before, row, after in zip(rows, rows[1:], rows[2:]):
        a, b = tuple(kept[-1][1:]), tuple(row[1:])
        near, far = math.hypot(*a), math.hypot(*b)
        step, went = unit(add((1, b), (-1, a))), unit(add((1, tuple(after[1:])), (-1, b)))
        turned = math.degrees(math.acos(max(-1, min(1, dot(step, went)))))
        around = math.degrees(math.acos(max(-1, min(1, dot(a, b) / near / far))))
        if turned > TURN or around > TURN * 1.3 or abs(far / near - 1) > NEARER:
            kept.append(row)
    return [[round(s, 1), *(round(v, 1 if abs(s) < 2e4 else 0) for v in p)] for s, *p in [*kept, rows[-1]]]


def climb(body: str, lat: float, lon: float, launched: str, known: int, days: float) -> list[list[float]]:
    at = datetime.fromisoformat(launched).replace(tzinfo=UTC)
    zero = at.timestamp() / DAY + 2_440_587.5
    # Horizons counts in terrestrial time, which was so many seconds ahead.
    ahead = 32.184 + {1972: 10, 1973: 12, 1977: 16, 1989: 24, 1997: 31, 2004: 32, 2006: 33, 2007: 33, 2009: 34, 2011: 34, 2018: 37, 2021: 37}[at.year]
    day = lambda s: (at + timedelta(seconds=s + ahead)).strftime("%Y-%m-%d %H:%M")
    rows = asked(body, EARTH, "VECTORS", day(known * 60), day(DAY - 600), "10m") + asked(body, EARTH, "VECTORS", day(DAY), day(days * DAY), "6h")
    rows = [[(r[0] - zero) * DAY - ahead, *r[1:7]] for r in rows]
    first = rows[0]
    orbit = Orbit(tuple(first[1:4]), tuple(first[4:7]))
    burn = first[0] - orbit.since
    low = orbit.a * (1 - orbit.e)
    pace = math.sqrt(MU * (1 + orbit.e) / low) / low
    print(f"  let go {round(low - R)} km up after {round(burn / 60)} minutes")
    up = above(lat, lon, at)
    # Galileo went around almost five times in the Shuttle. One turn tells as much, so the others are left out together with their time.
    ground = (math.sqrt(MU / (R + CLIMB[1][1]) ** 3) + math.sqrt(MU / low**3)) / 2
    whole = math.atan2(dot(cross(up, orbit.low), orbit.pole), dot(up, orbit.low)) % math.tau
    spare = max(0, round((ground * (burn - CLIMB[1][0]) + CLIMB[1][2] / R - whole) / math.tau)) * math.tau / ground
    if spare:
        print(f"  {round(spare / 60)} minutes of waiting left out")
    burn -= spare
    rows = [[r[0] - spare, *r[1:]] for r in rows]
    first = rows[0]
    before = parked(up, orbit.low, orbit.pole, low, pace, burn)
    coast = [[burn + (first[0] - burn) * (i / 90) ** 1.6, *orbit.at((first[0] - burn) * (i / 90) ** 1.6)] for i in range(1, 90)]
    return sparse(before + coast + [r[:4] for r in rows])


def free(lat: float, lon: float, launched: str, pace: Vec) -> list[list[float]]:
    """The same for a craft of which only the way around the Sun is known: from low above the ground it gets away with just the speed left."""
    at = datetime.fromisoformat(launched).replace(tzinfo=UTC)
    out, left, up = unit(pace), math.hypot(*pace) * AU_KM / DAY, above(lat, lon, at)
    low = R + CLIMB[1][1]
    e = 1 + low * left**2 / MU
    # Eastwards, in the plane through the pad.
    pole = unit(cross(up, out))
    if dot(pole, (0, -math.sin(TILT), math.cos(TILT))) < 0:
        pole = add((-1, pole))
    # The far end of the way points outwards; its lowest point lies so far back from there.
    back = math.acos(-1 / e)
    first = add((math.cos(back), out), (-math.sin(back), cross(pole, out)))
    speed = math.sqrt(MU * (1 + e) / low)
    orbit = Orbit(add((low, first)), add((speed, cross(pole, first))))
    whole = math.atan2(dot(cross(up, first), pole), dot(up, first)) % math.tau
    burn = CLIMB[1][0] + (whole - CLIMB[1][2] / R) / math.sqrt(MU / low**3)
    print(f"  let go after {round(burn / 60)} minutes, {left:.2f} km/s")
    far = 14 * DAY - burn
    return sparse(parked(up, first, pole, low, speed / low, burn) + [[burn + far * (i / 400) ** 3, *orbit.at(far * (i / 400) ** 3)] for i in range(1, 401)])


def chandra() -> list[list[float]]:
    body, lat, lon, launched = CHANDRA
    at = datetime.fromisoformat(launched).replace(tzinfo=UTC)
    [row, *_] = asked(body, EARTH, "VECTORS", "1999-08-08", "1999-08-09", "1d")
    last = Orbit(tuple(row[1:4]), tuple(row[4:7]))
    low = R + SHUTTLE
    ground = math.sqrt(MU / low**3)
    up = above(lat, lon, at)
    whole = math.atan2(dot(cross(up, last.low), last.pole), dot(up, last.low)) % math.tau + math.tau
    now = 499 + (whole - CLIMB[1][2] / R) / ground
    rows = parked(up, last.low, last.pole, low, ground, now, 1)
    side = cross(last.pole, last.low)
    for heights, turns in STEPS:
        near, far = (R + h for h in heights) if heights else (last.a * (1 - last.e), last.a * (1 + last.e))
        speed = math.sqrt(MU * (2 / near - 2 / (near + far)))
        way = Orbit(add((near, last.low)), add((speed, side)))
        half = math.pi * math.sqrt(way.a**3 / MU)
        high = math.hypot(*rows[-1][1:]) > way.a
        n = round(400 * turns)
        rows += [[now + 2 * half * turns * i / n, *way.at(2 * half * turns * i / n + (half if high else 0))] for i in range(1, n + 1)]
        now += 2 * half * turns
    return sparse(rows)


def loops(today: date) -> dict[str, object]:
    begin = date(2022, 1, 23)
    span = (begin.isoformat(), (today + timedelta(LOOP_STEP)).isoformat(), f"{LOOP_STEP}d")
    path = []
    seen = asked("-170", EARTH, "VECTORS", *span)
    for (_, x, y, z, *_), (_, ex, ey, *_) in zip(seen, asked("399", SUN, "VECTORS", *span)):
        r = math.hypot(ex, ey)
        path.append([round(v) for v in ((x * ex + y * ey) / r, (y * ex - x * ey) / r, z)])
    return {"epoch": seen[0][0] - J2000, "step": LOOP_STEP, "path": path}


def main() -> None:
    ways = {}
    for key, craft in CRAFTS.items():
        print(key)
        ways[key] = climb(*craft)
        print("  ", len(ways[key]), "points")
    for key, (lat, lon, launched) in FREE.items():
        print(key)
        ways[key] = free(lat, lon, launched, tuple(json.loads(ORBITERS.read_text())["leaves"][key]))
        print("  ", len(ways[key]), "points")
    ways["chandra"] = chandra()
    OUT.write_text(json.dumps({"ways": ways, "loops": loops(datetime.now(UTC).date())}, separators=(",", ":")) + "\n")
    print("chandra", len(ways["chandra"]), "points,", OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
