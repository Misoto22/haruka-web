import { Vector3 } from 'three';
import type { Body } from './bodies';
import data from './crafts.json';
import { AU_KM, centuries, daysAt } from './units';

/** A way that is not an ellipse. Places are in AU around the Sun or the planet, ecliptic axes with y north. */
export interface Way {
  at(time: number): Vector3;
  /** From where it is on a date, going backwards. */
  path(time: number): Vector3[];
  /** The places between which it flies evenly, with their days, up to a date. */
  table?(time: number): { days: number[]; points: Vector3[] };
  /** Days for one time around, where it goes around. */
  days?: number;
}

export interface Craft {
  /** Its model, a file in `public/crafts/`; twins share one. */
  file: string;
  /** Middle of the hull in the model, without long booms; how much around it should be in view; metres in one unit; whether the file holds its mirror image. */
  view: { middle: [number, number, number]; reach: number; metres: number; mirrored?: boolean };
  /** How it is turned at first, around the vertical and towards the viewer, in radians. */
  pose: [number, number];
  /** Keeps one side to the Sun, which stands behind it: it only sways instead of turning. */
  faces?: boolean;
  launched: string;
  /** What carried it up; for the station, its first part. */
  rocket: string;
  /** The space agencies it belongs to, the leading one first. */
  agencies: string[];
  /** What a probe passed on its way, with the day in universal time. */
  stops?: [key: string, day: string, speed?: number][];
  /** Year of its last signal, for those that fell silent. */
  lost?: number;
  /** Day on which its work ended. */
  ended?: string;
  /** Month that its orbit is from, where it is not the one of today. */
  then?: string;
  /** Has a second model with every detail, `<file>-fine`, for whoever comes close; how many times nearer that is than the close-up. */
  fine?: number;
  /** Left out where the model was built for this page. */
  source?: string;
}

const RAD = Math.PI / 180;
/** From the ecliptic's own axes to those of the scene. */
const scene = ([x, y, z]: number[]) => new Vector3(x, z, -y);

/** Between two places of the table a probe flies evenly; after the last one, its last known speed carries it on. */
function outward({ epoch, at, speed, way }: { epoch: number; at: number[]; speed: number[]; way: number[][] }): Way {
  const last = scene(at), pace = scene(speed), days = way.map(([day]) => day), points = way.map(([, ...place]) => scene(place));
  const where = (time: number) => {
    const day = daysAt(time);
    if (day >= epoch) return last.clone().addScaledVector(pace, day - epoch);
    let i = 0, end = days.length - 2;
    while (i < end) { const half = (i + end + 1) >> 1; if (days[half] < day) i = half; else end = half - 1; }
    return points[i].clone().lerp(points[i + 1], Math.min(1, Math.max(0, (day - days[i]) / (days[i + 1] - days[i]))));
  };
  return { at: where, path: (time) => [where(time), ...[...points].reverse()], table: (time) => ({ days: [...days, daysAt(time)], points: [...points, where(time)] }) };
}

/** The same from days and places alone. */
export function through(way: number[][]): Way {
  const [[before, ...from], [epoch, ...at]] = way.slice(-2);
  return outward({ epoch, at, speed: at.map((v, i) => (v - from[i]) / (epoch - before)), way });
}

/** In kilometres, degrees, and days since J2000. */
export type Low = Record<'km' | 'i' | 'node' | 'nodeRate' | 'along' | 'rate' | 'epoch', number>;
/** Tilt of the Earth's axis at J2000. */
const TILT = 23.4393 * RAD;
/** Close around the Earth. The orbit is right; the place on it is only a guess once the numbers are some weeks old, so `live.ts` may change them. */
function low(now: Low): Way {
  const point = (time: number, back: number) => {
    const { km, i, node, nodeRate, along, rate, epoch } = now, days = daysAt(time) - epoch;
    const u = ((along + rate * days) % 360) * RAD - back, o = (node + nodeRate * days) * RAD, c = Math.cos(i * RAD);
    const x = Math.cos(o) * Math.cos(u) - Math.sin(o) * Math.sin(u) * c, y = Math.sin(o) * Math.cos(u) + Math.cos(o) * Math.sin(u) * c, z = Math.sin(u) * Math.sin(i * RAD);
    return scene([x, y * Math.cos(TILT) + z * Math.sin(TILT), z * Math.cos(TILT) - y * Math.sin(TILT)]).multiplyScalar(km / AU_KM);
  };
  const steps = 240;
  return {
    at: (time) => point(time, 0), get days() { return 360 / now.rate; },
    path: (time) => Array.from({ length: steps + 1 }, (_, n) => point(time, (n / steps) * 2 * Math.PI)),
  };
}

