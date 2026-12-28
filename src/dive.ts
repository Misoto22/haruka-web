/** The way to a black hole, or from one: across thousands of light-years, down to something the size of a town. */
import { Quaternion, Vector3 } from 'three';
import type { End } from './core';
import { clamp, mix, smooth } from './curves';
import { facing } from './glide';

/** Where something is seen from: yaw and lift, in radians. */
interface Side { yaw: number; lift: number }
const sideOf = ({ x, y, z }: Vector3): Side => ({ yaw: Math.atan2(x, z), lift: Math.asin(clamp(y, -1, 1)) });
const wayOf = ({ yaw, lift }: Side, into: Vector3) => into.set(Math.cos(lift) * Math.sin(yaw), Math.sin(lift), Math.cos(lift) * Math.cos(yaw));
/** By the shorter way around, and never over the top: the horizon stays level. */
const turned = (a: Side, b: Side, t: number): Side => ({ yaw: a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * t, lift: mix(a.lift, b.lift, t) });

/** From 0 to 1, at an even pace between two points on the way. */
function through(t: number, [t0, y0]: [number, number], [t1, y1]: [number, number]) {
  const even = (y1 - y0) / (t1 - t0);
  if (t >= t0 && t <= t1) return y0 + (t - t0) * even;
  const [a, ya, va, b, yb, vb] = t < t0 ? [0, 0, 0, t0, y0, even] : [t1, y1, even, 1, 1, 0], wide = b - a, x = (t - a) / wide;
  return (1 + 2 * x) * (1 - x) ** 2 * ya + x * (1 - x) ** 2 * wide * va + x * x * (3 - 2 * x) * yb + x * x * (x - 1) * wide * vb;
}
/** From the edge of the Milky Way to among its stars, in parsecs; and how far out nothing of it is seen any more. */
const GALAXY = [70_000, 4_000], BEYOND = 300_000;
/** Closer together than this share of the distance from which the larger one is seen, one end is in the middle of the other. */
const NESTED = 0.01;

/**
 * The camera backs away from what it leaves while its head already turns, crosses the stars, and has its goal in view
 * for the whole second half: it comes down around it to the side from which it will be seen. A straight line at an even
 * pace would keep the goal a point for nearly all of the time, so the last bit of the way gets the most of it.
 */
export class Dive {
  readonly seconds: number;
  readonly eye = new Vector3();
  readonly turn = new Quaternion();
  heed = 0;
  away = 0;
  /** The nearer end, and the camera as seen from it. A place in parsecs from the Sun has too few digits for what is a few kilometres away. */
  anchor: Vector3;
  readonly beside = new Vector3();
  private readonly far: number;
  private readonly sides: { start: Side; back: Side; ahead: Side; end: Side };
  private readonly look = new Vector3();
  /** Whether the way leads into the Milky Way (1) or out of it (-1). */
  private readonly passes: number;
  /** Where one end lies in the middle of the other, as the pulsar does in its nebula: how the camera stands to that one at first and at last. The way then leads straight in or out. */
  private readonly nested: { at: Vector3; sides: [Side, Side]; looks: [Side, Side]; away: [number, number] } | null = null;

  constructor(private readonly from: End, private readonly to: End) {
    const start = from.at.clone().add(from.eye), way = to.at.clone().sub(start);
    this.far = Math.max(way.length(), 1e-30);
    way.divideScalar(this.far);
    const seen = new Vector3(0, 0, 1).applyQuaternion(from.turn);
    this.sides = { start: sideOf(seen), back: sideOf(way), ahead: sideOf(way.clone().negate()), end: sideOf(to.eye.clone().normalize()) };
    this.anchor = from.at;
    const inside = ({ at }: End) => at.length() < GALAXY[0];
    this.passes = this.far < BEYOND ? 0 : Number(inside(to)) - Number(inside(from));
    this.seconds = this.passes ? 5.4 : 4.6;
    const apart = from.at.distanceTo(to.at), inward = apart < from.eye.length() * NESTED;
    if (inward || apart < to.eye.length() * NESTED) {
      this.seconds = 3.9;
      const { at } = inward ? to : from, first = inward ? start.clone().sub(at) : from.eye.clone(), last = inward ? to.eye.clone() : to.at.clone().sub(at).add(to.eye), away: [number, number] = [first.length(), last.length()];
      this.nested = { at, away, sides: [sideOf(first.normalize()), sideOf(last.normalize())], looks: [sideOf(seen), this.sides.end] };
    }
    this.go(0);
  }

