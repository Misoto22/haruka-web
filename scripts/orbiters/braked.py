# /// script
# requires-python = ">=3.11"
# dependencies = ["truststore>=0.10,<1", "numpy", "scipy"]
# ///
"""Adds the arrivals of Viking 1 and Magellan to the `catches` of src/orbiters.json, which Horizons does not have. After computed.py.

    uv run scripts/orbiters/braked.py

Viking 1 is as those who steered it wrote it down: the way on which it came, when its engine burned and the round on which that
left it are in "Viking Navigation" (JPL Publication 78-38, NTRS 19800012912, page 167 and the table of its rounds). Between the
two its engine is flown here; the 150 km that are missing in the end are spread over the burn.

Magellan's round comes from NASA's navigation file of the first weeks (NAIF, PRECYCL1.BSP), 45 rounds later and carried back, as
nothing turned it in between. Its solid motor burned for 83 seconds, behind Venus: that it did so around the lowest point
and straight against its way is our own assumption, and so is the way on which it came. How fast that was is from computed.py.
"""

import json
import math
from datetime import datetime

import numpy as np
from caught import STRIDE, day, sparse
from recorded import AU_KM, J2000, OUT, P, SUN, save, table
from scipy.optimize import least_squares

DAY = 86_400
rad = math.radians
Array = np.ndarray


class Conic:
    """A round or a way past, from its size (below 0 for the latter), shape and turn (in degrees, against the axes `frame`), and the seconds at which it is lowest."""

    def __init__(self, mu: float, a: float, e: float, i: float, node: float, low: float, when: float, frame: Array | None = None) -> None:
        i, node, low = rad(i), rad(node), rad(low)
        c, s, cw, sw = math.cos(node), math.sin(node), math.cos(low), math.sin(low)
        axes = np.array([[c * cw - s * sw * math.cos(i), s * cw + c * sw * math.cos(i), sw * math.sin(i)], [-c * sw - s * cw * math.cos(i), -s * sw + c * cw * math.cos(i), cw * math.sin(i)]])
        self.axes = axes if frame is None else axes @ frame.T
        self.mu, self.a, self.e, self.when = mu, a, e, when
        self.period = math.tau * math.sqrt(abs(a) ** 3 / mu)

    @classmethod
    def through(cls, mu: float, state: Array, now: float) -> "Conic":
        r, v = state[:3], state[3:]
        h = np.cross(r, v)
        reach = np.cross(v, h) / mu - r / np.linalg.norm(r)
        one = cls.__new__(cls)
        one.mu, one.e, one.a = mu, float(np.linalg.norm(reach)), float(1 / (2 / np.linalg.norm(r) - v @ v / mu))
        one.axes = np.array([reach / one.e, np.cross(h, reach) / np.linalg.norm(h) / one.e])
        one.period = math.tau * math.sqrt(abs(one.a) ** 3 / mu)
        x, y = one.axes @ r
        if one.e < 1:
            f = math.atan2(y / math.sqrt(1 - one.e**2), x + one.a * one.e)
            m = f - one.e * math.sin(f)
        else:
            f = math.asinh(y / -one.a / math.sqrt(one.e**2 - 1))
            m = one.e * math.sinh(f) - f
        one.when = now - m / math.tau * one.period
        return one

    def at(self, seconds: float) -> Array:
        m, a, e = (seconds - self.when) * math.tau / self.period, self.a, self.e
        if e < 1:
            f = m + e * math.sin(m)
            for _ in range(60):
                f -= (f - e * math.sin(f) - m) / (1 - e * math.cos(f))
            b, pace = a * math.sqrt(1 - e * e), math.tau / self.period / (1 - e * math.cos(f))
            flat = [a * (math.cos(f) - e), b * math.sin(f)], [-a * math.sin(f) * pace, b * math.cos(f) * pace]
        else:
            f = math.asinh(m / e)
            for _ in range(60):
                f -= (e * math.sinh(f) - f - m) / (e * math.cosh(f) - 1)
            b, pace = -a * math.sqrt(e * e - 1), math.tau / self.period / (e * math.cosh(f) - 1)
            flat = [a * (math.cosh(f) - e), b * math.sinh(f)], [a * math.sinh(f) * pace, b * math.cosh(f) * pace]
        return np.concatenate([np.array(part) @ self.axes for part in flat])

    @property
    def turned(self) -> float:
        """How fast it is far away, in kilometres a second."""
        return math.sqrt(-self.mu / self.a)


