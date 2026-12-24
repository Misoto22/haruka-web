import {
  AdditiveBlending, BackSide, Color, Data3DTexture, DoubleSide, ExternalTexture, Group, Mesh, PerspectiveCamera, LinearFilter, Quaternion, RedFormat, RepeatWrapping, RingGeometry, Scene, ShaderMaterial,
  SphereGeometry, type Texture, Vector3, type WebGLRenderer,
} from 'three';
import { SUN, type Body } from './bodies';
import { smooth } from './curves';
import { AURORA_FRAGMENT, GLOBE_VERTEX, HALO_FRAGMENT, PLANET_FRAGMENT, RING_FRAGMENT, STAR_FRAGMENT } from './glsl';

/** Where a globe is drawn: its radius and centre in units of half the screen height. */
export interface Slot {
  radius: number;
  x?: number;
  y: number;
  bright: number;
  /** Distance from the middle in radii, for what may be looked at from inside its own ball. */
  away?: number;
  /** The same for the close-up. */
  rest?: number;
}

/** What can be drawn at a slot: a globe, a photograph or a black hole. */
export interface Model {
  readonly ready: boolean;
  /** Called when a visit begins. */
  face(toward: Vector3, up: Vector3, time: number): void;
  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number): void;
}

const waiting: { picture: ImageBitmap; anisotropy: number; plain: boolean; done: (map: Texture) => void }[] = [];

/** Loads a picture from `public/`; a `plain` one holds numbers instead of colours. The browser decodes it away from the page's own thread. */
export async function mapOf(name: string, anisotropy: number, priority: RequestPriority, plain = false): Promise<Texture> {
  const answer = await fetch(`${import.meta.env.BASE_URL}${name}.webp`, { priority });
  if (!answer.ok) throw new Error(String(answer.status));
  const picture = await createImageBitmap(await answer.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const shape = picture.width / picture.height;
  return new Promise((done) => { waiting.push({ picture, anisotropy, plain, done: (map) => { map.userData.shape = shape; done(map); } }); });
}

/** Puts a picture on the graphics card. three.js would reserve the room first and fill it afterwards, which takes ten times as long. */
export function sent(renderer: WebGLRenderer, picture: ImageBitmap, anisotropy: number, coloured = true, repeats = false, single = false): ExternalTexture {
  const gl = renderer.getContext() as WebGL2RenderingContext, texture = gl.createTexture();
  renderer.state.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, single ? gl.R8 : coloured ? gl.SRGB8_ALPHA8 : gl.RGBA8, single ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, picture);
  gl.generateMipmap(gl.TEXTURE_2D);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, repeats ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, anisotropy);
  renderer.state.unbindTexture();
  const map = new ExternalTexture(texture);
  map.addEventListener('dispose', () => gl.deleteTexture(texture));
  return map;
}

/** A picture in two sizes. The small one comes with the page; the large one is fetched when its object is visited. */
export class Surface {
  readonly map = { value: null as Texture | null };
  /** So many large ones stay on the graphics card; the one not looked at for longest gives way. */
  private static readonly KEPT = matchMedia('(pointer: coarse)').matches ? 2 : 3;
  private static readonly open: Surface[] = [];
  /** How steep the ground is: towards the east in the upper half, towards the north in the lower. Comes with the large one. */
  readonly relief = { value: null as Texture | null };
  readonly rough = { value: 0 };
  private small: Texture | null = null;
  private large: Texture | null = null;
  private asked = false;
  private begun = false;
  private fined = false;

  /** One that is `late` waits until somebody first wants to draw it. */
  constructor(private readonly first: string, private readonly full: string | null, private readonly anisotropy: number, late = false, private readonly slopes: string | null = null, private readonly finest: string | null = null) {
    if (!late) this.begin();
  }

  private begin() {
    if (this.begun) return;
    this.begun = true;
    void this.load(this.first, 'low', (map) => { this.small = map; if (!this.large) this.map.value = map; });
  }

  get ready() { this.begin(); return !!this.map.value; }

  /** On a slow line, what is looked at goes before what may be looked at later. */
  private load(name: string, priority: RequestPriority, done: (map: Texture) => void, plain = false) {
    return mapOf(name, this.anisotropy, priority, plain).then(done, (error: unknown) => console.warn(`picture ${name} did not load`, error));
  }

  sharpen() {
    const { open } = Surface;
    if (!this.full || open[0] === this) return;
    const before = open.indexOf(this);
    if (before > 0) open.splice(before, 1);
    open.unshift(this);
    if (open.length > Surface.KEPT) open.pop()!.release();
    if (this.asked || this.large) return;
    this.asked = true;
    void this.load(this.full, 'high', (map) => {
      this.asked = false;
      // It may have been left again while it was on its way.
      if (!open.includes(this)) { map.dispose(); return; }
      this.large = this.map.value = map;
    });
    if (this.slopes) void this.load(this.slopes, 'high', (map) => {
      if (this.relief.value || !open.includes(this)) { map.dispose(); return; }
      this.relief.value = map;
      this.rough.value = 1;
    }, true);
  }

