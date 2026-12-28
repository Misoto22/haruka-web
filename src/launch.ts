import {
  ACESFilmicToneMapping, AmbientLight, BufferAttribute, BufferGeometry, CustomBlending, DirectionalLight, Group, HemisphereLight, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, type MeshStandardMaterial, NoToneMapping, type Object3D,
  OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, PlaneGeometry, PointLight, Quaternion, Scene, ShaderMaterial, type Texture, Vector2, Vector3, Vector4, type WebGLRenderer,
} from 'three';
import { complete } from './card/which';
import { onOnePixel } from './warm';
import { EARTH, placeAt, type Body } from './bodies';
import patches from './cape.json';
import { clamp, mix, smooth } from './curves';
import { mapOf, shifted } from './globe';
import { load } from './hull';
import { FLAME_FRAGMENT, FLAME_VERTEX, GROUND_FRAGMENT, GROUND_VERTEX, PATH_FRAGMENT, PATH_VERTEX, PUFF_FRAGMENT, PUFF_VERTEX, SKY_FRAGMENT, SKY_VERTEX, SPARK_FRAGMENT, SPARK_VERTEX } from './launch-glsl';
import { TABLE } from './pads';
import { buildPad, flame, FLOOD, type Pad } from './rockets';
import { SITES, type Site } from './sites';
import { passedAt, type Climb } from './flights';
import { layout } from './theme';
import { daysAt } from './units';

/** Kilometres. */
const R = 6371, M = 1e-3, RAD = Math.PI / 180, TILT = 23.4393 * RAD;

/** A smooth curve through points that never overshoots them. */
function curve(points: [number, number][]) {
  const n = points.length, slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const m = points.map((_, i) => (i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i])));
  return (x: number) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (x > points[i + 1][0]) i++;
    const h = points[i + 1][0] - points[i][0], t = (x - points[i][0]) / h, a = t * t * (3 - 2 * t);
    return points[i][1] * (1 - a) + points[i + 1][1] * a + h * (t * (1 - t) ** 2 * m[i] - t * t * (1 - t) * m[i + 1]);
  };
}
const logs = (points: [number, number][], least: number) => { const c = curve(points.map(([x, y]) => [Math.log(1 + x), Math.log(y + least)])); return (x: number) => Math.exp(c(Math.log(1 + x))) - least; };

/** Seconds of the picture when the fire starts and when the rocket lifts off, and how long it all takes. */
const FIRE = 4.3, OFF = 5.2, LENGTH = 28;
/** Seconds of the flight at a second of the picture, as a logarithm: true at first, then faster and faster. */
const CLOCK: [number, number][] = [[0, 0], [1.6, Math.log(3.4)], [3.2, Math.log(9.5)], [4.8, Math.log(27)], [6.4, Math.log(66)], [8, Math.log(125)], [9.8, Math.log(250)], [11.8, Math.log(500)]], ONWARD: [number, number][] = [[13.8, Math.log(1_100)], [16, Math.log(4_000)], [18, Math.log(10_000)]];
/** Height and way along the ground in kilometres after so many seconds: the usual climb of such a rocket, then away from the Earth, or around it. */
const CLIMB: [number, number][] = [[0, 0], [2.4, 0.011], [8.5, 0.14], [26, 1.3], [65, 10], [124, 46], [249, 125], [499, 175], [1_100, 330]], ALONG: [number, number][] = [[0, 0], [8.5, 0.0004], [26, 0.09], [65, 3.2], [124, 38], [249, 260], [499, 1_350], [1_100, 5_200]];
const heightAway = logs([...CLIMB, [4_000, 13_000], [10_000, 66_000]], 0.002), heightRound = (high: number) => logs([...CLIMB, [2_500, high], [10_000, high]], 0.002);
const alongAway = logs([...ALONG, [4_000, 14_500], [10_000, 18_000]], 0.01), alongRound = logs([...ALONG, [2_500, 15_300], [5_000, 33_300], [10_000, 69_300]], 0.01);
/** Kilometres from the camera to what it looks at: it leaves the ground and does not stop before the whole way is in view. */
const SPACE = 19.5, WIDE = 6e8;
/** The same where the true way is known: the view waits while the rocket goes around the Earth, until its last stage fires. */
const AROUND: [number, number][] = [[18.5, 19_000], [20.5, 28_000]], THENCE: [number, number][] = [[22.5, 1.1e5], [24.5, 1.2e6], [27, 3e7], [29.2, 2.6e8], [31, WIDE]];
/** Second of the picture at which that stage has fired, and how far out in the view the probe is kept then. */
const FIRED = 20.8, SHARE = 0.3;
const CLOSE: [number, number][] = [[4.6, 0.15], [6.4, 0.21], [8.4, 0.42], [10, 2.6], [11.6, 22], [13.2, 170], [15, 1_500], [17, 9_000]];
/** `seen`: it begins at the probe in the nose; a load that cannot be seen is told from further back. */
function retreat(seen: boolean, near?: { reach: number }, known = false) {
  const start: [number, number][] = seen ? [[0, 0.0105], [2.2, 0.014]] : [[0, 0.062], [2.2, 0.074]];
  const length = known ? (near ? 28 : 31) : !near ? LENGTH : near.reach > 1e5 ? 25 : 22, wide = near?.reach ?? WIDE;
  const end: [number, number][] = known ? [...AROUND, ...(near ? [[24, 28_000 * (wide / 28_000) ** 0.5], [length, wide]] as [number, number][] : THENCE)] : near ? [[mix(17, length, 0.55), 9_000 * (wide / 9_000) ** 0.74], [length, wide]] : [[SPACE, 90_000], [22, 1.6e6], [24.4, 3e7], [26.4, 2.6e8], [LENGTH, WIDE]];
  const c = curve([...start, ...CLOSE, ...end, [length + 1, wide * 1.0001] as [number, number]].map(([x, y]) => [x, Math.log(y)]));
  return { length, wide, from: known ? 21 : near ? 17 : SPACE, at: (t: number) => Math.exp(c(t)) };
}
/** How steeply the camera looks down, and from which side: 0 is the south, so that the way leads to the right. */
const steepAt = curve([[0, 0.12], [2.2, 0.1], [4.6, 0.03], [8.4, 0.05], [10, 0.22], [11.6, 0.5], [13.2, 0.72], [15, 0.95], [17, 1.05], [LENGTH, 1.05]]);
/** For whatever leaves the Earth the camera passes over the way before the rocket goes around, and stays on its northern side: from there the
 *  solar system is looked at too. Seen first from one side and then from the other, the same circle would seem to turn back. */
