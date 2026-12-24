import {
  AdditiveBlending, HalfFloatType, Matrix4, Mesh, NoBlending, type PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import { warm } from './warm';
import { AU_KM, PC_AU } from './bodies';
import { CENTER, toward as direction } from './galaxy';
import { frame, Surface, type Model, type Slot } from './globe';
import { HOLE_FRAGMENT, PICTURE_FRAGMENT, QUAD_VERTEX, STREAKS_FRAGMENT, VEIL_FRAGMENT, VEIL_VERTEX } from './glsl';

export type DeepKind = 'hole' | 'nebula' | 'remnant' | 'globular' | 'satellite' | 'spiral' | 'elliptical' | 'starburst';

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
  /** Came with a small galaxy that ours is pulling apart. */
  guest?: boolean;
  /** Credit line and source of the picture. */
  image: [who: string, url: string, title: string];
}

const ESO = 'https://www.eso.org/public/images/', HUBBLE = 'https://esahubble.org/images/';

/** Place from J2000 degrees and parsecs; size from the field of view in arcminutes that the picture's page gives. */
const seen = (key: string, kind: DeepKind, latin: string, ra: number, dec: number, parsecs: number, view: number, image: [who: string, url: string, title: string], mass?: number): Deep =>
  ({ key, kind, latin, at: direction(ra, dec).multiplyScalar(parsecs), radius: parsecs * PC_AU * Math.tan((view / 120) * (Math.PI / 180)), image, mass });

/** From the Sun outwards. */
export const DEEP: Deep[] = [
  seen('m42', 'nebula', 'M42', 83.791, -5.414, 400, 30.03, ['NASA, ESA, M. Robberto (STScI/ESA) and the Hubble Space Telescope Orion Treasury Project Team', `${HUBBLE}heic0601a/`, 'Hubble’s sharpest view of the Orion Nebula']),
  seen('m1', 'remnant', 'M1', 83.636, 22.015, 2_000, 6.41, ['NASA, ESA and Allison Loll/Jeff Hester (Arizona State University). Acknowledgement: Davide De Martin (ESA/Hubble)', `${HUBBLE}heic0515a/`, 'Most detailed image of the Crab Nebula']),
  seen('m16', 'nebula', 'M16', 274.7, -13.82, 2_146, 32.08, ['ESO', `${ESO}eso0926a/`, 'The Eagle Nebula']),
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
];

const GALAXIES: DeepKind[] = ['satellite', 'spiral', 'elliptical', 'starburst'];
export const isGalaxy = ({ kind }: Deep) => GALAXIES.includes(kind);
/** A galaxy that does not go around ours. */
export const isRemote = (deep: Deep) => isGalaxy(deep) && deep.kind !== 'satellite';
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

