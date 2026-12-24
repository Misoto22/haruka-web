import { Vector3 } from 'three';
import { moonAt } from './core';
import { smooth } from './curves';
import { DAY, MOON, gone, placeAt, track, yearOf, type Body } from './bodies';

/** The way of a moon around its planet in AU, from where it is on a date going backwards. */
export function moonTrack(body: Body, date: Date, steps = 360): Vector3[] {
  if (body !== MOON) return track(body, date, steps).path;
  const time = date.getTime(), month = yearOf(MOON) * DAY;
  const path = Array.from({ length: steps + 1 }, (_, n) => moonAt(time - (n / steps) * month));
  // No two of its rounds are quite the same. The far end of the line is bent to meet the Moon, so that the ring closes.
  const gap = path[0].clone().sub(path[steps]);
  return path.map((at, n) => at.addScaledVector(gap, smooth(0.7, 1, n / steps)));
}

/** Place of a moon or a spacecraft beside its planet, in AU; the time of the moon that it goes around may run at another pace. */
export const besideAt = (body: Body, time: number, hosts = time) => (body === MOON ? moonAt(time) : body.host ? moonAt(hosts).add(placeAt(body, time)) : placeAt(body, time));

/** Seconds of the picture in which the fastest one goes around once. */
const ROUND = { moons: 40, crafts: 60 };
/**
 * Runs the time of moons and spacecraft ahead, or nobody would see them move. All moons of a planet run equally fast,
 * and so do all its spacecraft, so that each keeps its true speed beside the others.
 */
export class Circling {
  private planet: Body | null = null;
  private readonly time = { moons: 0, crafts: 0 };
  private speed = 0;
  /** Milliseconds of its own time in one second of the picture, by planet. */
  private readonly pace = new Map<string, { moons: number; crafts: number }>();

  constructor(bodies: Body[]) {
    for (const { planet } of bodies) {
      const fastest = (wanted: 'moons' | 'crafts') => {
        const periods = bodies.filter((b) => b.planet === planet && this.kindOf(b) === wanted).map((b) => this.period(b)).filter(Boolean);
        return periods.length ? Math.min(...periods) / ROUND[wanted] : 0;
      };
      this.pace.set(planet!, { moons: fastest('moons'), crafts: fastest('crafts') });
    }
  }

  private kindOf(body: Body): 'moons' | 'crafts' { return body.craft ? 'crafts' : 'moons'; }
  /** In milliseconds; 0 for one that keeps its place beside the planet. */
  private period(body: Body) { return (body.orbit ? yearOf(body) : (body.way?.days ?? 0)) * DAY; }

  /** At once, for whoever sets off to one of them. */
  halt() { this.speed = 0; }

  /** Whether anything has moved. */
  step(planet: Body | null, dt: number, moving: boolean): boolean {
    let moved = false;
    if (planet !== this.planet) {
      // Out of view they go back to where they are today.
      moved = !!this.time.moons || !!this.time.crafts;
      this.planet = planet;
      this.speed = this.time.moons = this.time.crafts = 0;
    }
    this.speed += ((moving ? 1 : 0) - this.speed) * (1 - Math.exp(-dt * 2));
    const pace = planet && this.pace.get(planet.key);
    if (!pace || this.speed < 0.002) return moved;
    this.time.moons += pace.moons * this.speed * dt;
    this.time.crafts += pace.crafts * this.speed * dt;
    return true;
  }

  /** How far the time of a body has run ahead of today, in milliseconds. */
  ahead(body: Body) { return body.planet === this.planet?.key && this.period(body) ? this.time[this.kindOf(body)] : 0; }
  /** The same as a share of a round along its drawn way. */
  rounds(body: Body) {
    const ahead = this.ahead(body), now = this.start;
    return !ahead ? 0 : body.orbit ? gone(body, now, now + ahead) : (ahead / this.period(body)) % 1;
  }
  private readonly start = Date.now();
}