  /** Finer still, for whoever stands so close that the large one would look soft. */
  polish() {
    if (!this.finest || this.fined || !this.large) return;
    this.fined = true;
    void this.load(this.finest, 'high', (map) => {
      if (!this.large) { this.fined = false; map.dispose(); return; }
      this.large.dispose();
      this.large = this.map.value = map;
    });
  }

  private release() {
    this.fined = false;
    this.relief.value?.dispose();
    this.relief.value = null;
    this.rough.value = 0;
    if (!this.large) return;
    this.map.value = this.small;
    this.large.dispose();
    this.large = null;
  }
}

/** Sets a camera so that something of radius 1 at the origin fills the slot. A flat thing has its edge at the middle's distance. */
export function frame(camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, bulge = 1) {
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const away = slot.away ?? (bulge ? 1 / Math.sin(Math.atan(slot.radius * half)) : 1 / (slot.radius * half));
  camera.position.copy(toward).multiplyScalar(away);
  camera.up.copy(up);
  camera.lookAt(0, 0, 0);
  camera.near = Math.max(slot.away ? away * 0.03 : 0.03, away - 4);
  camera.far = away + 4;
  shifted(camera, slot.y, slot.x);
  camera.updateMatrixWorld();
}

const sphere = new SphereGeometry(1, 160, 96);
const shell = new SphereGeometry(1.7, 64, 40);
const curtain = new SphereGeometry(1.044, 96, 64);
const Y = new Vector3(0, 1, 0);
/** Over the viewer's shoulder, so that a close-up is never dark; a world with lamps shows some of its night, unless it fills the view behind a spacecraft. */
const SHOULDER = new Vector3(-0.22, 0.86, 0.46).normalize(), EVENING = new Vector3(-0.93, 0.08, 0.1).normalize();

/** Random values at the corners of a grid, by the formula of `hash` in the shaders; the graphics card blends between them. */
const NOISE_SIDE = 64, part = (v: number) => v - Math.floor(v);
const cornerOf = (i: number) => {
  let x = part((i % NOISE_SIDE) * 443.897), y = part((Math.floor(i / NOISE_SIDE) % NOISE_SIDE) * 441.423), z = part(Math.floor(i / NOISE_SIDE ** 2) * 437.195);
  const all = x * (y + 19.19) + y * (z + 19.19) + z * (x + 19.19);
  x += all; y += all; z += all;
  return part((x + y) * z);
};
const noise = new Data3DTexture(Uint8Array.from({ length: NOISE_SIDE ** 3 }, (_, i) => cornerOf(i) * 256), NOISE_SIDE, NOISE_SIDE, NOISE_SIDE);
noise.format = RedFormat;
noise.minFilter = noise.magFilter = LinearFilter;
noise.wrapS = noise.wrapT = noise.wrapR = RepeatWrapping;
noise.unpackAlignment = 1;
noise.needsUpdate = true;

export class Globe implements Model {
  /** From this radius on the small map would look soft. */
  private static readonly CLOSE = 0.3;
  readonly root = new Group();
  private readonly spin = new Quaternion();
  private readonly lean = new Quaternion();
  private readonly shared = {
    uRim: { value: new Color() }, uLight: { value: new Vector3() }, uLightObject: { value: new Vector3() },
    uBright: { value: 1 }, uTime: { value: 0 }, uEye: { value: new Vector3() },
  };
  private readonly night: Surface | null = null;
  private readonly surface: Mesh;
  private readonly look: Surface | null = null;
  private base = 0;
  private since = -1;

