import table from '../data/worlds.json';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Line, ShaderMaterial, Vector3 } from 'three';
import { SUN, type Body } from './bodies';
import { smooth } from './curves';
import { toward as direction } from './galaxy';
import { Globe } from './globe';
import { ORBIT_FRAGMENT, ORBIT_VERTEX } from './glsl';
import { AU_KM, DAY, PC_AU } from './units';

/**
 * TRAPPIST-1 and its seven planets. Sizes, masses, distances and light are measured (Agol et al. 2021, arXiv 2010.01074),
 * and so are the times at which each planet passes in front of its star (Ducrot et al. 2020, arXiv 2006.13826). Nobody has
 * seen their ground: `scripts/worlds.py` paints it from what is known of their light, and the page says so.
 * The figures stand in `data/worlds.json`, which the core reads as well.
 */
export interface World {
  key: string;
  latin: string;
  /** Days for one round, and a day on which it stood in front of the star (Julian date less 2,450,000). */
  days: number; passed: number;
  /** From its star, in AU. */
  far: number;
  /** In Earths: radius, mass, and the light that reaches it. */
  size: number; mass: number; light: number;
  glow: string; halo: number; grain: number;
  /** How it is met: by how much the viewer stands aside from the way to the star, and how high above the orbits. */
  aside: number; high: number;
  /** Above 1 for ground so dark that little would be seen of it. */
  tone?: number;
}
export const WORLDS: World[] = table.planets;
/** The star: radius, mass and light in Suns, heat in kelvins, and how long it takes to turn. */
export const HOST = { ...table.star, away: table.star.at[2] };
/** What they are heard with. */
export const THEME = table.music;
const EARTH_KM = 6_371;
export const radiusOf = (world: World) => (world.size * EARTH_KM) / AU_KM;
export const HOST_RADIUS = (HOST.size * SUN.radiusKm) / AU_KM;

/** Towards the star from here. We see the orbits from their edge, or the planets would not pass in front of it. */
const OUT = direction(HOST.at[0], HOST.at[1]).normalize();
/** Which way the orbits lie on the sky is not known; here they lie as level as they can. */
const AXIS = new Vector3(0, 1, 0).addScaledVector(OUT, -OUT.y).normalize();
const SIDE = new Vector3().crossVectors(AXIS, OUT).negate();
/** Beside the star, in AU, so many rounds after a passage. */
const beside = ({ far }: World, rounds: number, into = new Vector3()) => { const a = (rounds % 1) * 2 * Math.PI; return into.copy(OUT).multiplyScalar(-far * Math.cos(a)).addScaledVector(SIDE, far * Math.sin(a)); };
const roundsAt = ({ days, passed }: World, time: number) => (time / DAY + 2_440_587.5 - 2_450_000 - passed) / days;

/** Places in parsecs from the Sun; those of the planets move. */
export const HOST_AT = OUT.clone().multiplyScalar(HOST.away);
export const WORLD_AT = new Map(WORLDS.map((world) => [world.key, beside(world, roundsAt(world, Date.now())).divideScalar(PC_AU).add(HOST_AT)]));

/** Points towards the star for whoever stands on the side of the Earth. */
export const FROM_EARTH = OUT.clone().negate();

/** The system as it is drawn: its globes, their ways, and its time. */
export class Worlds {
  readonly ways = new Group();
  readonly gain = { value: 0 };
  private readonly globes = new Map<string, Globe>();
  private readonly start = Date.now();
  /** Milliseconds by which its time runs ahead, and how many days pass in a second of the picture. */
  private ahead = 0;
  private pace = 0;

  constructor(anisotropy: number) {
    this.globes.set(HOST.key, new Globe(HOST.color, undefined, 1, { giant: 0, seed: 17, cell: 1.4, calm: 0, spots: 1, flat: 0 }));
    const [lon, lat] = [Math.atan2(-AXIS.z, AXIS.x), Math.asin(AXIS.y)].map((a) => (a * 180) / Math.PI);
    for (const world of WORLDS) {
      const { key, latin, size, glow, halo, grain, tone } = world;
      const body: Body = { key, latin, radiusKm: size * EARTH_KM, tilt: 0, pole: [lon, lat], glow, halo, grain, tone, dot: 0, fine: true, relief: true, minor: true, locked: true };
      const globe = new Globe(glow, body, anisotropy);
      globe.sun = { toward: new Vector3(), share: 1 };
      this.globes.set(key, globe);
      const steps = 360, now = roundsAt(world, this.start);
      const geometry = new BufferGeometry().setFromPoints(Array.from({ length: steps + 1 }, (_, n) => beside(world, now - n / steps)));
      geometry.setAttribute('aBehind', new BufferAttribute(Float32Array.from({ length: steps + 1 }, (_, n) => n / steps), 1));
      const line = new Line(geometry, new ShaderMaterial({
        transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, vertexShader: ORBIT_VERTEX, fragmentShader: ORBIT_FRAGMENT,
        uniforms: { uColor: { value: new Color().setStyle(glow, 'srgb-linear') }, uGain: this.gain, uShift: { value: 0 }, uWhirl: { value: 0 } },
      }));
      line.frustumCulled = false;
      this.ways.add(line);
    }
    this.place();
  }

  globe(key: string) { return this.globes.get(key)!; }

  /** Lets the planets go around while `days` pass in a second, and puts them back to where they are today once nobody is there. */
  step(dt: number, days: number, there: boolean) {
    if (!there) { if (this.ahead) { this.ahead = this.pace = 0; this.place(); } return; }
    // It stops at once: whatever is flown to must stay where it is.
    this.pace = days ? this.pace + (days - this.pace) * (1 - Math.exp(-dt * 0.8)) : 0;
    if (!this.pace) return;
    this.ahead += this.pace * dt * DAY;
    this.place();
  }

  private place() {
    WORLDS.forEach((world, i) => {
      const at = WORLD_AT.get(world.key)!;
      beside(world, roundsAt(world, this.start + this.ahead), at);
      this.globes.get(world.key)!.sun!.toward.copy(at).normalize().negate();
      at.divideScalar(PC_AU).add(HOST_AT);
      ((this.ways.children[i] as Line).material as ShaderMaterial).uniforms.uShift.value = -((this.ahead / DAY / world.days) % 1);
    });
  }

  /** From where a planet of it is seen best: the star stands on the left, behind the viewer or before him. */
  static shotOf(key: string): { yaw: number; pitch: number } {
    const world = WORLDS.find((one) => one.key === key);
    if (!world) return { yaw: Math.atan2(FROM_EARTH.x, FROM_EARTH.z), pitch: 0.2 };
    const { x, z } = HOST_AT.clone().sub(WORLD_AT.get(key)!);
    return { yaw: Math.atan2(x, z) + world.aside, pitch: world.high };
  }
}

/** Half the width of a planet of it in the view of the whole system, as a share of the largest. */
export const share = (key: string) => (WORLDS.find((one) => one.key === key)?.size ?? 1.129) / 1.129;
/** How much is left of the system when it is seen from so many AU away. */
export const near = (au: number) => 1 - smooth(Math.log(0.6), Math.log(6), Math.log(au));
