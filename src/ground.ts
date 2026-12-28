import {
  ACESFilmicToneMapping, AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DataTexture, DirectionalLight, FogExp2, Group, HemisphereLight, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh,
  MeshStandardMaterial, NoToneMapping, type Object3D, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, type Texture, TextureLoader, Vector3, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { complete } from './card/which';
import { clamp, ease, mix, smooth } from './curves';
import { shifted } from './globe';
import { FIRE_FRAGMENT, FIRE_VERTEX, FLASH_FRAGMENT, FLASH_VERTEX, GRAIN_FRAGMENT, GRAIN_VERTEX, SKY_FRAGMENT, SKY_VERTEX, VEIL_FRAGMENT, VEIL_VERTEX } from './ground-glsl';
import { load } from './hull';
import { bar, fetchAlong, lump, scrap, Paints, stand, wheelsOf } from './landers';
import type { Landing } from './landings';
import { layout } from './theme';

/** Everything here is in metres and seconds, with the place of the landing at the origin and up along y. */

const RAD = Math.PI / 180, FOV = 40;
type Rgb = [number, number, number];
/** The ground, the air and the light of a world. Colours are linear. */
interface Look {
  high: Rgb; low: Rgb; glow: Rgb; air: number; fog: number;
  /** Colour of the ground, and how much lighter its lightest dust is than its darkest rock. */
  soil: Rgb; rock: Rgb; range: number;
  sun: Rgb; power: number; fill: number; elevation: number;
  pull: number; drag: number;
  rocks: number; flat: number; craters: number; dunes: number;
}
const LOOKS: Record<string, Look> = {
  moon: { high: [0, 0, 0], low: [0, 0, 0], glow: [0, 0, 0], air: 0, fog: 0, soil: [0.235, 0.228, 0.218], rock: [0.27, 0.262, 0.25], range: 0.5, sun: [1, 0.97, 0.92], power: 5.4, fill: 0.09, elevation: 17, pull: 1.62, drag: 0, rocks: 420, flat: 0.75, craters: 1, dunes: 0 },
  mercury: { high: [0, 0, 0], low: [0, 0, 0], glow: [0, 0, 0], air: 0, fog: 0, soil: [0.2, 0.185, 0.17], rock: [0.23, 0.21, 0.19], range: 0.5, sun: [1, 0.97, 0.92], power: 6.4, fill: 0.08, elevation: 21, pull: 3.7, drag: 0, rocks: 420, flat: 0.75, craters: 1.2, dunes: 0 },
  mars: { high: [0.2, 0.135, 0.085], low: [0.62, 0.43, 0.27], glow: [0.55, 0.62, 0.75], air: 1, fog: 0.00042, soil: [0.4, 0.19, 0.095], rock: [0.23, 0.125, 0.08], range: 0.45, sun: [1, 0.86, 0.7], power: 3.5, fill: 0.75, elevation: 27, pull: 3.71, drag: 0.9, rocks: 1_100, flat: 0.62, craters: 0.25, dunes: 1 },
  venus: { high: [0.62, 0.34, 0.09], low: [0.68, 0.36, 0.1], glow: [0.5, 0.3, 0.1], air: 1, fog: 0.0032, soil: [0.2, 0.125, 0.06], rock: [0.17, 0.115, 0.065], range: 0.35, sun: [1, 0.68, 0.32], power: 0.7, fill: 2.1, elevation: 62, pull: 8.87, drag: 4, rocks: 1_300, flat: 0.16, craters: 0, dunes: 0 },
  titan: { high: [0.27, 0.14, 0.035], low: [0.4, 0.21, 0.055], glow: [0.2, 0.1, 0.03], air: 1, fog: 0.0024, soil: [0.21, 0.125, 0.055], rock: [0.4, 0.31, 0.2], range: 0.3, sun: [1, 0.7, 0.36], power: 0.55, fill: 1.5, elevation: 48, pull: 1.35, drag: 3, rocks: 1_300, flat: 0.62, craters: 0, dunes: 0.3 },
  /** Three seas of clouds, which nothing lands on. */
  jupiter: { high: [0.012, 0.02, 0.05], low: [0.36, 0.24, 0.15], glow: [0.7, 0.45, 0.28], air: 0.6, fog: 0, soil: [0.6, 0.45, 0.3], rock: [0.28, 0.1, 0.04], range: 0, sun: [1, 0.95, 0.86], power: 4, fill: 0.8, elevation: 16, pull: 0, drag: 0, rocks: 0, flat: 1, craters: 0, dunes: 0 },
  saturn: { high: [0.014, 0.018, 0.035], low: [0.4, 0.27, 0.1], glow: [0.7, 0.45, 0.18], air: 0.6, fog: 0, soil: [0.55, 0.38, 0.15], rock: [0.26, 0.15, 0.05], range: 0, sun: [1, 0.95, 0.86], power: 4, fill: 0.8, elevation: 16, pull: 0, drag: 0, rocks: 0, flat: 1, craters: 0, dunes: 0 },
};
/** The dust storm of 1971, the thickest that was ever seen there. How far one could look in it, nobody knows. */
const STORM: Look = { ...LOOKS.mars, high: [0.3, 0.17, 0.085], low: [0.42, 0.25, 0.13], glow: [0.2, 0.13, 0.08], fog: 0.0055, power: 0.9, fill: 1.1 };
const VENUS_CLOUDS: Look = { ...LOOKS.jupiter, low: [0.5, 0.38, 0.17], soil: [0.62, 0.5, 0.28], rock: [0.4, 0.27, 0.1] };

// --- the ground ---
const hash = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Soft hills between random heights, from 0 to 1; `wrap` makes it repeat after so many. */
function noise(x: number, y: number, wrap = 0) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const at = wrap ? (p: number, q: number) => hash(((p % wrap) + wrap) % wrap, ((q % wrap) + wrap) % wrap) : hash;
  return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b);
}
/** The same numbers every time. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Height of a bowl with a raised rim, for a hole of radius 1 and depth about 0.4. */
const bowl = (r: number) => (r < 1 ? mix(-0.36, 0.085, r ** 2.2) : 0.085 * r ** -3.2);

/** A square of ground that repeats: small stones, dust and pits. It is height and colour in one. */
function grit(anisotropy: number, pits: number) {
  const N = 512, high = new Float32Array(N * N), any = dice(5);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let h = 0, share = 0.5;
    for (let cells = 8; cells <= 256; cells *= 2) { h += noise((x / N) * cells, (y / N) * cells, cells) * share; share *= 0.62; }
    high[y * N + x] = h * 0.62;
  }
  const dent = (radius: number, deep: number, stone: boolean) => {
    const cx = any() * N, cy = any() * N, reach = Math.ceil(radius * 2);
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
      const r = Math.hypot(i, j) / radius, at = ((Math.floor(cy + j) + N) % N) * N + ((Math.floor(cx + i) + N) % N);
      high[at] += stone ? (r < 1 ? Math.sqrt(1 - r * r) * deep : 0) : r < 2 ? bowl(Math.max(r, 0.05)) * deep * 2 : 0;
    }
  };
  for (let i = 0; i < 90 * pits; i++) dent(3 + 26 * any() ** 5, 0.3, false);
  for (let i = 0; i < 700; i++) dent(1 + 3.4 * any() ** 3, 0.24, true);
  const data = new Uint8Array(N * N * 4);
  high.forEach((h, i) => { const v = clamp(0.32 + h * 0.62) * 255; data.set([v, v, v, 255], i * 4); });
  const map = new DataTexture(data, N, N);
  Object.assign(map, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, anisotropy, needsUpdate: true });
  return map;
}

/** How torn a cloud of dust is, as a picture that repeats: three layers of noise, shifted against each other. */
let torn: DataTexture | null = null;
function puff() {
  if (torn) return torn;
  const N = 128, data = new Uint8Array(N * N * 4).fill(255);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let layer = 0; layer < 3; layer++) {
    let h = 0;
    for (const [cells, share] of [[8, 0.51], [16, 0.27], [32, 0.14], [64, 0.08]]) h += noise((x / N) * cells + layer * 37, (y / N) * cells + layer * 11 + cells, cells) * share;
    data[(y * N + x) * 4 + layer] = h * 255;
  }
  torn = new DataTexture(data, N, N);
  return Object.assign(torn, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, needsUpdate: true });
}