const overAt = curve([[0, 0.12], [2.2, 0.1], [4.6, 0.03], [8.4, 0.05], [10, 0.3], [11.6, 0.72], [13.2, 1.18], [15, 1.66], [17, 1.94], [18.5, 2], [LENGTH, 2]]);
const roundAt = curve([[0, -0.95], [2.4, -0.75], [5, -0.5], [9, -0.35], [13, -0.2], [LENGTH, 0]]);

/** Of all views from this height above the planets the one that is reached with the smallest turn. */
function nearestTurn(from: Quaternion, high: number) {
  const view = new Quaternion(), matrix = new Matrix4(), out = new Vector3(), zero = new Vector3(), north = new Vector3(0, 1, 0);
  const off = (yaw: number) => from.angleTo(view.setFromRotationMatrix(matrix.lookAt(out.set(Math.cos(high) * Math.sin(yaw), Math.sin(high), Math.cos(high) * Math.cos(yaw)), zero, north)));
  let best = 0, step = Math.PI / 12;
  for (let i = 1; i < 24; i++) if (off(i * step) < off(best)) best = i * step;
  while (step > 1e-4) { step /= 2; for (const yaw of [best - step, best + step]) if (off(yaw) < off(best)) best = yaw; }
  return best;
}

/** Seconds after which the climb goes over into the true way. */
const SURE = [260, 440];

const ONE = { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, transparent: true, depthWrite: false } as const;

/** Times at which the line is drawn: close together at first, then three for each place of the table. */
const sample = ({ times }: Climb, i: number) => {
  if (i < 120) return Math.expm1((i / 120) * Math.log1p(times[0]));
  const n = Math.min(times.length - 1, (i - 120) / 3), a = Math.floor(n), b = Math.min(times.length - 1, a + 1);
  return mix(times[a], times[b], n - a);
};

/** The first minutes of a flight: from the pad, up through the air, and out until the Earth is a dot. */
export class Launch {
  readonly site: Site;
  private readonly view: ReturnType<typeof retreat>;
  t = 0;
  ready = false;
  private built = false;
  private compiling = false;
  failed = false;
  /** From the pad's frame to the one of the sky. */
  private readonly home = new Quaternion();
  private readonly turned = new Quaternion();
  private readonly sun = new Vector3();
  private readonly camera = new PerspectiveCamera(35, 1, 0.001, 10);
  private readonly eye = new Vector3();
  private readonly turn = new Quaternion();
  private readonly ground = new Scene();
  private readonly air = new Scene();
  private readonly stage = new Scene();
  private readonly after = new Scene();
  private readonly ship = new Group();
  private readonly shared = {
    uEye: { value: new Vector3() }, uSun: { value: new Vector3() }, uFade: { value: 0 }, uTime: { value: 0 }, uFlown: { value: 0 }, uFire: { value: 0 }, uTall: { value: 0.05 }, uShip: { value: new Vector3() },
    // From afar the pictures of the pad's surroundings give way, before the whole picture fades: where two lie on each other it would show.
    uNear: { value: 1 }, uNight: { value: 0 }, uSize: { value: new Vector2() }, uUnproject: { value: new Matrix4() },
  };
  private pad: Pad | null = null;
  private probe: Object3D | null = null;
  private readonly textures: Texture[] = [];
  private readonly lamps = { sun: new DirectionalLight(0xfff2e0, 3.6), sky: new HemisphereLight(0x9dbbe6, 0x6f675a, 1), fire: new PointLight(0xffa24a, 0, 0, 1.4), flood: new DirectionalLight(FLOOD, 0), all: new AmbientLight(0x8fa3c8, 0) };
  private gone = false;
  /** Keeps the probe inside the nose: from the camera's frame to the rocket's, and how much room there is. */
  private readonly fold = { uFold: { value: new Matrix4() }, uRoom: { value: new Vector2() } };

