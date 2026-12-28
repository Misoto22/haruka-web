import {
  AdditiveBlending, CustomBlending, GLSL3, HalfFloatType, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, type Texture, Vector2, Vector3, Vector4, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import looks from '../data/holes.json';
import { cardOf } from './card/which';
import { warm } from './warm';
import { AU_KM, PC_AU } from './bodies';
import { smooth } from './curves';
import { PULSAR } from './pulsar';
import { HOST, HOST_AT, HOST_RADIUS, radiusOf, WORLD_AT, WORLDS, type World } from './worlds';
import { CENTER, toward as direction } from './galaxy';
import { frame, Surface, type Model, type Slot } from './globe';
import { HOLE_FRAGMENT, LENS_FRAGMENT, PICTURE_FRAGMENT, QUAD_VERTEX, RAYS_FRAGMENT, SOFT_FRAGMENT, STREAKS_FRAGMENT, VEIL_VERTEX } from './glsl';

export type DeepKind = 'hole' | 'pulsar' | 'nebula' | 'remnant' | 'globular' | 'satellite' | 'spiral' | 'elliptical' | 'starburst' | 'redDwarf' | 'exoplanet';

/** Something far beyond the catalogue of stars, with a photograph instead of a globe. */
export interface Deep {
  key: string;
  kind: DeepKind;
  /** Name in catalogues, the same in every language. */
  latin: string;
  /** Parsecs from the Sun. */
  at: Vector3;
  /** Half the width of its picture, or of the event horizon, in AU. */
  radius: number;
  /** In Suns. */
  mass?: number;
  /** Belongs to the planets of another star, which are drawn as globes. */
  world?: World | 'host';
  /** Came with a small galaxy that ours is pulling apart. */
  guest?: boolean;
  /** Credit line and source of the picture; what is only drawn has none. */
  image?: [who: string, url: string, title: string];
}

/** What makes one black hole look unlike another, from `data/holes.json`, which the apps read as well. Lengths are radii of the horizon. */
interface Look {
  key: string;
  /** J2000 degrees, and parsecs from the Sun. */
  at: number[];
  /** What it is heard with. */
  music: string;
  /** In Suns. */
  mass: number;
  /** The disc: where it begins and ends, its thickness as a share of the distance, and how much gas is in it; without any the hole only bends what is behind it. */
  inner: number; outer: number; thick: number; dense: number;
  flow: number; grain: number; bright: number;
  /** How much brighter the side is that comes towards us; 0.5 is as much as it would be. */
  shift: number;
  /** From the cool rim to the hot inner edge. */
  tints: string[];
  /** The shot: how far the picture is rolled, how high above the disc the viewer stands and how far away, and the size of the hole in half screen heights. */
  roll: number; pitch: number; away: number; radius: number;
  /** Light that spills over in the lens. */
  glow: number;
  jet?: number;
  /** A star behind it, at its place in the first view. */
  star?: { color: string; wide: number; right: number; up: number };
}
export const HOLES = new Map((looks as Look[]).map((look) => [look.key, look]));

/** What is drawn close by, and how it is met. */
export const SHOTS = new Map<string, Pick<Look, 'key' | 'pitch' | 'radius' | 'dense' | 'mass'>>([...HOLES, [PULSAR.key, PULSAR]]);
export const isDrawn = (deep: Deep | undefined) => !!deep && SHOTS.has(deep.key);
/** What lies in the middle of something larger, which outshines it from afar. */
export const HOMES: Partial<Record<string, string>> = { m87star: 'm87', crabpulsar: 'm1' };

const ESO = 'https://www.eso.org/public/images/', HUBBLE = 'https://esahubble.org/images/';

/** Place from J2000 degrees and parsecs; size from the field of view in arcminutes that the picture's page gives. */
const seen = (key: string, kind: DeepKind, latin: string, ra: number, dec: number, parsecs: number, view: number, image: [who: string, url: string, title: string], mass?: number): Deep =>
  ({ key, kind, latin, at: direction(ra, dec).multiplyScalar(parsecs), radius: parsecs * PC_AU * Math.tan((view / 120) * (Math.PI / 180)), image, mass });

/** The radius of the horizon of so many Suns, in AU. */
const horizon = (key: string) => (HOLES.get(key)!.mass * 2.95325) / AU_KM;
/** A black hole that is drawn; `image` is its photograph, where there is one. */
const drawn = (key: string, latin: string, image?: Deep['image']): Deep => { const { at: [ra, dec, parsecs], mass } = HOLES.get(key)!; return { key, kind: 'hole', latin, at: direction(ra, dec).multiplyScalar(parsecs), radius: horizon(key), mass, image }; };

/** From the Sun outwards. */
export const DEEP: Deep[] = [
  { key: HOST.key, kind: 'redDwarf', latin: HOST.latin, at: HOST_AT, radius: HOST_RADIUS, mass: HOST.mass, world: 'host' },
  ...WORLDS.map((world): Deep => ({ key: world.key, kind: 'exoplanet', latin: world.latin, at: WORLD_AT.get(world.key)!, radius: radiusOf(world), world })),
  seen('m42', 'nebula', 'M42', 83.791, -5.414, 400, 30.03, ['NASA, ESA, M. Robberto (STScI/ESA) and the Hubble Space Telescope Orion Treasury Project Team', `${HUBBLE}heic0601a/`, 'Hubble’s sharpest view of the Orion Nebula']),
  drawn('gaiabh1', 'Gaia BH1'),
  seen('m1', 'remnant', 'M1', 83.636, 22.015, 2_000, 6.41, ['NASA, ESA and Allison Loll/Jeff Hester (Arizona State University). Acknowledgement: Davide De Martin (ESA/Hubble)', `${HUBBLE}heic0515a/`, 'Most detailed image of the Crab Nebula']),
  // In the middle of the picture of its nebula, so that the way there leads into that.
  { key: 'crabpulsar', kind: 'pulsar', latin: 'PSR B0531+21', at: direction(83.636, 22.015).multiplyScalar(1_999.99), radius: 12 / AU_KM, mass: PULSAR.mass },
  seen('m16', 'nebula', 'M16', 274.7, -13.82, 2_146, 32.08, ['ESO', `${ESO}eso0926a/`, 'The Eagle Nebula']),
  drawn('cygx1', 'Cygnus X-1'),
  seen('carina', 'nebula', 'NGC 3372', 161.274, -59.863, 2_350, 61.82, ['ESO. Acknowledgement: VPHAS+ Consortium/Cambridge Astronomical Survey Unit', `${ESO}eso1250a/`, 'The Carina Nebula imaged by the VLT Survey Telescope']),
  seen('tuc47', 'globular', 'NGC 104', 6.0238, -72.0813, 4_520, 28.13, ['ESO/M.-R. Cioni/VISTA Magellanic Cloud survey. Acknowledgement: Cambridge Astronomical Survey Unit', `${ESO}eso1302a/`, 'The globular star cluster 47 Tucanae'], 8.53e5),
  seen('omegacen', 'globular', 'NGC 5139', 201.697, -47.4795, 5_430, 29.99, ['ESO', `${ESO}eso0844a/`, 'The globular cluster Omega Centauri'], 3.94e6),
  seen('m13', 'globular', 'M13', 250.4218, 36.4599, 7_420, 3.53, ['NASA, ESA, and the Hubble Heritage Team (STScI/AURA)', `${HUBBLE}opo0840a/`, 'Hubble image of globular cluster M13'], 4.84e5),
  { key: 'sgra', kind: 'hole', latin: 'Sagittarius A*', at: CENTER.clone(), radius: 12_700_000 / AU_KM, mass: 4.3e6, image: ['EHT Collaboration', `${ESO}eso2208-eht-mwa/`, 'First image of our black hole'] },
  { ...seen('m54', 'globular', 'M54', 283.7639, -30.4799, 26_280, 3.49, ['ESA/Hubble & NASA', `${HUBBLE}potw1145a/`, 'First globular cluster outside the Milky Way'], 1.59e6), guest: true },
  seen('lmc', 'satellite', 'LMC', 81.294, -70.073, 49_590, 461.9, ['ESO/VMC Survey', `${ESO}eso1914a/`, 'The Large Magellanic Cloud revealed by VISTA']),
  seen('smc', 'satellite', 'SMC', 13.763, -72.964, 62_440, 313.48, ['ESO/VISTA VMC', `${ESO}eso1714a/`, 'VISTA’s view of the Small Magellanic Cloud']),
  seen('m31', 'spiral', 'M31', 10.6847, 41.2688, 761_000, 280.9, ['ESA/Hubble & Digitized Sky Survey 2. Acknowledgment: Davide De Martin (ESA/Hubble)', `${HUBBLE}heic1112f/`, 'Wide-field view of the Andromeda Galaxy']),
  seen('m33', 'spiral', 'M33', 23.467, 30.674, 840_000, 65.6, ['ESO', `${ESO}eso1424a/`, 'VST snaps a very detailed view of the Triangulum Galaxy']),
  seen('m82', 'starburst', 'M82', 148.979, 69.682, 3_530_000, 7.4, ['NASA, ESA and the Hubble Heritage Team (STScI/AURA). Acknowledgment: J. Gallagher (University of Wisconsin), M. Mountain (STScI) and P. Puxley (NSF)', `${HUBBLE}heic0604a/`, 'The magnificent starburst galaxy Messier 82']),
  seen('m81', 'spiral', 'M81', 148.891, 69.072, 3_630_000, 17.1, ['NASA, ESA and the Hubble Heritage Team (STScI/AURA). Acknowledgment: A. Zezas and J. Huchra (Harvard-Smithsonian Center for Astrophysics)', `${HUBBLE}heic0710a/`, 'Hubble photographs grand design spiral galaxy M81']),
  seen('cena', 'elliptical', 'NGC 5128', 201.365, -43.019, 3_750_000, 24.84, ['ESO', `${ESO}eso1221a/`, 'A deep look at the strange galaxy Centaurus A']),
  seen('ngc253', 'spiral', 'NGC 253', 11.876, -25.29, 3_940_000, 31.99, ['ESO/J. Emerson/VISTA. Acknowledgment: Cambridge Astronomical Survey Unit', `${ESO}eso1025a/`, 'VISTA’s infrared view of the Sculptor Galaxy (NGC 253)']),
  seen('m83', 'spiral', 'M83', 204.254, -29.866, 4_920_000, 14.95, ['ESO', `${ESO}eso0825a/`, 'Spiral galaxy Messier 83']),
  seen('m101', 'spiral', 'M101', 210.895, 54.301, 6_520_000, 10.32, ['European Space Agency & NASA. Acknowledgements: K.D. Kuntz (GSFC), F. Bresolin (University of Hawaii), J. Trauger (JPL), J. Mould (NOAO), Y.-H. Chu (University of Illinois, Urbana); Davide De Martin (ESA/Hubble); Canada-France-Hawaii Telescope/J.-C. Cuillandre/Coelum; George Jacoby, Bruce Bohannan, Mark Hanna/NOAO/AURA/NSF', `${HUBBLE}heic0602a/`, 'Largest ever galaxy portrait - stunning HD image of Pinwheel Galaxy']),
  seen('m51', 'spiral', 'M51', 202.468, 47.213, 8_580_000, 8.96, ['NASA, ESA, S. Beckwith (STScI), and The Hubble Heritage Team (STScI/AURA)', `${HUBBLE}heic0506a/`, 'Out of this whirl: The Whirlpool Galaxy (M51) and companion galaxy']),
  seen('m104', 'spiral', 'M104', 189.997, -11.623, 9_550_000, 8.31, ['NASA/ESA and The Hubble Heritage Team (STScI/AURA)', `${HUBBLE}opo0328a/`, 'Hubble mosaic of the majestic Sombrero Galaxy']),
  seen('m87', 'elliptical', 'Virgo A', 187.709, 12.391, 16_800_000, 3.17, ['NASA, ESA, and the Hubble Heritage Team (STScI/AURA). Acknowledgment: P. Cote (Herzberg Institute of Astrophysics) and E. Baltz (Stanford University)', `${HUBBLE}heic0815f/`, 'Lord of the stars']),
  drawn('m87star', 'M87*', ['EHT Collaboration', `${ESO}eso1907a/`, 'First Image of a Black Hole']),
  drawn('ton618', 'TON 618'),
];

const GALAXIES: DeepKind[] = ['satellite', 'spiral', 'elliptical', 'starburst'];
export const isGalaxy = ({ kind }: Deep) => GALAXIES.includes(kind);
/** Outside our galaxy and what goes around it. */
export const isRemote = (deep: Deep) => (isGalaxy(deep) && deep.kind !== 'satellite') || elsewhere(deep);
/** A black hole in another galaxy: from afar it is lost in the light of that. */
export const elsewhere = (deep: Deep | undefined) => deep?.kind === 'hole' && deep.at.length() > LOCAL_GROUP;
/** Our own group of galaxies reaches about this many parsecs from the Sun. */
export const LOCAL_GROUP = 1_200_000;

const quad = new PlaneGeometry(2, 2);
const flat = { transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, vertexShader: QUAD_VERTEX };

/** A photograph that always faces the viewer. What is bright in it stands out a little when the view turns. */
export class Picture implements Model {
  private readonly tilt = new Vector3();
  private readonly rest = new Vector3();
  private readonly look: Surface;
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private then = 0;

  constructor(key: string, anisotropy: number) {
    this.look = new Surface(`deep/${key}-ball`, `deep/${key}`, anisotropy);
    this.mesh = new Mesh(quad, new ShaderMaterial({ ...flat, fragmentShader: PICTURE_FRAGMENT, uniforms: { uMap: this.look.map, uTilt: { value: this.tilt }, uBright: { value: 1 } } }));
  }

  get ready() { return this.look.ready; }

  face(toward: Vector3) {
    this.rest.copy(toward);
    this.look.sharpen();
  }

  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number) {
    frame(camera, slot, toward, up, 0);
    // The depth follows the hand and then eases back.
    const passed = Math.min(0.1, Math.max(0, time - this.then));
    this.then = time;
    this.rest.lerp(toward, 1 - Math.exp(-passed * 0.5));
    const away = toward.clone().sub(this.rest).applyQuaternion(camera.quaternion.clone().invert());
    this.tilt.set(away.x + 0.12 * Math.sin(time * 0.17), away.y + 0.08 * Math.sin(time * 0.13), 0).clampLength(0, 0.7);
    this.mesh.quaternion.copy(camera.quaternion);
    this.mesh.material.uniforms.uBright.value = slot.bright;
    scene.add(this.mesh);
    renderer.render(scene, camera);
    scene.remove(this.mesh);
  }
}