/** How high the ground is at a place, and the pits that lie around. */
function landscape(one: Landing, look: Look) {
  const seed = [...one.key].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7), any = dice(seed + 1), off = seed * 1.37, relief = one.relief ?? 0.2;
  const pits = Array.from({ length: Math.round(150 * look.craters) }, () => { const r = 1.2 + 60 * any() ** 7, away = r * 1.6 + 9 + 420 * any() ** 1.7, angle = any() * 6.283; return { x: Math.cos(angle) * away, z: Math.sin(angle) * away, r, deep: 0.35 + 0.65 * any() }; });
  return (x: number, z: number) => {
    const away = Math.hypot(x, z), calm = smooth(3, 40, away);
    // What is finer than the net of the ground there would only tear it.
    let h = (noise(x * 0.21 + off, z * 0.21) - 0.5) * mix(0.05, 0.16, smooth(5, 12, away)) * (1 - smooth(25, 70, away)) + (noise(x * 0.045 + off, z * 0.045 + 9) - 0.5) * mix(0.1, 1.5, calm) + (noise(x * 0.009 + off, z * 0.009) - 0.5) * 11 * smooth(15, 260, away);
    if (look.dunes) { const wave = x * 0.5 + z * 0.22 + 3 * noise(x * 0.06, z * 0.06 + off); h += look.dunes * 0.09 * (1 - Math.abs(Math.sin(wave * 1.6))) * smooth(0.45, 0.75, noise(x * 0.05 + 40, z * 0.05 + off)) * (1 - smooth(20, 45, away)); }
    for (const pit of pits) { const d = Math.hypot(x - pit.x, z - pit.z) / pit.r; if (d < 3.4 && pit.r > away * 0.09) h += bowl(d) * pit.r * pit.deep * (1 - smooth(2.2, 3.4, d)); }
    // Mountains stand far away, as nobody dares to land among them.
    if (away > 320) { const n = noise(x * 0.0011 + off, z * 0.0011 + off), m = 1 - Math.abs(2 * noise(x * 0.0024 + off, z * 0.0024) - 1); h += relief * smooth(420, 3_000, away) * (n * 430 + m * m * 260 * n + noise(x * 0.0055, z * 0.0055) * 50); }
    return h;
  };
}

const RINGS = 230, SPOKES = 288, WIDE = 7_000;
/**
 * What the ground wears, from the middle outwards: up to how many metres, how large the pattern is, and how deep.
 * Far away the small pattern would only flicker, so it is worn larger there, and larger still; its depth would turn to black scratches, and goes in steps too small to see.
 */
const COATS = [[8, 1, 1], [11, 1, 0.8], [14, 1, 0.6], [18, 1, 0.42], [23, 1, 0.26], [29, 1, 0.12], [45, 1, 0], [420, 0.13, 0], [WIDE, 0.011, 0]] as const;
/** The ground as rings that lie closer and closer together towards the middle; after a crash the hole is cut into it. */
function sheet(height: (x: number, z: number) => number, look: Look, crater = 0) {
  const radii = Array.from({ length: RINGS + 1 }, (_, i) => 0.12 * (Math.exp((i / RINGS) * Math.log(WIDE / 0.12 + 1)) - 1));
  const make = (hole: number) => {
    const count = (RINGS + 1) * (SPOKES + 1), at = new Float32Array(count * 3), uv = new Float32Array(count * 2), tint = new Float32Array(count * 3);
    for (let i = 0, n = 0; i <= RINGS; i++) for (let j = 0; j <= SPOKES; j++, n++) {
      const a = ((j % SPOKES) / SPOKES) * Math.PI * 2, x = Math.cos(a) * radii[i], z = Math.sin(a) * radii[i], d = hole ? radii[i] / hole / (0.9 + 0.2 * noise(Math.cos(a) * 3 + 5, Math.sin(a) * 3 + 5)) : 9;
      at.set([x, height(x, z) + (d < 6 ? bowl(d) * hole + (noise(x / hole * 5, z / hole * 5) - 0.5) * hole * 0.09 * smooth(3, 0.6, d) : 0), z], n * 3);
      uv.set([x / 5.3, z / 5.3], n * 2);
      const patch = noise(x * 0.03 + 3, z * 0.03) * 0.6 + noise(x * 0.16, z * 0.16 + 8) * 0.4, light = 1 + look.range * (patch - 0.5);
      // What was thrown out is fresh and bright, and lies in rays.
      const ray = hole ? smooth(14, 0.8, d) * smooth(0.5, 1, d) * (0.35 + 0.9 * smooth(0.45, 0.7, noise(Math.cos(a) * 7 + 20, Math.sin(a) * 7 + 20))) * (look.air ? -0.35 : 0.75) : 0;
      const dark = look.dunes ? smooth(0.5, 0.8, noise(x * 0.012 + 11, z * 0.012 + 4)) * 0.45 : 0;
      for (let c = 0; c < 3; c++) tint[n * 3 + c] = mix(look.soil[c], look.rock[c], dark) * light * (1 + ray) * 1.55;
    }
    return { at, uv, tint };
  };
  const index: number[] = [], shape = new BufferGeometry(), whole = make(0);
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SPOKES; j++) { const n = i * (SPOKES + 1) + j, m = n + SPOKES + 1; index.push(n, n + 1, m, m, n + 1, m + 1); }
  shape.setIndex(index);
  let from = 0;
  COATS.forEach(([to], k) => { const end = to < WIDE ? radii.findIndex((one) => one > to) * SPOKES * 6 : index.length; shape.addGroup(from, end - from, k); from = end; });
  const wear = (state: ReturnType<typeof make>) => {
    shape.setAttribute('position', new BufferAttribute(state.at, 3));
    shape.setAttribute('uv', new BufferAttribute(state.uv, 2));
    shape.setAttribute('color', new BufferAttribute(state.tint, 3));
    shape.computeVertexNormals();
    // The first and the last spoke are one.
    const normal = shape.getAttribute('normal');
    for (let i = 0; i <= RINGS; i++) { const a = i * (SPOKES + 1), b = a + SPOKES, x = normal.getX(a) + normal.getX(b), y = normal.getY(a) + normal.getY(b), z = normal.getZ(a) + normal.getZ(b), l = Math.hypot(x, y, z); for (const n of [a, b]) normal.setXYZ(n, x / l, y / l, z / l); }
  };
  wear(whole);
  const struck = crater ? make(crater) : null;
  let hit = false;
  return { shape, strike: (on: boolean) => { if (struck && on !== hit) { hit = on; wear(on ? struck : whole); } } };
}

// --- what flies ---
interface Flying { streak: number; drag: number; pull: number; thick: number; glowing?: number; wind?: Vector3 }
type Grain = { from: [number, number, number]; born: number; way: [number, number, number]; life: number; size: number };
function flying(all: Grain[], { streak, drag, pull, thick, glowing = 0, wind = new Vector3() }: Flying, dust: Color, lit: Color) {
  // Eight sides around the round picture: the corners of a square would be filled, dozens of times over, with nothing.
  const shape = new InstancedBufferGeometry(), round = new CircleGeometry(1 / Math.cos(Math.PI / 8), 8, Math.PI / 8), any = dice(17);
  shape.index = round.index;
  shape.setAttribute('position', round.getAttribute('position'));
  shape.setAttribute('aFrom', new InstancedBufferAttribute(new Float32Array(all.flatMap(({ from, born }) => [...from, born])), 4));
  shape.setAttribute('aWay', new InstancedBufferAttribute(new Float32Array(all.flatMap(({ way, life }) => [...way, life])), 4));
  shape.setAttribute('aSize', new InstancedBufferAttribute(new Float32Array(all.flatMap(({ size }) => [size, any()])), 2));
  shape.instanceCount = all.length;
  const mesh = new Mesh(shape, new ShaderMaterial({ vertexShader: GRAIN_VERTEX, fragmentShader: GRAIN_FRAGMENT, transparent: true, depthWrite: false, uniforms: { uPuff: { value: puff() }, uClock: { value: 0 }, uPull: { value: pull }, uDrag: { value: drag }, uStreak: { value: streak }, uWind: { value: wind }, uDust: { value: dust }, uLit: { value: lit }, uThick: { value: thick }, uGlowing: { value: glowing } } }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh as Mesh<InstancedBufferGeometry, ShaderMaterial>;
}
/** A flame that points down and is one long. */
function flame(hot: Rgb, cool: Rgb) {
  const mesh = new Mesh(new CylinderGeometry(0.32, 1, 1, 24, 12, true).translate(0, -0.5, 0), new ShaderMaterial({ vertexShader: FIRE_VERTEX, fragmentShader: FIRE_FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: { value: 0 }, uPower: { value: 0 }, uHot: { value: new Color(...hot) }, uCool: { value: new Color(...cool) } } }));
  mesh.renderOrder = 6;
  return mesh;
}
function flash(size: number, hot: Rgb) {
  const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ vertexShader: FLASH_VERTEX, fragmentShader: FLASH_FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uSize: { value: size }, uPower: { value: 0 }, uHot: { value: new Color(...hot) } } }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return mesh;
}
/**
 * A parachute with its lines, that hangs above y = 0 and in the end lies crumpled on the ground.
 * `fall` goes from 0 to 1; `at` is where the lines come together, `lies` how far away the cloth comes down.
 */