  /** The logarithm of the distance falls slowly at both ends; all the empty space is crossed in between. A whole galaxy on the way would be over in three pictures, so it is passed at a pace at which it can be seen. */
  private pace(t: number, whole: number) {
    const { passes, far } = this, first = Math.min(1.2, whole * 0.2), last = Math.min(3, whole * 0.4), most = whole - first - last;
    const middle = clamp((t - 0.06) / (passes ? 0.68 : 0.56)), fall = clamp((t - 0.3) / 0.7);
    let rush = middle ** 3 * (middle * (middle * 6 - 15) + 10);
    if (passes) {
      const low = Math.log(this.from.eye.length() / far), [edge, among] = GALAXY.map((away) => (Math.log(far / away) * passes - low - first) / most);
      rush = passes > 0 ? through(middle, [0.42, edge], [0.74, among]) : through(middle, [0.26, among], [0.58, edge]);
    }
    return first * smooth(0, 0.4, t) + most * rush + last * (1 - (1 - fall) ** 3) * smooth(0, 0.3, fall);
  }

  go(t: number) {
    const { far, from, to, sides, look, nested } = this;
    if (nested) {
      // The picture of the larger one fills the view and fades within a few powers of e, so those get their time; the rest is empty.
      const [first, last] = nested.away, into = last < first, at = into ? t : 1 - t, slow = Math.min(0.4, 3 / Math.abs(Math.log(first / last)));
      const deep = slow * smooth(0, 0.46, at) + (1 - slow) * (1 - (1 - smooth(0.34, 1, at)) ** 1.5), way = into ? deep : 1 - deep;
      this.heed = smooth(0.1, 0.9, t);
      this.away = Math.exp(mix(Math.log(first), Math.log(last), way));
      this.anchor = nested.at;
      wayOf(turned(nested.sides[0], nested.sides[1], this.heed), this.beside).multiplyScalar(this.away);
      this.turn.copy(facing(wayOf(turned(nested.looks[0], nested.looks[1], this.heed), look)));
      this.eye.copy(this.anchor).add(this.beside);
      return;
    }
    const a = from.eye.length(), b = to.eye.length();
    const low = Math.log(a / (far + b)), high = Math.log((far + a) / b), e = Math.exp(low + this.pace(t, high - low));
    // From each end by itself, so that both keep all their digits.
    const left = a + Math.max(0, (e * (far + b) - a) / (1 + e)), ahead = t >= 1 ? b : b + Math.max(0, (far + a - e * b) / (1 + e));
    // Whoever leaves the Milky Way looks back at it for a while.
    // Into the Milky Way the middle of the way is passed early: by then the camera has to stand opposite to its goal.
    const across = this.passes > 0 ? 0.22 : 0.34, backs = turned(sides.start, sides.back, smooth(across * 0.3, across, t));
    this.heed = this.passes < 0 ? smooth(0.36, 0.68, t) : smooth(0.05, 0.47, t);
    const goal = turned(sides.ahead, sides.end, smooth(0.5, 1, t));
    wayOf(turned(this.passes < 0 ? backs : sides.start, goal, this.heed), look);
    this.turn.copy(facing(look));
    const near = t < across || left < ahead;
    this.anchor = near ? from.at : to.at;
    if (near) wayOf(backs, this.beside).multiplyScalar(left);
    else wayOf(goal, this.beside).multiplyScalar(ahead);
    this.eye.copy(this.anchor).add(this.beside);
    this.away = (left ** -4 + ahead ** -4) ** -0.25;
  }
}