def burned(state: Array, push: Array, long: float, mu: float, masses: tuple[float, float], steps: int = 300) -> list[Array]:
    """The places and speeds while an engine that always points the same way adds `push` (km/s) in `long` seconds; backwards if that is below 0."""
    first, last = masses
    gas, lost = push / math.log(first / last), (first - last) / abs(long)
    begin = first if long > 0 else last
    move = lambda t, s: np.concatenate([s[3:], -mu * s[:3] / np.linalg.norm(s[:3]) ** 3 + gas * lost / (begin - lost * t)])
    h, rows = long / steps, [state]
    for n in range(steps):
        t, s = n * h, rows[-1]
        a = move(t, s)
        b = move(t + h / 2, s + h / 2 * a)
        c = move(t + h / 2, s + h / 2 * b)
        d = move(t + h, s + h * c)
        rows.append(s + h / 6 * (a + 2 * b + 2 * c + d))
    return rows


def mars_equator() -> Array:
    """Axes of the Martian equator and spring, in which the report counts, as columns in those of the ecliptic."""
    tilt, ra, dec, i, node = rad(23.4392911), rad(317.681), rad(52.886), rad(1.850), rad(49.56)
    x, y, z = math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)
    pole = np.array([x, y * math.cos(tilt) + z * math.sin(tilt), z * math.cos(tilt) - y * math.sin(tilt)])
    spring = np.cross(pole, [math.sin(i) * math.sin(node), -math.sin(i) * math.cos(node), math.cos(i)])
    spring /= np.linalg.norm(spring)
    return np.array([spring, np.cross(pole, spring), pole]).T


def seconds(when: str, zero: str) -> float:
    return (datetime.fromisoformat(when) - datetime.fromisoformat(zero)).total_seconds()


def viking() -> tuple[str, str, float, Conic, float, list[Array], float, Conic]:
    mu, zero, frame = P["PULL"]["mars"], "1976-06-19 22:54:06", mars_equator()
    comes = Conic(mu, -6_280, 1.886, 38.0, 129.9, 15.4, 0, frame)
    period, low = 42.35210 * 3_600, 4_907.19
    size = (mu * (period / math.tau) ** 2) ** (1 / 3)
    stays = Conic(mu, size, 1 - low / size, 37.8688, 129.7960, 39.7596, seconds("1976-06-21 17:28:15", zero) - period, frame)
    lit, long, masses = seconds("1976-06-19 22:20:43", zero), 2_269, (3_527, 2_464)
    start, goal = comes.at(lit), stays.at(lit + long)
    fly = lambda way: burned(start, 1.09727 * way / np.linalg.norm(way), long, mu, masses)
    miss = lambda way: (fly(way)[-1] - goal) * np.repeat([0.01, 10], 3)
    rows = fly(least_squares(miss, -start[3:] / np.linalg.norm(start[3:])).x)
    off = goal - rows[-1]
    print(f"viking1: {np.linalg.norm(off[:3]):.0f} km and {np.linalg.norm(off[3:]) * 1000:.0f} m/s are spread over the burn")
    n = len(rows) - 1
    return "mars", zero, 47.184, comes, lit, [row + off * (3 * (k / n) ** 2 - 2 * (k / n) ** 3) for k, row in enumerate(rows)], long, stays


