import type { Card } from './card/card';
import {
  AdditiveBlending, BackSide, ClampToEdgeWrapping, Color, Data3DTexture, DoubleSide, ExternalTexture, Group, Mesh, PerspectiveCamera, PlaneGeometry, LinearFilter, LinearMipmapLinearFilter, Quaternion, RedFormat, RepeatWrapping, RingGeometry, Scene, ShaderMaterial,
  SphereGeometry, type Texture, Vector2, Vector3, type WebGLRenderer,
} from 'three';
import { ask } from './ask';
import { cardOf } from './card/which';
import { SUN, type Body } from './bodies';
import { mix, smooth } from './curves';
import { AURORA_FRAGMENT, GLOBE_VERTEX, HALO_FRAGMENT, PLANET_FRAGMENT, GEYSER_FRAGMENT, GEYSER_VERTEX, RING_FRAGMENT, STAR_FRAGMENT, STAR_VERTEX } from './glsl';

/** Where a globe is drawn: its radius and centre in units of half the screen height. */
export interface Slot {
  radius: number;
  x?: number;
  y: number;
  bright: number;
  /** How much it covers of what is behind it, up to 1. */
  solid?: number;
  /** How much there is of the light around it, up to 1. */
  glow?: number;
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
  /** What it draws elsewhere before it can be drawn itself. Called before anything of the picture is there: to leave a picture halfway makes the graphics card write all of it to memory and read it back. */
  ahead?(renderer: WebGLRenderer, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number): void;
  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number): void;
}

const waiting: { strips: ImageBitmap[]; width: number; height: number; rows: number; next: number; map?: ExternalTexture; anisotropy: number; plain: boolean; done: (map: Texture) => void }[] = [];
/** So many pixels go to the graphics card in one frame; the largest map in one piece would hold the picture up. */
const STRIP = 2 ** 21;

/** Loads a picture from `public/`; a `plain` one holds numbers instead of colours. The browser decodes it away from the page's own thread. */
export async function mapOf(name: string, anisotropy: number, priority: RequestPriority, plain = false): Promise<Texture> {
  const picture = await createImageBitmap(await ask(`${name}.webp`, priority), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const { width, height } = picture, shape = width / height, rows = Math.ceil(STRIP / width);
  let strips = [picture];
  if (height > rows) {
    strips = await Promise.all(Array.from({ length: Math.ceil(height / rows) }, (_, i) => createImageBitmap(picture, 0, i * rows, width, Math.min(rows, height - i * rows), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })));
    picture.close();
  }
  return new Promise((done) => { waiting.push({ strips, width, height, rows, next: 0, anisotropy, plain, done: (map) => { map.userData.shape = shape; done(map); } }); });
}