function parachute(p: Paints, r: number, long: number, high: (x: number, z: number) => number) {
  const all = new Group(), dome = long - r * 0.2, cut = 1.37;
  const parts = [[0.12, 1.25, 1, 18, 'cloth'], [0.75, 0.22, 1.003, 5, 'orange']].map(([from, wide, out, rows, name]) => {
    const mesh = new Mesh(new SphereGeometry(r * (out as number), 96, rows as number, 0, Math.PI * 2, from as number, wide as number), p.get(name as 'cloth'));
    mesh.frustumCulled = false;
    all.add(mesh);
    return { shape: mesh.geometry, own: (mesh.geometry.getAttribute('position') as BufferAttribute).clone(), above: out === 1 ? 0 : 0.012 };
  });
  const lines = Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2, line = bar(p.get('white'), 0.006, [0, 0, 0], [0, 1, 0], 4); line.frustumCulled = false; all.add(line); return { line, edge: new Vector3(Math.cos(a) * r * Math.sin(cut), r * Math.cos(cut), Math.sin(a) * r * Math.sin(cut)) }; });
  const v = new Vector3(), flat = new Vector3(), tilt = new Quaternion(), axis = new Vector3(-0.64, 0, -0.77), up = new Vector3(0, 1, 0);
  /** Moves a point of the open cloth, seen from the middle of its ball, to where it is now. */
  const place = (fall: number, at: Vector3, lies: Vector3, above: number) => {
    const a = Math.atan2(v.z, v.x), out = Math.acos(clamp(v.y / v.length(), -1, 1)) / cut, down = smooth(0.25, 1, fall);
    if (down > 0) {
      const far = r * out * (0.72 + 0.4 * noise(Math.cos(a) * 1.6 + 4, Math.sin(a) * 1.6 + 9)), x = lies.x + Math.cos(a) * far * 1.15, z = lies.z + Math.sin(a) * far * 0.8;
      const fold = 1 - Math.abs(Math.sin(a * 6 + 5 * noise(x / r * 2 + 3, z / r * 2))), heap = noise(x / r * 2.6 + 7, z / r * 2.6 + 1);
      flat.set(x, high(x, z) + 0.03 + above + r * smooth(1.05, 0.7, out) * (0.16 * heap ** 2 + 0.09 * fold * smooth(0, 0.35, out)), z);
    }
    v.y += dome;
    v.applyQuaternion(tilt).add(at);
    if (down > 0) v.lerp(flat, down);
  };
  let done = NaN;
  const move = (fall: number, at: Vector3, lies: Vector3, sway: number) => {
    if (fall === 1 && done === 1) return;
    done = fall;
    tilt.setFromAxisAngle(axis, 1.35 * fall).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), sway * 0.8));
    for (const { shape, own, above } of parts) {
      const now = shape.getAttribute('position') as BufferAttribute;
      for (let i = 0; i < own.count; i++) { v.fromBufferAttribute(own, i); place(fall, at, lies, above); now.setXYZ(i, v.x, v.y, v.z); }
      now.needsUpdate = true;
      shape.computeVertexNormals();
    }
    for (const { line, edge } of lines) {
      v.copy(edge);
      place(fall, at, lies, 0);
      v.sub(at);
      line.position.copy(at).addScaledVector(v, 0.5);
      line.scale.y = v.length();
      line.quaternion.setFromUnitVectors(up, v.normalize());
    }
  };
  return { all, move };
}

/** How long the picture takes from the first moment until the camera only strolls, when it goes dark for a moment to come back later, and when the ground is reached. */
interface Times { down: number; later: number; end: number }
const TIMES: Record<Landing['arrival'], Times> = {
  engine: { down: 9, later: 15, end: 24 }, crane: { down: 10.5, later: 18, end: 27 }, bags: { down: 2.4, later: 11, end: 21 }, chute: { down: 9, later: 13, end: 22 }, drag: { down: 7, later: 0, end: 17 }, fall: { down: 4.4, later: 0, end: 17 }, burn: { down: 9.5, later: 0, end: 16 },
};
/** Bounces of a lander in airbags: when it hits, and how high it goes after that. */
const HITS: [number, number][] = [[2.4, 8.5], [5, 3.6], [6.75, 1.3], [7.85, 0.35], [8.5, 0]];