/** Webb loops around a point behind the Earth. The table turns with the Earth; after its end the last loops repeat. */
/** Where the Earth stands around the Sun, in radians. */
export const earthTurn = (time: number) => {
  const T = centuries(time), m = (357.53 + 35999.05 * T) * RAD;
  return (100.4646 + 35999.3724 * T + 1.915 * Math.sin(m) + 0.02 * Math.sin(2 * m)) * RAD;
};
/** From what lies away from the Sun, along the Earth's way and above it. */
export const turned = ([out, on, up]: number[], time: number) => {
  const l = earthTurn(time);
  return scene([out * Math.cos(l) - on * Math.sin(l), out * Math.sin(l) + on * Math.cos(l), up]);
};
function behind({ epoch, step, path }: { epoch: number; step: number; path: number[][] }): Way {
  /** Two loops, which come close to a year. */
  const YEAR = Math.round(365.25 / step), end = path.length - 1;
  const place = (days: number) => {
    let n = Math.max(0, (days - epoch) / step);
    if (n >= end) n = end - YEAR + ((n - end) % YEAR);
    const i = Math.min(end - 1, Math.floor(n)), part = n - i;
    return path[i].map((v, k) => v + (path[i + 1][k] - v) * part);
  };
  const LOOP = 180;
  return {
    at: (time) => turned(place(daysAt(time)), time),
    path: (time) => Array.from({ length: LOOP + 1 }, (_, n) => turned(place(Math.max(epoch, daysAt(time)) + LOOP - n), time)).reverse(),
  };
}

const NASA = 'https://github.com/nasa/NASA-3D-Resources/tree/master/3D%20Models/';
const NEW_HORIZONS = 'https://science.nasa.gov/resource/new-horizons-3d-model/';
/** What NASA calls the model; in its collection, the name of the folder. */
export const titleOf = (source: string) => (source === NEW_HORIZONS ? 'New Horizons 3D Model' : decodeURIComponent(source.slice(NASA.length)));
const craft = (key: string, latin: string, kind: Body['kind'], planet: string | undefined, course: Pick<Body, 'orbit' | 'way' | 'host'>, about: Craft): Body => ({
  key, latin, kind, planet, ...course, craft: about, minor: true, radiusKm: (about.view.reach * about.view.metres) / 1000,
  tilt: 0, glow: '#cfe4ff', halo: 0, grain: 0, dot: 26,
});
const { probes, orbits, low: near, webb } = data;
const ellipse = (all: number[]) => ({ orbit: all as Body['orbit'] });
const VOYAGER = { file: 'voyager', view: { middle: [0, 0.4, 1.4], reach: 5.6, metres: 1 }, pose: [0.9, 0.35], source: `${NASA}Voyager%20Probe%20(B)` } satisfies Partial<Craft>;
const PIONEER = { file: 'pioneer', view: { middle: [0, 0, 0], reach: 2.9, metres: 1 }, pose: [0.6, 0.3], source: `${NASA}Pioneer%2010` } satisfies Partial<Craft>;

/** Around the planet, the Moon or Ceres, as in `elements` of `scripts/orbiters/recorded.py`; those of Magellan and Viking 1 come from NASA's navigation files (NAIF). */
const WORKING = {
  lro: [1.222e-5, 0.01418405, 82.85621502, 132.21163841, 175.29333213, 13.51811383, 161995489.08653566],
  messenger: [6.803e-5, 0.72727231, 87.61001023, 275.32224947, 112.85988356, 359.86604272, 26138938.75661925],
  magellan: [6.969e-5, 0.39258319, 84.26426308, 239.604121, 111.46589319, 301.00512818, 96817717.14182845],
  viking1: [0.00013657, 0.76006094, 56.82024762, 11.51461151, 67.80375081, 46.23257703, 12814092.03675049],
  galileo: [0.02616057, 0.83082229, 2.32218773, 277.76523061, 151.26860528, 348.09198677, 262865.08910607],
  cassini: [0.01487314, 0.85253909, 27.74403732, 138.38174913, 328.80427687, 168.98741877, 335531.06802786],
  dawn: [1.299e-5, 0.00285486, 82.17357221, 83.58051284, 116.59645835, 282.71169422, 16694643.221],
};

