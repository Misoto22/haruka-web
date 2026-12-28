import {
  AdditiveBlending, BackSide, BufferAttribute, type BufferGeometry, type Camera, Color, CustomBlending, type DirectionalLight, DoubleSide, ExternalTexture, FramebufferTexture, Frustum, type InterleavedBufferAttribute, type IUniform,
  FrontSide, InstancedMesh, type Light, Line, LineSegments, type Material, Matrix3, Matrix4, Mesh, NoBlending, type Object3D, Points, type Scene, ShaderMaterial, type Side, type Texture, Vector2, Vector3, Vector4, WebGLCoordinateSystem, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import start, { Card as Wgpu } from './drawing/haruka_card.js';
import { assembled } from './chunks';
import { scriptOf, type Room } from './glsl';
import { compareOf, cornerOf, factorOf, formatOf, samplerOf } from './kinds';
import { makers } from './makers';
import { allHere, firstOf, longOnes, nameOf, wgslOf } from './ready';
import { isBasic, isStandard, type Lit, lit, refresh, sourceOf, tonesOf } from './standard';

/** What goes into one place of the block of numbers. */
interface Fill { room: Room; name: string; read: (uniforms: Record<string, IUniform>) => unknown }
interface Program { id: number; block: ArrayBuffer; floats: Float32Array; whole: Int32Array; bytes: Uint8Array; fills: Fill[]; corners: { name: string; column: number }[]; pictures: { kind: string; read: Fill['read'] }[] }
interface Item { part: Mesh | Points | Line; geometry: BufferGeometry; material: Material; side: Side; order: number; far: number; from: number; count: number }
type Attribute = BufferAttribute | InterleavedBufferAttribute;

/** Turns the shaders for Vulkan into WGSL; asked for only by who meets one that was not translated before. */
type Translate = (source: string, vertex: boolean) => string;

const NOTHING = new Uint32Array(), NOWHERE = [0, 0, 0, 0];
/** `derivative_uniformity`: the shaders look pictures up behind conditions, as WebGL allows. */
const HEAD = 'diagnostic(off, derivative_uniformity);\n';

/**
 * Draws scenes of three.js with wgpu instead of WebGL. It has as much of `WebGLRenderer` as this site uses, so that all else can stay as it is.
 * The page's own rows count downwards; pictures that are drawn into count them upwards, as WebGL does and the shaders expect.
 */
export class Card {
  /** What `place` is drawn with is compiled from the first moment on, while all else is still being fetched. */
  static async open(canvas: HTMLCanvasElement, place: string): Promise<Card> {
    const begun = start();
    if (makers) firstOf(place, (order) => { void makers!.order(order); });
    await begun;
    // The device is asked for in there, and has to be watched from its beginning.
    const { prototype } = GPUAdapter, ask = prototype.requestDevice;
    prototype.requestDevice = async function (...all) { const device = await ask.apply(this, all); makers?.watch(device); return device; };
    try { return new Card(canvas, await Wgpu.open(canvas)); } finally { prototype.requestDevice = ask; }
  }

  autoClear = false;
  readonly xr = { enabled: false };
  readonly coordinateSystem = WebGLCoordinateSystem;
  readonly reversedDepthBuffer = false;
  toneMapping = 0;
  toneMappingExposure = 1;
  readonly shadowMap = { enabled: false, type: 0, autoUpdate: true, needsUpdate: false };
  readonly capabilities = { getMaxAnisotropy: () => this.card.anisotropy(), maxTextureSize: 0 };
  private ratio = 1;
  private readonly size = new Vector2(1, 1);
  private target: WebGLRenderTarget | null = null;
  /** Which side of a cube is drawn into, and in which of its sizes. */
  private side = { face: 0, level: 0 };
  /** The only part of the page that is drawn on, counted upwards from its lower left corner. */
  private readonly cut = { on: false, at: new Vector4() };
  /** The shadows that are being drawn: a picture of depths and its size. */
  private dark: { id: number; size: Vector2 } | null = null;
  private readonly shadows = new WeakMap<Light, { map: ExternalTexture; size: Vector2 }>();
  private readonly unlit: Lit = lit([], {} as Scene, new Matrix4(), () => null);
  private light = this.unlit;
  private readonly clearing = { color: new Color(0), alpha: 1 };
  private finished = false;
  private readonly programs = new Map<string, Program>();
  private readonly buffers = new WeakMap<object, { id: number; version: number; format: number; step: number }>();
  private readonly pictures = new WeakMap<Texture, { id: number; version: number }>();
  private readonly targets = new WeakMap<WebGLRenderTarget, { ids: number[]; depth: number }>();
  private readonly empty = new Map<string, number>();
  private readonly zeros: number;
  /** What a stroke is made of, on its way to the card. */
  private words = new Uint32Array(256);
  private readonly warned = new Set<string>();
  private readonly view = new Matrix4();
  private readonly frustum = new Frustum();
  private readonly spot = new Vector4();
  private readonly normal = new Matrix3();
  private readonly eye = new Vector3();

  /** Once the system has taken the graphics card away. */
  readonly lost: Promise<unknown>;
  private constructor(readonly domElement: HTMLCanvasElement, private readonly card: Wgpu) {
    this.lost = (card.device() as GPUDevice).lost;
    this.capabilities.maxTextureSize = card.largest();
    this.beside(card.device() as GPUDevice);
    this.zeros = card.buffer(new Uint8Array(new Float32Array([0, 0, 0, 1]).buffer), false);
  }
  private readonly pending = new Map<number, Promise<void>>();
  /** Lets shaders compile beside the drawing, which wgpu has no way to ask for: it names a pipeline `ask 7`, and `fetch 7` once `arrived` was told. */
  private beside(device: GPUDevice) {
    const make = device.createRenderPipeline.bind(device), there = new Map<number, GPURenderPipeline>();
    device.createRenderPipeline = (what) => {
      const [, order, digits] = /^(ask|fetch) (\d+)$/.exec(what.label ?? '') ?? [], number = Number(digits);
      if (order === 'fetch') { const one = there.get(number)!; there.delete(number); return one; }
      if (order !== 'ask') return make(what);
      // Whoever asked gets nothing to draw with yet, only something to hold.
      this.pending.set(number, Promise.resolve(makers?.make(what)).then(() => device.createRenderPipelineAsync(what)).catch(() => make(what)).then((one) => { there.set(number, one); this.pending.delete(number); this.card.arrived(number); }));
      return {} as GPURenderPipeline;
    };
  }
  /** Whether something was left out of the last picture, not counting the glass over it, since its shaders were not there yet. */
  partial = false;
  /** The same for the picture that is being drawn. */
  missed = false;
  private note(drawn: boolean) { if (!drawn && !this.finished) this.missed = true; }
  /** Whether nothing had to be left out of what is drawn here. For what is done ahead or only once, and is tried again otherwise. */
  complete(draw: () => void): boolean {
    const before = this.missed;
    this.missed = false;
    draw();
    const all = !this.missed;
    this.missed = before;
    return all;
  }
  /** For the many places that are typed for the other one. */
  get asRenderer() { return this as unknown as WebGLRenderer; }

  // --- the page ---
  setPixelRatio(ratio: number) { this.ratio = ratio; }
  getPixelRatio() { return this.ratio; }
  setSize(width: number, height: number) {
    this.size.set(width, height);
    Object.assign(this.domElement, { width: Math.floor(width * this.ratio), height: Math.floor(height * this.ratio) });
    this.card.fit(this.domElement.width, this.domElement.height);
  }
  getSize(into: Vector2) { return into.copy(this.size); }
  getDrawingBufferSize(into: Vector2) { return into.set(this.domElement.width, this.domElement.height); }
  /** From here on what is drawn lies over the finished picture, with the edges it has. */
  finish() { this.finished = true; }
  /** The frame is complete. */
  send() { if (!this.card.send()) this.missed = true; this.finished = false; this.partial = this.missed; this.missed = false; }

  // --- where to draw ---
  setRenderTarget(target: WebGLRenderTarget | null, face = 0, level = 0) { this.target = target; this.side = { face, level }; }
  getRenderTarget() { return this.target; }
  getActiveCubeFace() { return this.side.face; }
  getActiveMipmapLevel() { return this.side.level; }
  getClearColor(into: Color) { return into.copy(this.clearing.color); }
  setClearColor(color: number | Color, alpha = 1) { this.clearing.color.set(color); this.clearing.alpha = alpha; }
  setClearAlpha(alpha: number) { this.clearing.alpha = alpha; }
  clear() {
    this.aim();
    const { color: { r, g, b }, alpha } = this.clearing, { target } = this;
    if (target?.scissorTest) this.note(this.card.clear_part(target.scissor.x, target.scissor.y, target.scissor.z, target.scissor.w)); else this.card.clear(r, g, b, alpha);
  }
  clearDepth() { this.aim(); this.note(this.card.clear_depth()); }
  setScissor(x: number, y: number, width: number, height: number) { this.cut.at.set(x, y, width, height); }
  setScissorTest(on: boolean) { this.cut.on = on; }
  private scissor(): number[] | null {
    const { target, cut: { on, at }, ratio, domElement: { width, height } } = this;
    if (this.dark) return null;
    if (target) return target.scissorTest ? [target.scissor.x, target.scissor.y, target.scissor.z, target.scissor.w] : null;
    if (!on) return null;
    const [x, y, wide, high] = [at.x, at.y, at.z, at.w].map((v) => Math.round(v * ratio));
    return [x, height - y - Math.max(1, high), Math.min(width - x, Math.max(1, wide)), Math.max(1, high)];
  }
  private aim() {
    const { target, side: { face, level } } = this;
    if (this.dark) { this.card.onto(NOTHING, this.dark.id); return; }
    if (!target) { this.card.onto_page(this.finished); return; }
    const { ids, depth } = this.roomFor(target);
    if (isCube(target)) { this.card.onto_side(ids[0], face, level, level ? 0 : depth); return; }
    this.card.onto(Uint32Array.from(ids), depth);
  }
  private roomFor(target: WebGLRenderTarget) {
    let room = this.targets.get(target);
    const { width, height, textures } = target;
    if (!room) {
      room = { ids: textures.map((map) => (isCube(target) ? this.card.cube(width, formatOf(map), map.generateMipmaps ? Math.log2(width) + 1 : Math.max(1, map.mipmaps.length)) : this.card.picture(width, height, 1, formatOf(map), map.generateMipmaps))), depth: target.depthBuffer ? this.card.picture(width, height, 1, 5, false) : 0 };
      this.targets.set(target, room);
      textures.forEach((map, i) => this.pictures.set(map, { id: room!.ids[i], version: map.version }));
      const { ids, depth } = room;
      // Also called when only its size changes.
      target.addEventListener('dispose', () => { if (this.targets.get(target)?.ids !== ids) return; this.targets.delete(target); for (const id of [...ids, depth]) if (id) this.card.drop_picture(id); });
    }
    return room;
  }

  // --- pictures ---
  /** For `globe.ts`: a picture that arrives in strips. */
  readonly pasting = {
    begin: (width: number, height: number, coloured: boolean, single: boolean) => this.card.picture(width, height, 1, single ? 2 : coloured ? 1 : 0, true),
    paste: (id: number, strip: ImageBitmap, row: number) => this.card.paste(id, strip, row),
    end: (id: number) => this.note(this.card.halve(id)),
    drop: (id: number) => this.card.drop_picture(id),
  };
  private pictureFor(map: Texture | null | undefined, kind: string): [number, number] {
    const own = map && this.known(map);
    if (own) return [own, samplerOf(map)];
    let id = this.empty.get(kind);
    if (id === undefined) this.empty.set(kind, id = kind === '2DShadow' ? this.card.picture(1, 1, 1, 5, false) : kind === 'Cube' ? this.card.cube(1, 0, 1) : this.card.picture(1, 1, kind === '3D' ? 2 : 1, 0, false));
    return [id, kind === '2DShadow' ? 512 : 0];
  }
  private known(map: Texture): number | null {
    if ((map as ExternalTexture).isExternalTexture) return ((map as ExternalTexture).sourceTexture as unknown as number) || null;
    if ((map as { isRenderTargetTexture?: boolean }).isRenderTargetTexture) {
      const target = map.renderTarget as WebGLRenderTarget | null;
      // That of a cube does not know where it belongs.
      return target ? this.roomFor(target).ids[target.textures.indexOf(map)] : this.pictures.get(map)?.id ?? null;
    }
    const was = this.pictures.get(map);
    if (was && was.version === map.version) return was.id;
    // Nothing has arrived yet.
    if (!map.image) return null;
    const { width, height, depth = 1, data } = map.image as { width: number; height: number; depth?: number; data?: ArrayBufferView };
    if (map instanceof FramebufferTexture) {
      if (was) this.card.drop_picture(was.id);
      const id = this.card.picture(width, height, 1, 10, true);
      this.pictures.set(map, { id, version: map.version });
      return id;
    }
    const own = map.image as unknown, sizes = map.generateMipmaps, { mipmaps } = map as unknown as { mipmaps: { data: Uint8Array; width: number; height: number }[] };
    let id = was?.id;
    if ((map as { isCompressedTexture?: boolean }).isCompressedTexture) {
      id ??= this.card.packed_picture(width, height, formatOf(map), mipmaps.length);
      mipmaps.forEach((one, level) => this.card.fill_size(id!, level, one.data));
    } else {
      id ??= this.card.picture(width, height, depth, formatOf(map), sizes);
      if (data) this.card.fill(id, new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
      else if (own instanceof ImageBitmap) this.card.paste(id, own, 0);
      else if (own instanceof HTMLImageElement) this.card.paste_image(id, own, map.flipY);
      else if (own instanceof HTMLCanvasElement) this.card.paste_canvas(id, own, map.flipY);
      else this.warn('a picture of an unknown kind');
      if (sizes) this.note(this.card.halve(id));
    }
    const made = id;
    if (!was) map.addEventListener('dispose', () => { this.card.drop_picture(made); this.pictures.delete(map); });
    this.pictures.set(map, { id, version: map.version });
    return id;
  }
  initTexture(map: Texture) { this.known(map); }
  /** For `KTX2Loader`. */
  readonly extensions = {
    has: (name: string) => { const bit = { EXT_texture_compression_bptc: 1, WEBGL_compressed_texture_s3tc: 1, WEBGL_compressed_texture_etc: 2, WEBGL_compressed_texture_astc: 4 }[name] ?? 0; return !!(this.card.packed() & bit); },
    get: () => ({ getSupportedProfiles: () => [] as string[] }),
  };
  /** Keeps a piece of the finished picture; `at` is its lower left corner, counted upwards. */
  copyFramebufferToTexture(into: Texture, at: Vector2) {
    const id = this.known(into)!, { height } = into.image as { height: number };
    this.card.take(id, at.x, Math.max(0, this.domElement.height - at.y - height));
  }

  // --- shapes ---
  private bufferFor(attribute: Attribute): { id: number; from: number; step: number; format: number } {
    let woven = 'data' in attribute ? attribute.data : null;
    const { array, version } = woven ?? (attribute as BufferAttribute), wide = array.BYTES_PER_ELEMENT, { itemSize } = attribute, at = 'offset' in attribute ? attribute.offset : 0;
    // A matrix is taken apart by who asks.
    const format = itemSize === 16 && array instanceof Float32Array ? 3 : cornerOf(array, itemSize, attribute.normalized, !!woven && at + 4 <= woven.stride);
    // What the card cannot read where it lies gets a buffer of its own.
    if (format === null) woven = null;
    const source: object = woven ?? attribute;
    let own = this.buffers.get(source);
    const fits = format !== null && (woven || (wide * attribute.itemSize) % 4 === 0);
    if (!own || own.version !== version) {
      let values = array as ArrayBufferView & ArrayLike<number>;
      if (!fits) values = Float32Array.from({ length: attribute.count * attribute.itemSize }, (_, i) => attribute.getComponent(Math.floor(i / attribute.itemSize), i % attribute.itemSize));
      const bytes = new Uint8Array(values.buffer, values.byteOffset, values.byteLength);
      if (own) this.card.refill(own.id, bytes);
      else {
        const id = this.card.buffer(bytes, false);
        own = { id, version, format: fits ? format : attribute.itemSize - 1, step: woven ? woven.stride * wide : fits ? wide * attribute.itemSize : attribute.itemSize * 4 };
        this.buffers.set(source, own);
      }
      own.version = version;
    }
    return { id: own.id, from: woven ? at * wide : 0, step: own.step, format: woven ? format! : own.format };
  }
  private orderFor(order: BufferAttribute): [number, number] {
    let own = this.buffers.get(order);
    const { array, version } = order, long = array instanceof Uint32Array ? 1 : 0;
    if (!own || own.version !== version) {
      const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
      if (own) this.card.drop_buffer(own.id);
      own = { id: this.card.buffer(bytes, true), version, format: 0, step: 0 };
      this.buffers.set(order, own);
    }
    return [own.id, long];
  }
  private readonly kept = new WeakSet<BufferGeometry>();
  /** Gives back what a shape has on the card once nobody needs it. */
  private keep(geometry: BufferGeometry) {
    if (this.kept.has(geometry)) return;
    this.kept.add(geometry);
    const drop = () => {
      geometry.removeEventListener('dispose', drop);
      this.kept.delete(geometry);
      for (const source of [...Object.values(geometry.attributes), geometry.index].flatMap((one): (object | null)[] => (one && 'data' in one ? [one, one.data] : [one]))) {
        const own = source && this.buffers.get(source);
        if (own) { this.card.drop_buffer(own.id); this.buffers.delete(source); }
      }
    };
    geometry.addEventListener('dispose', drop);
  }

  // --- shaders ---
  private translate: Translate | null = null;
  /** What is on its way for shaders that are not known yet. */
  private coming: Promise<void> | null = null;
  /** The shaders in WGSL; nothing while what translates them is still on its way. */
  private wgslOf(...texts: [string, string]): string[] | null {
    const all = texts.map((text, n) => {
      const name = nameOf(text), code = wgslOf(name) ?? (this.translate && HEAD + this.translate(text, !n));
      // For `scripts/shaders.mjs`.
      if (import.meta.env.DEV && code) dispatchEvent(new CustomEvent('translated', { detail: [name, code] }));
      return code;
    });
    if (all[0] && all[1]) return [all[0], all[1]];
    // First all that was written down; what translates is large.
    this.coming ??= (allHere() ? import('./translator/haruka_card.js').then(async ({ default: begin, translate }) => { await begin(); this.translate = translate; }) : longOnes()).finally(() => { this.coming = null; });
    return null;
  }
  private programOf(vertexShader: string, fragmentShader: string, points: boolean): Program | null {
    const name = `${points ? '.' : ''}${vertexShader}\n${fragmentShader}`;
    let program = this.programs.get(name);
    if (!program) {
      const { vertex, fragment, rooms, bytes, pictures, early, corners } = scriptOf(vertexShader, fragmentShader, points), block = new ArrayBuffer(bytes), codes = this.wgslOf(vertex, fragment);
      if (!codes) return null;
      const id = this.card.program(codes[0], codes[1], [...pictures].map(([name, kind]) => { const letter = { '2D': 'f', '3D': 's', Cube: 'c', '2DShadow': 'd' }[kind] ?? 'f'; return early.has(name) ? letter.toUpperCase() : letter; }).join(''), bytes);
      // Names are taken apart once, and not again for every stroke.
      program = {
        id, block, floats: new Float32Array(block), whole: new Int32Array(block), bytes: new Uint8Array(block), fills: [...rooms].map(([name, room]) => ({ room, name, read: readerOf(name) })),
        // A matrix comes as four columns.
        corners: [...corners.keys()].map((name) => { const [, matrix = name, column = 0] = /^(\w+)_c(\d)$/.exec(name) ?? []; return { name: matrix, column: Number(column) }; }),
        pictures: [...pictures].map(([name, kind]) => ({ kind, read: readerOf(name) })),
      };
      this.programs.set(name, program);
    }
    return program;
  }
  private readonly whole = new Map<string, string>();
  /** The shader of a material as it is needed here, and what goes into it. */
  private programFor(part: Object3D, material: Material, side: Side): { program: Program | null; uniforms: Record<string, IUniform> } {
    const points = part instanceof Points;
    if (material instanceof ShaderMaterial) {
      // Those of this site are complete; those of three.js ask for pieces.
      const full = (text: string) => {
        if (!/#include <(?!colorspace)/.test(text)) return text;
        const toning = material.toneMapped && !this.target && text.includes('<tonemapping_fragment>') ? this.toneMapping : 0, name = `${toning}${text}`;
        let made = this.whole.get(name);
        if (!made) this.whole.set(name, made = assembled(text, tonesOf(toning)));
        return made;
      };
      return { program: this.programOf(full(material.vertexShader), full(material.fragmentShader), points), uniforms: material.uniforms };
    }
    const { vertex, fragment, uniforms } = sourceOf(material, part as Mesh, this.light, side, this.shadowMap.enabled, this.target ? 0 : this.toneMapping);
    return { program: this.programOf(vertex, fragment, points), uniforms };
  }
  /** Shaders are made ready when they are first asked for; `stage` has the lights if `scene` has none. */
  compile(scene: Object3D, camera: Camera, stage: Object3D = scene) { void this.compileAsync(scene, camera, stage); }
  async compileAsync(scene: Object3D, camera: Camera, stage: Object3D = scene) {
    const { target, side, toneMapping } = this;
    let asked = this.askFor(scene, camera, stage);
    while (!asked) {
      await this.coming;
      // As it was when this was asked.
      const now = { target: this.target, side: this.side, toneMapping: this.toneMapping };
      Object.assign(this, { target, side, toneMapping });
      asked = this.askFor(scene, camera, stage);
      Object.assign(this, now);
      this.aim();
    }
    await Promise.all(asked);
    return scene;
  }
  /** All pipelines that are still to come; nothing if some of the shaders have to be translated first. */
  private askFor(scene: Object3D, camera: Camera, stage: Object3D): Promise<void>[] | null {
    let all = true;
    const lights = new Set<Light>(), before = this.light, asked: Promise<void>[] = [];
    for (const from of [stage, scene]) from.traverseVisible((part) => { if ('isLight' in part) lights.add(part as Light); });
    this.light = lit([...lights], stage as Scene, camera.matrixWorldInverse, () => null, !this.target);
    this.aim();
    scene.traverse((part) => {
      if (!(part instanceof Mesh || part instanceof Points || part instanceof Line)) return;
      const { geometry, material } = part as Mesh;
      for (const one of [material].flat()) if (this.knows(one)) for (const side of sidesOf(one)) {
        const made = this.programFor(part, one, side);
        if (!made.program) { all = false; continue; }
        const words = this.strokeOf({ part, geometry, material: one, side, order: 0, far: 0, from: 0, count: Infinity }, made as { program: Program; uniforms: Record<string, IUniform> }, false), number = words ? this.card.ask(words) : 0;
        const coming = this.pending.get(number);
        if (coming) asked.push(coming);
      }
    });
    this.light = before;
    return all ? asked : null;
  }
  private knows(material: Material) { return material instanceof ShaderMaterial || isStandard(material) || isBasic(material); }

  // --- drawing ---
  render(scene: Object3D, camera: Camera) {
    scene.updateMatrixWorld();
    if (!camera.parent) camera.updateMatrixWorld();
    const lights: Light[] = [];
    scene.traverseVisible((part) => { if ('isLight' in part) lights.push(part as Light); });
    if (lights.length && this.shadowMap.enabled) this.darken(lights, scene);
    this.light = lights.length || (scene as Scene).environment || (scene as Scene).fog ? lit(lights, scene as Scene, camera.matrixWorldInverse, (light) => this.shadows.get(light)?.map ?? null, !this.target) : this.unlit;
    this.aim();
    if (this.autoClear) {
      const { color, alpha } = this.clearing, { background } = scene as Scene, { r, g, b } = background instanceof Color ? background : color;
      this.card.clear(r, g, b, background ? 1 : alpha);
    }
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.view);
    const solid: Item[] = [], clear: Item[] = [];
    this.gather(scene, solid, clear);
    solid.sort((a, b) => a.order - b.order || a.material.id - b.material.id || a.far - b.far || a.part.id - b.part.id);
    clear.sort((a, b) => a.order - b.order || b.far - a.far || a.part.id - b.part.id);
    for (const item of [...solid, ...clear]) this.draw(item, camera, scene);
    const { target } = this;
    if (target) target.textures.forEach((map, i) => { if (map.generateMipmaps && map.mipmapsAutoUpdate !== false) this.note(this.card.halve(this.roomFor(target).ids[i])); });
  }
  /** Draws how far everything is from the lamps that throw shadows. */
  private darken(lights: Light[], scene: Object3D) {
    const { autoUpdate, needsUpdate } = this.shadowMap;
    if (!autoUpdate && !needsUpdate) return;
    this.shadowMap.needsUpdate = false;
    const before = this.missed;
    this.missed = false;
    for (const light of lights) {
      if (!light.castShadow || !('isDirectionalLight' in light)) continue;
      const { shadow } = light as DirectionalLight, { mapSize: size } = shadow, eye = shadow.camera;
      let own = this.shadows.get(light);
      if (own && !own.size.equals(size)) { this.card.drop_picture(own.map.sourceTexture as unknown as number); own = undefined; }
      if (!own) {
        const map = new ExternalTexture(this.card.picture(size.x, size.y, 1, 5, false) as unknown as WebGLTexture);
        map.userData.compares = true;
        this.shadows.set(light, own = { map, size: size.clone() });
        eye.updateProjectionMatrix();
      }
      shadow.updateMatrices(light as DirectionalLight);
      this.dark = { id: own.map.sourceTexture as unknown as number, size };
      this.aim();
      this.card.clear(1, 1, 1, 1);
      this.view.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      this.frustum.setFromProjectionMatrix(this.view);
      scene.traverseVisible((part) => {
        if (!(part instanceof Mesh) || !part.castShadow || (part.frustumCulled && !this.frustum.intersectsObject(part))) return;
        const { geometry } = part, throwing = (material: Material, from = 0, count = Infinity) => {
          // Backs throw the shadow, or fronts would lie in their own.
          if (material?.visible) this.draw({ part, geometry, material: part instanceof InstancedMesh ? DARKS : DARK, side: material.side === DoubleSide ? DoubleSide : material.side === BackSide ? FrontSide : BackSide, order: 0, far: 0, from, count }, eye, scene);
        };
        if (Array.isArray(part.material)) for (const { start, count, materialIndex } of geometry.groups) throwing(part.material[materialIndex!], start, count); else throwing(part.material);
      });
      this.dark = null;
    }
    // Those that do not follow by themselves are drawn again.
    if (this.missed) this.shadowMap.needsUpdate = true;
    this.missed ||= before;
  }
  private gather(part: Object3D, solid: Item[], clear: Item[]) {
    if (!part.visible) return;
    if (part instanceof Mesh || part instanceof Points || part instanceof Line) {
      const { geometry, material } = part as Mesh;
      if (!part.frustumCulled || this.frustum.intersectsObject(part)) {
        const far = this.spot.setFromMatrixPosition(part.matrixWorld).applyMatrix4(this.view).z;
        const add = (one: Material, from = 0, count = Infinity) => {
          if (!one?.visible) return;
          if (!this.knows(one)) { this.warn(`${one.type} is not drawn yet`); return; }
          for (const side of sidesOf(one)) (one.transparent ? clear : solid).push({ part, geometry, material: one, side, order: part.renderOrder, far, from, count });
        };
        if (Array.isArray(material)) for (const { start, count, materialIndex } of geometry.groups) add(material[materialIndex!], start, count); else add(material);
      }
    }
    for (const child of part.children) this.gather(child, solid, clear);
  }
  private draw(item: Item, camera: Camera, scene: Object3D) {
    const { part, geometry, material, side } = item;
    part.onBeforeRender(this.asRenderer, scene as never, camera, geometry, material, null as never);
    part.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, part.matrixWorld);
    const made = this.programFor(part, material, side), { program, uniforms } = made;
    if (!program) { this.note(false); return; }
    if (!(material instanceof ShaderMaterial)) refresh(uniforms, material, side, this.light);
    const words = this.strokeOf(item, { program, uniforms }, true);
    if (!words) return;
    const { target, dark, side: { level } } = this, own = !!(dark ?? target);
    const high = dark?.size.y ?? (target ? target.height >> level : this.domElement.height), wide = dark?.size.x ?? (target ? target.width >> level : this.domElement.width);
    this.write(program, uniforms, part, camera, [wide, high, own ? -1 : 1, own ? 0 : 1]);
    this.note(this.card.draw(words, program.bytes));
  }
  /** What the card is told about one stroke, as `draw` in `card/src/drawing.rs` reads it; without the pictures if they do not matter yet. Nothing if there is nothing to draw. */
  private strokeOf({ part, geometry, material, side, from, count }: Item, { program, uniforms }: { program: Program; uniforms: Record<string, IUniform> }, pictured: boolean): Uint32Array | null {
    this.keep(geometry);
    const points = part instanceof Points, { index, drawRange, attributes } = geometry;
    const copies = part instanceof InstancedMesh ? part.count : 'instanceCount' in geometry ? Math.min(geometry.instanceCount as number, ...Object.values(attributes).flatMap((one) => ('isInstancedBufferAttribute' in one ? [one.count] : []))) : 1;
    const whole = index?.count ?? attributes.position?.count ?? 0, first = Math.max(drawRange.start, from), all = Math.min(whole, drawRange.start + drawRange.count, from + count) - first;
    if (pictured && (all <= 0 || copies <= 0)) return null;
    const { words } = this, own = !!(this.dark ?? this.target);
    const topology = points ? 1 : part instanceof LineSegments ? 2 : part instanceof Line ? 3 : 0, order = index && !points ? this.orderFor(index) : null, cut = this.scissor();
    const { depthTest, depthWrite, depthFunc, colorWrite } = material, mirrored = part.matrixWorld.determinant() < 0;
    let n = 0;
    const say = (...all: number[]) => { for (const one of all) words[n++] = one; };
    say(program.id, points ? 0 : first, points ? 4 : all, points ? all : copies, order?.[0] ?? 0, order?.[1] ?? 0, Number(!!cut), ...(cut ?? NOWHERE));
    say(topology, side === DoubleSide || topology ? 0 : side === BackSide ? 1 : 2, Number(own !== mirrored), depthTest ? compareOf(depthFunc) : -1, Number(depthWrite && depthTest), Number(colorWrite), ...mixOf(material));
    say(program.corners.length);
    for (const { name, column } of program.corners) {
      const attribute = (name === 'instanceMatrix' ? (part as InstancedMesh).instanceMatrix : name === 'instanceColor' ? (part as InstancedMesh).instanceColor : attributes[name]) as Attribute | undefined;
      if (!attribute) { say(this.zeros, 0, 0, 3, 0); continue; }
      const { id, from: at, step, format } = this.bufferFor(attribute);
      say(id, at + column * 16, step, format, points || 'isInstancedBufferAttribute' in attribute || 'data' in attribute && 'isInstancedInterleavedBuffer' in attribute.data ? 1 : 0);
    }
    if (pictured) for (const { kind, read } of program.pictures) say(...this.pictureFor(read(uniforms) as Texture | null, kind));
    return words.subarray(0, n);
  }

  private write({ floats, whole, fills }: Program, uniforms: Record<string, IUniform>, part: Object3D, camera: Camera, frame: number[]) {
    floats.fill(0);
    for (const { room: { type, at, count, step }, name, read } of fills) {
      const value = this.given(name, part, camera, frame) ?? read(uniforms);
      if (value === undefined || value === null) continue;
      const into = type === 'int' ? whole : floats;
      if (!count) { put(into, at / 4, type, value); continue; }
      const list = value as ArrayLike<unknown>, single = typeof list[0] === 'number', size = WIDTHS[type] ?? 1;
      for (let i = 0; i < count && i * (single ? size : 1) < list.length; i++) {
        const to = (at + i * step) / 4;
        if (!single) put(into, to, type, list[i]); else if (size === 1) into[to] = list[i] as number; else put(into, to, type, Array.prototype.slice.call(list, i * size, (i + 1) * size));
      }
    }
  }
  /** What every shader may ask for. */
  private given(name: string, part: Object3D, camera: Camera, frame: number[]): unknown {
    switch (name) {
      case 'modelMatrix': return part.matrixWorld;
      case 'viewMatrix': return camera.matrixWorldInverse;
      case 'projectionMatrix': return camera.projectionMatrix;
      case 'modelViewMatrix': return part.modelViewMatrix;
      case 'normalMatrix': return this.normal.getNormalMatrix(part.modelViewMatrix);
      case 'cameraPosition': return this.eye.setFromMatrixPosition(camera.matrixWorld);
      case 'cardFrame': return frame;
      case 'isOrthographic': return 'isOrthographicCamera' in camera;
      case 'receiveShadow': return part.receiveShadow;
      case 'toneMappingExposure': return this.toneMappingExposure;
      default: return undefined;
    }
  }
  private warn(what: string) { if (this.warned.has(what)) return; this.warned.add(what); console.warn(`card: ${what}`); }
}

const isCube = (target: WebGLRenderTarget) => 'isWebGLCubeRenderTarget' in target;
/** What one can see through from both sides is drawn twice, its far side first. */
const sidesOf = ({ side, transparent, forceSinglePass }: Material): Side[] => (transparent && side === DoubleSide && !forceSinglePass ? [BackSide, FrontSide] : [side]);
/** Only how far away something is. */
const dark = (place: string, head = '') => new ShaderMaterial({ vertexShader: `${head}void main() { gl_Position = projectionMatrix * modelViewMatrix * ${place}; }`, fragmentShader: 'void main() {}' });
const DARK = dark('vec4(position, 1.)'), DARKS = dark('(instanceMatrix * vec4(position, 1.))', 'attribute mat4 instanceMatrix;\n');

/** Finds a uniform by its name, which may lead into a list: `lights[0].color`. */
function readerOf(name: string): Fill['read'] {
  const [, list, nth] = /^(\w+)_(\d+)$/.exec(name) ?? [], [, root, at, leaf] = /^(\w+)(?:\[(\d+)\])?\.(\w+)$/.exec(name) ?? [];
  return (uniforms) => {
    const own = uniforms[name];
    if (own) return own.value;
    if (list && uniforms[list]) return (uniforms[list].value as unknown[] | null)?.[Number(nth)];
    if (!root || !uniforms[root]) return undefined;
    const value = uniforms[root].value as Record<string, unknown> | null;
    return ((at === undefined ? value : value?.[at]) as Record<string, unknown> | null | undefined)?.[leaf];
  };
}

const WIDTHS: Record<string, number> = { vec2: 2, vec3: 3, vec4: 4, mat3: 9, mat4: 16 };
function put(into: Float32Array | Int32Array, at: number, type: string, value: unknown) {
  if (typeof value === 'number' || typeof value === 'boolean') { into[at] = Number(value); return; }
  const { elements, r, x } = value as { elements?: number[]; r?: number; x?: number };
  if (r !== undefined) { const { g, b } = value as Color; into[at] = r; into[at + 1] = g; into[at + 2] = b; return; }
  if (x !== undefined) {
    const { y, z, w } = value as Vector4, size = WIDTHS[type] ?? 1;
    into[at] = x;
    if (size > 1) into[at + 1] = y;
    if (size > 2 && z !== undefined) into[at + 2] = z;
    if (size > 3 && w !== undefined) into[at + 3] = w;
    return;
  }
  const numbers = elements ?? (value as ArrayLike<number>), size = Math.min(numbers.length, WIDTHS[type] ?? 1);
  if (type === 'mat3') for (let i = 0; i < size; i++) into[at + Math.floor(i / 3) * 4 + (i % 3)] = numbers[i];
  else for (let i = 0; i < size; i++) into[at + i] = numbers[i];
}

/** Whether what is drawn is mixed with what is there, and by which factors for colour and alpha. */
function mixOf({ blending, transparent, premultipliedAlpha, blendSrc, blendDst, blendSrcAlpha, blendDstAlpha }: Material): number[] {
  if (blending === NoBlending || (!transparent && blending !== CustomBlending && blending !== AdditiveBlending)) return [0, 1, 0, 1, 0];
  const [one, alpha, rest] = [1, 4, 5];
  if (blending === CustomBlending) { const from = factorOf(blendSrc), onto = factorOf(blendDst); return [1, from, onto, blendSrcAlpha === null ? from : factorOf(blendSrcAlpha), blendDstAlpha === null ? onto : factorOf(blendDstAlpha)]; }
  if (blending === AdditiveBlending) return [1, premultipliedAlpha ? one : alpha, one, one, one];
  return [1, premultipliedAlpha ? one : alpha, rest, one, rest];
}