/** Where something drives or stands afterwards, in metres: from, to, and how far a stone has to keep away from that line. */
const LANES: Partial<Record<string, [number, number, number, number, number]>> = {
  change: [0, 4.6, 0.7, 6.6, 1.3], chandrayaan3: [0, 3, 0.65, 5.2, 1.1], zhurong: [0, 4.4, 0.55, 6.2, 1.6], pathfinder: [1, 1.6, 1.8, 3.2, 0.6], mer: [0, 1.4, 1.8, 4.7, 1.6], lunokhod: [0, 0, 0, 6, 1.8], lemRover: [-1.6, 7.4, -1.6, 7.4, 2],
};
/** On a phone held upright, what stands beside a lander would be cut off: the middle of them all, and how far back the camera steps. */
const UPRIGHT: Partial<Record<string, [number, number, number]>> = {
  lem: [2.6, -1, 1.65], lemRover: [1.6, 1.4, 2.4], change: [0.2, 2.8, 2.1], chandrayaan3: [0.3, 2.1, 1.8], zhurong: [0.2, 3, 2.1], pathfinder: [0.6, 1.2, 1.5], mer: [0.9, 2.4, 2.3], lunokhod: [0, 2.9, 2.3], perseverance: [2, 1, 1.9],
};
/** Where the engines end that burned at the very end, in metres from the middle of what lands: it often had more of them. Others have one in the middle. */
const ring = (n: number, r: number, y: number, turn: number): [number, number, number][] => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r]; });
const ENGINES: Partial<Record<string, [number, number, number][]>> = {
  vikram: [[-0.42, 0.6, -0.42], [0.42, 0.6, 0.42]], blueGhost: ring(8, 0.8, 0.56, 0.2), viking: ring(3, 0.85, 0.42, 0), phoenix: ring(12, 0.6, 0.74, 0.26), insight: ring(12, 0.6, 0.74, 0.26), change: [[0, 0.42, 0]],
  // One of the two had lost its nozzle.
  slim: [[0.42, 0, 0]],
};
/** Hydrazine that only falls apart hardly shines; the others burn it with something. */
const PALE = new Set(['curiosity', 'perseverance', 'viking', 'phoenix', 'insight']);
/** Under a parachute, or by the drag of the air alone: metres per second at the end, how wide the cloth is and how long its lines are. */
const HANGING: Partial<Record<string, { fast: number; r: number; long: number }>> = { venera: { fast: 7.5, r: 0, long: 0 }, venera7: { fast: 15, r: 0.9, long: 4 }, huygens: { fast: 4.7, r: 1.5, long: 7 }, mars3: { fast: 22, r: 5.5, long: 15 } };
/** Whether it fell without turning over, whether its engine burned to the end, and whether it was much slower than a stone from space. */
const FALLS: Partial<Record<string, { steady?: boolean; fire?: boolean; slow?: boolean }>> = {
  chandrayaan2: { fire: true, slow: true }, beresheet: { fire: true, steady: true }, hakutoR: { steady: true, slow: true }, ranger7: { steady: true }, schiaparelli: { steady: true }, mars2: { steady: true }, polarLander: { steady: true, slow: true }, messenger: { steady: true },
};
/** How much of the light is left at night. It was darker still, but nothing could be seen then. */
const NIGHT = 0.22;
/** The ground of another world, with something that lands on it, or falls onto it. */
export class Ground {
  t = 0;
  ready = false;
  /** Turned by hand, and how near the viewer has come. */
  readonly swing = { yaw: 0, pitch: 0 };
  zoomed = 1;
  readonly times: Times;
  private readonly look: Look;
  private readonly scene = new Scene();
  private readonly over = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 2e4);
  private readonly sun = new DirectionalLight();
  private readonly fill = new HemisphereLight();
  private readonly toSun = new Vector3();
  private readonly paints: Paints;
  private readonly sky: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly dark = { value: 0 };
  private readonly high: (x: number, z: number) => number;
  /** What comes down, and what it is once it stands there, turned the way it stands. */
  private readonly ship = new Group();
  private readonly posed = new Group();
  /** Only there before the picture goes dark, or only after. */
  private readonly first: Object3D[] = [];
  private readonly then: Object3D[] = [];
  private readonly moves: ((t: number, time: number) => void)[] = [];
  private readonly dusts: { mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; clock: (t: number) => number }[] = [];
  private ground: ReturnType<typeof sheet> | null = null;
  private environment: WebGLRenderTarget | null = null;
  private maps: Texture[] = [];
  private gone = false;
  private built = false;
  private compiling = false;
  private pending: Texture[] | null = null;
  /** Height and width of what stands there: the camera keeps its distance by it. */
  private size = 3;
  private shake = 0;
  /** Where the picture of the sky has its Sun, and the light on what flies: both go at night. */
  private readonly seen = new Vector3();
  private readonly lit = new Color();
  private readonly night: boolean;

  constructor(readonly one: Landing, private readonly file?: string) {
    this.look = one.arrival === 'burn' && one.world === 'venus' ? VENUS_CLOUDS : one.sky === 'storm' ? STORM : LOOKS[one.world];
    this.night = one.sky === 'shade' || (one.sun ?? 1) < 0;
    this.times = { ...TIMES[one.arrival] };
    this.paints = new Paints();
    const { look, scene } = this, high = landscape(one, look), base = high(0, 0);
    this.high = (x, z) => high(x, z) - base;
    const across = 104 * RAD, up = (this.night ? look.elevation : one.sun ?? look.elevation) * RAD;
    this.toSun.set(Math.sin(across) * Math.cos(up), Math.sin(up), Math.cos(across) * Math.cos(up));
    this.sky = new Mesh(new SphereGeometry(9_000, 48, 32), new ShaderMaterial({ vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, side: BackSide, depthWrite: false, uniforms: {
      uHigh: { value: new Color(...look.high) }, uLow: { value: new Color(...look.low) }, uGlow: { value: new Color(...look.glow) }, uSun: { value: this.seen }, uAir: { value: look.air }, uDeck: { value: one.arrival === 'burn' ? 1 : 0 }, uTime: { value: 0 }, uCloud: { value: new Color(...look.soil) }, uShade: { value: new Color(...look.rock) },
    } }));
    this.sky.renderOrder = -1;
    this.sun.color.setRGB(...look.sun);
    this.fill.color.setRGB(...(look.air ? look.low : [0.75, 0.82, 1] as Rgb));
    this.fill.groundColor.setRGB(...look.soil);
    if (look.fog) scene.fog = new FogExp2(new Color(...look.low), look.fog);
    this.light(!this.night);
    scene.add(this.sky, this.sun, this.sun.target, this.fill, this.ship);
    this.ship.add(this.posed);
    const veil = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ vertexShader: VEIL_VERTEX, fragmentShader: VEIL_FRAGMENT, transparent: true, depthTest: false, depthWrite: false, uniforms: { uDark: this.dark } }));
    veil.frustumCulled = false;
    this.over.add(veil);
  }

  /** Day or night. A low Sun lights the ground less, and a camera then stays open for longer. */
  private light(day: boolean) {
    const { look, sky, scene, seen, toSun } = this, share = day ? 1 : NIGHT, open = clamp((Math.sin(look.elevation * RAD) / toSun.y) ** 0.55, 0.55, 1.9), { uHigh, uLow, uGlow, uCloud, uShade } = sky.material.uniforms;
    if (day) seen.copy(toSun); else seen.set(0, -1, 0);
    this.sun.intensity = day ? look.power * open : 0;
    this.fill.intensity = day ? look.fill * (look.air ? 1.5 : 1) : look.air ? look.fill * 1.5 * share : 0.6;
    scene.environmentIntensity = (look.air ? 0.8 : 1) * (day ? 1 : look.air ? share : 0.5);
    for (const [{ value }, colour] of [[uHigh, look.high], [uLow, look.low], [uGlow, look.glow], [uCloud, look.soil], [uShade, look.rock]] as const) (value as Color).setRGB(...colour).multiplyScalar(share);
    (scene.fog as FogExp2 | null)?.color.setRGB(...look.low).multiplyScalar(share);
    this.lit.setRGB(...look.sun).multiplyScalar((look.power * 0.2 + look.fill * 0.3) * share);
  }

  /** Fetches what stands there and builds the rest around it. */
  async build(anisotropy: number) {
    const { one, paints: p, posed } = this, { figure, arrival } = one;
    fetchAlong(figure);
    const craft = arrival === 'burn' || this.file ? (await load(this.file!)).clone() : await stand(figure, p);
    if (this.gone) return;
    if (this.file) { craft.traverse((part) => { if (part instanceof Mesh) { part.material = (part.material as MeshStandardMaterial).clone(); part.material.onBeforeCompile = () => {}; part.material.customProgramCacheKey = () => 'plain'; } }); this.fit(craft, arrival === 'burn' ? 6 : 3); }
    posed.add(craft);
    this.size = { stage: 7, lem: 8, lemRover: 8, changeReturn: 5, change: 5, sphere: 1.6, venera7: 1.7, mars2: 3.2, luna9: 1.5, beagle: 1.15, phoenix: 3.3, venera: 3.2, curiosity: 3.6, perseverance: 3.6, pathfinder: 3, mer: 3.2, huygens: 1.7, slim: 3, disc: 2, mars3: 2.2, viking: 3.4, insight: 3.8 }[figure as string] ?? 4;
    if (arrival === 'burn') { this.burning(craft); this.built = true; return; }
    this.land(anisotropy);
    if (arrival === 'fall') this.falling(); else await this.coming(craft);
    if (this.gone) return;
    this.scene.traverse((part) => { if (part instanceof Mesh && part.material instanceof MeshStandardMaterial && part.name !== 'ground') part.castShadow = part.receiveShadow = true; });
    this.built = true;
  }

  /** Scales a model that has no size of its own. */
  private fit(craft: Object3D, wide: number) {
    const low = new Vector3(Infinity, Infinity, Infinity), top = low.clone().negate(), at = new Vector3();
    craft.updateMatrixWorld(true);
    craft.traverse((part) => { if (!(part instanceof Mesh)) return; const place = part.geometry.getAttribute('position') as BufferAttribute; for (let i = 0; i < place.count; i += 7) { at.fromBufferAttribute(place, i).applyMatrix4(part.matrixWorld); low.min(at); top.max(at); } });
    const scale = wide / Math.max(...top.clone().sub(low).toArray());
    craft.scale.multiplyScalar(scale);
    craft.position.sub(low.add(top).multiplyScalar(0.5 * scale));
  }

  private land(anisotropy: number) {
    const { look, one, scene, high } = this, ground = (this.ground = sheet(high, look, one.arrival === 'fall' ? one.crater : 0)), map = grit(anisotropy, look.craters || 0.15), any = dice(31);
    const worn = new Map<number, Texture>([[1, map]]);
    const soils = COATS.map(([, share, deep]) => {
      const own = worn.get(share) ?? map.clone();
      worn.set(share, own);
      own.repeat.setScalar(share);
      return new MeshStandardMaterial({ vertexColors: true, map: own, roughness: 1, metalness: 0, ...(deep ? { bumpMap: own, bumpScale: deep * (look.air ? 2.2 : 3.2) } : {}) });
    });
    this.maps.push(...worn.values());
    const soil = new Mesh(ground.shape, soils);
    soil.name = 'ground';
    soil.receiveShadow = true;
    scene.add(soil);
    const stone = new MeshStandardMaterial({ roughness: 0.95, metalness: 0, map, bumpMap: map, bumpScale: 1.6 }), lane = LANES[one.key] ?? LANES[one.figure as string], place = new Matrix4(), turn = new Quaternion(), tint = new Color(), free = one.arrival === 'fall' ? (one.crater ?? 2) * 1.5 : this.size * 0.85;
    // Only small ones where a rover drives off, or a boulder would hide it. As many small ones close by as there are large ones farther away.
    for (let kind = 0; kind < 3; kind++) {
      const count = Math.round(look.rocks / 3), rocks = new InstancedMesh(lump(kind + 1, 16, look.flat), stone, count);
      for (let i = 0; i < count; i++) {
        const away = free + 170 * any() ** 2.4, angle = any() * 6.283, x = Math.cos(angle) * away, z = Math.sin(angle) * away, near = Math.hypot(x, z - 6) < 7 ? 0.35 : 1, r = near * (0.035 + 0.5 * any() ** 12) * (1 + away / 26) * (one.world === 'venus' ? 1.9 : one.world === 'titan' ? 0.42 : 1) * Math.min(1, 0.25 + this.size / 4);
        turn.setFromAxisAngle(new Vector3(any() - 0.5, look.flat < 0.3 ? 9 : 1.6, any() - 0.5).normalize(), any() * 6.283);
        place.compose(new Vector3(x, high(x, z) + r * look.flat * 0.25, z), turn, new Vector3(r * (0.8 + any() * 0.7), r * (0.7 + any() * 0.5), r));
        // Those in the way stay as small as nothing.
        if (lane) { const [ax, az, bx, bz, wide] = lane, dx = bx - ax, dz = bz - az, u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)); if (Math.hypot(x - ax - dx * u, z - az - dz * u) < wide + r * 1.5) place.makeScale(0, 0, 0); }
        rocks.setMatrixAt(i, place);
        rocks.setColorAt(i, tint.setRGB(...look.rock).multiplyScalar(1.35 + any() * 0.7));
      }
      rocks.castShadow = rocks.receiveShadow = true;
      rocks.frustumCulled = false;
      scene.add(rocks);
    }
    // Close around it, as shadows would have steps otherwise.
    const size = Math.max(this.size * 2, 7), { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(layout.phone ? 1024 : 2048);
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 160 });
    if (one.world === 'moon') this.earth();
  }

  /** The Earth stands still over each place on the near side: the farther from the middle, the lower. Its side to the Sun follows from the light. */
  private earth() {
    if (!this.one.earth) return;
    const [turn, height] = this.one.earth, across = (104 - turn) * RAD, up = height * RAD;
    const map = new TextureLoader().load(`${import.meta.env.BASE_URL}maps/earth-small.webp`), ball = new Mesh(new SphereGeometry(116, 40, 24), new MeshStandardMaterial({ map, roughness: 1, fog: false }));
    map.colorSpace = SRGBColorSpace;
    this.maps.push(map);
    ball.position.set(Math.sin(across) * Math.cos(up), Math.sin(up), Math.cos(across) * Math.cos(up)).multiplyScalar(7_000);
    ball.rotation.set(0.4, 2, 0);
    ball.name = 'ground';
    this.scene.add(ball);
  }

  private get dust() { return { colour: new Color(...this.look.soil).multiplyScalar(1.5), light: this.lit }; }
  private fly(grains: Grain[], kind: Flying, clock = (t: number) => t) {
    const { colour, light } = this.dust, mesh = flying(grains, kind, colour, light);
    this.scene.add(mesh);
    this.dusts.push({ mesh, clock });
    return mesh;
  }
  /** Dust that something kicks up all around a place on the ground. */
  private kick(at: number, x: number, z: number, r: number, count: number, strong: number) {
    const any = dice(41 + Math.round(at * 10)), { look } = this;
    return Array.from({ length: count }, (): Grain => { const a = any() * 6.283, out = (0.4 + any()) * strong; return { from: [x + Math.cos(a) * r * any(), this.high(x, z) + 0.1, z + Math.sin(a) * r * any()], born: at + any() * 0.12, way: [Math.cos(a) * out, (0.25 + any() * 0.7) * strong * (look.air ? 0.8 : 0.5), Math.sin(a) * out], life: look.air ? 2.5 + any() * 4 : 1 + any() * 1.8, size: r * (0.35 + any() * 0.6) }; });
  }

  /** Everything that arrives in one piece. */
  private async coming(craft: Object3D) {
    const { one, paints: p, look, scene, ship, posed, times, first, then, moves, size } = this, { arrival, figure } = one, { down } = times, thin = !look.air;
    if (figure === 'slim') { craft.position.y = 1.2; moves.push((t) => { const fell = ease(clamp((t - down - 0.4) / 1.6)); craft.rotation.x = mix(-Math.PI / 2, 0.32, fell); craft.position.y = mix(1.35, 1.2, fell); }); }
    if (arrival === 'engine' || arrival === 'crane') {
      const lifted = arrival === 'crane' ? 8.4 : 0, fly = arrival === 'crane' ? await stand('crane', p) : null, pale = PALE.has(figure), at = fly ? ring(4, 1.7, -0.45, Math.PI / 4) : ENGINES[figure] ?? [[0, 0.42, 0]], share = at.length ** -0.6;
      const fires = at.map((place) => { const fire = flame([0.9, 1.1, 1.7], [0.12, 0.2, 0.5]), wide = size * (fly ? 0.05 : 0.09 * share); fire.position.set(...place); fire.scale.set(wide, size * (fly ? 0.5 : 0.62 * at.length ** -0.25), wide); (fly ?? ship).add(fire); return fire; });
      const height = (left: number) => 0.55 * left + 0.52 * left * left;
      const ropes = fly && new Group().add(...[[0.7, 0.7], [-0.7, 0.7], [0, -0.8]].map(([x, z]) => bar(p.get('white'), 0.012, [x, 1, z], [x * 0.3, lifted, z * 0.3], 4)));
      if (fly) { scene.add(fly); ship.add(ropes!); }
      moves.push((t, time) => {
        const left = Math.max(0, down - t), h = height(left), lean = smooth(0, 5, left);
        ship.position.set(-0.42 * left * left * 0.8, h, -0.25 * left * left * 0.6);
        ship.rotation.set(-0.09 * lean, 0, -0.2 * lean);
        const cut = down + 0.9, off = Math.max(0, t - cut), power = fly ? 1 - smooth(5, 6, off) : t < down ? 1 : 0;
        if (fly) {
          fly.position.copy(ship.position).add(new Vector3(0, lifted + 0.6, 0));
          fly.rotation.set(ship.rotation.x * 0.5, 0, ship.rotation.z * 0.5 + 0.5 * smooth(0, 1, off));
          if (off) fly.position.add(new Vector3(-7 * off * off * 0.8, 5 * off + 2 * off * off, -4 * off * off));
          fly.visible = off < 7;
          ropes!.visible = !off;
        }
        for (const fire of fires) { fire.visible = power > 0; const { uPower, uTime } = fire.material.uniforms; uPower.value = power * (pale ? 0.22 : 0.55) * (0.85 + 0.15 * Math.sin(time * 57)); uTime.value = time; }
      });
      // It blows the dust away while it is low enough; the crane never comes that low.
      const any = dice(77), start = down - (fly ? 3 : 3.4), spell = fly ? 4 : 3.5;
      if (thin) this.fly(Array.from({ length: 2_200 }, (): Grain => { const a = any() * 6.283, u = any() ** 0.6, v = (9 + any() * 24) * (0.4 + u * 0.6); return { from: [Math.cos(a) * size * 0.16, 0.12, Math.sin(a) * size * 0.16], born: start + u * spell, way: [Math.cos(a) * v, 0.25 + any() * 1.5, Math.sin(a) * v], life: 0.7 + any() * 1.5, size: 0.018 + any() * 0.03 }; }), { streak: 0.045, drag: 0, pull: look.pull, thick: 0.4 });
      // Few and thick: hundreds of thin ones over each other are what a slow graphics card chokes on.
      this.fly(Array.from({ length: thin ? 60 : 110 }, (): Grain => { const a = any() * 6.283, u = any(), v = (thin ? 7 : 9) + any() * 12; return { from: [Math.cos(a) * size * 0.2, 0.15, Math.sin(a) * size * 0.2], born: start + 0.4 + u * (spell - 0.4), way: [Math.cos(a) * v, thin ? 0.2 : 0.8 + any() * 2, Math.sin(a) * v], life: thin ? 0.9 + any() * 0.7 : 3 + any() * 4.5, size: thin ? 0.9 + any() : 0.8 + any() * 1.2 }; }), { streak: 0, drag: thin ? 0 : 1.3, pull: thin ? 0 : 0.05, thick: thin ? 0.19 : 0.65 });
    } else if (arrival === 'bags') {
      const r = figure === 'luna9' ? 0.55 : figure === 'beagle' ? 1 : 2.3, bags = new Group();
      if (r < 0.6) bags.add(new Mesh(new SphereGeometry(r, 30, 20), p.get('bag')), ...[-1, 1].map((s) => { const half = new Mesh(new SphereGeometry(r * 0.86, 30, 20), p.get('bag')); half.position.x = s * r * 0.35; return half; }));
      else { bags.add(await stand('bags', p)); bags.children[0].scale.setScalar(r); }
      scene.add(bags);
      first.push(bags);
      then.push(posed);
      const end = HITS.at(-1)![0], xAt = (t: number) => -1.05 * Math.max(0, 10.2 - t) ** 1.5;
      moves.push((t) => {
        const x = xAt(t), n = HITS.findIndex(([at]) => t < at);
        const h = n === 0 ? 17 * (1 - (t / HITS[0][0]) ** 2) : n < 0 ? 0 : ((from) => 4 * HITS[n - 1][1] * from * (1 - from))((t - HITS[n - 1][0]) / (HITS[n][0] - HITS[n - 1][0]));
        const squeeze = HITS.reduce((sum, [at, up]) => sum + Math.exp(-(((t - at) / 0.13) ** 2)) * Math.min(0.24, 0.06 + up * 0.03), 0);
        bags.position.set(x, this.high(x, x * 0.3) + r * (0.93 - squeeze) + h * Math.min(1, r / 1.6 + 0.2), x * 0.3);
        bags.rotation.set(0.4 * t, 0.3, -x / r);
        bags.scale.y = 1;
      });
      this.fly(HITS.flatMap(([at, up]) => this.kick(at, xAt(at), xAt(at) * 0.3, r * 0.8, at < end ? 26 : 10, 1.6 + up * 0.5)), { streak: 0, drag: look.drag * 1.3, pull: thin ? look.pull : 0.05, thick: thin ? 0.3 : 0.42 });
      if (figure === 'mer') posed.add(await stand('merBase', p));
    } else {
      const { fast, r, long } = HANGING[figure]!, cloth = r ? parachute(p, r, long, this.high) : null, hook = new Vector3(), lies = new Vector3(-long * 0.42, 0, -long * 0.8), toppled = figure === 'venera7', braked = figure === 'mars3';
      // Without legs it sinks into the ground a little.
      const deep = figure === 'huygens' ? 0.1 : 0, up = braked ? 4.5 : 0;
      /** When the parachute let go: Venera 7 lost it some 10 m above the ground, and Mars 3 had its own pulled aside. */
      const loose = toppled ? down - 10 / fast : braked ? down - 1.4 : Infinity;
      if (cloth) scene.add(cloth.all);
      let rocket: Group | null = null, egg: Mesh | null = null;
      if (braked) {
        // It came down packed in foam, on a chain below the engine that braked it, and only opened afterwards.
        egg = new Mesh(new SphereGeometry(0.6, 48, 32), p.get('cloth'));
        egg.position.y = 0.6;
        ship.add(egg);
        first.push(egg);
        then.push(posed);
        rocket = new Group();
        rocket.add(new Mesh(new CylinderGeometry(0.3, 0.42, 0.5, 32), p.get('metal')), bar(p.get('metal'), 0.02, [0, -0.2, 0], [0, 0.9 - up, 0], 6));
        const fires = ring(4, 0.4, -0.2, 0.4).map(([x, y, z]) => { const fire = flame([2.6, 1.7, 0.9], [0.8, 0.3, 0.1]); fire.position.set(x, y, z); fire.scale.set(0.16, 2, 0.16); fire.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), new Vector3(x, -0.85, z).normalize()); rocket!.add(fire); return fire; });
        moves.push((t, time) => { const left = down - t; for (const { material: { uniforms: { uPower, uTime } } } of fires) { uPower.value = smooth(2.8, 2.6, left) * smooth(1, 1.4, left); uTime.value = time; } });
        scene.add(rocket);
      }
      /** How high it still is: at one pace, or braked from it to a third within a second. */
      const height = (left: number) => { const u = clamp(left - 1.6); return braked ? 6.5 * left + (fast - 6.5) * (u ** 3 - u ** 4 / 2 + Math.max(0, left - 2.6)) : left * fast; };
      moves.push((t) => {
        const left = Math.max(0, down - t), after = Math.max(0, t - down), sway = Math.sin(t * 1.1) * 0.07 * smooth(0, 3, left), free = Math.max(0, t - loose);
        ship.position.set(-left * 0.9, height(left) - deep, -left * 0.4);
        ship.rotation.set(sway * 0.6, 0, sway);
        // Venera 7 fell over: an egg that rolls on the spot, half a metre in radius.
        if (toppled) { const over = 1.25 * ease(clamp((after - 0.2) / 1.2)); posed.rotation.z = -over; posed.position.set(-0.5 * Math.sin(over), 0.5 * (1 - Math.cos(over)) - 0.08, 0); }
        if (!cloth) return;
        hook.copy(ship.position).add(new Vector3(0, up || size * 0.35, 0));
        // What let go stays behind, and the wind or an engine takes it away.
        if (free) hook.add(braked ? new Vector3(-9 * free * free, 9 * free + 3 * free * free, -6 * free * free) : new Vector3(-3 * free * free, 9 * free, -2 * free * free));
        if (rocket) { rocket.position.copy(hook); rocket.rotation.z = 0.5 * smooth(0, 0.8, free); }
        cloth.all.visible = free < 6;
        if (rocket) rocket.visible = free < 6;
        // The cloth comes down beside it.
        if (free < 6) cloth.move(loose < down ? 0 : smooth(0.2, 5.5, after), hook, lies, sway + (toppled ? 0.25 * Math.sin(t * 5) : 0));
      });
      this.fly(this.kick(down, 0, 0, size * 0.35, 70, toppled ? 6 : fast > 7 ? 5 : 2.6), { streak: 0, drag: look.drag * 0.7, pull: 0.12, thick: 0.4 });
    }
    await this.afterwards();
  }

  /** What was there some hours or days later. */
  private async afterwards() {
    const { one, paints: p, scene, then, first, moves, posed, times } = this, { figure, key } = one, add = (thing: Object3D, x: number, z: number, turn = 0) => { thing.position.set(x, this.high(x, z), z); thing.rotation.y = turn; scene.add(thing); then.push(thing); return thing; };
    /** Rolls straight ahead for a while; wheels are turned if they can be told from the rest. */
    const drive = (rover: Object3D, x: number, from: number, to: number, turn = 0) => {
      const wheels = wheelsOf(rover);
      moves.push((t) => {
        const z = mix(from, to, ease(clamp((t - times.later - 1) / 8))), way = z - from, px = x + Math.sin(turn) * way, pz = from + Math.cos(turn) * way, d = 0.7;
        rover.position.set(px, this.high(px, pz), pz);
        rover.rotation.set(Math.atan2(this.high(px, pz - d) - this.high(px, pz + d), 2 * d), turn, 0);
        for (const wheel of wheels) wheel.rotation.x = way / wheel.position.y;
      });
    };
    if (figure === 'lem' || figure === 'lemRover') {
      const [flag, car, ...people] = await Promise.all(['flag', figure === 'lem' ? 'flag' : 'car', 'astronaut', 'salute'].map((name) => stand(name, p)));
      if (this.gone) return;
      add(flag, 5.4, -2.7, 0.75);
      add(people[0], 5.9, -0.9, 1.1);
      add(people[1], 7, -4.4, -0.6);
      moves.push((t) => { people.forEach((one, i) => { const hop = Math.max(0, Math.sin(t * 1.15 + i * 2.2)) ** 6 * (i ? 0.22 : 0); one.position.y = this.high(one.position.x, one.position.z) + hop; one.rotation.y = (i ? -0.6 : 1.1) + 0.25 * Math.sin(t * 0.4 + i); }); });
      if (figure === 'lemRover') add(car, -1.6, 7.4, 1.9);
    } else if (figure === 'change') { const rover = await stand('yutu', p); add(rover, 0, 5); drive(rover, 0, 4.6, 6.6, 0.35); }
    else if (key === 'chandrayaan3') { const rover = await stand('pragyan', p); rover.scale.setScalar(1.5); add(rover, 0, 3.2); drive(rover, 0, 3, 5.2, 0.3); }
    else if (figure === 'zhurong') { const rover = await stand('zhurongRover', p); add(rover, 0, 4); drive(rover, 0, 4.4, 6.2, 0.3); }
    else if (figure === 'pathfinder') { const rover = await stand('sojourner', p); add(rover, 1.2, 1.6); drive(rover, 1, 1.6, 3.2, 0.5); }
    else if (figure === 'mer') { const [craft] = posed.children, stand = posed.children.at(-1)!; posed.remove(craft); add(craft, 0, 2); scene.attach(stand); then.push(stand); drive(craft, 0, 1.4, 4.7, 0.5); }
    else if (figure === 'lunokhod') {
      const [craft] = posed.children, carrier = await stand('luna17', p), wheels = wheelsOf(craft);
      posed.add(carrier);
      craft.position.y = 1.62;
      moves.push((t) => { const out = ease(clamp((t - times.later - 0.8) / 8)), z = out * 6, ramp = clamp((z - 0.6) / 3); craft.position.set(0, mix(1.62, this.high(0, z), smooth(0, 1, ramp)), z); craft.rotation.x = 0.42 * smooth(0, 0.3, ramp) * (1 - smooth(0.75, 1, ramp)); for (const wheel of wheels) wheel.rotation.x = z / wheel.position.y; });
      then.push(new Group());
    } else if (key === 'perseverance') {
      const small = await stand('ingenuity', p);
      if (this.gone) return;
      add(small, 4.6, 2.6, 0.4);
      const x = 4.6, z = 2.6;
      moves.push((t) => { const up = smooth(times.later + 2, times.later + 5, t) * (2.6 + 0.12 * Math.sin(t * 1.3)); small.position.set(x + 0.15 * Math.sin(t * 0.7) * Math.min(1, up), this.high(x, z) + up, z); small.rotation.y = 0.4 + 0.5 * smooth(times.later + 5, times.later + 8, t); });
    } else if (figure === 'insight' || figure === 'phoenix') {
      // On the way down their wings were folded: they only opened once the dust had settled.
      const folded = await stand('phoenixFolded', p);
      this.ship.add(folded);
      first.push(folded);
      then.push(posed);
    }
    if (!then.length) { times.later = 0; times.end = times.down + 9; }
  }

  /** Everything that did not. */
  private falling() {
    const { one, look, ship, posed, times, moves, paints: p, scene } = this, { down } = times, { crater = 3 } = one, thin = !look.air, any = dice(99);
    const { steady, fire: burns, slow } = FALLS[one.key] ?? {}, steep = (one.angle ?? 45) * RAD, pace = slow ? 24 : 62, from = new Vector3(-0.874 * Math.cos(steep), Math.sin(steep), -0.486 * Math.cos(steep)), late = (t: number) => { const s = t - down; return s < 0 ? s : 0.45 * s + 0.55 * ((x) => (x * x) / (x + 1))(Math.max(0, s - 0.7)); };
    // Those that hardly had any pace left stood upright; the others flew with their engine ahead, or turned over and over.
    const way = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), from), spark = flash(crater * 1.7, [1.8, 1.3, 0.8]), fire = flame([0.9, 1.1, 1.7], [0.12, 0.2, 0.5]);
    spark.position.y = 0.6;
    scene.add(spark);
    if (burns) { fire.position.y = 0.4; fire.scale.set(0.3, 2.2, 0.3); posed.add(fire); }
    moves.push((t, time) => {
      const left = down - t;
      ship.visible = left > 0;
      ship.position.copy(from).multiplyScalar(Math.max(0, left) * pace);
      posed.quaternion.copy(way);
      if (steady) posed.rotateX(0.05 * Math.sin(t * 1.7)); else posed.rotateX(left * (slow ? 0.75 : 0.5)).rotateZ(left * (slow ? 0.4 : 0.23));
      const { uPower, uTime } = fire.material.uniforms;
      uPower.value = burns && (steady || Math.sin(time * 9) > -0.4) ? 0.7 : 0;
      uTime.value = time;
      const after = Math.max(0, t - down);
      spark.material.uniforms.uPower.value = left > 0 ? 0 : (!slow ? 1 : steady ? 0 : 0.25) * Math.exp(-after * 7);
      this.shake = left > 0 ? 0 : 0.05 * Math.exp(-after * 2.2);
      this.ground!.strike(left <= 0);
    });
    // The ground goes up as a cone that opens, and most of it comes down close by.
    const throwing = (count: number, up: number, size: () => number, power: number): Grain[] => Array.from({ length: count }, () => {
      const a = any() * 6.283, v = Math.sqrt(look.pull * crater) * (0.55 + power * any() ** 2.4), e = (up + (any() - 0.5) * 0.45), vy = v * Math.sin(e), r = crater * (0.25 + 0.6 * any());
      return { from: [Math.cos(a) * r, 0.1, Math.sin(a) * r], born: any() * 0.12, way: [Math.cos(a) * v * Math.cos(e) - from.x * v * 0.25, vy, Math.sin(a) * v * Math.cos(e) - from.z * v * 0.25], life: thin ? (2.1 * vy) / look.pull + 0.4 : 2 + any() * 3, size: size() };
    });
    const some = Math.min(1, crater / 4);
    this.fly(throwing(Math.round(1_200 + 2_600 * some), 0.9, () => crater * (0.004 + 0.016 * any() ** 4), 3.4), { streak: 0.022, drag: thin ? 0 : 0.35, pull: look.pull, thick: 0.95 }, late);
    this.fly(throwing(thin ? 100 : 90, 0.86, () => crater * (0.2 + 0.3 * any()), thin ? 1.5 : 1.9), { streak: 0, drag: thin ? 0 : 1.1, pull: thin ? look.pull : 0.1, thick: thin ? 0.45 : 0.75, wind: thin ? undefined : new Vector3(0.9, 0.05, -0.3) }, late);
    // What is left of it lies around.
    const skins = (['gold', 'silver', 'dark', 'white'] as const).map((name) => p.get(name)), N = 11, place = new Matrix4(), turn = new Quaternion(), axis = new Vector3();
    skins.forEach((skin, k) => {
      const parts = new InstancedMesh(scrap(k + 9), skin, N), all = Array.from({ length: N }, () => { const a = any() * 6.283, reach = crater * (1.1 + 3.4 * any()), time = 1.6 + any() * 2.6; return { a, reach, time, r: 0.06 + 0.24 * any() ** 2 * Math.min(1.6, this.size / 3), spin: 3 + any() * 9, flat: any() * 0.5 }; });
      parts.frustumCulled = false;
      scene.add(parts);
      moves.push((t) => {
        const s = late(t);
        parts.visible = s > 0;
        if (s > 0) all.forEach(({ a, reach, time, r, spin, flat }, i) => {
          const u = Math.min(1, s / time), x = Math.cos(a) * reach * u, z = Math.sin(a) * reach * u, h = 4 * (look.pull * time * time / 8) * u * (1 - u);
          turn.setFromAxisAngle(axis.set(Math.sin(a), 0.3, -Math.cos(a)).normalize(), u < 1 ? spin * s : flat);
          parts.setMatrixAt(i, place.compose(axis.set(x, this.high(x, z) + h + r * 0.15 + (reach * u < crater * 1.6 ? crater * 0.05 : 0), z), turn, new Vector3(r * 1.7, r * 1.2, r * 1.2)));
        });
        parts.instanceMatrix.needsUpdate = true;
      });
    });
  }

  /** A shooting star: it meets the air, glows, breaks, and nothing arrives below. */
  private burning(craft: Object3D) {
    const { ship, posed, times, moves, scene, sky } = this, { down } = times, any = dice(7), skins: { paint: MeshStandardMaterial; metal: number }[] = [], back = new Vector3(-0.96, 0.27, 0).normalize();
    this.size = 6;
    craft.traverse((part) => { if (part instanceof Mesh) { const paint = part.material as MeshStandardMaterial; skins.push({ paint, metal: paint.metalness }); paint.emissive = new Color(1, 0.24, 0.05); paint.emissiveMap = null; } });
    const heat = (t: number) => smooth(2.6, down, t), trail = [0.9, 1.7, 2.9].map((wide, i) => { const fire = flame(i ? [2.6, 0.9, 0.35] : [5, 3.2, 1.9], i === 2 ? [0.5, 0.12, 0.25] : [1.3, 0.25, 0.08]); fire.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), back); fire.position.copy(back).multiplyScalar(-1.7); fire.userData.wide = wide; scene.add(fire); return fire; });
    const glow = flash(9, [2.4, 1.1, 0.5]), burst = flash(13, [1.6, 0.85, 0.4]);
    scene.add(glow, burst);
    // Sparks from the first glow on, and then the pieces, each with a trail of its own.
    this.fly(Array.from({ length: 700 }, (): Grain => { const born = mix(4, down + 0.3, any() ** 0.6), v = 16 + any() * 26; return { from: [(any() - 0.5) * 3, (any() - 0.5) * 2.2, (any() - 0.5) * 2.2], born, way: [back.x * v, back.y * v + (any() - 0.5) * 3, (any() - 0.5) * 5], life: 0.5 + any() * 1.3, size: 0.02 + any() * 0.045 }; }), { streak: 0.03, drag: 0, pull: 0, thick: 1, glowing: 1 });
    const N = 34, pieces = Array.from({ length: N }, () => ({ way: new Vector3(back.x * (1 + any() * 9), (any() - 0.6) * 5, (any() - 0.5) * 6), life: 2 + any() * 3.4, r: 0.1 + any() * 0.35, spin: 4 + any() * 9 }));
    this.fly(pieces.flatMap(({ way, life }) => Array.from({ length: 26 }, (_, i): Grain => { const s = (i / 26) * life, at = way.clone().multiplyScalar(s); return { from: [at.x, at.y, at.z], born: down + s, way: [way.x + back.x * (9 + any() * 9), way.y + back.y * 9 + (any() - 0.5), way.z + (any() - 0.5)], life: 0.5 + any() * 0.7, size: 0.05 + 0.09 * (1 - s / life) }; })), { streak: 0.05, drag: 0, pull: 0, thick: 1, glowing: 1 });
    const chunks = new InstancedMesh(lump(3, 8, 0.4), new MeshStandardMaterial({ color: '#201612', emissive: new Color(1, 0.35, 0.08), emissiveIntensity: 1.6 }), N), place = new Matrix4(), turn = new Quaternion(), axis = new Vector3(0.3, 0.8, 0.5).normalize();
    chunks.frustumCulled = false;
    scene.add(chunks);
    moves.push((t, time) => {
      const h = heat(t), broken = Math.max(0, t - down), here = t < down;
      sky.material.uniforms.uTime.value = t * 0.5;
      ship.position.set(0, 0, 0);
      posed.rotation.set(0.35 + t * 0.05 + 0.4 * h * Math.sin(t * 2.3) * smooth(7, down, t), 0.6 + t * 0.04, 0.2 + 0.9 * smooth(7.6, down, t));
      posed.visible = here;
      for (const { paint, metal } of skins) { paint.emissiveIntensity = 0.55 * h ** 2.4; paint.metalness = metal * (1 - 0.6 * h); }
      trail.forEach((fire, i) => { const { uPower, uTime } = fire.material.uniforms, { wide } = fire.userData as { wide: number }; uTime.value = time * (1 + i * 0.3); uPower.value = (here ? h ** (1 + i * 0.5) * 0.2 : 0.2 * Math.exp(-broken * 2.4)) * (0.88 + 0.12 * Math.sin(time * 43 + i)); fire.scale.set(wide * (0.8 + h), 9 + h * (16 + i * 12), wide * (0.8 + h)); });
      glow.material.uniforms.uPower.value = here ? 0.08 * h * h : 0.08 * Math.exp(-broken * 1.5);
      // Its light swells just before it breaks up: all at once it would be a flash into the eyes.
      burst.material.uniforms.uPower.value = smooth(down - 0.16, down + 0.08, t) * Math.exp(-broken * 3.4);
      this.shake = 0.12 * h * h * Math.exp(-broken * 2);
      chunks.visible = !here;
      pieces.forEach(({ way, life, r, spin }, i) => { const s = Math.min(broken, life), left = Math.max(0, 1 - broken / life); chunks.setMatrixAt(i, place.compose(way.clone().multiplyScalar(s), turn.setFromAxisAngle(axis, spin * s), new Vector3().setScalar(r * left ** 0.6 + 1e-5))); });
      chunks.instanceMatrix.needsUpdate = true;
    });
  }

  /** Gets the shaders ready before the first picture; to be called for every picture until it is `ready`. The mark is for scripts that take pictures. */
  prepare(renderer: WebGLRenderer) {
    if (this.ready || !this.built || this.compiling) return;
    // What only shows up afterwards would stop the picture then, while its pictures are handed over.
    if (!this.pending) {
      const maps = new Set<Texture>();
      this.scene.traverse((part) => { if (part instanceof Mesh) for (const paint of [part.material].flat()) if (paint instanceof MeshStandardMaterial) for (const map of [paint.map, paint.normalMap, paint.roughnessMap, paint.metalnessMap, paint.emissiveMap]) if (map) maps.add(map); });
      this.pending = [...maps];
    }
    for (const from = performance.now(); this.pending.length; ) { renderer.initTexture(this.pending.pop()!); if (performance.now() - from > 8) return; }
    this.compiling = true;
    // Metal needs something around it to mirror: the sky, the Sun and the ground.
    const room = new Scene(), sky = this.sky.clone(), floor = new Mesh(new SphereGeometry(8_000, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new MeshStandardMaterial({ color: 0, emissive: new Color(...this.look.soil).multiplyScalar(this.look.air ? 0.8 : 1.1), side: BackSide }));
    if (this.one.arrival !== 'burn') room.add(floor);
    room.add(sky);
    const generator = new PMREMGenerator(renderer), { toneMapping } = renderer;
    // Once more with the next picture if its shaders were not there yet.
    const all = complete(renderer, () => { this.environment = generator.fromScene(room, 0.01, 1, 2e4); });
    generator.dispose();
    floor.geometry.dispose();
    floor.material.dispose();
    if (!all) { this.environment!.dispose(); this.compiling = false; return; }
    this.scene.environment = this.environment!.texture;
    renderer.toneMapping = ACESFilmicToneMapping;
    this.pose(0, 0);
    void renderer.compileAsync(this.scene, this.camera).then(() => { this.ready = true; performance.mark('ground'); });
    renderer.toneMapping = toneMapping;
  }

  get moving() { return this.t < this.times.end; }
  /** Whether what came down has come down. */
  get landed() { return this.t > this.times.down + 1; }
  step(dt: number) { this.t += dt; }
  replay() { this.t = 0; this.swing.yaw = this.swing.pitch = 0; this.zoomed = 1; }

  private pose(t: number, time: number) {
    const { times: { later }, first, then } = this;
    for (const thing of first) thing.visible = t < later;
    for (const thing of then) thing.visible = t >= later;
    for (const move of this.moves) move(t, time);
    for (const { mesh, clock } of this.dusts) { const now = clock(t); mesh.material.uniforms.uClock.value = now; mesh.visible = !later || t < later || now < later; }
    if (this.night && later && this.one.sky !== 'shade') this.light(t >= later);
    this.dark.value = later ? smooth(later - 0.5, later - 0.05, t) * (1 - smooth(later + 0.05, later + 0.9, t)) : 0;
  }

  private aim(t: number, time: number) {
    const { camera, ship, size, times: { down, later, end }, one: { key, arrival, angle, crater = 0 }, swing, zoomed } = this, eye = camera.position, look = new Vector3(), after = later && t > later ? t - later : 0;
    let around: number, steep: number, away: number, ride = 0;
    if (arrival === 'burn') {
      around = 0.25 + 0.5 * smooth(0, down, t);
      steep = 0.16 + 0.05 * Math.sin(t * 0.3);
      away = mix(17, 13, smooth(0, 6, t)) + 14 * smooth(down - 0.5, down + 4, t);
      look.set(-2 * smooth(3, down, t) - 6 * smooth(down, down + 5, t), 0.4, 0);
    } else if (arrival === 'fall') {
      const near = 7 + crater * 4.2, seen = smooth(down + 1.2, end, t);
      around = 0.35 + 0.45 * smooth(0, end, t);
      steep = mix(0.055, 0.5, seen);
      away = near;
      look.set(0, mix(crater * 0.7 + 1.4, 0, seen), 0);
      if ((angle ?? 0) > 80 && FALLS[key]?.slow) {
        // What comes straight down, and not fast, would for long be a dot in a black sky: the camera goes down beside it, with the ground
        // below. Its fall slows a little sooner, and it looks level by then.
        const far = t < down ? ship.position.length() : 0, near = smooth(2, 48, far);
        ride = (far * far) / (far + 8);
        look.y += mix(ride, far, mix(0.2, 1, near)) - (look.y + 1) * near;
        away = mix(away, size * 2.6 + 3, near);
        steep = mix(steep, 0.62, near);
      } else if (t < down) {
        // It is in the picture for as long as it is still falling.
        const far = ship.position.length();
        look.addScaledVector(ship.position, (0.5 + 0.38 * (ship.position.y / far) ** 2) * smooth(0, 12, far));
        away += far * 0.42;
      }
    } else {
      const bounce = arrival === 'bags' && t < later, high = bounce ? 3 : ship.position.y, x = bounce ? -0.8 * Math.max(0, 10.2 - t) ** 1.5 : ship.position.x;
      const slow = clamp((t - (later || down)) / (end - (later || down)));
      around = mix(0.62, 0.38, smooth(0, down, t)) + (after ? 0.25 : 0) + 0.4 * ease(slow);
      steep = mix(0.07, 0.17, ease(slow)) + (after ? 0.04 : 0);
      away = size * (after ? 2.7 : 2.9) + 1.6 + high * 0.85 + (bounce ? 9 + -x * 0.55 : 0);
      look.set(x * 0.55 + (after ? size * 0.25 : 0), size * (after ? 0.22 : 0.3) + high * 0.56, after ? ({ lunokhod: 2.8, mer: 1.9 }[this.one.figure as string] ?? size * 0.2) : 0);
    }
    // At rest it strolls to and fro.
    around += 0.1 * Math.sin(Math.max(0, t - end) * 0.09) - swing.yaw;
    steep = clamp(steep + swing.pitch, arrival === 'burn' ? -0.7 : 0.03, 1.35);
    const upright = after && layout.phone && innerHeight > innerWidth ? UPRIGHT[this.one.key] ?? UPRIGHT[this.one.figure as string] : null;
    if (upright) { look.x = upright[0]; look.z = upright[1]; }
    away *= zoomed * (upright ? upright[2] : layout.phone ? 1.25 : 1);
    eye.set(Math.sin(around) * Math.cos(steep), Math.sin(steep), Math.cos(around) * Math.cos(steep)).multiplyScalar(away).add(look.clone().setY(arrival === 'burn' ? look.y : Math.min(look.y - ride, size) + ride));
    if (arrival !== 'burn') eye.y = Math.max(eye.y, this.high(eye.x, eye.z) + 0.55);
    if (this.shake > 0.001) look.add(new Vector3(Math.sin(time * 47), Math.sin(time * 53 + 1), Math.sin(time * 41 + 2)).multiplyScalar(this.shake * away * 0.06));
    camera.lookAt(look);
    camera.aspect = innerWidth / innerHeight;
    camera.near = Math.max(0.08, away * 0.03);
    shifted(camera, layout.phone ? 0.36 : 0.02, layout.phone ? 0 : 0.27);
    camera.updateMatrixWorld();
  }

  draw(renderer: WebGLRenderer, time: number) {
    const { t, sun, ship } = this, { toneMapping } = renderer;
    this.pose(t, time);
    this.aim(t, time);
    sun.target.position.copy(ship.position).multiplyScalar(ship.visible && this.one.arrival !== 'fall' ? 0.5 : 0);
    sun.position.copy(this.toSun).multiplyScalar(70).add(sun.target.position);
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.render(this.scene, this.camera);
    renderer.toneMapping = NoToneMapping;
    if (this.dark.value > 0) renderer.render(this.over, this.camera);
    renderer.toneMapping = toneMapping;
  }

  dispose() {
    this.gone = true;
    this.environment?.dispose();
    for (const map of this.maps) map.dispose();
    const kept = new Set<unknown>();
    // Shapes and pictures of a loaded model stay for the next visit; whatever was made here goes.
    for (const scene of [this.scene, this.over]) scene.traverse((part) => { if (part instanceof Mesh) for (const material of [part.material].flat()) if (!kept.has(material)) { kept.add(material); material.dispose(); } });
    this.ground?.shape.dispose();
    for (const { mesh } of this.dusts) mesh.geometry.dispose();
  }
}
