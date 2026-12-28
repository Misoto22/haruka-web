import { Vector3 } from 'three';
import table from '../data/bodies.json';
import { anomaly, onOrbit, type Orbit } from './core';
import { CRAFTS, type Craft, type Way } from './crafts';

export * from './units';

export interface Body {
  key: string;
  latin: string;
  radiusKm: number;
  /** Half the length of what is not round. */
  reachKm?: number;
  /** By which share it is shorter from pole to pole than across, where that can be seen. */
  flat?: number;
  tilt: number;
  /** Where its north pole points, in ecliptic longitude and latitude (IAU, J2000). Without one it leans by `tilt` to a side that suits the picture. */
  pole?: [number, number];
  /** Where the best known side, or the one to begin with, lies on the map, from 0 to 1 eastwards. */
  front?: number;
  /** Of a moon that always turns the same side to its planet: where the middle of that side lies on the map. */
  near?: number;
  /** That side is the one worth seeing, so the viewer has the planet behind him instead of before him. */
  facing?: boolean;
  /** Colour of the halo and of the ball in the list. */
  glow: string;
  halo: number;
  /** Fine relief added to maps that are too coarse for a close-up. */
  grain: number;
  /** Has a large map that is only fetched for a visit. */
  fine?: boolean;
  /** Of these there is one twice as fine again, for whoever stands close to it. */
  finest?: boolean;
  /** There is a map of how steep its ground is. */
  relief?: boolean;
  /** Water and ice shoot out of its south pole. */
  plume?: boolean;
  /** Has cities that shine at night, and polar lights. */
  lit?: boolean;
  /** Below 1 for pale planets, which would drown the text in front of them. */
  tone?: number;
  /** Inner and outer edge of the rings, in radii of the body. */
  rings?: [number, number];
  /** Diameter of the picture on the route in pixels, in the order of the real sizes. */
  dot: number;
  /** The moon that it goes around, where `planet` is that moon's planet; its orbit is then the one around the moon. */
  host?: string;
  /** From noon to noon; how the Sun turns is told with its other facts. */
  dayHours?: number;
  moons?: number;
  /** First visit, and the key of the spacecraft. */
  visit?: { year: number; craft: string };
  /** What it is, where that is not a planet. */
  kind?: 'star' | 'moon' | 'dwarf' | 'asteroid' | 'comet' | 'probe' | 'telescope' | 'station';
  /** Built by people: it has a model instead of a map. */
  craft?: Craft;
  /** Takes the place of an orbit that is not an ellipse. */
  way?: Way;
  /** Key of the planet that it goes around. */
  planet?: string;
  /** Always turns the same side to its star: the middle of its map. */
  locked?: boolean;
  /** Found in the sky only, not on the route below it. */
  minor?: boolean;
  star?: { surfaceC: number; ageYears: number; spinDays: number };
  /** Around the Sun, or around its planet: a, e, i, mean longitude, perihelion, node, and degrees per century (JPL, J2000). */
  orbit?: Orbit;
}

/**
 * From `data/bodies.json`, which the core reads as well. The orbits of planets are JPL's mean elements. Those of moons
 * are circles, except for Titan, fitted to a daily table from JPL Horizons for 2024 to 2031: at most 1.2 degrees off in
 * those years. Those of asteroids are JPL's of June 2026, good to about a degree for some years around it; that of the comet is of
 * December 2026, as Jupiter bends it a little on every round, and its radius is that of a ball with the same volume. The Moon's
 * holds mean values, for the facts, and the pole of Triton, which wanders with its orbit, is that of 2026; `moonAt` knows its place. Pluto is really tilted by 122 degrees; it is upright here,
 * as in the pictures of New Horizons.
 */
const TABLE = table as Body[];
export const BODIES = TABLE.filter((body) => !body.minor), MOONS = TABLE.filter((body) => body.kind === 'moon');
/** Only what a spacecraft has photographed from close by. */
export const MINOR = TABLE.filter((body) => body.minor && body.kind !== 'moon');
export const MOON = MOONS.find((body) => body.key === 'moon')!;

const byKey = new Map([...BODIES, ...MOONS, ...MINOR, ...CRAFTS].map((body) => [body.key, body]));
/** Nothing for points without a surface: Lilith and the nodes. */
export const bodyOf = (key: string) => byKey.get(key);
export const SUN = bodyOf('sun')!, EARTH = bodyOf('earth')!;

/** Mean distance in AU from what it goes around, and the time that takes in days. */
export const distanceOf = (body: Body) => body.orbit?.[0] ?? body.way?.at(Date.now()).length() ?? 0;
/** The planet of a moon; anything else stands for itself. */
export const planetOf = (body: Body) => (body.planet ? bodyOf(body.planet)! : body);
/** Everything that can be visited, from the Sun outwards; moons follow their planet. */
export const SOLAR = [...BODIES, ...MINOR, ...MOONS, ...CRAFTS].sort((a, b) => distanceOf(planetOf(a)) - distanceOf(planetOf(b)));
export const yearOf = (body: Body) => (body.orbit ? (360 * 36_525) / body.orbit[6] : (body.way?.days ?? 0));
/** How far a body has gone along its orbit between two times, as the share of a round that is measured along the drawn line. */
export const gone = ({ orbit }: Body, from: number, to: number) => (orbit ? (((anomaly(orbit, from) - anomaly(orbit, to)) / (2 * Math.PI)) % 1) : 0);

/** Place in AU around the Sun, good to a fraction of a degree, or around its planet. */
export const placeAt = (body: Body, time: number) => (body.orbit ? onOrbit(body.orbit, anomaly(body.orbit, time)) : (body.way?.at(time) ?? new Vector3()));

/** Where a body is on a date, and its orbit starting from there going backwards. */
export function track(body: Body, date: Date, steps = 720): { at: Vector3; path: Vector3[] } {
  if (body.way) { const path = body.way.path(date.getTime()); return { at: path[0], path }; }
  if (!body.orbit) return { at: new Vector3(), path: [] };
  const E = anomaly(body.orbit, date.getTime());
  const path = Array.from({ length: steps + 1 }, (_, n) => onOrbit(body.orbit!, E - (n / steps) * Math.PI * 2));
  return { at: path[0], path };
}