  private readonly clock: (t: number) => number;
  /** Compass direction of the climb, in radians from the east. */
  private readonly side: number;

  constructor(readonly body: Body, private readonly sharpness: number, private readonly climb?: Climb) {
    this.site = SITES[body.key];
    this.usual = this.site.near?.round ? heightRound(this.site.near.high ?? 400) : heightAway;
    this.view = retreat(!!this.site.turn, this.site.near, !!climb);
    this.clock = this.timed();
    this.end = this.view.wide;
    const time = Date.parse(this.site.at), [lat, lon] = this.site.pad;
    // The turning Earth, its tilt, and the axes of the scene, in which y is the north of the ecliptic.
    const star = (280.46061837 + 360.98564736629 * daysAt(time) + lon) * RAD, la = lat * RAD;
    const sky = (x: number, y: number, z: number) => new Vector3(x, z * Math.cos(TILT) - y * Math.sin(TILT), -(y * Math.cos(TILT) + z * Math.sin(TILT)));
    const east = sky(-Math.sin(star), Math.cos(star), 0), up = sky(Math.cos(la) * Math.cos(star), Math.cos(la) * Math.sin(star), Math.sin(la));
    this.home.setFromRotationMatrix(new Matrix4().makeBasis(east, up, new Vector3().crossVectors(east, up)));
    this.turned.copy(this.home).invert();
    if (climb) { const first = this.placed(climb.times[0]); this.side = Math.atan2(first.z, first.x); } else this.side = ((this.site.heading ?? 90) - 90) * RAD;
    this.sun.copy(placeAt(EARTH, time)).negate().normalize().applyQuaternion(this.home.clone().invert());
    this.shared.uSun.value.copy(this.sun);
    this.shared.uNight.value = 1 - smooth(-0.12, 0.05, this.sun.y);
    void this.fetch();
  }

