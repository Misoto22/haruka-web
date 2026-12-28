import url from './core.wasm?url';

/** What the page has in common with the Mac screen saver and the Apple TV app; written in Rust, in `core/`. */
interface Core {
  memory: WebAssembly.Memory;
  ly_room(bytes: number): number;
  ly_leave(room: number, bytes: number): void;
  ly_distance_at(place: number, closest: number): number;
  ly_place_of(distance: number, closest: number): number;
  ly_closer_by(factor: number, closest: number): number;
  ly_stop(quarter: number): number;
  ly_end(): number;
  ly_orbit_anomaly(elements: number, time: number): number;
  ly_orbit_point(elements: number, eccentric: number, out: number): void;
  ly_moon(time: number, out: number): void;
  ly_stars(blob: number, bytes: number, low: number, high: number, places: number, magnitudes: number, numbers: number, shades: number): void;
  ly_shade(step: number, out: number): void;
  ly_glide_new(from: number, to: number, hub: number): number;
  ly_glide_seconds(glide: number): number;
  ly_glide_at(glide: number, t: number, out: number): void;
  ly_glide_free(glide: number): void;
}

/** Old browsers get the same program as JavaScript instead (`scripts/old.mjs`). */
export const core = await (async () => {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`core.wasm: ${answer.status}`);
  return (await WebAssembly.instantiate(await answer.arrayBuffer())).instance.exports as unknown as Core;
})();