/** Puts a picture on the graphics card. three.js would reserve the room first and fill it afterwards, which takes ten times as long. */
export function sent(renderer: WebGLRenderer, picture: ImageBitmap, anisotropy: number, coloured = true, repeats = false, single = false): ExternalTexture {
  const card = cardOf(renderer);
  if (card) {
    const map = pasted(card, picture.width, picture.height, anisotropy, coloured, single, repeats);
    card.pasting.paste(idOf(map), picture, 0);
    card.pasting.end(idOf(map));
    return map;
  }
  const map = begun(renderer, anisotropy, repeats), gl = renderer.getContext() as WebGL2RenderingContext;
  onto(renderer, map, () => {
    gl.texImage2D(gl.TEXTURE_2D, 0, ...kindOf(gl, coloured, single), gl.UNSIGNED_BYTE, picture);
    gl.generateMipmap(gl.TEXTURE_2D);
  });
  return map;
}
/** The same where the card draws. */
function pasted({ pasting }: Card, width: number, height: number, anisotropy: number, coloured: boolean, single: boolean, repeats = false): ExternalTexture {
  const id = pasting.begin(width, height, coloured, single), map = new ExternalTexture(id as unknown as WebGLTexture), wrap = repeats ? RepeatWrapping : ClampToEdgeWrapping;
  Object.assign(map, { wrapS: wrap, wrapT: wrap, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, anisotropy });
  map.addEventListener('dispose', () => pasting.drop(id));
  return map;
}
const idOf = (map: ExternalTexture) => map.sourceTexture as unknown as number;
const kindOf = (gl: WebGL2RenderingContext, coloured: boolean, single: boolean) => [single ? gl.R8 : coloured ? gl.SRGB8_ALPHA8 : gl.RGBA8, single ? gl.RED : gl.RGBA] as const;
function onto(renderer: WebGLRenderer, map: ExternalTexture, work: () => void) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  renderer.state.bindTexture(gl.TEXTURE_2D, map.sourceTexture as WebGLTexture);
  work();
  renderer.state.unbindTexture();
}
/** A texture with nothing in it yet. */
function begun(renderer: WebGLRenderer, anisotropy: number, repeats = false): ExternalTexture {
  const gl = renderer.getContext() as WebGL2RenderingContext, texture = gl.createTexture(), map = new ExternalTexture(texture);
  onto(renderer, map, () => {
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, repeats ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, anisotropy);
  });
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
  /** How much roughness is drawn into it beyond its map, where 1 is the Moon's. */
  roughness = 1;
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
    void this.load(this.first, 'low', (map) => { this.small = map; if (!this.large) this.map.value = map; }, false,
      // Whoever still waits for it asks again later.
      () => setTimeout(() => { this.begun = false; }, 10_000));
  }

  get ready() { this.begin(); return !!this.map.value; }

  /** On a slow line, what is looked at goes before what may be looked at later. */
  private load(name: string, priority: RequestPriority, done: (map: Texture) => void, plain = false, lost?: () => void) {
    return mapOf(name, this.anisotropy, priority, plain).then(done, (error: unknown) => { console.warn(`picture ${name} did not load`, error); lost?.(); });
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
    }, false, () => { this.asked = false; });
    if (this.slopes) void this.load(this.slopes, 'high', (map) => {
      if (this.relief.value || !open.includes(this)) { map.dispose(); return; }
      this.relief.value = map;
      this.rough.value = this.roughness;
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
/**
 * Where the Sun stands in the picture. From the side a world is a ball with a day and a night, and one with lamps shows
 * more of its night. Behind a spacecraft it fills the view, and the light comes over the viewer's shoulder, so that it is never dark.
 */
const SHOULDER = new Vector3(-0.22, 0.86, 0.46).normalize(), SIDE = new Vector3(-0.89, 0.36, 0.02).normalize(), EVENING = new Vector3(-0.93, 0.08, 0.1).normalize();
/** Light from the side reaches less of the ground that is in view, so it is that much stronger. */
const KEY = 1.5;

/** Random values at the corners of a grid, by the formula of `hash` in the shaders; the graphics card blends between them. */
const NOISE_SIDE = 64, part = (v: number) => v - Math.floor(v);
const cornerOf = (i: number) => {
  let x = part((i % NOISE_SIDE) * 443.897), y = part((Math.floor(i / NOISE_SIDE) % NOISE_SIDE) * 441.423), z = part(Math.floor(i / NOISE_SIDE ** 2) * 437.195);
  const all = x * (y + 19.19) + y * (z + 19.19) + z * (x + 19.19);
  x += all; y += all; z += all;
  return part((x + y) * z);
};
export const noise = new Data3DTexture(Uint8Array.from({ length: NOISE_SIDE ** 3 }, (_, i) => cornerOf(i) * 256), NOISE_SIDE, NOISE_SIDE, NOISE_SIDE);
noise.format = RedFormat;
noise.minFilter = noise.magFilter = LinearFilter;
noise.wrapS = noise.wrapT = noise.wrapR = RepeatWrapping;
noise.unpackAlignment = 1;
noise.needsUpdate = true;

/** How a star looks, apart from its colour; without one it is like the Sun. */
export interface Make { giant: number; seed: number; cell: number; calm: number; spots: number; flat: number }
const SUNLIKE: Make = { giant: 0, seed: 0, cell: 1, calm: 0, spots: 0, flat: 0 };

export class Globe implements Model {
  /** From this radius on the small map would look soft. */
  private static readonly CLOSE = 0.3;
  readonly root = new Group();
  private readonly spin = new Quaternion();
  private readonly lean = new Quaternion();
  private readonly shape = new Vector3();
  private way = 1;
  /** Towards its planet, for a moon that always turns the same side there. */
  hub: Vector3 | null = null;
  /** Where the Sun stands, for as long as the light has to come from there and not from beside the viewer, and how much of it does. */
  sun: { toward: Vector3; share: number } | null = null;
  private readonly shared = {
    uRim: { value: new Color() }, uLight: { value: new Vector3() }, uLightObject: { value: new Vector3() },
    uBright: { value: 1 }, uSolid: { value: 1 }, uTime: { value: 0 }, uEye: { value: new Vector3() },
    uShape: { value: new Vector2(1, 1) }, uUnder: { value: 0 },
  };
  private readonly tone = { value: 1 };
  private readonly halo = { value: 0 };
  private readonly night: Surface | null = null;
  private readonly surface: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly look: Surface | null = null;
  private base = 0;
  private since = -1;

  /** A planet with a map, or any star, which is drawn from noise in its colour; `make` tells one star from another. */
  constructor(color: string, readonly body?: Body, anisotropy = 1, make = SUNLIKE) {
    const { shared } = this, star = { uGiant: { value: make.giant }, uSeed: { value: make.seed }, uFlat: { value: make.flat } };
    shared.uRim.value.set(color);
    const isStar = !body || !!body.star, flat = body?.flat ?? make.flat;
    // A star's size is that of its equator, a planet's its mean one.
    shared.uShape.value.set(1, 1 - flat).multiplyScalar(isStar ? 1 : (1 - flat) ** (-1 / 3));
    if (!isStar) this.look = new Surface(`maps/${body.key}${body.fine ? '-small' : ''}`, body.fine ? `maps/${body.key}` : null, anisotropy, !!body.planet || !!body.minor, body.relief ? `maps/${body.key}-relief` : null, body.finest ? `maps/${body.key}-large` : null);
    if (this.look && body?.locked) this.look.roughness = 0.5;
    if (body?.lit) this.night = new Surface(`maps/${body.key}-night`, null, anisotropy, true);
    const uniforms: Record<string, { value: unknown }> = {
      ...shared, ...star, uCell: { value: make.cell }, uCalm: { value: make.calm }, uSpots: { value: make.spots }, uNoise: { value: noise }, uMap: this.look?.map ?? { value: null }, uRelief: this.look?.relief ?? { value: null }, uRough: this.look?.rough ?? { value: 0 }, uGrain: { value: body?.grain ?? 0 },
      uTone: this.tone, uAir: { value: Math.min(1, body?.halo ?? 0) }, uRinged: { value: body?.rings ? 1 : 0 },
      uNightMap: this.night?.map ?? { value: null }, uLit: { value: body?.lit ? 1 : 0 },
    };
    this.surface = new Mesh(sphere, new ShaderMaterial({ vertexShader: isStar ? STAR_VERTEX : GLOBE_VERTEX, fragmentShader: isStar ? STAR_FRAGMENT : PLANET_FRAGMENT, uniforms }));
    this.root.add(this.surface);
    const { tilt, pole } = body ?? SUN;
    if (body && pole) {
      const [lon, lat] = pole.map((v) => (v * Math.PI) / 180);
      this.lean.setFromUnitVectors(Y, new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)));
      // Seen from above that pole Venus and Uranus turn the other way.
      this.way = tilt > 90 ? -1 : 1;
    } else this.lean.setFromAxisAngle(new Vector3(-0.35, 0, -1).normalize(), (tilt * Math.PI) / 180);
    const halo = new Mesh(shell, new ShaderMaterial({
      vertexShader: GLOBE_VERTEX, fragmentShader: HALO_FRAGMENT, side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { ...shared, uHalo: this.halo, uEven: { value: isStar ? 1 : 0 }, uAxis: { value: this.axis }, ...star, uNoise: { value: noise } },
    }));
    halo.quaternion.copy(this.lean);
    this.root.add(halo);
    if (body?.lit) {
      const aurora = new Mesh(curtain, new ShaderMaterial({ vertexShader: GLOBE_VERTEX, fragmentShader: AURORA_FRAGMENT, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { ...shared, uNoise: { value: noise } } }));
      aurora.renderOrder = 3;
      this.surface.add(aurora);
    }
    if (body?.plume) {
      const plume = new Mesh(new PlaneGeometry(2, 1), new ShaderMaterial({ vertexShader: GEYSER_VERTEX, fragmentShader: GEYSER_FRAGMENT, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...shared, uNoise: { value: noise } } }));
      plume.renderOrder = 3;
      plume.frustumCulled = false;
      this.surface.add(plume);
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

  /** Hands one loaded map, or a strip of a large one, to the graphics card. Once per frame, so that no frame has to take them all. */
  static prepare(renderer: WebGLRenderer) {
    const [one] = waiting;
    if (!one) return;
    const { strips, width, height, rows, anisotropy, plain } = one, strip = strips[one.next], card = cardOf(renderer), gl = card ? null! : renderer.getContext() as WebGL2RenderingContext;
    if (card) {
      one.map ??= pasted(card, width, height, anisotropy, !plain, plain);
      card.pasting.paste(idOf(one.map), strip, one.next * rows);
      if (one.next === strips.length - 1) card.pasting.end(idOf(one.map));
    } else if (strips.length === 1) one.map = sent(renderer, strip, anisotropy, !plain, false, plain);
    else {
      const [inside, format] = kindOf(gl, !plain, plain);
      if (!one.map) {
        one.map = begun(renderer, anisotropy);
        onto(renderer, one.map, () => gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(width, height))) + 1, inside, width, height));
      }
      onto(renderer, one.map, () => {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, one.next * rows, format, gl.UNSIGNED_BYTE, strip);
        if (one.next === strips.length - 1) gl.generateMipmap(gl.TEXTURE_2D);
      });
    }
    strip.close();
    if (++one.next < strips.length) return;
    waiting.shift();
    one.done(one.map!);
  }

  face(toward: Vector3, up: Vector3, time: number) {
    this.look?.sharpen();
    this.turn(toward, up, time);
  }

  /** The turn that brings the middle of the map under a star, or a moon's near side under its planet. */
  private noon(star: Vector3) {
    const { x, z } = star.clone().applyQuaternion(this.lean.clone().invert());
    return Math.atan2(-z, x);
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

  /** Where a place on its ground was in the last picture, from -1 to 1, if it is on the side that is seen; `camera` only lends itself. `middle` is the longitude in the middle of its map. */
  spot([lat, lon]: [number, number], middle: number, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3): { x: number; y: number } | null {
    frame(camera, slot, toward, up);
    const a = (lat * Math.PI) / 180, u = ((lon - middle) / 360 + 0.5) * 2 * Math.PI, at = new Vector3(-Math.cos(u) * Math.cos(a), Math.sin(a), Math.sin(u) * Math.cos(a)).applyQuaternion(this.surface.quaternion);
    if (at.dot(camera.position) < 1.12) return null;
    return at.project(camera);
  }

  draw(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number) {
    frame(camera, slot, toward, up);
    if (this.since < 0) this.turn(toward, up, time);
    if (slot.radius > Globe.CLOSE) { this.look?.sharpen(); void this.night?.ready; }
    // The large map has 4096 points around the globe. A phone is too small to show more, and has no room for it.
    if (slot.radius * renderer.domElement.height * Math.PI > 4096 * 1.2 && Math.min(screen.width, screen.height) > 600) this.look?.polish();
    // A world known from one side only sways instead of turning, so that this side stays in view.
    const turn = this.body?.front === undefined ? this.way * time * 0.025 + 2.2 : this.night ? this.base + (time - this.since) * 0.02 : this.base + 0.4 * Math.sin((time - this.since) * 0.06);
    this.spin.setFromAxisAngle(Y, this.body?.locked && this.sun ? this.noon(this.sun.toward) : this.hub ? this.noon(this.hub) + (0.5 - this.body!.near!) * 2 * Math.PI : turn);
    this.surface.quaternion.copy(this.lean).multiply(this.spin);
    const aside = 1 - smooth(1.6, 2.2, slot.radius);
    this.shared.uLight.value.copy(SHOULDER).lerp(this.night ? EVENING : SIDE, aside).normalize().applyQuaternion(camera.quaternion);
    if (this.sun) this.shared.uLight.value.lerp(this.sun.toward, this.sun.share).normalize();
    this.tone.value = (this.body?.tone ?? 1) * (this.night ? 1 : mix(1, KEY, aside));
    const back = this.surface.quaternion.clone().invert(), { x: wide, y: high } = this.shared.uShape.value, squash = this.shape.set(wide, high, wide);
    this.shared.uLightObject.value.copy(this.shared.uLight.value).applyQuaternion(back).divide(squash).normalize();
    this.shared.uEye.value.copy(camera.position).applyQuaternion(back).divide(squash);
    // The Sun shines on one side of the rings only. The lamp that stands beside the viewer otherwise is not that strict.
    this.shared.uUnder.value = this.sun && this.shared.uLightObject.value.y * this.shared.uEye.value.y < 0 ? this.sun.share : 0;
    this.shared.uBright.value = slot.bright;
    // While it comes into view the sky shows through it; a dark disc would stand out against the Milky Way.
    this.shared.uSolid.value = slot.solid ?? 1;
    this.surface.material.transparent = (slot.solid ?? 1) < 1;
    this.halo.value = (this.body ?? SUN).halo * (slot.glow ?? 1);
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