def magellan() -> tuple[str, str, float, Conic, float, list[Array], float, Conic]:
    mu, known = P["PULL"]["venus"], "1990-08-16 19:29:52"
    size = 6_345.3 / (1 - 0.39186)
    zero = "1990-08-10 16:00:00"
    stays = Conic(mu, size, 0.39186, 84.273, 301.065, 170.190, 0)
    stays.when = seconds(known, zero) - 45 * stays.period
    long, meets = 83.0, np.array(json.loads(OUT.read_text())["meets"]["magellan"])
    out, masses = stays.when + long / 2, (3_410, 1_396)
    after = stays.at(out)
    early = lambda push: burned(after, push, -long, mu, masses)
    far = lambda push: Conic.through(mu, early(push)[-1], out - long)
    # Straight against its way at the lowest point, so that it had come with the speed that computed.py finds.
    middle = stays.at(stays.when)[3:]
    against = -middle / np.linalg.norm(middle)
    [strong] = least_squares(lambda push: far(against * push[0]).turned - np.linalg.norm(meets), [2.6]).x
    push = against * strong
    came = far(push).at(out - 40 * DAY)[3:]
    beside = math.degrees(math.acos(came @ meets / np.linalg.norm(came) / np.linalg.norm(meets)))
    print(f"magellan: lowest {stays.when / 60:.1f} minutes after {zero}, brakes by {strong:.2f} km/s from {np.linalg.norm(early(push)[-1][3:]):.1f} km/s, comes from {beside:.0f} degrees beside the flight of computed.py")
    return "venus", zero, 57.184, far(push), out - long, early(push)[::-1], long, stays


def told(job) -> dict[str, object]:
    planet, zero, ahead, comes, lit, rows, long, stays = job()
    out = lit + long

    def at(t: float) -> Array:
        if t < lit:
            return comes.at(t)
        if t > out:
            return stays.at(t)
        n = (t - lit) / long * (len(rows) - 1)
        k = min(int(n), len(rows) - 2)
        return rows[k] + (rows[k + 1] - rows[k]) * (n - k)

    reach = lambda t: float(np.linalg.norm(at(t)[:3]))
    near = min((lit + (stays.when + 900 - lit) * i / 4_000 for i in range(4_001)), key=reach)
    half = 22 * P["RADII"][planet] / float(np.linalg.norm(at(near)[3:]))
    end, far = stays.when + stays.period, stays.a * (1 + stays.e)
    # It comes in from as far away as it will go afterwards; where that is close by, from where a fly-by would begin.
    lead = max(half, far / comes.turned)
    close, wide = half / P["HALF"], (end - near) / 2_000
    times = sorted({*np.arange(-lead, end - near, wide), *(t for t in np.arange(-half, half, close) if t < end - near), end - near})
    points = sparse([[round(t / DAY, 5), *(round(float(v)) for v in at(near + t)[:3])] for t in times], far * STRIDE)
    free, t = [], lit
    while True:
        s = comes.at(t)
        r = float(np.linalg.norm(s[:3]))
        free.append([round((t - near) / DAY, 5), *(round(float(v)) for v in s[:3])])
        if r > max(far, 22 * P["RADII"][planet]) * 1.05:
            break
        t += 0.12 * r / float(np.linalg.norm(s[3:]))
    jd = day(zero) + (near + ahead) / DAY
    pace = []
    for t in (-half, half):
        [row] = table(str(P["CENTERS"][planet]), SUN, "VECTORS", P["stamp"](jd + t / DAY), P["stamp"](jd + t / DAY + 0.01), "10m")[:1]
        pace.append(round(float(np.linalg.norm(np.array(row[4:7]) * AU_KM / DAY + at(near + t)[3:])), 1))
    print(planet, P["stamp"](jd), round(reach(near)), "km; again after", round((end - near) / DAY, 2), "days, out to", round(far), "km;", len(times), "->", len(points), "points,", len(free), "free")
    return {"planet": planet, "at": round(jd - J2000, 5), "away": round(reach(near)), "half": round(half / DAY, 5), "end": round(points[-1][0], 5), "burn": [round((t - near) / DAY, 5) for t in (lit, out)], "pace": pace, "free": free, "points": points}


if __name__ == "__main__":
    save(catches={"viking1": told(viking), "magellan": told(magellan)})