const numbers = (hex: string) => new Vector3(...[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255));

const soft = (count: number) => Array.from({ length: count }, () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }));
/** What the rays meet, for each pixel; nothing can be mixed between two of them. */
const rays = () => new WebGLRenderTarget(1, 1, { count: 3, type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });

/** The pictures that are kept of one hole: the latest, and the last before it was seen more finely; and small soft ones for its glow. */
class Kept {
  owner: Hole | null = null;
  used = 0;
  readonly rays = rays();
  lit = soft(2);
  readonly near = soft(2);
  readonly far = soft(2);
}

/** A black hole: light is followed on its bent way past the hole and through the glowing disc around it. */
export class Hole implements Model {
  readonly ready = true;
  /**
   * Every pixel follows a ray in many steps, so a large screen gets no more of them than this and a soft enlargement:
   * the first number while the view moves. Once it stands or only drifts, finer rays are followed in so many parts,
   * one in each picture of the screen. The gas flows along them in every picture.
   */
  private static readonly PIXELS = { moving: 900_000, standing: 3_400_000 };
  /** Part of the rays that are followed; fewer where the graphics card cannot keep up, or fewer pixels alone would hardly help. */
  static thrift = 1;
  private static readonly PARTS = 10;
  /** Slower than this in a second, it drifts; and so many seconds later it stands. */
  private static readonly DRIFT = 0.025;
  private static readonly CALM = 0.15;
  /** Seconds in which the finer picture takes over. */
  private static readonly FOCUS = 0.35;
  /** Rows of the small pictures that the glow is made of. */
  private static readonly GLOW = { near: 320, far: 72 };
  /** On a flight from one to another there are two at once, never more; but only one of them is ever stood at. */
  private static readonly kept = [new Kept(), new Kept()];
  private static fine: { rays: WebGLRenderTarget; owner: Hole | null } | null = null;
  private static readonly streaks = new WebGLRenderTarget(2048, 1024, { depthBuffer: false, wrapS: RepeatWrapping, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
  private static painted = false;
  /** Half the width of the drawing. */
  private readonly reach: number;
  private part = 0;
  /** Since when it is seen finely, and since when the view stands. */
  private sharp = 0;
  private calm = 0;
  private then = 0;
  private readonly seen = new Matrix4();
  private readonly now = new Matrix4();
  /** The viewer of the fine rays in the making. */
  private readonly eye = new PerspectiveCamera();
  private readonly room = new Scene();
  private readonly lens: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly blur: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly screen = new Vector2();
  private readonly side = new Vector3();
  private readonly tracer: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor(private readonly look: Look) {
    const { inner, outer, thick, dense, flow, grain, bright, shift, tints: [cool, warm, hot], roll, away, glow, jet = 0, star } = look;
    this.reach = Math.max(outer * 1.45, 17);
    const view = { uToward: { value: new Vector3() }, uReach: { value: this.reach }, uRoll: { value: roll }, uJet: { value: jet }, uDisc: { value: new Vector4(inner, outer, thick, dense) } };
    this.tracer = new Mesh(quad, new ShaderMaterial({
      ...flat, blending: NoBlending, glslVersion: GLSL3, fragmentShader: RAYS_FRAGMENT,
      uniforms: { ...view, uSide: { value: this.side }, uUp: { value: new Vector3() }, uShift: { value: shift }, uAway: { value: away }, uStar: { value: new Vector4(0, 0, 0, 0) }, uStarlight: { value: star ? numbers(star.color) : new Vector3() } },
    }));
    this.mesh = new Mesh(quad, new ShaderMaterial({
      ...flat, blending: NoBlending, fragmentShader: HOLE_FRAGMENT,
      uniforms: {
        ...view, uFirst: { value: null }, uSecond: { value: null }, uRest: { value: null }, uStreaks: { value: null }, uTime: { value: 0 }, uBright: { value: 1 },
        uGas: { value: new Vector3(flow, grain, bright) }, uCool: { value: numbers(cool) }, uWarm: { value: numbers(warm) }, uHot: { value: numbers(hot) },
      },
    }));
    this.mesh.scale.setScalar(this.reach);
    this.tracer.scale.setScalar(this.reach);
    const both = () => ({ uBefore: { value: null }, uMap: { value: null }, uPart: { value: 1 } });
    this.lens = new Mesh(quad, new ShaderMaterial({ ...flat, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, vertexShader: VEIL_VERTEX, fragmentShader: LENS_FRAGMENT, uniforms: { ...both(), uNear: { value: null }, uFar: { value: null }, uGlow: { value: glow } } }));
    this.blur = new Mesh(quad, new ShaderMaterial({ ...flat, blending: NoBlending, vertexShader: VEIL_VERTEX, fragmentShader: SOFT_FRAGMENT, uniforms: { ...both(), uStep: { value: new Vector2() } } }));
    this.lens.frustumCulled = this.blur.frustumCulled = false;
  }

  face(toward: Vector3, up: Vector3) {
    const { star, away } = this.look;
    if (!star) return;
    // It stands at its place in the picture when the visit begins, and stays there in the sky.
    const side = new Vector3().crossVectors(up, toward).normalize(), top = new Vector3().crossVectors(toward, side);
    const { x, y, z } = toward.clone().multiplyScalar(-away).addScaledVector(side, star.right).addScaledVector(top, star.up).normalize();
    (this.tracer.material.uniforms.uStar.value as Vector4).set(x, y, z, star.wide / away);
  }

  /** Everything that can be done before anybody goes there. */
  warm(renderer: WebGLRenderer, camera: PerspectiveCamera) {
    if (!Hole.painted) {
      renderer.setRenderTarget(Hole.streaks);
      const compiled = renderer.compileAsync(Hole.veil, camera);
      renderer.setRenderTarget(null);
      void compiled.then(() => Hole.paint(renderer, camera));
    }
    warm(renderer, this.tracer, camera, Hole.kept[0].rays);
    warm(renderer, this.mesh, camera, Hole.kept[0].lit[0]);
    warm(renderer, this.blur, camera, Hole.kept[0].near[0]);
    warm(renderer, this.lens, camera);
  }

  private static readonly veil = (() => {
    const sheet = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ vertexShader: VEIL_VERTEX, fragmentShader: STREAKS_FRAGMENT, depthTest: false }));
    sheet.frustumCulled = false;
    return new Scene().add(sheet);
  })();
  /** The streaks are the same for every hole and every picture, so they are painted once and then only looked up. */
  private static paint(renderer: WebGLRenderer, camera: PerspectiveCamera) {
    if (this.painted) return;
    renderer.setRenderTarget(this.streaks);
    renderer.render(this.veil, camera);
    renderer.setRenderTarget(null);
    this.painted = !cardOf(renderer)?.missed;
  }

  /** Room for its pictures; what nobody has looked at for the longest time gives way. */
  private keep(now: number): Kept {
    let kept = Hole.kept.find(({ owner }) => owner === this);
    if (!kept) {
      kept = Hole.kept.reduce((a, b) => (a.used <= b.used ? a : b));
      kept.owner = this;
      this.part = this.sharp = this.then = this.calm = 0;
    }
    kept.used = now;
    return kept;
  }

  ahead(renderer: WebGLRenderer, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number) {
    frame(camera, slot, toward, up, 0);
    const { eye, room, tracer, mesh } = this, now = performance.now() / 1000, kept = this.keep(now), { width, height } = renderer.getDrawingBufferSize(this.screen), { PIXELS, PARTS } = Hole;
    const ways = tracer.material.uniforms, gas = mesh.material.uniforms;
    Hole.paint(renderer, camera);
    gas.uStreaks.value = Hole.streaks.texture;
    /** Takes the view for all the parts of a picture. */
    const hold = () => {
      eye.copy(camera);
      this.side.set(1, 0, 0).applyQuaternion(camera.quaternion);
      ways.uUp.value.set(0, 1, 0).applyQuaternion(camera.quaternion);
      ways.uToward.value.copy(toward);
      mesh.quaternion.copy(camera.quaternion);
      tracer.quaternion.copy(camera.quaternion);
    };
    const sized = (into: WebGLRenderTarget, pixels: number) => { const scale = Math.min(1, Math.sqrt((pixels * Hole.thrift) / (width * height))); into.setSize(Math.ceil(width * scale), Math.ceil(height * scale)); return into; };
    const drawn = (what: Mesh, into: WebGLRenderTarget) => {
      renderer.setRenderTarget(into);
      // Around the drawing nothing hides the stars.
      renderer.setClearAlpha(0);
      renderer.clear();
      renderer.setClearAlpha(1);
      renderer.render(room.add(what), eye);
      room.remove(what);
    };
    this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const passed = Math.min(now - this.then, 0.25), most = Math.max(1e-5, Hole.DRIFT * passed), still = !!this.then && this.now.elements.every((v, i) => Math.abs(v - this.seen.elements[i]) < most);
    this.seen.copy(this.now);
    this.then = now;
    this.calm = still ? this.calm + passed : 0;
    Hole.fine ??= { rays: rays(), owner: null };
    const { fine } = Hole;
    if (!still || fine.owner !== this) { this.part = 0; this.sharp = 0; }
    if (this.calm > Hole.CALM) {
      // Seen finely already, the rays are only brought up to where the view has drifted; before that, the coarse ones go on.
      if (this.part === 0) { fine.owner = this; hold(); sized(fine.rays, PIXELS.standing); }
      const into = fine.rays, row = (n: number) => Math.round((n / PARTS + (0.45 * Math.sin((2 * Math.PI * n) / PARTS)) / (2 * Math.PI)) * into.height);
      // The rows through the middle take longest, so they come in smaller parts.
      into.scissorTest = true;
      into.scissor.set(0, row(this.part), into.width, row(this.part + 1) - row(this.part));
      drawn(tracer, into);
      this.part++;
      if (this.part === PARTS) { this.part = 0; if (!this.sharp) { this.sharp = now; kept.lit.reverse(); } }
    }
    if (!this.sharp) {
      hold();
      drawn(tracer, sized(kept.rays, PIXELS.moving));
    }
    const [latest, last] = kept.lit, by = this.sharp ? fine.rays : kept.rays;
    [gas.uFirst.value, gas.uSecond.value, gas.uRest.value] = by.textures;
    gas.uTime.value = time;
    gas.uBright.value = slot.bright;
    latest.setSize(by.width, by.height);
    drawn(mesh, latest);
    // The first fine picture takes over from the last one in motion.
    const { near, far } = kept, lens = this.lens.material.uniforms, soft = this.blur.material.uniforms;
    lens.uBefore.value = last.texture;
    lens.uMap.value = latest.texture;
    lens.uPart.value = this.sharp ? smooth(0, Hole.FOCUS, now - this.sharp) : 1;
    const spread = (before: Texture, map: Texture, part: number, by: WebGLRenderTarget[], rows: number, wide: number) => {
      const columns = Math.ceil((rows * width) / height);
      by.forEach((into, i) => {
        into.setSize(columns, rows);
        soft.uBefore.value = i ? by[0].texture : before;
        soft.uMap.value = i ? by[0].texture : map;
        soft.uPart.value = i ? 1 : part;
        soft.uStep.value.set(i ? 0 : wide / columns, i ? wide / rows : 0);
        renderer.setRenderTarget(into);
        renderer.render(room.add(this.blur), eye);
      });
      room.remove(this.blur);
      return by[1].texture;
    };
    lens.uNear.value = spread(last.texture, latest.texture, lens.uPart.value, near, Hole.GLOW.near, 1.3);
    lens.uFar.value = spread(near[1].texture, near[1].texture, 1, far, Hole.GLOW.far, 2);
    renderer.setRenderTarget(null);
    // What still lacks its shaders is not to be kept.
    if (cardOf(renderer)?.missed) this.part = this.sharp = this.calm = 0;
  }

  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    renderer.render(scene.add(this.lens), camera);
    scene.remove(this.lens);
  }
}