  /** A planet with a map, or any star, which is drawn from noise in its colour. */
  constructor(color: string, readonly body?: Body, anisotropy = 1) {
    const { shared } = this;
    shared.uRim.value.set(color);
    const isStar = !body || !!body.star;
    if (!isStar) this.look = new Surface(`maps/${body.key}${body.fine ? '-small' : ''}`, body.fine ? `maps/${body.key}` : null, anisotropy, !!body.planet || !!body.minor, body.relief ? `maps/${body.key}-relief` : null, body.finest ? `maps/${body.key}-large` : null);
    if (body?.lit) this.night = new Surface(`maps/${body.key}-night`, null, anisotropy, true);
    const uniforms: Record<string, { value: unknown }> = {
      ...shared, uNoise: { value: noise }, uMap: this.look?.map ?? { value: null }, uRelief: this.look?.relief ?? { value: null }, uRough: this.look?.rough ?? { value: 0 }, uGrain: { value: body?.grain ?? 0 },
      uTone: { value: body?.tone ?? 1 }, uRinged: { value: body?.rings ? 1 : 0 },
      uNightMap: this.night?.map ?? { value: null }, uLit: { value: body?.lit ? 1 : 0 },
    };
    this.surface = new Mesh(sphere, new ShaderMaterial({ vertexShader: GLOBE_VERTEX, fragmentShader: isStar ? STAR_FRAGMENT : PLANET_FRAGMENT, uniforms }));
    this.root.add(this.surface);
    this.lean.setFromAxisAngle(new Vector3(-0.35, 0, -1).normalize(), ((body ?? SUN).tilt * Math.PI) / 180);
    const halo = new Mesh(shell, new ShaderMaterial({
      vertexShader: GLOBE_VERTEX, fragmentShader: HALO_FRAGMENT, side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { ...shared, uHalo: { value: (body ?? SUN).halo }, uEven: { value: isStar ? 1 : 0 } },
    }));
    this.root.add(halo);
    if (body?.lit) {
      const aurora = new Mesh(curtain, new ShaderMaterial({ vertexShader: GLOBE_VERTEX, fragmentShader: AURORA_FRAGMENT, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { ...shared, uNoise: { value: noise } } }));
      aurora.renderOrder = 3;
      this.surface.add(aurora);
    }
    if (body?.rings) {
      const ring = new Mesh(new RingGeometry(...body.rings, 200, 1).rotateX(-Math.PI / 2), new ShaderMaterial({
        vertexShader: GLOBE_VERTEX, fragmentShader: RING_FRAGMENT, side: DoubleSide, transparent: true, depthWrite: false, uniforms: { ...shared },
      }));
      ring.renderOrder = 2;
      this.surface.add(ring);
    }
  }

  /** Which way its north pole points. */
  get axis() { return new Vector3(0, 1, 0).applyQuaternion(this.lean); }

  get ready() { return !this.look || this.look.ready; }

  /** Hands one loaded map to the graphics card. Once per frame, so that no frame has to take them all. */
  static prepare(renderer: WebGLRenderer) {
    const next = waiting.shift();
    if (!next) return;
    const map = sent(renderer, next.picture, next.anisotropy, !next.plain, false, next.plain);
    next.picture.close();
    next.done(map);
  }

  face(toward: Vector3, up: Vector3, time: number) {
    this.look?.sharpen();
    this.turn(toward, up, time);
  }

  /** Turns the best known side to the viewer. */
  private turn(toward: Vector3, up: Vector3, time: number) {
    if (this.body?.front === undefined) return;
    // On the page the middle of the visible part lies up and to the left of the globe's own middle.
    const side = new Vector3().crossVectors(up, toward).normalize();
    const to = toward.clone().addScaledVector(side, -0.35).applyQuaternion(this.lean.clone().invert());
    const u = this.body.front * 2 * Math.PI;
    this.base = Math.atan2(to.x, to.z) - Math.atan2(-Math.cos(u), Math.sin(u));
    this.since = time;
  }

  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number) {
    frame(camera, slot, toward, up);
    if (this.since < 0) this.turn(toward, up, time);
    if (slot.radius > Globe.CLOSE) { this.look?.sharpen(); void this.night?.ready; }
    // The large map has 4096 points around the globe. A phone is too small to show more, and has no room for it.
    if (slot.radius * renderer.domElement.height * Math.PI > 4096 * 1.2 && Math.min(screen.width, screen.height) > 600) this.look?.polish();
    // A world known from one side only sways instead of turning, so that this side stays in view.
    const turn = this.body?.front === undefined ? time * 0.025 + 2.2 : this.night ? this.base + (time - this.since) * 0.02 : this.base + 0.4 * Math.sin((time - this.since) * 0.06);
    this.spin.setFromAxisAngle(Y, turn);
    this.surface.quaternion.copy(this.lean).multiply(this.spin);
    this.shared.uLight.value.copy(SHOULDER).lerp(EVENING, this.night ? 1 - smooth(1.6, 2.2, slot.radius) : 0).normalize().applyQuaternion(camera.quaternion);
    this.shared.uLightObject.value.copy(this.shared.uLight.value).applyQuaternion(this.surface.quaternion.clone().invert());
    this.shared.uEye.value.copy(camera.position).applyQuaternion(this.surface.quaternion.clone().invert());
    this.shared.uBright.value = slot.bright;
    this.shared.uTime.value = time;
    scene.add(this.root);
    renderer.clearDepth();
    renderer.render(scene, camera);
    scene.remove(this.root);
  }
}

/** Moves the picture up or down without distorting what is in it. */
export function shifted(camera: PerspectiveCamera, y: number, x = 0) {
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8] -= x;
  camera.projectionMatrix.elements[9] -= y;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

export function globesOf(bodies: Body[], anisotropy: number): Map<string, Globe> {
  return new Map(bodies.map((body) => [body.key, new Globe(body.glow, body, anisotropy)]));
}
