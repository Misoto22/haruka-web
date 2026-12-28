# /// script
# requires-python = ">=3.11"
# dependencies = ["truststore>=0.10,<1"]
# ///
"""Adds `catches` to src/orbiters.json: how planets caught the probes that braked beside them, from JPL Horizons.

    uv run scripts/orbiters/caught.py

Each begins like a fly-by in src/passes.json, but goes on once around the planet, until the probe is nearest to it again:
only then does it show that the probe stays. `burn` is when the engine ran, in days from the nearest point. `free` is
where the probe would have gone without it: the last place before the burn, carried on under the pull of the planet.
"""

import math
from datetime import datetime, timedelta

from recorded import AU_KM, BODIES, J2000, P, save, table

DAY = 86_400
# Planet; the hour in which the probe is nearest; about how fast it is then, in km/s; when the engine ran, in universal time;
# about when it is nearest again.
CATCHES = {
    "junoProbe": ("jupiter", "2016-07-05 02:48", 14, "2016-07-05 02:30", "2016-07-05 03:05", "2016-08-27 12:51"),
    "galileo": ("jupiter", "1995-12-07 21:54", 14, "1995-12-08 00:27", "1995-12-08 01:16", "1996-06-28 00:31"),
    "cassini": ("saturn", "2004-07-01 02:39", 14, "2004-07-01 01:12", "2004-07-01 02:48", "2004-10-28 10:00"),
    "messenger": ("mercury", "2011-03-18 00:50", 3.4, "2011-03-18 00:45", "2011-03-18 01:00", "2011-03-18 12:50"),
}
# How flat a planet is, its radius for that, and the pole that it turns around, in ecliptic longitude and latitude.
FLAT = {"jupiter": (0.014696, 71_492, 247.8, 87.8), "saturn": (0.016291, 60_330, 79.5, 61.9), "mercury": (0.00006, 2_440, 318.2, 83.0)}
# Dynamical time, in which Horizons counts, is ahead of universal time by about so many days.
AHEAD = 66 / DAY
# The longest step between two places, as a share of how far out the round leads.
STRIDE = 0.03


def day(when: str) -> float:
    return (datetime.fromisoformat(when) - datetime(2000, 1, 1, 12)) / timedelta(days=1) + J2000


def fall(state: list[float], planet: str):
    """Free fall around a flattened planet, in seconds and kilometres, one step after the other."""
    pull, (j2, radius, lon, lat) = P["PULL"][planet], FLAT[planet]
    lon, lat = math.radians(lon), math.radians(lat)
    pole = (math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat))

    def push(s: list[float]) -> list[float]:
        r = math.hypot(*s[:3])
        up = sum(a * b for a, b in zip(s, pole))
        k = 1.5 * j2 * pull * radius**2 / r**5
        return [*s[3:], *(-pull * x / r**3 + k * ((5 * (up / r) ** 2 - 1) * x - 2 * up * n) for x, n in zip(s[:3], pole))]

    at = 0.0
    while True:
        yield at, state
        h = 0.01 * math.hypot(*state[:3]) / math.hypot(*state[3:])
        a = push(state)
        b = push([x + h / 2 * d for x, d in zip(state, a)])
        c = push([x + h / 2 * d for x, d in zip(state, b)])
        d = push([x + h * d for x, d in zip(state, c)])
        state = [x + h / 6 * (p + 2 * q + 2 * r + s) for x, p, q, r, s in zip(state, a, b, c, d)]
        at += h


def sparse(rows: list[list[float]], stride: float) -> list[list[float]]:
    """Like the one for fly-bys, but far out, where a long round turns within a few degrees of the planet's sky, no step is longer than `stride`."""
    kept = [rows[0]]
    for before, row in zip(rows[1:], rows[2:]):
        a, b = kept[-1][1:], row[1:]
        near, last = math.hypot(*b), math.hypot(*a)
        angle = math.degrees(math.acos(min(1, sum(p * q for p, q in zip(a, b)) / near / last)))
        if angle > P["TURN"] or abs(near / last - 1) > P["NEARER"] or math.dist(a, b) > stride:
            kept.append(before)
    return [*kept, rows[-1]]