/** A black hole: light is followed on its bent way past the hole and through the glowing disc around it. */
export class Hole implements Model {
  readonly ready = true;
  /** Half the width of the drawing, in radii of the horizon. */
  static readonly REACH = 12;
  /**
   * Every pixel follows a ray in many steps, so a large screen gets no more of them than this and a soft enlargement:
   * the first number while the view moves. While it stands, only the gas moves, and slowly: then a finer picture is made
   * in so many parts, one in each picture of the screen, and one such picture passes into the next.
   */
  private static readonly PIXELS = { moving: 800_000, standing: 3_400_000 };
  private static readonly PARTS = 6;
  /** The one before, the latest, and the one in the making. */
  private buffers = [0, 1, 2].map(() => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }));
  private part = 0;
  /** Whether the latest has one before it to come from. */
  private paired = false;
  private moment = 0;
  private bright = 0;
  private readonly seen = new Matrix4();
  private readonly now = new Matrix4();
  private readonly veil: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly screen = new Vector2();
  private readonly side = new Vector3();
  private readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor() {
    this.mesh = new Mesh(quad, new ShaderMaterial({
      ...flat, blending: NoBlending, fragmentShader: HOLE_FRAGMENT,
      uniforms: { uStreaks: { value: null }, uSide: { value: this.side }, uUp: { value: new Vector3() }, uToward: { value: new Vector3() }, uReach: { value: Hole.REACH }, uTime: { value: 0 }, uBright: { value: 1 } },
    }));
    this.mesh.scale.setScalar(Hole.REACH);
    this.veil = new Mesh(quad, new ShaderMaterial({ ...flat, vertexShader: VEIL_VERTEX, fragmentShader: VEIL_FRAGMENT, uniforms: { uBefore: { value: null }, uMap: { value: null }, uPart: { value: 1 } } }));
    this.veil.frustumCulled = false;
  }

  face() { /* it looks at nobody */ }

  /** Everything that can be done before anybody goes there. */
  warm(renderer: WebGLRenderer, camera: PerspectiveCamera) {
    this.mesh.material.uniforms.uStreaks.value ??= this.paint(renderer, camera);
    warm(renderer, this.mesh, camera, this.buffers[0]);
    warm(renderer, this.veil, camera);
  }

  /** The streaks are the same for every frame, so they are painted once and then only looked up. */
  private paint(renderer: WebGLRenderer, camera: PerspectiveCamera) {
    const target = new WebGLRenderTarget(1024, 512, { depthBuffer: false, wrapS: RepeatWrapping }), scene = new Scene();
    const sheet = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ vertexShader: VEIL_VERTEX, fragmentShader: STREAKS_FRAGMENT, depthTest: false }));
    sheet.frustumCulled = false;
    renderer.setRenderTarget(target);
    renderer.render(scene.add(sheet), camera);
    renderer.setRenderTarget(null);
    return target.texture;
  }

  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number) {
    frame(camera, slot, toward, up, 0);
    const { uStreaks, uUp, uToward, uTime, uBright } = this.mesh.material.uniforms;
    uStreaks.value ??= this.paint(renderer, camera);
    this.side.set(1, 0, 0).applyQuaternion(camera.quaternion);
    uUp.value.set(0, 1, 0).applyQuaternion(camera.quaternion);
    uToward.value.copy(toward);
    uTime.value = time;
    uBright.value = slot.bright;
    this.mesh.quaternion.copy(camera.quaternion);
    const { width, height } = renderer.getDrawingBufferSize(this.screen), { PIXELS, PARTS } = Hole, { uBefore, uMap, uPart } = this.veil.material.uniforms;
    const [before, latest, next] = this.buffers;
    const make = (into: WebGLRenderTarget, pixels: number, part?: number) => {
      const scale = Math.min(1, Math.sqrt(pixels / (width * height))), wide = Math.ceil(width * scale), high = Math.ceil(height * scale);
      if (!part) into.setSize(wide, high);
      // The rows through the middle take longest, so they come in smaller parts.
      const row = (n: number) => Math.round((n / PARTS + (0.45 * Math.sin((2 * Math.PI * n) / PARTS)) / (2 * Math.PI)) * into.height);
      into.scissorTest = part !== undefined;
      if (part !== undefined) into.scissor.set(0, row(part), into.width, row(part + 1) - row(part));
      renderer.setRenderTarget(into);
      renderer.clear();
      renderer.render(scene.add(this.mesh), camera);
      renderer.setRenderTarget(null);
      scene.remove(this.mesh);
    };
    this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const stands = this.now.elements.every((v, i) => Math.abs(v - this.seen.elements[i]) < 1e-5) && slot.bright === this.bright;
    this.seen.copy(this.now);
    this.bright = slot.bright;
    if (!stands) {
      make(latest, PIXELS.moving);
      this.part = 0;
      this.paired = false;
    } else {
      if (this.part === 0) this.moment = time;
      uTime.value = this.moment;
      make(next, PIXELS.standing, this.part);
      this.part++;
      if (this.part === PARTS) { this.buffers = [latest, next, before]; this.part = 0; this.paired = true; }
    }
    uBefore.value = this.buffers[0].texture;
    uMap.value = this.buffers[1].texture;
    // Each passes into the one after it while that is made; the first fine one takes over from the last one in motion.
    uPart.value = this.paired ? this.part / PARTS : 1;
    renderer.render(scene.add(this.veil), camera);
    scene.remove(this.veil);
  }
}
