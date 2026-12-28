import { Quaternion, Vector3 } from 'three';
import { smooth } from './curves';
import { core } from './wasm';

/** A desk in the memory of the core, on which numbers are laid down for it and picked up again. */
const DESK = 32, desk = core.ly_room(DESK * 8);
let view = new Float64Array(core.memory.buffer, desk, DESK);
function numbers() {
  // The memory moves when it grows.
  if (view.buffer !== core.memory.buffer) view = new Float64Array(core.memory.buffer, desk, DESK);
  return view;
}
/** The second half of the desk is for answers. */
const ANSWER = 24, answer = desk + ANSWER * 8;
const place = () => { const n = numbers(); return new Vector3(n[ANSWER], n[ANSWER + 1], n[ANSWER + 2]); };

export const distanceAt = core.ly_distance_at, placeOf = core.ly_place_of, closerBy = core.ly_closer_by;
/** The end of the journey, and how far away the camera is at each quarter of it, in AU. */
export const END = core.ly_end(), stopAt = core.ly_stop;

export type Orbit = [number, number, number, number, number, number, number];
export function anomaly(orbit: Orbit, time: number): number { numbers().set(orbit); return core.ly_orbit_anomaly(desk, time); }
/** Point of an orbit in AU, ecliptic axes with y north. */
export function onOrbit(orbit: Orbit, eccentric: number): Vector3 { numbers().set(orbit); core.ly_orbit_point(desk, eccentric, answer); return place(); }
/** The Moon's place around the Earth in AU. */
export function moonAt(time: number): Vector3 { core.ly_moon(time, answer); return place(); }

/** Display values from 0 to 1 of one of the 256 steps of the colour index. */
export function shade(step: number): [number, number, number] {
  core.ly_shade(step, answer);
  const [r, g, b] = new Float32Array(core.memory.buffer, answer, 3);
  return [r, g, b];
}

/** Unpacks the stars of one file, given the logarithms of the shortest and the longest distance. */
export function unpack(blob: Uint8Array, [low, high]: [number, number]) {
  const n = blob.length / 12, bytes = blob.length + n * 21 + 8, room = core.ly_room(bytes);
  const places = room, magnitudes = places + n * 12, hip = magnitudes + n * 4, shades = hip + n * 4, packed = shades + n;
  new Uint8Array(core.memory.buffer, packed, blob.length).set(blob);
  core.ly_stars(packed, blob.length, low, high, places, magnitudes, hip, shades);
  const { buffer } = core.memory;
  const stars = {
    places: new Float32Array(buffer, places, n * 3).slice(), magnitudes: new Float32Array(buffer, magnitudes, n).slice(),
    hip: new Uint32Array(buffer, hip, n).slice(), shades: new Uint8Array(buffer, shades, n).slice(),
  };
  core.ly_leave(room, bytes);
  return stars;
}

/** One end of a glide: what stands there, where the camera is as seen from it, and how the camera is turned. */
export interface End { at: Vector3; eye: Vector3; turn: Quaternion; size: number }
const flown = new FinalizationRegistry<number>((glide) => core.ly_glide_free(glide));

/** One movement of the camera from one body to another, in an arc around their planet or straight ahead; `core/src/glide.rs` tells how. */
export class Glide {
  readonly seconds: number;
  readonly eye = new Vector3();
  readonly turn = new Quaternion();
  /** Share of the turn of the head from the one to the other. */
  heed = 0;
  /** Distance of the camera from the nearer end. */
  away = 0;
  private readonly glide: number;

  /** `soon` turns the head early: between nebulae there is nothing to see behind the one that is left. */
  constructor(private readonly from: End, private readonly to: End, hub?: Vector3, private readonly soon = false) {
    const n = numbers();
    [from, to].forEach(({ at, eye, turn, size }, i) => n.set([...at.toArray(), ...eye.toArray(), ...turn.toArray(), size], i * 11));
    if (hub) n.set(hub.toArray(), 22);
    this.glide = core.ly_glide_new(desk, desk + 88, hub ? desk + 176 : 0);
    flown.register(this, this.glide);
    this.seconds = core.ly_glide_seconds(this.glide);
    this.go(0);
  }

  go(t: number) {
    core.ly_glide_at(this.glide, t, desk);
    const n = numbers();
    this.eye.fromArray(n);
    this.turn.fromArray(n, 3);
    [this.heed, this.away] = [n[7], n[8]];
    if (!this.soon) return;
    this.heed = smooth(0, 0.45, t);
    this.turn.slerpQuaternions(this.from.turn, this.to.turn, this.heed);
  }
}
