import { Vector3 } from 'three';
import { bodyOf, EARTH, placeAt, type Body } from './bodies';
import { smooth } from './curves';
import { SITES } from './sites';
import { earthTurn, through, turned, type Way } from './crafts';
import { AU_KM, DAY, daysAt, timeAt } from './units';

/** The hours around a fly-by. Places are around the planet, in AU. */
export interface Pass {
  planet: Body;
  /** When the probe is nearest, and how long before and after it the table reaches. */
  at: number;
  half: number;
  /** Distance from the planet's middle then, in kilometres. */
  away: number;
  /** Speed around the Sun before and after, in kilometres a second. */
  pace: [number, number];
  times: number[];
  points: Vector3[];
  /** The way that the probe would have taken without the planet, or without its engine where the planet catches it. */
  free: Vector3[];
  /** Set where the planet catches it: when it is nearest again after one round, when the engine starts and stops, and where it is farthest out. */
  caught?: { end: number; burn: [number, number]; top: { time: number; at: Vector3 } };
}
/** When the table of a pass ends. */
export const endOf = ({ at, half, caught }: Pass) => caught?.end ?? at + half;
const passes = new Map<string, Pass[]>();
/** The fly-by that a stop of a flight stands for. */
export const passAt = (body: Body, time: number) => passes.get(body.key)?.find(({ at }) => Math.abs(at - time) < 3 * DAY);
/** Where the probe is beside the planet. The table is dense where the way bends; between two of its places a curve leads through them. */
export function passedAt({ times, points }: Pick<Pass, 'times' | 'points'>, time: number): Vector3 {
  let i = 1, end = times.length - 1;
  while (i < end) { const half = (i + end) >> 1; if (times[half] < time) i = half + 1; else end = half; }
  const a = i - 1, long = times[i] - times[a], u = Math.min(1, Math.max(0, (time - times[a]) / long));
  const slope = (n: number) => { const p = Math.max(0, n - 1), q = Math.min(times.length - 1, n + 1); return points[q].clone().sub(points[p]).multiplyScalar(long / (times[q] - times[p])); };
  const u2 = u * u, u3 = u2 * u;
  return points[a].clone().multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(slope(a), u3 - 2 * u2 + u).addScaledVector(points[i], 3 * u2 - 2 * u3).addScaledVector(slope(i), u3 - u2);
}

/** Whole flights of the probes that now go around a planet or the Sun: they are only loaded for whoever retraces them. */
const flights = new Map<string, Way>();
/** Whether the page can tell where it was without them. */
const known = (body: Body) => !!body.way || !!SITES[body.key].near;
/** Where the tables of one that is no more end; for the others the present. */
const upTo = ({ craft }: Body, time: number) => (craft?.ended ? Math.min(time, Date.parse(`${craft.ended}T12:00Z`)) : time);

/** The way off the Earth: seconds since launch, and kilometres from the Earth's middle. */
export interface Climb { times: number[]; points: Vector3[] }
const climbs = new Map<string, Climb>();
export const climbOf = (body: Body) => climbs.get(body.key);
/** When it left the ground. */
export const launchOf = (body: Body) => Date.parse(SITES[body.key].at);
/** When it had left the Earth behind. */
export const awayAt = (body: Body) => launchOf(body) + (climbOf(body)?.times.at(-1) ?? 0) * 1000;

/** The way of a probe with its beginning, which the tables of the whole flight are too coarse for. */
function begun(body: Body, base: Way): Way {
  const climb = climbOf(body);
  if (!climb) return base;
  const start = launchOf(body), end = awayAt(body);
  const early = (time: number) => placeAt(EARTH, time).addScaledVector(passedAt(climb, Math.max(climb.times[0], (time - start) / 1000)), 1 / AU_KM);
  const at = (when: number) => {
    const time = upTo(body, when);
    if (time >= end) return base.at(time);
    const part = smooth(0.6, 1, (time - start) / (end - start));
    return part ? early(time).lerp(base.at(time), part) : early(time);
  };
  return {
    ...base, at,
    table: (time) => {
      const { days, points } = base.table!(upTo(body, time)), first = days.findIndex((day) => day > daysAt(end)), own = climb.times.map((s) => start + s * 1000);
      return { days: [...own.map(daysAt), ...days.slice(first)], points: [...own.map(at), ...points.slice(first)] };
    },
  };
}