def nearest(rows: list[list[float]]) -> list[float]:
    return min(rows, key=lambda row: math.hypot(*row[1:4]))


def caught(key: str) -> dict[str, object]:
    planet, when, speed, lit, out, again = CATCHES[key]
    body, center, stamp = BODIES[key], f"500@{P['CENTERS'][planet]}", P["stamp"]
    ask = lambda a, b, step: table(body, center, "VECTORS", stamp(a), stamp(b), step)
    first, second = (nearest(ask(day(t) - 1 / 24, day(t) + 1 / 24, "1m")) for t in (when, again))
    jd, end, away = first[0], second[0], math.hypot(*first[1:4]) * AU_KM
    half = 22 * P["RADII"][planet] / speed / DAY
    minutes = max(1, round(half * 1440 / P["HALF"]))
    # Close to the planet the table is dense; far out some two thousand places are enough for a round.
    close, wide = f"{minutes}m", f"{max(minutes, round((end - jd) * 1440 / 2000))}m"
    late = ask(jd + half + minutes / 1440, end - half, wide)
    far = max(math.hypot(*row[1:4]) for row in late) * AU_KM
    # It comes in from as far away as it will go afterwards, or its way would begin beside the planet.
    [slow] = ask(jd - half, jd - half + 1e-3, "1m")[:1]
    rush = math.sqrt((math.hypot(*slow[4:7]) * AU_KM / DAY) ** 2 - 2 * P["PULL"][planet] / math.hypot(*slow[1:4]) / AU_KM)
    lead = far / rush / DAY
    rows = ask(jd - lead, jd - half - minutes / 1440, wide) if lead > half * 1.1 else []
    rows += ask(jd - half, jd + half, close) + late + ask(end - half + minutes / 1440, end + 1e-4, close)
    points = sparse([[round(row[0] - jd, 5), *(round(v * AU_KM) for v in row[1:4])] for row in rows], far * STRIDE)

    [start, *_] = ask(day(lit) + AHEAD, day(lit) + AHEAD + 0.01, "10m")
    state = [*(v * AU_KM for v in start[1:4]), *(v * AU_KM / DAY for v in start[4:7])]
    # The same fall, turned back, has to lead to where the probe was an hour before.
    [before, *_] = ask(start[0] - 1 / 24, start[0], "10m")
    turned = [*state[:3], *(-v for v in state[3:])]
    was = turned
    for t, now in fall(turned, planet):
        if t >= 3_600:
            share = (3_600 - since) / (t - since)
            back = math.dist([a + share * (b - a) for a, b in zip(was[:3], now[:3])], [v * AU_KM for v in before[1:4]])
            break
        since, was = t, now
    print(key, "an hour before the burn", round(back), "km off")
    free, least = [], math.inf
    for at, s in fall(state, planet):
        r = math.hypot(*s[:3])
        row = [round(start[0] - jd + at / DAY, 5), *(round(v) for v in s[:3])]
        if not free or math.dist(row[1:], free[-1][1:]) > 0.12 * r:
            free.append(row)
        if r > far * 1.05:
            break
    around = [table(body, "500@10", "VECTORS", stamp(at), stamp(at + 0.01), "10m")[0] for at in (jd - half, jd + half)]
    pace = [round(math.hypot(*row[4:7]) * AU_KM / DAY, 1) for row in around]
    burn = [round(day(t) + AHEAD - jd, 5) for t in (lit, out)]
    print(planet, stamp(jd), round(away), "km; again", stamp(end), "after", round(end - jd, 2), "days, out to", round(far), "km;", len(rows), "->", len(points), "points,", len(free), "free", flush=True)
    return {"planet": planet, "at": round(jd - J2000, 5), "away": round(away), "half": round(half, 5), "end": round(points[-1][0], 5), "burn": burn, "pace": pace, "free": free, "points": points}


if __name__ == "__main__":
    BODIES["junoProbe"] = "-61"
    save(catches={key: caught(key) for key in CATCHES})
