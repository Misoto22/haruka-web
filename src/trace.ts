import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, Points, RingGeometry, ShaderMaterial, SphereGeometry, Vector3, type IUniform } from 'three';
import { EARTH, placeAt, SOLAR, type Body } from './bodies';
import { smooth } from './curves';
import { DOT_FRAGMENT, DOT_VERTEX, HELD_VERTEX, SHELL_FRAGMENT, SHELL_VERTEX, TRACE_FRAGMENT, TRACE_VERTEX } from './glsl';
import { loopsOf, wayOf } from './flights';
import { earthTurn } from './crafts';
import { HELIOPAUSE, leftAt, type Route } from './route';
import { SITES } from './sites';
import { colorOf } from './theme';
import { daysAt, timeAt } from './units';

const flat = { transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending };
const accent = () => new Color().setStyle(colorOf('accent'), 'srgb-linear');
const RAD = Math.PI / 180, NEVER = 1e9;
/** From where the gas between the stars comes towards the Sun: there the solar wind ends first. */
const NOSE = new Vector3(Math.cos(255.4 * RAD), Math.tan(5.2 * RAD), -Math.sin(255.4 * RAD)).normalize();

/** Outside the solar wind the way of a probe is as pale as the stars. */
const OUTSIDE = new Color(0.78, 0.92, 1);
/** Radii, in AU, of the ring in the edge where a probe went through. */
const GATE = [6.7, 7.2];

/** A ribbon of the same width everywhere on the screen. */
export function ribbon(geometry: BufferGeometry, days: number[], points: Vector3[]) {
  const count = points.length - 1;
  const at = new Float32Array(count * 12), other = new Float32Array(count * 12), side = new Float32Array(count * 4), day = new Float32Array(count * 4), index: number[] = [];
  for (let i = 0; i < count; i++) {
    [0, 0, 1, 1].forEach((end, k) => {
      points[i + end].toArray(at, (i * 4 + k) * 3);
      points[i + 1 - end].toArray(other, (i * 4 + k) * 3);
      // Seen from its far end the same edge lies on the other hand.
      side[i * 4 + k] = (k % 2 ? 1 : -1) * (end ? -1 : 1);
      day[i * 4 + k] = days[i + end];
    });
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  }
  geometry.setAttribute('position', new BufferAttribute(at, 3));
  geometry.setAttribute('aOther', new BufferAttribute(other, 3));
  geometry.setAttribute('aSide', new BufferAttribute(side, 1));
  geometry.setAttribute('aDay', new BufferAttribute(day, 1));
  geometry.setIndex(index);
  return geometry;
}

/** The way of a probe, its stops, and the edge of the solar wind. In AU, around the Sun. */
export class Trace {
  readonly group = new Group();
  readonly gain = { value: 0 };
  readonly shellGain = { value: 0 };
  /** How far the spacecraft are shown, whose ways lead through the edge. */
  crafts = 1;
  readonly size = { value: 1 };
  private readonly day = { value: 0 };
  private readonly edge = { value: NEVER };
  /** In so many days a turn around the Sun fades; 0 where the way leads outwards and stays. */
  private readonly stay = { value: 0 };
  /** How much of the way still hangs on the Earth, from 1 to 0, and where the Earth is. */
  readonly hold = { value: 0 };
  private readonly home = { value: new Vector3() };
  private readonly launched = new Vector3();
  private readonly launchedFrom = new Vector3();
  /** What lies outside of the ways of all probes that got there, while none is retraced. */
  private readonly exits = new Group();
  private readonly gates: Mesh<RingGeometry, MeshBasicMaterial>[] = [];
  private readonly exitGain = { value: 0 };
  private readonly line: Mesh;
  private readonly stops: Points;
  private told = '';