/** From the Earth outwards. */
export const CRAFTS: Body[] = [
  craft('iss', 'International Space Station', 'station', 'earth', { way: low(near.iss) }, {
    file: 'iss', view: { middle: [0, -0.5, 0], reach: 5.6, metres: 10.8, mirrored: true }, pose: [-0.65, 0.3], fine: 40, launched: '1998-11-20', rocket: 'Proton-K', agencies: ['NASA', 'Roscosmos', 'ESA', 'JAXA', 'CSA'], source: `${NASA}International%20Space%20Station%20(ISS)%20(D)%20(IGOAL)`,
  }),
  craft('hubble', 'Hubble Space Telescope', 'telescope', 'earth', { way: low(near.hubble) }, {
    file: 'hubble', view: { middle: [0, 0, 0], reach: 330, metres: 0.0251 }, pose: [0.5, 0.5], launched: '1990-04-24', rocket: 'Space Shuttle Discovery', agencies: ['NASA', 'ESA'], source: `${NASA}Hubble%20Space%20Telescope%20(A)`,
  }),
  craft('chandra', 'Chandra X-ray Observatory', 'telescope', 'earth', ellipse(orbits.chandra), {
    file: 'chandra', view: { middle: [2.5, 0, 0], reach: 9.5, metres: 1 }, pose: [0.7, 0.35], launched: '1999-07-23', rocket: 'Space Shuttle Columbia', agencies: ['NASA'], source: `${NASA}Chandra%20X-ray%20Observatory`,
  }),
  craft('webb', 'James Webb Space Telescope', 'telescope', 'earth', { way: behind(webb) }, {
    file: 'webb', view: { middle: [0, 2.6, 0], reach: 11.5, metres: 1 }, pose: [-0.6, 0.3], launched: '2021-12-25', rocket: 'Ariane 5', agencies: ['NASA', 'ESA', 'CSA'], source: `${NASA}James%20Webb%20Space%20Telescope%20(B)`,
  }),
  craft('lro', 'Lunar Reconnaissance Orbiter', 'probe', 'earth', { ...ellipse(WORKING.lro), host: 'moon' }, {
    file: 'lro', view: { middle: [0.9, 0.1, -0.5], reach: 3.6, metres: 1.05 }, pose: [0.7, 0.35], launched: '2009-06-18', rocket: 'Atlas V', agencies: ['NASA'], source: `${NASA}Lunar%20Reconnaissance%20Orbiter%20(B)`,
  }),
  craft('parker', 'Parker Solar Probe', 'probe', undefined, ellipse(orbits.parker), {
    file: 'parker', view: { middle: [0, 0, 0.4], reach: 3, metres: 1 }, pose: [-2.3, 0.3], faces: true, launched: '2018-08-12', rocket: 'Delta IV Heavy', agencies: ['NASA'], stops: [['venus', '2018-10-03'], ['first', '2018-11-06', 95.3], ['lastVenus', '2024-11-06'], ['closest', '2024-12-24', 190.8]], source: `${NASA}Parker%20Solar%20Probe`,
  }),
  craft('messenger', 'MESSENGER', 'probe', 'mercury', ellipse(WORKING.messenger), {
    file: 'messenger', view: { middle: [-0.5, 0, 0], reach: 3.6, metres: 1 }, pose: [-0.6, 0.35], launched: '2004-08-03', rocket: 'Delta II', agencies: ['NASA'], ended: '2015-04-30', then: '2011-04',
    stops: [['earth', '2005-08-02'], ['venus', '2006-10-24'], ['venus2', '2007-06-05'], ['mercury', '2008-01-14'], ['orbit', '2011-03-18']], source: `${NASA}MErcury%20Surface%2C%20Space%20ENvironment%2C%20GEochemistry%2C%20and%20Ranging%20(MESSENGER)`,
  }),
  craft('magellan', 'Magellan', 'probe', 'venus', ellipse(WORKING.magellan), {
    file: 'magellan', view: { middle: [0, 0.4, 0], reach: 4.6, metres: 1 }, pose: [0.6, 0.3], launched: '1989-05-04', rocket: 'Space Shuttle Atlantis', agencies: ['NASA'], ended: '1994-10-12', then: '1991-01',
    stops: [['venus', '1990-08-10']], source: `${NASA}Magellan`,
  }),
  craft('viking1', 'Viking 1', 'probe', 'mars', ellipse(WORKING.viking1), {
    file: 'viking1', view: { middle: [0, 0.7, 0], reach: 4.4, metres: 1 }, pose: [0.5, 0.4], launched: '1975-08-20', rocket: 'Titan IIIE', agencies: ['NASA'], ended: '1980-08-17', then: '1976-07',
    stops: [['mars', '1976-06-19'], ['landing', '1976-07-20']],
  }),
  craft('dawn', 'Dawn', 'probe', 'ceres', ellipse(WORKING.dawn), {
    file: 'dawn', view: { middle: [0, 0, 0], reach: 8, metres: 1 }, pose: [0.5, 0.35], launched: '2007-09-27', rocket: 'Delta II', agencies: ['NASA'], ended: '2018-11-01', then: '2015-09',
    stops: [['mars', '2009-02-17'], ['vesta', '2011-07-16'], ['leaves', '2012-09-05'], ['ceres', '2015-03-06']], source: `${NASA}Dawn`,
  }),
  craft('galileo', 'Galileo', 'probe', 'jupiter', ellipse(WORKING.galileo), {
    file: 'galileo', view: { middle: [0, -5, -5], reach: 90, metres: 0.059 }, pose: [0.6, 0.35], launched: '1989-10-18', rocket: 'Space Shuttle Atlantis', agencies: ['NASA'], ended: '2003-09-21', then: '1997-06',
    stops: [['venus', '1990-02-10'], ['earth', '1990-12-08'], ['gaspra', '1991-10-29'], ['earth2', '1992-12-08'], ['ida', '1993-08-28'], ['jupiter', '1995-12-08']], source: `${NASA}Galileo`,
  }),
  craft('junoProbe', 'Juno', 'probe', 'jupiter', ellipse(orbits.junoProbe), {
    file: 'juno', view: { middle: [0.6, 0, 0], reach: 8.5, metres: 1 }, pose: [0.4, 0.6], launched: '2011-08-05', rocket: 'Atlas V', agencies: ['NASA'], stops: [['engine', '2012-08-30'], ['earth', '2013-10-09'], ['jupiter', '2016-07-05']], source: `${NASA}Juno%20(A)`,
  }),
  craft('cassini', 'Cassini', 'probe', 'saturn', ellipse(WORKING.cassini), {
    file: 'cassini', view: { middle: [0, 0, -0.8], reach: 5, metres: 1 }, pose: [0.7, 0.35], launched: '1997-10-15', rocket: 'Titan IVB', agencies: ['NASA', 'ESA', 'ASI'], ended: '2017-09-15', then: '2006-07',
    stops: [['venus', '1998-04-26'], ['venus2', '1999-06-24'], ['earth', '1999-08-18'], ['jupiter', '2000-12-30'], ['saturn', '2004-07-01'], ['titan', '2005-01-14']], source: `${NASA}Cassini-Huygens%20(A)`,
  }),
  craft('newHorizons', 'New Horizons', 'probe', undefined, { way: outward(probes.newHorizons) }, {
    file: 'newHorizons', view: { middle: [0, 0.4, 0.3], reach: 2, metres: 1 }, pose: [0.7, 0.35], launched: '2006-01-19', rocket: 'Atlas V', agencies: ['NASA'], stops: [['jupiter', '2007-02-28'], ['pluto', '2015-07-14'], ['turn', '2015-11-04'], ['arrokoth', '2019-01-01']], source: NEW_HORIZONS,
  }),
  craft('pioneer11', 'Pioneer 11', 'probe', undefined, { way: outward(probes.pioneer11) }, { ...PIONEER, pose: [2.5, 0.5], launched: '1973-04-06', rocket: 'Atlas-Centaur', agencies: ['NASA'], stops: [['jupiter', '1974-12-03'], ['saturn', '1979-09-01'], ['lost', '1995-09-30']], lost: 1995 }),
  craft('voyager2', 'Voyager 2', 'probe', undefined, { way: outward(probes.voyager2) }, { ...VOYAGER, pose: [-1.1, 0.5], launched: '1977-08-20', rocket: 'Titan IIIE', agencies: ['NASA'], stops: [['jupiter', '1979-07-09'], ['saturn', '1981-08-26'], ['uranus', '1986-01-24'], ['turn', '1986-02-14'], ['neptune', '1989-08-25'], ['shock', '2007-08-30'], ['edge', '2018-11-05']] }),
  craft('pioneer10', 'Pioneer 10', 'probe', undefined, { way: outward(probes.pioneer10) }, { ...PIONEER, launched: '1972-03-03', rocket: 'Atlas-Centaur', agencies: ['NASA'], stops: [['jupiter', '1973-12-04'], ['neptuneOrbit', '1983-06-13'], ['lost', '2003-01-23']], lost: 2003 }),
  craft('voyager1', 'Voyager 1', 'probe', undefined, { way: outward(probes.voyager1) }, { ...VOYAGER, launched: '1977-09-05', rocket: 'Titan IIIE', agencies: ['NASA'], stops: [['jupiter', '1979-03-05'], ['saturn', '1980-11-12'], ['shock', '2004-12-16'], ['edge', '2012-08-25'], ['lightDay', '2026-11-18']] }),
];