  get length() { return this.view.length; }
  /** How far the viewer has turned the picture. */
  readonly swing = { yaw: 0, pitch: 0 };
  /** Seconds since the rocket left the ground. */
  get flown() { return this.flownAt(this.t); }
  private flownAt(t: number) { return t <= OFF ? 0 : Math.exp(this.clock(t - OFF)) - 1; }
  /** The clock of the flight; where its true way is known, it runs so that the probe stays in the view. */
  private timed() {
    const { climb, view, site } = this;
    if (!climb) return curve([...CLOCK, ...ONWARD]);
    const { times, points } = climb, last = times.length - 1, off = points.findIndex((p) => p.length() > R * 1.3);
    const knots: [number, number][] = [...CLOCK, [FIRED - OFF, Math.log(times[off])]];
    if (site.near && !site.near.on) knots.push([view.length - 1.4 - OFF, Math.log(times[last])]);
    else for (let t = FIRED + 1.2; t <= view.length; t += 0.6) {
      const far = view.at(t) * SHARE;
      let i = off;
      while (i < last && points[i].length() < far) i++;
      const a = points[i - 1].length(), part = clamp((far - a) / (points[i].length() - a)), s = Math.log(mix(times[i - 1], times[i], part));
      if (s > knots[knots.length - 1][1]) knots.push([t - OFF, s]);
      if (i === last && part === 1) break;
    }
    return curve(knots);
  }
  /** A place of the true way, in the pad's own frame. */
  private placed(s: number) { const at = passedAt(this.climb!, clamp(s, this.climb!.times[0], this.climb!.times.at(-1))).applyQuaternion(this.turned); at.y -= R; return at; }
  get height() { return this.heightAt(this.flown); }
  private heightAt(s: number) { return this.climb && s > SURE[0] ? this.wayAt(s).add(new Vector3(0, R, 0)).length() - R : this.usual(s); }
  private readonly usual: (s: number) => number;
  /** Place on the way in the pad's own frame: x east, y up, z south. */
  private wayAt(s: number, out = new Vector3()) {
    const { near } = this.site, known = this.climb ? smooth(SURE[0], SURE[1], s) : 0;
    if (known === 1) return out.copy(this.placed(s));
    const h = this.usual(s), a = (near?.round ? alongRound : alongAway)(s) / R, r = R + h, turn = this.side;
    // Written so that small heights keep their digits.
    out.set(r * Math.sin(a) * Math.cos(turn), h * Math.cos(a) - 2 * R * Math.sin(a / 2) ** 2 + TABLE * M, r * Math.sin(a) * Math.sin(turn));
    return known ? out.lerp(this.placed(s), known) : out;
  }
  /** How far the picture of the solar system has come in behind it: once the Earth is no more than a dot in both. */
  get reveal() { return this.site.near ? smooth(this.length - 2, this.length - 0.9, this.t) : smooth(Math.log(7e5), Math.log(5e6), Math.log(this.away)); }
  /** How much of it is over, from 0 to 1. */
  get share() { return clamp(this.t / this.length); }
  at(share: number) { this.t = clamp(share) * this.length; }
  /** From here on the line may set off, while the view still draws back. */
  get ending() { return this.t > this.length - 0.6; }
  /** Kilometres from which the solar system will be seen in the end. */
  end = WIDE;
  /** A narrow picture is taken from further back while there is a rocket to fit in. */
  get away() { const { at, wide, from, length } = this.view, away = at(this.t) * (this.end / wide) ** smooth(from, length, this.t); return away * (layout.phone ? mix(1.6, 1, smooth(Math.log(20), Math.log(9_000), Math.log(away))) : 1); }
  /** From which side the solar system should be looked at, so that the view hardly turns on the way there. */
  bearing = 0;
  /** Whether the way goes around the Earth, and the viewer ends up where the launch was seen from. */
  get round() { return !!this.site.near?.round; }
  /** Whether it goes around the Earth to the end, so that the view stays on the side that it has. */
  get stays() { return !!this.site.near && !this.site.near.on; }
  get done() { return this.t >= this.length; }

  private async fetch() {
    const { site } = this, craft = this.body.craft!;
    try {
      const flags = Promise.all(site.flags.map((flag) => mapOf(`launch/flags/${flag}`, this.sharpness, 'high'))), stack = site.rocket === 'shuttle' ? load('shuttle', 'launch') : undefined;
      const [earth, probe, ...pictures] = await Promise.all([mapOf('maps/earth', this.sharpness, 'high'), site.turn ? load(craft.file) : new Group(), ...patches[site.ground].map(([name]) => mapOf(`launch/${name}`, this.sharpness, 'high'))]);
      const cloths = await flags, model = await stack;
      if (this.gone) { for (const map of [earth, ...pictures, ...cloths]) map.dispose(); return; }
      this.textures.push(earth, ...pictures, ...cloths);
      this.layGround(earth, pictures);
      this.build(probe, cloths, model);
      this.built = true;
    } catch (error) { this.failed = true; console.warn('launch did not load', error); }
  }

  /** Hands everything to the graphics card, a little in every picture, so that nothing stops once the clock runs. */
  prepare(renderer: WebGLRenderer) {
    if (!this.built || this.ready || this.compiling) return;
    if (this.cold) { this.warm(renderer); return; }
    if (!this.pending) {
      const maps = new Set(this.textures);
      this.stage.traverse((part) => { if (part instanceof Mesh) for (const material of [part.material].flat()) for (const key of ['map', 'normalMap', 'metalnessMap', 'roughnessMap', 'emissiveMap'] as const) { const map = (material as MeshStandardMaterial)[key]; if (map) maps.add(map); } });
      this.pending = [...maps];
    }
    const next = this.pending.pop();
    if (next) { renderer.initTexture(next); return; }
    this.compiling = true;
    const { toneMapping } = renderer;
    renderer.toneMapping = ACESFilmicToneMapping;
    const all = [renderer.compileAsync(this.stage, this.camera)];
    renderer.toneMapping = toneMapping;
    for (const scene of [this.air, this.ground, this.after]) all.push(renderer.compileAsync(scene, this.camera));
    void Promise.allSettled(all).then(() => {
      this.compiling = false;
      const seen = new Set<unknown>();
      this.cold = [this.air, this.ground, this.after, this.stage].flatMap((scene) => {
        const parts: Mesh[] = [];
        scene.traverse((part) => { if (part instanceof Mesh) parts.push(part); });
        return parts.filter(({ material, geometry }) => { const kind = material instanceof ShaderMaterial ? material.fragmentShader : `${(material as MeshStandardMaterial).uuid}${Object.keys(geometry.attributes)}`; return !seen.has(kind) && seen.add(kind); }).map((part) => ({ scene, part, all: parts }));
      });
    });
  }
  private pending: Texture[] | null = null;
  private cold: { scene: Scene; part: Mesh; all: Mesh[] }[] | null = null;
  /** The card only finishes a shader when something is drawn with it: one after the other, on a single pixel. */
  private warm(renderer: WebGLRenderer) {
    const next = this.cold!.at(-1);
    if (!next) { this.ready = true; return; }
    const { scene, part, all } = next, was = all.map(({ visible }) => visible), culled = part.frustumCulled, { toneMapping } = renderer;
    for (const other of all) other.visible = other === part;
    part.frustumCulled = false;
    if (scene === this.stage) renderer.toneMapping = ACESFilmicToneMapping;
    if (complete(renderer, () => onOnePixel(renderer, () => renderer.render(scene, this.camera)))) this.cold!.pop();
    renderer.toneMapping = toneMapping;
    all.forEach((other, i) => { other.visible = was[i]; });
    part.frustumCulled = culled;
  }

