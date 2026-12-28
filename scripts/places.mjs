/**
 * Compares where the page puts the bodies of the solar system with JPL Horizons, on a few dates, and the ways of probes past planets and around them.
 *
 *     pnpm places
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

const DATES = ['2024-07-01', '2026-12-24', '2030-01-01'];
/** Number at JPL, what it goes around, the degrees it may be off, and whether JPL knows its future for only a short time. */
const BODIES = {
  mercury: ['199', 10, 0.1], venus: ['299', 10, 0.1], earth: ['399', 10, 0.1], mars: ['499', 10, 0.1], jupiter: ['599', 10, 0.2],
  saturn: ['699', 10, 0.2], uranus: ['799', 10, 0.1], neptune: ['899', 10, 0.1], pluto: ['999', 10, 0.1],
  moon: ['301', 399, 0.4], io: ['501', 599, 1.2], europa: ['502', 599, 1.2], ganymede: ['503', 599, 1.2], callisto: ['504', 599, 1.2],
  enceladus: ['602', 699, 1.2], titan: ['606', 699, 1.2], triton: ['801', 899, 1.5],
  vesta: ['4;', 10, 1], ceres: ['1;', 10, 1], c67p: ['DES=67P;CAP;NOFRAG', 10, 1],
  voyager1: ['-31', 10, 0.1], voyager2: ['-32', 10, 0.1], pioneer10: ['-23', 10, 0.1], pioneer11: ['-24', 10, 0.1], newHorizons: ['-98', 10, 0.1],
};
/** Horizons counts in dynamical time, which is ahead of universal time by so many milliseconds. */
const AHEAD = 69_184;

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
// The page fetches its core, and here is no page.
const web = globalThis.fetch;
globalThis.fetch = (at, ...rest) => (at === '/src/core.wasm' ? new Response(readFileSync('src/core.wasm')) : web(at, ...rest));
const { bodyOf } = await server.ssrLoadModule('/src/bodies.ts');
const { besideAt } = await server.ssrLoadModule('/src/moving.ts');

async function known([command, center], tries = 4, days = DATES) {
  const query = {
    format: 'text', COMMAND: `'${command}'`, CENTER: `'500@${center}'`, EPHEM_TYPE: 'VECTORS', TLIST: days.map((date) => `'${date}'`).join(','),
    REF_PLANE: 'ECLIPTIC', OUT_UNITS: 'AU-D', VEC_TABLE: '1', CSV_FORMAT: 'YES', OBJ_DATA: 'NO',
  };
  const text = await (await fetch(`https://ssd.jpl.nasa.gov/api/horizons.api?${new URLSearchParams(query)}`)).text();
  const table = text.split('$$SOE')[1]?.split('$$EOE')[0];
  if (!table) {
    // It turns away whoever asks too often.
    if (tries < 2) throw new Error(text.slice(0, 400));
    await new Promise((done) => setTimeout(done, 3000));
    return known([command, center], tries - 1, days);
  }
  return table.trim().split('\n').map((row) => row.split(',').slice(2, 5).map(Number));
}

