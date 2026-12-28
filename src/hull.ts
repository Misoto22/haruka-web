import {
  ACESFilmicToneMapping, AdditiveBlending, BackSide, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, LatheGeometry, ShaderMaterial, type Material, Mesh, MeshBasicMaterial, type MeshStandardMaterial, NoToneMapping, type Object3D, OrthographicCamera, PMREMGenerator, PerspectiveCamera, Quaternion, Raycaster, RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, type Texture, Vector2, Vector3, type Vector3Tuple, type WebGLRenderer,
} from 'three';
import { inApp } from './apps';
import { complete } from './card/which';
import type { Nozzles } from './burns';
import type { Craft } from './crafts';
import { PLUME_FRAGMENT, PLUME_VERTEX } from './glsl';
import { finish } from './finish';
import { frame, type Model, sent, type Slot } from './globe';
import { RIDERS } from './riders';
import { onOnePixel } from './warm';

/** Models that have arrived and still have to go to the graphics card. */
const waiting: Hull[] = [];
const files = new Map<string, Promise<Object3D>>();
const UP = new Vector3(0, 1, 0);
/** The loader comes with the first model; most visitors look at planets first. */
export function load(file: string, folder = 'crafts'): Promise<Object3D> {
  let model = files.get(file);
  if (!model) {
    model = Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js')])
      .then(async ([{ GLTFLoader }, { MeshoptDecoder }]) => (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}${folder}/${file}.glb`)).scene);
    files.set(file, model);
    model.catch(() => files.delete(file));
  }
  return model;
}

/** The model with every detail. It is packed once more, and its pictures stay packed on the graphics card as well. */
async function loadFine(file: string, renderer: WebGLRenderer, told: (share: number) => void): Promise<Object3D> {
  const [{ GLTFLoader }, { MeshoptDecoder }, { KTX2Loader }, answer] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js'), import('three/examples/jsm/loaders/KTX2Loader.js'),
    fetch(`${import.meta.env.BASE_URL}crafts/${file}-fine.pack`),
  ]);
  if (!answer.ok || !answer.body) throw new Error(String(answer.status));
  const all = Number(answer.headers.get('content-length')) || Infinity;
  let got = 0;
  const counted = answer.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({ transform(part, to) { got += part.length; told(Math.min(1, got / all)); to.enqueue(part); } }));
  const bytes = await new Response(counted.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const pictures = new KTX2Loader().detectSupport(renderer);
  try {
    return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(pictures).parseAsync(bytes, '')).scene;
  } finally { pictures.dispose(); }
}

const AROUND_VERTEX = /* glsl */ `
varying vec3 vWay;
void main() { vWay = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const AROUND_FRAGMENT = /* glsl */ `
varying vec3 vWay;
void main() {
  vec3 way = normalize(vWay);
  float down = smoothstep(.12, -.5, way.y), sun = max(0., dot(way, normalize(vec3(-.45, .68, .57))));
  vec3 planet = mix(vec3(.55, .72, 1.), vec3(.95, .97, 1.), .5 + .5 * sin(way.x * 5. + way.z * 3.)) * .6;
  gl_FragColor = vec4(vec3(.018, .021, .03) + down * planet + vec3(1., .95, .87) * (pow(sun, 220.) * 46. + pow(sun, 9.) * .55), 1.);
}`;
let around: Texture | null = null;
/** What polished metal mirrors in space: black, a hard Sun and the soft light of a planet below. */
let taker: PMREMGenerator | null = null;
/** Nothing while its shaders are still being compiled. */
function surroundings(renderer: WebGLRenderer): Texture | null {
  if (around) return around;
  const room = new Scene(), ball = new SphereGeometry(1, 24, 16);
  const lamp = (color: string, power: number, size: number, ...at: [number, number, number]) => {
    const mesh = new Mesh(ball, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    mesh.position.set(...at);
    mesh.scale.setScalar(size);
    room.add(mesh);
  };
  room.add(new Mesh(new SphereGeometry(40, 48, 24), new ShaderMaterial({ side: BackSide, vertexShader: AROUND_VERTEX, fragmentShader: AROUND_FRAGMENT })));
  lamp('#ffffff', 1.6, 1.8, 7, 2.5, -3);
  const by = taker ??= new PMREMGenerator(renderer);
  let made!: ReturnType<PMREMGenerator['fromScene']>;
  if (!complete(renderer, () => { made = by.fromScene(room, 0.01); })) { made.dispose(); return null; }
  around = made.texture;
  return around;
}

/** How a material can use a picture. */
const USES = ['map', 'normalMap', 'metalnessMap', 'roughnessMap', 'emissiveMap', 'aoMap'] as const;
function meshesOf(root: Object3D): Mesh[] {
  const all: Mesh[] = [];
  root.traverse((part) => { if (part instanceof Mesh) all.push(part); });
  return all;
}
/** From this much nearer than the close-up on the detailed model is fetched. */
const CLOSE = 1.12;
/** Meshes handed to the graphics card in one picture, so that none of them has to wait; seconds of the change to the detailed model. */
const BATCH = 2, CHANGE = 0.9;
/** How far from the middle shadows reach, and how far away the lamp stands; in reaches of the hull. */
const SHADED = 1.5, FAR = 4;

/** A spacecraft: a model that turns slowly in sunlight. It is fetched when somebody first goes there. */
export class Hull implements Model {
  private static readonly stage = new Scene();
  private static readonly sun = Hull.lamp();
  /** The Sun, with the shadows that the parts of a hull throw on each other. */
  private static lamp() {
    const sun = new DirectionalLight(0xfff4e6, 3.4), { shadow } = sun;
    sun.castShadow = true;
    shadow.camera = new OrthographicCamera(-SHADED, SHADED, SHADED, -SHADED, 0.1, 2 * FAR);
    shadow.mapSize.set(2048, 2048);
    shadow.normalBias = 0.004;
    shadow.radius = 2;
    return sun;
  }
  private static readonly earthshine = new HemisphereLight(0xdfe9ff, 0x8a8f99);
  private readonly root = new Group();
  private readonly spin = new Quaternion();
  private readonly lean = new Quaternion();
  private state: 'away' | 'coming' | 'loaded' | 'ready' = 'away';
  private base = 0;
  private since = 0;
  /** Comes into view softly once it is there. */
  protected shown = 0;
  private then = 0;
  private coarse: Object3D | null = null;
  private fine: { model: Group; meshes: Mesh[]; sent: number; shown: { value: number } } | null = null;
  private fetched = false;
  /** Share of the detailed model that has arrived, while it is on its way. */
  arrived: number | null = null;
  /** What the viewer looks at and moves around, and where it is going, in the model's own directions. */
  private readonly aim = new Vector3();
  private readonly hit = new Vector3();
  private readonly glide = new Vector3();
  private gliding = false;
  private held = false;
  private away = 0;
  private turned = 0;
  private readonly eye = new PerspectiveCamera();

  constructor(private readonly craft: Craft, private readonly nozzles?: Nozzles) {}

  /** The time that is told: what the craft had let go before it is not there. */
  epoch = Infinity;
  private rider: Object3D | null = null;

  /** How strongly the engine blows, from 0 to 1, and which way its gas goes in the world, where that matters. */
  thrust = 0;
  blow: Vector3 | null = null;
  private plume: { group: Group; shared: { uThrust: { value: number }; uTime: { value: number } } } | null = null;
  private burn(time: number) {
    if (!this.nozzles || (!this.thrust && !this.plume)) return;
    if (!this.plume) {
      const { at, way, long, wide, colour } = this.nozzles, { reach } = this.craft.view, group = new Group(), shared = { uThrust: { value: 0 }, uTime: { value: 0 } };
      const along = this.own([way[0] + this.craft.view.middle[0], way[1] + this.craft.view.middle[1], way[2] + this.craft.view.middle[2]]).normalize();
      // It opens like a trumpet.
      const horn = new LatheGeometry(Array.from({ length: 25 }, (_, i) => new Vector2((wide * (0.16 + 0.84 * (i / 24) ** 0.7)) / reach, ((i / 24) * long) / reach)), 40);
      const gas = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, vertexShader: PLUME_VERTEX, fragmentShader: PLUME_FRAGMENT, uniforms: { ...shared, uColor: { value: new Color(colour) } } });
      for (const place of at) {
        const mesh = new Mesh(horn, gas);
        mesh.position.copy(this.own(place));
        mesh.quaternion.setFromUnitVectors(UP, along);
        group.add(mesh);
      }
      this.root.add(group);
      this.plume = { group, shared };
    }
    this.plume.shared.uThrust.value = this.thrust;
    this.plume.shared.uTime.value = time;
    this.plume.group.visible = this.thrust > 0.003;
  }

  /** Hands models to the graphics card a little at a time, before they are first drawn. Called every frame. */
  static prepare(renderer: WebGLRenderer) {
    Hull.shaded = null;
    const [hull] = waiting;
    if (hull && hull.send(renderer)) waiting.shift();
  }
  private maps: Texture[] | null = null;
  /** Meshes that the graphics card has not drawn yet. */
  private cold: Mesh[] | null = null;
  private compiling = true;
  /** Whether everything is there. */
  private send(renderer: WebGLRenderer): boolean {
    const { stage, sun, earthshine } = Hull;
    if (!stage.environment) { stage.environment = surroundings(renderer); return false; }
    if (!this.maps) {
      const maps = new Set<Texture>();
      this.root.traverse((part) => {
        if (part instanceof Mesh) for (const { map, normalMap, metalnessMap, roughnessMap, emissiveMap } of [part.material].flat() as MeshStandardMaterial[]) for (const one of [map, normalMap, metalnessMap, roughnessMap, emissiveMap]) if (one) maps.add(one);
      });
      this.maps = [...maps];
      const before = renderer.toneMapping;
      stage.add(sun, earthshine);
      renderer.toneMapping = ACESFilmicToneMapping;
      void renderer.compileAsync(this.root, this.eye, stage).finally(() => { this.compiling = false; });
      renderer.toneMapping = before;
      return false;
    }
    const next = this.maps.pop();
    if (next) { this.sendMap(renderer, next); return false; }
    if (this.compiling) return false;
    this.cold ??= meshesOf(this.root);
    if (this.cold.length) { if (complete(renderer, () => this.touch(renderer, this.cold!.slice(0, BATCH)))) this.cold.splice(0, BATCH); return false; }
    this.state = 'loaded';
    return true;
  }

  /** One picture of the model. */
  private sendMap(renderer: WebGLRenderer, map: Texture) {
    if (!(map.image instanceof ImageBitmap)) { renderer.initTexture(map); return; }
    const there = sent(renderer, map.image, 8, map.colorSpace === SRGBColorSpace, map.wrapS === RepeatWrapping);
    there.name = map.name;
    there.channel = map.channel;
    there.colorSpace = map.colorSpace;
    there.offset.copy(map.offset);
    there.repeat.copy(map.repeat);
    there.rotation = map.rotation;
    for (const { material } of meshesOf(this.root)) for (const one of [material].flat() as MeshStandardMaterial[]) for (const use of USES) if (one[use] === map) one[use] = there;
  }
  /** Draws a few meshes where nobody sees it, so that their shapes and shaders are there when they are needed. */
  private touch(renderer: WebGLRenderer, some: Mesh[]) {
    const { stage, sun, earthshine } = Hull, before = renderer.toneMapping, all = meshesOf(this.root), was = all.map(({ visible, frustumCulled }) => ({ visible, frustumCulled }));
    for (const mesh of all) { mesh.visible = some.includes(mesh); mesh.frustumCulled = false; }
    stage.add(sun, earthshine, this.root);
    renderer.toneMapping = ACESFilmicToneMapping;
    onOnePixel(renderer, () => renderer.render(stage, this.eye));
    renderer.toneMapping = before;
    stage.remove(this.root);
    all.forEach((mesh, i) => Object.assign(mesh, was[i]));
  }

  /** `coming` until the graphics card has it as well, so that no picture has to wait. */
  get ready() { return this.state === 'loaded' || this.state === 'ready'; }

  /** Its middle at the origin, its reach 1. */
  private placed(model: Object3D): Object3D {
    const { middle, reach, mirrored } = this.craft.view, frame = new Group();
    model.position.set(...middle).negate();
    frame.scale.set(1 / reach, 1 / reach, (mirrored ? -1 : 1) / reach);
    return frame.add(model);
  }

  private fetch() {
    if (this.state !== 'away') return;
    this.state = 'coming';
    const { file } = this.craft;
    load(file).then((model) => {
      const twin = model.clone(), { reach, metres } = this.craft.view;
      finish(file, twin, 1 / (reach * metres));
      const rider = RIDERS[file];
      if (rider) twin.add(this.rider = rider.build());
      for (const mesh of meshesOf(twin)) mesh.castShadow = mesh.receiveShadow = true;
      this.coarse = this.placed(twin);
      this.root.add(this.coarse);
      waiting.push(this);
    }).catch((error: unknown) => { this.state = 'away'; console.warn(`model ${file} did not load`, error); });
  }

  face(toward: Vector3, _up: Vector3, time: number) {
    this.fetch();
    this.base = Math.atan2(toward.x, toward.z) + this.craft.pose[0];
    this.since = time;
    this.turned = this.away = 0;
    this.aim.setScalar(0);
    this.gliding = this.held = false;
  }

  private fetchFine(renderer: WebGLRenderer) {
    if (this.fetched || !this.craft.fine) return;
    this.fetched = true;
    this.arrived = 0;
    const { file } = this.craft;
    loadFine(file, renderer, (share) => { this.arrived = share; }).then(async (scene) => {
      const model = new Group(), meshes: Mesh[] = [], shown = { value: 0 }, changed = new Set<Material>();
      model.add(this.placed(scene));
      scene.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        meshes.push(part);
        part.receiveShadow = true;
        const material = part.material as MeshStandardMaterial;
        if (changed.has(material)) return;
        changed.add(material);
        for (const map of [material.map, material.normalMap, material.metalnessMap, material.roughnessMap]) if (map) map.anisotropy = 8;
        // It takes the place of the other model grain by grain.
        material.onBeforeCompile = (shader) => {
          shader.uniforms.uShown = shown;
          shader.fragmentShader = `uniform float uShown;\n${shader.fragmentShader}`.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
            if (uShown < 1. && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) >= uShown) discard;`);
        };
      });
      const { stage, sun, earthshine } = Hull, before = renderer.toneMapping;
      stage.add(sun, earthshine);
      renderer.toneMapping = ACESFilmicToneMapping;
      const compiled = renderer.compileAsync(model, this.eye, stage);
      renderer.toneMapping = before;
      await compiled;
      for (const mesh of meshes) mesh.visible = false;
      this.fine = { model, meshes, sent: 0, shown };
      this.root.add(model);
    }).catch((error: unknown) => { this.arrived = null; console.warn(`details of ${file} did not load`, error); });
  }

  /** Sends the detailed model to the graphics card piece by piece, and then lets it appear. */
  private refine(dt: number) {
    const { fine } = this;
    if (!fine || fine.shown.value === 1) return;
    if (fine.sent < fine.meshes.length) {
      for (const mesh of fine.meshes.slice(fine.sent, fine.sent + BATCH)) {
        mesh.visible = true;
        mesh.frustumCulled = false;
        mesh.geometry.setDrawRange(0, 0);
      }
      fine.sent += BATCH;
      return;
    }
    if (!fine.shown.value) for (const mesh of fine.meshes) { mesh.geometry.setDrawRange(0, Infinity); mesh.frustumCulled = true; }
    this.arrived = null;
    fine.shown.value = Math.min(1, fine.shown.value + dt / CHANGE);
    // Out of sight, the simple model still throws the shadows: it has a tenth of the faces.
    if (fine.shown.value === 1) for (const { material } of meshesOf(this.coarse!)) for (const one of [material].flat()) one.colorWrite = one.depthWrite = false;
  }

  /** Where a point of NASA's model is in the picture, from -1 to 1, and how far from the viewer; null when it is behind. */
  spot(point: readonly [number, number, number]): { x: number; y: number; depth: number } | null {
    const at = this.own(point).applyMatrix4(this.root.matrixWorld), depth = at.clone().applyMatrix4(this.eye.matrixWorldInverse).z;
    at.project(this.eye);
    return depth < 0 ? { x: at.x, y: at.y, depth: -depth } : null;
  }
  private own([x, y, z]: readonly [number, number, number]) {
    const { middle, reach, mirrored } = this.craft.view;
    return new Vector3((x - middle[0]) / reach, (y - middle[1]) / reach, ((mirrored ? -1 : 1) * (z - middle[2])) / reach);
  }
  /** The viewer, and the way that leads through a place on the screen, as NASA's model measures them. */
  sight(x: number, y: number): { eye: Vector3Tuple; way: Vector3Tuple } {
    const { middle, reach, mirrored } = this.craft.view, back = this.root.matrixWorld.clone().invert();
    const model = (at: Vector3) => { const { x, y, z } = at.applyMatrix4(back); return [x * reach + middle[0], y * reach + middle[1], z * reach * (mirrored ? -1 : 1) + middle[2]] as Vector3Tuple; };
    const eye = model(this.eye.position.clone()), far = model(new Vector3(x, y, 0.5).unproject(this.eye));
    return { eye, way: far.map((v, i) => v - eye[i]) as Vector3Tuple };
  }
  /** Brings a point of NASA's model to the middle. */
  goToPoint(point: readonly [number, number, number]) {
    this.glide.copy(this.own(point));
    this.gliding = true;
    this.held = false;
  }

  /** The part of the hull at a place on the screen, from -1 to 1. */
  private partAt(x: number, y: number): Vector3 | null {
    if (!this.coarse) return null;
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(x, y), this.eye);
    const [first] = ray.intersectObject(this.coarse, true);
    return first ? this.root.worldToLocal(first.point) : null;
  }
  /** Whoever comes nearer now comes nearer to this part. */
  hold(x: number, y: number) {
    if (!this.craft.fine) return;
    const part = this.partAt(x, y);
    this.held = !!part;
    if (part) { this.hit.copy(part); this.gliding = false; }
  }
  /** Brings a part to the middle. */
  goTo(x: number, y: number): boolean {
    const part = this.craft.fine ? this.partAt(x, y) : null;
    if (!part) return false;
    this.glide.copy(part);
    this.gliding = true;
    this.held = false;
    return true;
  }

  /** Keeps the held part under the pointer on the way in; on the way out the whole hull comes back to the middle. */
  private steer(away: number, rest: number, dt: number) {
    const was = this.away || away;
    if (this.gliding) {
      this.aim.lerp(this.glide, 1 - Math.exp(-dt * 5));
      if (this.aim.distanceTo(this.glide) < 1e-4) this.gliding = false;
    } else if (away < was && this.held) this.aim.lerp(this.hit, 1 - away / was);
    if (away > was) {
      this.gliding = false;
      this.aim.multiplyScalar(Math.max(0, Math.min(1, (rest - away) / Math.max(1e-6, rest - was))));
    }
    this.away = away;
  }

  /** Whose shadows the lamp holds: there is one lamp for all, and it can only be filled ahead for one of them. */
  private static shaded: Hull | null = null;
  /** Looks away from everything, so that only shadows are drawn. */
  private static readonly blind = new OrthographicCamera(-1e-3, 1e-3, 1e-3, -1e-3, 1e5, 1e5 + 1);

  ahead(renderer: WebGLRenderer, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number) {
    if (Hull.shaded) return;
    this.pose(renderer, camera, slot, toward, up, time);
    this.posed = true;
    onOnePixel(renderer, () => renderer.render(Hull.stage, Hull.blind));
    Hull.shaded = this;
    Hull.stage.remove(this.root);
  }
  private posed = false;

  draw(renderer: WebGLRenderer, _scene: Scene, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number) {
    if (this.posed) frame(camera, slot, toward, up); else this.pose(renderer, camera, slot, toward, up, time);
    this.posed = false;
    const { stage } = Hull, { shadowMap } = renderer, before = shadowMap.autoUpdate;
    stage.add(this.root);
    if (Hull.shaded === this) shadowMap.autoUpdate = false;
    Hull.shaded = this;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.clearDepth();
    renderer.render(stage, camera);
    renderer.toneMapping = NoToneMapping;
    shadowMap.autoUpdate = before;
    stage.remove(this.root);
  }

  /** Where the light comes from: over the shoulder of whoever looks. */
  protected lamp(to: Vector3, camera?: PerspectiveCamera) { return camera ? to.set(-0.55, 0.75, 0.6).applyQuaternion(camera.quaternion) : to; }
  /** How strongly its surroundings are mirrored in it, and light that comes from everywhere. */
  protected readonly around: { mirrored: number; dim: number } = { mirrored: 0.75, dim: 0 };
  /** For whoever turns otherwise than a spacecraft. */
  protected turn(_to: Quaternion, _turned: number) { /* As it was posed. */ }
  /** The directions of its own axes. */
  protected sway({ x, y, z }: { x: Vector3; y: Vector3; z: Vector3 }) { this.root.updateMatrixWorld(); this.root.matrixWorld.extractBasis(x, y, z); }

  /** Puts the hull and its lamps where they are now. */
  private pose(renderer: WebGLRenderer, camera: PerspectiveCamera, slot: Slot, toward: Vector3, up: Vector3, time: number) {
    const { stage, sun, earthshine } = Hull;
    const now = performance.now(), dt = this.then ? Math.min(0.1, (now - this.then) / 1000) : 0;
    // How many times nearer than the close-up the viewer is.
    const nearer = slot.away && slot.rest ? slot.rest / slot.away : 1;
    if (slot.away && slot.rest) this.steer(slot.away, slot.rest, dt);
    else { this.aim.multiplyScalar(Math.exp(-dt * 5)); this.away = 0; }
    // An app has the detailed model with it, and makes it ready on arrival; a website sends it once somebody comes closer.
    if (nearer > CLOSE || (inApp && slot.away)) this.fetchFine(renderer);
    if (this.state === 'ready') this.refine(dt);
    frame(camera, slot, toward, up);
    this.eye.copy(camera);
    if (this.state === 'loaded') {
      this.state = 'ready';
      this.then = performance.now();
    }
    this.shown = Math.min(1, this.shown + (now - this.then) / 700);
    this.then = now;
    // It stands upright in the world, not in the picture: on a flight the camera rolls.
    // Leaning towards the viewer shows more of it than a look from the side.
    const side = new Vector3().crossVectors(UP, toward).normalize();
    this.lean.setFromAxisAngle(side, this.craft.pose[1]);
    // Close to a part it stands still, or the part would drift away.
    this.turned += Math.max(0, time - this.since) * 0.05 * Math.max(0, 1 - (nearer - 1) * 2);
    this.since = time;
    this.spin.setFromAxisAngle(UP, this.base + (this.craft.faces ? 0.35 * Math.sin(this.turned * 2.5) : this.turned));
    this.root.quaternion.copy(this.lean).multiply(this.spin);
    this.turn(this.root.quaternion, this.turned);
    if (this.blow && this.nozzles) this.root.quaternion.premultiply(new Quaternion().setFromUnitVectors(new Vector3(...this.nozzles.way).applyQuaternion(this.root.quaternion), this.blow));
    if (this.rider) this.rider.visible = this.epoch < RIDERS[this.craft.file].until;
    this.burn(time);
    this.root.position.copy(this.aim).applyQuaternion(this.root.quaternion).negate();
    const light = slot.bright * this.shown;
    this.lamp(sun.position, camera).setLength(FAR);
    sun.intensity = 3.4 * light;
    stage.environmentIntensity = this.around.mirrored * light;
    // Up close the eye gets used to the shadows, which the Earth below lights.
    earthshine.intensity = light * (this.around.dim + 0.5 * Math.min(1, Math.max(0, nearer - 1)));
    earthshine.position.copy(UP).multiplyScalar(-1).addScaledVector(toward, 0.9);
    stage.add(this.root, sun, sun.target, earthshine);
  }
}
