import { Matrix4, Quaternion, Vector3 } from 'three';
import type { End } from './core';
import { ease, mix, smooth } from './curves';

export { Glide } from './core';

const HOME = new Vector3(), Y = new Vector3(0, 1, 0);
export const facing = (toward: Vector3, up = Y) => new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(toward, HOME, up));

/** The most by which something shrinks on its way out of the picture. */
const SHRINKS = 1500;

/**
 * The way from a planet to its moon, back, or from one moon to the next, told with the planet in the picture throughout.
 * A real camera would have to pass the moon and turn round, or draw far back. Here the planet moves from its place in one
 * view to its place in the other, while the moon grows out of a point, or shrinks to one, in front of it.
 */
export class Relay {
  readonly seconds: number;
  readonly eye = new Vector3();
  readonly turn = new Quaternion();
  heed = 0;
  /** Distance of the camera from what is in front of the planet. */
  away = 0;
  /** Distance to where it goes, for the words. */
  left = 0;
  /** Whether what it goes to is in front already, and how far that has come out of its point. */
  arriving = false;
  grown = 1;
  private readonly start: number;
  private readonly back: number;

  constructor(private readonly from: End, private readonly to: End, private readonly planet: 'from' | 'to' | null) {
    this.start = from.at.clone().add(from.eye).distanceTo(to.at);
    this.back = to.at.clone().add(to.eye).distanceTo(from.at);
    this.seconds = planet ? 3.4 : 4.6;
    this.go(0);
  }

  go(t: number) {
    const { from, to, planet, start, back } = this, a = from.eye.length(), b = to.eye.length();
    const between = (x: number, y: number, part: number) => Math.exp(mix(Math.log(x), Math.log(y), part));
    this.heed = ease(t);
    this.turn.slerpQuaternions(from.turn, to.turn, this.heed);
    this.left = between(start, b, this.heed);
    this.arriving = planet === 'from' || (!planet && t >= 0.5);
    const part = planet ? this.heed : t < 0.5 ? 4 * t * t : 1 - 4 * (1 - t) ** 2;
    this.grown = planet ? smooth(0, 0.15, this.arriving ? t : 1 - t) : smooth(0, 0.12, Math.abs(t - 0.5));
    this.away = this.arriving ? between(Math.min(start, b * SHRINKS), b, part) : between(a, Math.min(back, a * SHRINKS), part);
    if (t >= 1) { this.eye.copy(to.at).add(to.eye); this.away = b; return; }
    this.eye.set(0, 0, 1).applyQuaternion(this.turn).multiplyScalar(this.away).add((this.arriving ? to : from).at);
  }
}
