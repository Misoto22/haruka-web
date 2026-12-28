# /// script
# requires-python = ">=3.11"
# dependencies = ["truststore>=0.10,<1", "lamberthub", "numpy", "numba"]
# ///
"""Adds the flights of Magellan and Viking 1 to src/orbiters.json, which Horizons does not have.

NOT a record of where they were. Each is the one free fall around the Sun that leaves the Earth on the day of the launch
and meets the planet on the day of the arrival (Lambert's problem), then the planet's own way. Course corrections, small on both, are left out.

    uv run scripts/orbiters/computed.py

`leaves` is how fast each goes away from the Earth, in AU a day; scripts/climbs.py leads the launch over into it.
`meets` is how fast each comes up to its planet, in km/s; braked.py checks and builds the arrival with it.
"""
import math

import numpy as np
from lamberthub import izzo2015
from recorded import AU_KM, J2000, SUN, save, table, thin

GM = 0.01720209895**2  # AU^3/day^2
JOBS = {  # planet, launch, arrival, whole turns before it, end of the mission
    "viking1": ("499", "1975-08-20 21:22", "1976-06-19 22:38", 0, "1980-08-17 00:00"),
    "magellan": ("299", "1989-05-05 02:00", "1990-08-10 17:00", 1, "1994-10-13 10:00"),
}
def at(body, when):
    r = table(body, SUN, "VECTORS", when, when[:-1] + str((int(when[-1]) + 1) % 10) if when[-1] != "9" else when, "1m")[0]
    return r[0], np.array(r[1:4]), np.array(r[4:7])
def kepler(r0, v0, t):
    """Where free fall leads in t days (universal variables)."""
    n0 = np.linalg.norm(r0); a = 1 / (2 / n0 - v0 @ v0 / GM); s = r0 @ v0 / math.sqrt(GM); x = math.sqrt(GM) * t / a
    for _ in range(60):
        z = x * x / a; c = (1 - math.cos(math.sqrt(z))) / z if z > 1e-9 else .5; k = (math.sqrt(z) - math.sin(math.sqrt(z))) / math.sqrt(z)**3 if z > 1e-9 else 1 / 6
        r = x * x * c + s * x * (1 - z * k) + n0 * (1 - z * c); dx = (math.sqrt(GM) * t - x**3 * k - s * x * x * c - n0 * x * (1 - z * k)) / r; x += dx
        if abs(dx) < 1e-12: break
    z = x * x / a; c = (1 - math.cos(math.sqrt(z))) / z if z > 1e-9 else .5; k = (math.sqrt(z) - math.sin(math.sqrt(z))) / math.sqrt(z)**3 if z > 1e-9 else 1 / 6
    return (1 - x * x / n0 * c) * r0 + (t - x**3 * k / math.sqrt(GM)) * v0
ways, leaves, meets = {}, {}, {}
for key, (planet, left, met, turns, end) in JOBS.items():
    t0, r0, u0 = at("399", left); t1, r1, u1 = at(planet, met); best = None
    for low in (True, False) if turns else (True,):
        v0, v1 = izzo2015(GM, r0, r1, t1 - t0, M=turns, prograde=True, low_path=low)[:2]
        away, near = (np.linalg.norm(d) * AU_KM / 86400 for d in (v0 - u0, v1 - u1))
        print(key, "low" if low else "high", "leaves at %.2f km/s (C3 %.1f), arrives at %.2f km/s; misses by %.1e AU" % (away, away**2, near, np.linalg.norm(kepler(r0, v0, t1 - t0) - r1)))
        if best is None or away + near < best[0]: best = (away + near, v0, v0 - u0, v1 - u1)
    n = int(t1 - t0); rows = [[t0 + (t1 - t0) * k / n - J2000, *kepler(r0, best[1], (t1 - t0) * k / n)] for k in range(n + 1)]
    rows += [[r[0] - J2000, *r[1:4]] for r in table(planet, SUN, "VECTORS", met, end, "1d")[1:]]
    meets[key] = [round(float(v) * AU_KM / 86400, 4) for v in best[3]]
    leaves[key] = [round(float(v), 7) for v in best[2]]
    ways[key] = [[round(float(p[0]), 2), *(round(float(v), 4) for v in p[1:])] for p in thin(rows)]
    print(key, len(rows), "->", len(ways[key]))
save(ways=ways, leaves=leaves, meets=meets)
