/**
 * Compares where the page puts the bodies of the solar system with JPL Horizons, on a few dates.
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
  titan: ['606', 699, 1.2], triton: ['801', 899, 1.5],
  vesta: ['4;', 10, 1], ceres: ['1;', 10, 1],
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

async function known([command, center], tries = 4) {
  const query = {
    format: 'text', COMMAND: `'${command}'`, CENTER: `'500@${center}'`, EPHEM_TYPE: 'VECTORS', TLIST: DATES.map((date) => `'${date}'`).join(','),
    REF_PLANE: 'ECLIPTIC', OUT_UNITS: 'AU-D', VEC_TABLE: '1', CSV_FORMAT: 'YES', OBJ_DATA: 'NO',
  };
  const text = await (await fetch(`https://ssd.jpl.nasa.gov/api/horizons.api?${new URLSearchParams(query)}`)).text();
  const table = text.split('$$SOE')[1]?.split('$$EOE')[0];
  if (!table) {
    // It turns away whoever asks too often.
    if (tries < 2) throw new Error(text.slice(0, 400));
    await new Promise((done) => setTimeout(done, 3000));
    return known([command, center], tries - 1);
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
await server.close();
console.log(wrong ? `${wrong} are off` : 'all in place');
process.exit(wrong ? 1 : 0);