  constructor(pixel: IUniform<number>) {
    const drawn = (gain: IUniform<number>, day: IUniform<number>, edge: IUniform<number>) => new ShaderMaterial({
      ...flat, side: DoubleSide, vertexShader: TRACE_VERTEX, fragmentShader: TRACE_FRAGMENT,
      uniforms: { uColor: { value: accent() }, uOutside: { value: OUTSIDE }, uGain: gain, uDay: day, uEdge: edge, uHeight: this.size, uStay: this.stay },
    });
    const line = drawn(this.gain, this.day, this.edge);
    line.vertexShader = HELD_VERTEX;
    Object.assign(line.uniforms, { uHold: this.hold, uHome: this.home });
    this.line = new Mesh(new BufferGeometry(), line);
    for (const body of SOLAR) {
      const left = leftAt(body);
      if (!left) continue;
      const from = daysAt(left), at = body.way!.at(left), { days, points } = body.way!.table!(Date.now()), first = days.findIndex((day) => day > from);
      this.exits.add(new Mesh(ribbon(new BufferGeometry(), [from, ...days.slice(first)], [at, ...points.slice(first)]), drawn(this.exitGain, { value: NEVER }, { value: 0 })));
      // It lies in the edge like a hole in a wall, so its shape tells which way the wall faces there.
      const gate = new Mesh(new RingGeometry(GATE[0], GATE[1], 64), new MeshBasicMaterial({ ...flat, side: DoubleSide, color: OUTSIDE }));
      gate.name = body.key;
      gate.position.copy(at);
      gate.lookAt(at.clone().multiplyScalar(2));
      this.gates.push(gate);
    }
    this.stops = new Points(new BufferGeometry(), new ShaderMaterial({ ...flat, vertexShader: DOT_VERTEX, fragmentShader: DOT_FRAGMENT, uniforms: { uPixel: pixel, uGain: this.gain } }));
    const ball = new SphereGeometry(1, 72, 48), places = ball.getAttribute('position'), known = new Float32Array(places.count), at = new Vector3();
    for (let i = 0; i < places.count; i++) {
      at.fromBufferAttribute(places, i);
      // Its far side was never measured; there it opens and fades away.
      const away = Math.max(0, -at.dot(NOSE));
      known[i] = 1 - smooth(0.1, 0.85, away);
      at.multiplyScalar(HELIOPAUSE * (1 + 0.5 * away ** 1.5));
      places.setXYZ(i, at.x, at.y, at.z);
    }
    ball.setAttribute('aKnown', new BufferAttribute(known, 1));
    const shell = new Mesh(ball, new ShaderMaterial({ ...flat, side: DoubleSide, vertexShader: SHELL_VERTEX, fragmentShader: SHELL_FRAGMENT, uniforms: { uGain: this.shellGain } }));
    this.group.add(shell, this.line, this.stops, this.exits, ...this.gates);
    this.group.traverse((part) => { part.frustumCulled = false; });
  }

  /** Whether the way is told as seen from the Earth, which is held still. */
  private near = false;

  load({ body, times, near }: Route) {
    this.near = !!near;
    const { days, points } = near ? loopsOf(body) : wayOf(body).table!(Date.now()), left = leftAt(body);
    this.line.position.set(0, 0, 0);
    this.line.rotation.y = 0;
    this.told = body.key;
    this.line.geometry.dispose();
    ribbon(this.line.geometry, days, points);
    const homes = days.map((day) => (near ? [0, 0, 0, day] : [...placeAt(EARTH, timeAt(day)).toArray(), day])), here = new Float32Array((days.length - 1) * 16), there = here.slice();
    for (let i = 0; i < days.length - 1; i++) [0, 0, 1, 1].forEach((end, k) => { here.set(homes[i + end], (i * 4 + k) * 4); there.set(homes[i + 1 - end], (i * 4 + k) * 4); });
    this.line.geometry.setAttribute('aHome', new BufferAttribute(here, 4));
    this.line.geometry.setAttribute('aHomeOther', new BufferAttribute(there, 4));
    this.hold.value = 0;
    this.stay.value = near ? 260 : points[points.length - 1].length() < 1 ? 160 : 0;
    this.edge.value = left ? daysAt(left) : NEVER;
    const stops = this.stops.geometry, met = times.slice(0, -1).map((time) => wayOf(body).at(time)), warm = accent();
    this.launched.copy(met[0]);
    this.launchedFrom.copy(placeAt(EARTH, times[0]));
    stops.dispose();
    stops.setFromPoints(met);
    stops.setAttribute('aSize', new BufferAttribute(new Float32Array(met.length).fill(13), 1));
    stops.setAttribute('aColor', new BufferAttribute(Float32Array.from(met.flatMap(() => warm.toArray())), 3));
  }

  /** Where the way begins in the picture. */
  get start() { return this.home.value.clone().sub(this.launchedFrom).multiplyScalar(this.hold.value).add(this.launched); }
  follow(time: number, hold = 0) {
    this.day.value = daysAt(time);
    if (!this.near && (hold || this.hold.value)) {
      this.hold.value = hold;
      this.home.value.copy(placeAt(EARTH, time));
      const places = this.stops.geometry.getAttribute('position');
      places.setXYZ(0, ...this.start.toArray());
      places.needsUpdate = true;
    }
    if (this.near) { this.line.position.copy(placeAt(EARTH, time)); this.line.rotation.y = earthTurn(time); }
  }
  show() {
    const seen = this.shellGain.value > 0.003;
    this.line.visible = this.gain.value > 0.003;
    this.stops.visible = this.line.visible && !this.near;
    this.group.children[0].visible = seen;
    // While a flight is retraced the others' rings would only raise questions.
    for (const gate of this.gates) {
      gate.material.opacity = this.shellGain.value * this.crafts * 0.8 * (gate.name === this.told ? 1 : 1 - this.gain.value);
      gate.visible = seen && gate.material.opacity > 0.003;
    }
    this.exitGain.value = this.shellGain.value * this.crafts * 1.5 * (1 - this.gain.value);
    this.exits.visible = this.exitGain.value > 0.003;
  }
}

export const hasRoute = (body?: Body) => !!body && !!SITES[body.key];