/** The way around the point behind the Earth since it got there, as `turned` takes it. */
let loops: { epoch: number; step: number; path: number[][] } | null = null;
/** The same with the way there: days, and places in AU beside an Earth that is held still. */
export function loopsOf(body: Body) {
  const climb = climbOf(body)!, start = launchOf(body), { epoch, step, path } = loops!;
  const out = climb.times.map((s, i) => climb.points[i].clone().applyAxisAngle(new Vector3(0, 1, 0), -earthTurn(start + s * 1000)));
  const still = path.map(([x, y, z]) => new Vector3(x, z, -y)), from = daysAt(awayAt(body)), days = path.map((_, i) => epoch + i * step), first = days.findIndex((day) => day > from);
  // Six days are a long way on a loop: a curve leads through them.
  const fine = days.slice(first, -1).flatMap((day) => [0, 1 / 3, 2 / 3].map((part) => day + part * step));
  return {
    days: [...climb.times.map((s) => daysAt(start + s * 1000)), ...fine],
    points: [...out, ...fine.map((day) => passedAt({ times: days, points: still }, day))].map((p) => p.divideScalar(AU_KM)),
  };
}
function looping(body: Body): Way {
  const { epoch, step, path } = loops!, climb = climbOf(body)!, start = launchOf(body), days = path.map((_, i) => epoch + i * step), points = path.map(([x, y, z]) => new Vector3(x, y, z).divideScalar(AU_KM));
  return {
    ...body.way!,
    at: (time) => {
      if (time < awayAt(body)) return passedAt(climb, Math.max(climb.times[0], (time - start) / 1000)).divideScalar(AU_KM);
      const day = daysAt(time);
      return day > days[days.length - 2] ? body.way!.at(time) : turned(passedAt({ times: days, points }, day).toArray(), time);
    },
  };
}

let loading: Promise<void> | null = null, ready = false, failed = false;
/** Without the tables the others are told from their coarser ways. */
export const isReady = (body: Body) => ready || (failed && known(body));
export const loadFlights = () => (loading ??= load().catch((error: unknown) => { loading = null; failed = true; throw error; }));
/** A pass as the tables hold it: days from J2000 or from the nearest point, and kilometres. */
interface Row { planet: string; at: number; away: number; half: number; pace: number[]; points: number[][] }
async function load() {
  const [{ default: all }, { default: more }, { default: starts }] = await Promise.all([import('./passes.json'), import('./orbiters.json'), import('./climbs.json')]);
  const ways: Record<string, number[][]> = { ...all.ways, ...more.ways };
  for (const [key, rows] of Object.entries(starts.ways)) climbs.set(key, { times: rows.map(([s]) => s), points: rows.map(([, x, y, z]) => new Vector3(x, z, -y)) });
  loops = starts.loops;
  for (const key of climbs.keys()) {
    const body = bodyOf(key)!, whole = ways[key];
    if (SITES[key].near) { if (SITES[key].near.on) flights.set(key, looping(body)); } else flights.set(key, begun(body, whole ? through(whole) : body.way!));
  }
  const place = ([x, y, z]: number[]) => new Vector3(x, z, -y).divideScalar(AU_KM);
  const told = ({ planet, at, half, away, pace, points }: Row) => ({
    planet: bodyOf(planet)!, at: timeAt(at), half: half * DAY, away, pace: pace as [number, number], times: points.map(([day]) => timeAt(at + day)), points: points.map((row) => place(row.slice(1))),
  });
  for (const [key, list] of Object.entries<(Row & { free: number[] })[]>({ ...all.passes, ...more.passes })) passes.set(key, list.map((row) => {
    const pass = told(row), near = place(row.free), way = new Vector3(row.free[3], row.free[5], -row.free[4]), long = pass.points[0].length();
    return { ...pass, free: Array.from({ length: 61 }, (_, i) => near.clone().addScaledVector(way, long * (-1 + (i / 60) * 1.7))) };
  }));
  for (const [key, row] of Object.entries<Row & { free: number[][]; burn: number[] }>(more.catches)) {
    const pass = told(row), { times, points } = pass, on = points.map((p, i) => (times[i] > pass.at ? p.length() : 0)), far = on.indexOf(Math.max(...on));
    passes.set(key, [...(passes.get(key) ?? []), {
      ...pass, free: row.free.map((one) => place(one.slice(1))),
      caught: { end: times.at(-1)!, burn: row.burn.map((day) => timeAt(row.at + day)) as [number, number], top: { time: times[far], at: points[far] } },
    }]);
  }
  ready = true;
}
/** The way around the Sun on which a flight is told. */
export const wayOf = (body: Body) => flights.get(body.key) ?? body.way!;
/** Where a body is while a flight is retraced, in AU around the Sun. */
export const flownAt = (body: Body, time: number): Vector3 => flights.get(body.key)?.at(time) ?? placeAt(body, time);