let wrong = 0;
const queue = Object.entries(BODIES);
await Promise.all(Array.from({ length: 2 }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [key, row] = next, places = await known(row);
    const off = places.map(([x, y, z], i) => {
      const ours = besideAt(bodyOf(key), Date.parse(`${DATES[i]}T00:00:00Z`) - AHEAD), away = Math.hypot(x, y, z), length = ours.length();
      return { angle: (Math.acos(Math.min(1, (ours.x * x + ours.y * z - ours.z * y) / away / length)) * 180) / Math.PI, share: Math.abs(length / away - 1) * 100 };
    });
    const bad = off.some(({ angle, share }) => angle > row[2] || share > 1);
    wrong += Number(bad);
    console.log(`${bad ? 'OFF' : 'ok '} ${key.padEnd(12)}${off.map(({ angle, share }) => `${angle.toFixed(3).padStart(8)}° ${share.toFixed(2)} %`).join('   ')}`);
  }
}));
/** Number at JPL of every probe whose passes are told, and of the planets. */
const PROBES = {
  pioneer10: -23, pioneer11: -24, voyager1: -31, voyager2: -32, newHorizons: -98, junoProbe: -61, parker: -96, messenger: -236, galileo: -77, cassini: -82, dawn: -203,
};
const PLANETS = { mercury: 199, venus: 299, earth: 399, mars: 499, jupiter: 599, saturn: 699, uranus: 799, neptune: 899, pluto: 999 };
const { loadFlights, passAt, passedAt, endOf } = await server.ssrLoadModule('/src/flights.ts');
await loadFlights();
/** So many places are compared on each way, and they may be off by such a share of the distance from the planet. */
const TIMES = 9, LOOSE = 0.004;
/** The tables count in dynamical time, like Horizons. */
const julian = (time) => time / 86_400_000 + 2_440_587.5;
let caught = 0;
const passes = Object.keys(PROBES).flatMap((key) => {
  const body = bodyOf(key), found = new Set(body.craft.stops.map(([, day]) => passAt(body, Date.parse(`${day}T12:00Z`))).filter(Boolean));
  return [...found].map((pass) => [key, pass]);
});
await Promise.all(Array.from({ length: 2 }, async () => {
  for (let next = passes.shift(); next; next = passes.shift()) {
    const [key, pass] = next, from = pass.at - pass.half * 0.98, to = pass.caught ? endOf(pass) : pass.at + pass.half * 0.98;
    const times = [pass.at, ...Array.from({ length: TIMES }, (_, i) => from + ((to - from) * (i + 0.5)) / TIMES)].sort((a, b) => a - b);
    const places = await known([PROBES[key], PLANETS[pass.planet.key]], 4, times.map((time) => julian(time).toFixed(7)));
    const off = Math.max(...places.map(([x, y, z], i) => { const ours = passedAt(pass, times[i]); return Math.hypot(ours.x - x, ours.y - z, ours.z + y) / Math.hypot(x, y, z); }));
    // What was caught has to come back.
    const bad = places.length !== times.length || off > LOOSE || (pass.caught && passedAt(pass, endOf(pass)).length() > pass.caught.top.at.length() / 5);
    caught += Number(!!pass.caught);
    wrong += Number(bad);
    console.log(`${bad ? 'OFF' : 'ok '} ${key.padEnd(12)}${pass.caught ? 'caught by' : 'past'} ${pass.planet.key} ${new Date(pass.at).toISOString().slice(0, 10)}   ${(off * 100).toFixed(2)} %`);
  }
}));
if (caught !== 4) { wrong++; console.log(`OFF ${caught} probes are caught instead of 4`); }
/** The poles of the planets, from the angle between the axis of the globe and the way of a moon that goes around over the equator. */
for (const [planet, moon] of [['jupiter', 'io'], ['saturn', 'titan']]) {
  const [lon, lat] = bodyOf(planet).pole.map((v) => (v * Math.PI) / 180), [, , i, , , node] = bodyOf(moon).orbit.map((v) => (v * Math.PI) / 180);
  const dot = Math.cos(lat) * Math.cos(lon) * Math.sin(i) * Math.sin(node) - Math.cos(lat) * Math.sin(lon) * Math.sin(i) * Math.cos(node) + Math.sin(lat) * Math.cos(i);
  const angle = (Math.acos(Math.min(1, dot)) * 180) / Math.PI, bad = angle > 1;
  wrong += Number(bad);
  console.log(`${bad ? 'OFF' : 'ok '} ${moon} goes around over the equator of ${planet}, off by ${angle.toFixed(2)}°`);
}
await server.close();
console.log(wrong ? `${wrong} are off` : 'all in place');
process.exit(wrong ? 1 : 0);