  /** From the pad to a place on the ball of the Earth. */
  private local(lat: number, lon: number): [number, number, number] {
    const [a, o] = this.site.pad, dLat = (lat - a) * RAD, dLon = (lon - o) * RAD, la = lat * RAD, c = Math.cos(la);
    const back = 2 * Math.sin(dLon / 2) ** 2;
    return [R * c * Math.sin(dLon), -R * (2 * Math.sin(dLat / 2) ** 2 + Math.cos(a * RAD) * c * back), -R * (Math.sin(dLat) + Math.sin(a * RAD) * c * back)];
  }

  private layGround(earth: Texture, pictures: Texture[]) {
    const sheet = (columns: number, rows: number, at: (u: number, v: number) => [number, number], map: Texture, rim: number, order: number, hole: Vector4) => {
      const places: number[] = [], uv: number[] = [], index: number[] = [];
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
        const u = i / columns, v = j / rows;
        places.push(...this.local(...at(u, v)));
        uv.push(u, v);
        if (i < columns && j < rows) { const n = j * (columns + 1) + i; index.push(n, n + 1, n + columns + 2, n, n + columns + 2, n + columns + 1); }
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
      geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
      geometry.setIndex(index);
      const mesh = new Mesh(geometry, new ShaderMaterial({ ...ONE, depthTest: false, vertexShader: GROUND_VERTEX, fragmentShader: GROUND_FRAGMENT, uniforms: { ...this.shared, uMap: { value: map }, uRim: { value: rim }, uHole: { value: hole } }, side: 2 }));
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this.ground.add(mesh);
    };
    // Middle and size of each picture within the wider one below it.
    const spans = [[0, 0, 90, 180], ...patches[this.site.ground].map((patch) => patch.slice(1) as number[])];
    const hole = (i: number) => {
      const [lat, lon, dy, dx] = spans[i], next = spans[i + 1];
      return next ? new Vector4((next[1] - lon) / dx / 2 + 0.5, (next[0] - lat) / dy / 2 + 0.5, (2 * dx) / next[3], (2 * dy) / next[2]) : new Vector4();
    };
    sheet(192, 96, (u, v) => [v * 180 - 90, u * 360 - 180], earth, 0, 0, hole(0));
    patches[this.site.ground].forEach(([, lat, lon, dy, dx], i) => sheet(48, 48, (u, v) => [(lat as number) + (v * 2 - 1) * (dy as number), (lon as number) + (u * 2 - 1) * (dx as number)], pictures[i], 1, i + 1, hole(i + 1)));
    const sky = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ ...ONE, depthTest: false, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, uniforms: this.shared }));
    sky.frustumCulled = false;
    this.air.add(sky);
  }

  private build(model: Object3D, flags: Texture[], stack?: Object3D) {
    const pad = (this.pad = buildPad(this.site.rocket, flags, this.shared.uTime, stack)), { rocket } = pad, { lamps, stage, ship } = this;
    ship.scale.setScalar(M);
    this.shared.uTall.value = rocket.height * M;
    pad.standing.scale.setScalar(M);
    // The probe stands folded in the nose; what would reach outside is cut away.
    const probe = model.clone(), { middle } = this.body.craft!.view, { fold } = this;
    fold.uRoom.value.set(rocket.room.radius, rocket.height - 3);
    probe.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const material = (part.material as MeshStandardMaterial).clone();
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, fold);
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform mat4 uFold; uniform vec2 uRoom;\nvoid main() {\nvec3 inside = (uFold * vec4(-vViewPosition, 1.)).xyz;\nif (length(inside.xz) > uRoom.x || inside.y > uRoom.y) discard;');
      };
      part.material = material;
    });
    probe.position.set(...middle).negate();
    this.probe = new Group().add(new Group().add(probe));
    this.probe.children[0].rotation.set(...(this.site.turn ?? [0, 0, 0]));
    this.probe.position.y = rocket.room.y;
    const skin = (rocket.fairing.material as MeshStandardMaterial).clone();
    // While one can see through it, its outline stays.
    skin.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a = mix(diffuseColor.a, 1., .8 * pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.5));\n#include <opaque_fragment>'); };
    // Always drawn as if one could see through it: a change of kind would mean another shader.
    skin.transparent = true;
    rocket.fairing.material = skin;
    rocket.fairing.renderOrder = 5;
    ship.add(rocket.body, this.probe, rocket.fairing);
    lamps.sun.castShadow = true;
    lamps.sun.shadow.mapSize.set(layout.phone ? 1024 : 2048, layout.phone ? 1024 : 2048);
    lamps.sun.shadow.normalBias = 0.00012;
    Object.assign(lamps.sun.shadow.camera, { left: -0.085, right: 0.085, top: 0.085, bottom: -0.085, near: 0.1, far: 0.6 });
    stage.add(ship, pad.standing, lamps.sun, lamps.sky, lamps.fire, lamps.flood, lamps.flood.target, lamps.all, lamps.sun.target);
    for (const [x, z, r, length, up = 0.2] of rocket.engines) {
      const fire = new Mesh(flame(), new ShaderMaterial({ ...ONE, vertexShader: FLAME_VERTEX, fragmentShader: FLAME_FRAGMENT, side: 2, uniforms: { ...this.shared, uShape: { value: new Vector3(r, length, x * 3.1 + z) } } }));
      fire.position.set(x, up, z);
      fire.frustumCulled = false;
      fire.renderOrder = 8;
      ship.add(fire);
    }
    this.after.add(this.puffs(), this.path(), this.spark());
  }

  /** Smoke: first what billows over the pad, then what stays behind along the way. */
  private puffs() {
    const PAD = 170, TRAIL = 620, all = PAD + TRAIL, born = new Float32Array(all), from = new Float32Array(all * 3), drift = new Float32Array(all * 4), { solid, wide } = this.pad!.rocket, spread = Math.max(1, wide / 5.5);
    let seed = 11;
    const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647, at = new Vector3();
    for (let i = 0; i < all; i++) {
      if (i < PAD) {
        // Out through the trench to both sides, and a little everywhere.
        const side = any() < 0.7 ? (any() < 0.5 ? 0 : Math.PI) + (any() - 0.5) * 0.9 : any() * 6.28, speed = (14 + any() * 34) * M;
        born[i] = -0.9 + (i / PAD) * 5.5;
        from.set([(any() - 0.5) * 8 * spread * M, 1 * M, (any() - 0.5) * 8 * spread * M], i * 3);
        drift.set([Math.cos(side) * speed, (3 + any() * 9) * M, Math.sin(side) * speed, (6 + any() * 9) * M], i * 4);
      } else {
        const s = Math.exp(mix(Math.log(1.6), Math.log(125), (i - PAD) / TRAIL)) - 0.4;
        born[i] = s;
        from.set(this.wayAt(s, at).toArray(), i * 3);
        // As wide as the gap to the next one, or the trail falls apart into beads.
        const gap = at.distanceTo(this.wayAt(s * 125 ** (1 / TRAIL)));
        const loose = (0.5 + this.heightAt(s) * 0.12) * M * 2;
        drift.set([(any() - 0.5) * loose, (any() - 0.5) * loose, (any() - 0.5) * loose, Math.max((4 + any() * 3) * M * (1 + this.heightAt(s) * 0.3), gap * 1.1)], i * 4);
      }
    }
    const geometry = new InstancedBufferGeometry(), quad = new PlaneGeometry(2, 2);
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.setAttribute('aBorn', new InstancedBufferAttribute(born, 1));
    geometry.setAttribute('aFrom', new InstancedBufferAttribute(from, 3));
    geometry.setAttribute('aDrift', new InstancedBufferAttribute(drift, 4));
    geometry.instanceCount = all;
    const mesh = new Mesh(geometry, new ShaderMaterial({ ...ONE, vertexShader: PUFF_VERTEX, fragmentShader: PUFF_FRAGMENT, uniforms: { ...this.shared, uThick: { value: solid ? 1 : 0.42 } } }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    return mesh;
  }

  /** The line of the way flown, as thin on the screen as the one it later becomes. */
  private path() {
    const { climb } = this, N = climb ? 120 + climb.times.length * 3 : this.site.near?.round ? 900 : 360, places: number[] = [], next: number[] = [], side: number[] = [], when: number[] = [], index: number[] = [], at = new Vector3();
    for (let i = 0; i <= N; i++) {
      // Around the Earth the points must not lie further and further apart.
      const s = climb ? sample(climb, i) : Math.min(Math.exp((i / N) * Math.log(10_001)) - 1, this.site.near?.round ? 10_000 * (i / N) ** 1.6 + i * 0.01 : Infinity), here = this.wayAt(s, at).toArray(), then = this.wayAt(s * 1.01 + 0.05, at).toArray();
      for (const w of [-1, 1]) { places.push(...here); next.push(...then); side.push(w); when.push(s); }
      if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
    geometry.setAttribute('aNext', new BufferAttribute(new Float32Array(next), 3));
    geometry.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 1));
    geometry.setAttribute('aWhen', new BufferAttribute(new Float32Array(when), 1));
    geometry.setIndex(index);
    const mesh = new Mesh(geometry, new ShaderMaterial({ ...ONE, depthTest: false, side: 2, vertexShader: PATH_VERTEX, fragmentShader: PATH_FRAGMENT, uniforms: this.shared }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    return mesh;
  }

  /** The glow of the fire, which is all that is left of the rocket from afar. */
  private spark() {
    const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ ...ONE, depthTest: false, vertexShader: SPARK_VERTEX, fragmentShader: SPARK_FRAGMENT, uniforms: this.shared }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 9;
    return mesh;
  }

  /** Turns the view: from the pad's own horizon to the way the solar system is looked at. While the launch only comes in, `share` of it counts. */
  aim(toward: Vector3, up: Vector3, share: number) {
    const { t, turn, eye, home } = this, s = this.flown, ship = this.wayAt(s, this.shared.uShip.value), away = this.away;
    const rocket = this.pad?.rocket, tall = rocket?.height ?? 50, above = ship.clone().add(new Vector3(0, R, 0)).normalize(), { side, end: last } = this;
    // First the probe in the nose, then the whole rocket, in the end the middle of the Earth.
    const part = mix((rocket?.room.y ?? 40) + 1.5, tall * 0.46, smooth(1.8, 4.4, t)) * M, look = ship.clone().addScaledVector(above, part);
    look.lerp(new Vector3(0, -R, 0), smooth(Math.log(1_800), Math.log(Math.min(60_000, last * 0.8)), Math.log(away)));
    // Turned by hand, until the view goes over into that of the solar system.
    const { swing } = this, e = clamp((this.round ? steepAt : overAt)(t) + swing.pitch, 0.03, this.round ? 1.45 : 2.6), a = roundAt(t) - swing.yaw, right = new Vector3(Math.cos(side), 0, Math.sin(side)), south = new Vector3();
    // Once around the Earth it does not turn with the rocket any more.
    const steady = above.clone().lerp(new Vector3(0, 1, 0), smooth(Math.log(1_500), Math.log(9_000), Math.log(away))).normalize();
    right.addScaledVector(steady, -right.dot(steady)).normalize();
    south.crossVectors(right, steady);
    const flat = right.clone().multiplyScalar(Math.sin(a)).addScaledVector(south, Math.cos(a)), out = flat.clone().multiplyScalar(Math.cos(e)).addScaledVector(steady, Math.sin(e));
    turn.setFromRotationMatrix(new Matrix4().lookAt(out, new Vector3(), steady.multiplyScalar(Math.cos(e)).addScaledVector(flat, -Math.sin(e)))).premultiply(home);
    // Around the Earth the view stays where the flight can be seen, and only becomes level.
    if (this.stays) toward.set(0, 0, 1).applyQuaternion(turn);
    else this.bearing = nearestTurn(turn, Math.asin(clamp(toward.y, -1, 1)));
    const end = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(toward, new Vector3(), up));
    turn.slerp(end, smooth(Math.log(Math.min(14_000, last * 0.35)), Math.log(last * 0.6), Math.log(away)));
    end.slerp(turn, share);
    toward.set(0, 0, 1).applyQuaternion(end);
    up.set(0, 1, 0).applyQuaternion(end);
    turn.premultiply(home.clone().invert());
    eye.set(0, 0, away).applyQuaternion(turn).add(look);
    // Never under the ground.
    if (away < 1) eye.y = Math.max(eye.y, 2.2 * M);
  }

  /** `at` is where the Earth will stand in the picture of the solar system, from -1 to 1. */
  draw(renderer: WebGLRenderer, fade: number, at: { x: number; y: number }, time: number) {
    const { camera, shared, eye, t, pad, ship, lamps, probe } = this;
    if (!pad || !probe) return;
    const { rocket } = pad, away = this.away, s = this.flown, day = 1 - shared.uNight.value;
    camera.aspect = innerWidth / innerHeight;
    camera.quaternion.copy(this.turn);
    camera.near = clamp(away * 0.02, 0.0004, 1e4);
    camera.far = away * 40 + 5;
    const to = smooth(Math.log(Math.min(20_000, this.end * 0.3)), Math.log(Math.min(400_000, this.end * 0.9)), Math.log(away));
    shifted(camera, mix(layout.phone ? 0.36 : 0.04, at.y, to), mix(layout.phone ? 0 : 0.26, at.x, to));
    // Everything is drawn as seen from the origin; far places keep their digits that way.
    camera.position.set(0, 0, 0);
    camera.updateMatrixWorld();
    shared.uEye.value.copy(eye);
    shared.uFade.value = fade * (1 - (this.site.near ? smooth(this.length - 1.3, this.length - 0.1, t) : smooth(Math.log(1.5e6), Math.log(9e6), Math.log(away))));
    shared.uTime.value = time;
    shared.uNear.value = 1 - smooth(9_000, 15_000, away);
    shared.uFlown.value = t < OFF ? t - OFF : s;
    shared.uFire.value = smooth(FIRE, FIRE + 0.5, t) * (1 - smooth(300, 520, s));
    renderer.getDrawingBufferSize(shared.uSize.value);
    shared.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);

    const close = away < 60;
    renderer.clearDepth();
    renderer.render(this.air, camera);
    renderer.render(this.ground, camera);
    if (close) {
      const { uShip: { value: place }, uFire: { value: burn } } = shared;
      ship.position.copy(place).sub(eye);
      const ahead = this.wayAt(s + 0.5).sub(this.wayAt(Math.max(0, s - 0.5)));
      ship.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), s > 8 ? ahead.normalize() : new Vector3(0, 1, 0)).slerp(new Quaternion(), 1 - smooth(8, 30, s));
      // The Space Shuttle turned around itself as soon as it was clear of the tower, and flew on with the orbiter hanging below its tank.
      if (this.site.rocket === 'shuttle') ship.quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (Math.PI / 2 - this.side) * smooth(8, 20, s)));
      pad.standing.position.set(0, TABLE * M, 0).sub(eye);
      pad.arms.forEach((arm, i) => { arm.rotation.y = 1.5 * smooth(FIRE - 0.7 + i * 0.2, FIRE + 0.5 + i * 0.2, t); });
      const flicker = 0.86 + 0.14 * Math.sin(time * 41) * Math.sin(time * 27.3);
      lamps.sun.target.position.copy(pad.standing.position);
      lamps.sun.position.copy(this.sun).multiplyScalar(0.3).add(lamps.sun.target.position);
      // From farther away nobody sees that the shadows stand still.
      renderer.shadowMap.autoUpdate = away < 1.5;
      lamps.sun.intensity = 4.2 * smooth(-0.03, 0.25, this.sun.y) * fade;
      lamps.sky.intensity = mix(0.05, 1.7, day) * fade;
      lamps.flood.position.set(-0.4, 0.25, 0.9);
      lamps.flood.intensity = 2.4 * (1 - day) * fade * (1 - smooth(0.1, 0.7, this.height));
      lamps.all.intensity = 0.12 * fade;
      lamps.fire.position.copy(place).sub(eye).add(new Vector3(0.004, -0.012, 0.009));
      // Watched in kilometres: the power is scaled to match.
      lamps.fire.intensity = 0.018 * burn * flicker * fade;
      const seen = 1 - smooth(1.5, 2.9, t), skin = rocket.fairing.material as MeshStandardMaterial;
      probe.visible = seen > 0.01;
      skin.opacity = mix(1, 0.13, seen);
      skin.depthWrite = seen < 0.05;
      ship.updateMatrixWorld(true);
      this.fold.uFold.value.copy(ship.matrixWorld).invert().multiply(camera.matrixWorld);
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.render(this.stage, camera);
      renderer.toneMapping = NoToneMapping;
      renderer.shadowMap.autoUpdate = true;
    } else renderer.clearDepth();
    renderer.render(this.after, camera);
  }

  /** Where the rocket is on the screen, in pixels. */
  get spot() {
    const at = this.shared.uShip.value.clone().sub(this.eye).applyMatrix4(this.camera.matrixWorldInverse);
    if (at.z > 0) return null;
    at.applyMatrix4(this.camera.projectionMatrix);
    return { x: ((at.x + 1) / 2) * innerWidth, y: ((1 - at.y) / 2) * innerHeight };
  }

  dispose() {
    this.gone = true;
    for (const map of this.textures) map.dispose();
    for (const scene of [this.ground, this.air, this.stage, this.after]) scene.traverse((part) => {
      // The probe's own shape belongs to the model that is shown elsewhere.
      if (!(part instanceof Mesh)) return;
      let up: Object3D | null = part;
      while (up && up !== this.probe) up = up.parent;
      if (!up) part.geometry.dispose();
      for (const material of [part.material].flat()) { if (!up) (material as MeshStandardMaterial).map?.dispose(); material.dispose(); }
    });
  }
}
