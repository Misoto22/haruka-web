import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping, SRGBColorSpace, type Texture, Vector2,
} from 'three';
import { buildSite, TABLE } from './pads';

/** The rockets that carried the probes, in metres, standing on y = 0. Sizes are the real ones; small parts are simplified. */
export type RocketName = 'titan' | 'atlas' | 'atlasV' | 'proton' | 'shuttle' | 'ariane5' | 'delta4Heavy' | 'delta2' | 'titan4' | 'atlas401';
export interface Rocket {
  body: Group;
  /** The nose around the probe, drawn last: at first one can see through it. */
  fairing: Mesh;
  height: number;
  /** Where the probe stands inside: how high, and how much room there is around the middle. */
  room: { y: number; radius: number };
  /** Where the fire comes out: x, z, radius of the nozzle, length of the flame.
   *  `up` is where the nozzle ends, if that is not at the foot of the rocket. */
  engines: [x: number, z: number, radius: number, length: number, up?: number][];
  /** Solid motors leave thick white smoke, the others next to nothing. */
  solid: boolean;
  /** Half the width towards the tower. */
  wide: number;
}

/** Seams, rivets and the stains of weather, once around and `rows` panels up. */
function panels(rows: number, columns: number, seam: number) {
  const canvas = document.createElement('canvas'), W = 1024, H = 1024;
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, W, H);
  // The same stains every time.
  let seed = 7;
  const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
    c.fillStyle = `rgb(0 0 0 / ${any() * 0.07})`;
    c.fillRect((x / columns) * W, (y / rows) * H, W / columns, H / rows);
  }
  for (let i = 0; i < 500; i++) {
    c.fillStyle = `rgb(40 34 28 / ${any() * 0.05})`;
    c.fillRect(any() * W, any() * H, 1 + any() * 5, 30 + any() * 160);
  }
  c.fillStyle = `rgb(0 0 0 / ${seam})`;
  for (let y = 0; y < rows; y++) c.fillRect(0, (y / rows) * H, W, 3);
  for (let x = 0; x < columns; x++) c.fillRect((x / columns) * W, 0, 2, H);
  c.fillStyle = `rgb(0 0 0 / ${seam * 0.7})`;
  for (let y = 0; y < rows; y++) for (let x = 0; x < 160; x++) c.fillRect((x / 160) * W, (y / rows) * H + 8, 2, 2);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

const paint = (color: string, metalness: number, roughness: number, map?: CanvasTexture) => new MeshStandardMaterial({ color, metalness, roughness, map: map ?? null, bumpMap: map ?? null, bumpScale: 1.5 });

function materials() {
  const plates = panels(8, 12, 0.32), fine = panels(14, 24, 0.22);
  return {
    white: paint('#e9e8e3', 0.05, 0.55, plates), steel: paint('#c3c7cb', 0.85, 0.34, fine), grey: paint('#9da0a1', 0.35, 0.5, fine), copper: paint('#a9622f', 0.25, 0.6, plates),
    dark: paint('#23252a', 0.4, 0.6), nozzle: new MeshStandardMaterial({ color: '#3a3532', metalness: 0.7, roughness: 0.45, side: DoubleSide }),
    teal: paint('#3f8f97', 0.1, 0.6, plates),
    cream: paint('#d8c9ad', 0.05, 0.7, plates), rust: paint('#b8682f', 0.1, 0.7, plates),
    beam: paint('#7c8387', 0.4, 0.6), concrete: paint('#a5a19a', 0, 0.95, plates),
  };
}
type Paints = ReturnType<typeof materials>;

/** A round part from its outline: pairs of radius and height. */
const turned = (material: MeshStandardMaterial, outline: [number, number][], x = 0, z = 0) => {
  // Every edge twice, so that it stays sharp.
  const points = outline.flatMap(([r, y], i) => (i && i < outline.length - 1 ? [new Vector2(r, y), new Vector2(r, y + 1e-4)] : [new Vector2(r, y)]));
  const mesh = new Mesh(new LatheGeometry(points, 56), material);
  mesh.position.set(x, 0, z);
  return mesh;
};
const bell = (p: Paints, r: number, y: number, length: number, x: number, z: number) => turned(p.nozzle, Array.from({ length: 9 }, (_, i): [number, number] => [r * (0.36 + 0.64 * Math.sqrt(1 - i / 8)), y + (i / 8) * length]), x, z);
const band = (material: MeshStandardMaterial, r: number, y: number, h: number, x = 0, z = 0) => turned(material, [[r, y], [r, y + h]], x, z);
/** A cable duct or a pipe along the hull. */
const duct = (material: MeshStandardMaterial, r: number, angle: number, y: number, h: number, wide = 0.22) => {
  const mesh = new Mesh(new BoxGeometry(wide, h, wide), material);
  mesh.position.set(Math.cos(angle) * r, y + h / 2, Math.sin(angle) * r);
  mesh.rotation.y = -angle;
  return mesh;
};
/** The rounded or pointed end of a nose from radius r on. */
const nose = (r: number, y: number, h: number, power: number): [number, number][] => Array.from({ length: 16 }, (_, i) => [r * (1 - (i / 15) ** power) ** (1 / 1.25), y + (i / 15) * h]);

function titan(p: Paints): Rocket {
  const body = new Group(), core = 1.525, side = 3.35;
  body.add(turned(p.grey, [[core, 3], [core, 31]]), band(p.dark, core + 0.02, 21.6, 1.3), band(p.white, core + 0.02, 12, 0.5), turned(p.steel, [[core, 30.2], [2.135, 32], [2.135, 34.6]]));
  for (const angle of [0.9, 2.3, 4.1, 5.4]) body.add(duct(p.white, core + 0.05, angle, 4, 25));
  for (const z of [-0.75, 0.75]) body.add(bell(p, 0.62, 1, 2.2, 0, z));
  for (const x of [-side, side]) {
    body.add(turned(p.white, [[1.75, 2.1], [1.525, 3.6], [1.525, 23.2], ...nose(1.525, 23.2, 3, 1.15)], x), bell(p, 1.35, 0, 2.3, x, 0));
    for (let i = 0; i < 6; i++) body.add(band(p.grey, 1.545, 4.2 + i * 3.6, 0.22, x));
    // The tank whose fluid steers the solid motor.
    const out = Math.sign(x) * 2.05;
    body.add(turned(p.white, [[0, 3.4], [0.45, 3.9], [0.49, 4.2], [0.49, 10], [0.4, 10.5], [0, 10.9]], x + out * 0.3, 1.95));
  }
  const fairing = turned(p.white, [[2.135, 34.6], [2.135, 43.2], [1.35, 46.4], [0.42, 48.4], [0.2, 48.7], [0, 48.8]]);
  return { body, fairing, height: 48.8, room: { y: 37.6, radius: 2 }, engines: [[-side, 0, 1.35, 62], [side, 0, 1.35, 62]], solid: true, wide: 1.6 };
}

function atlas(p: Paints): Rocket {
  const body = new Group(), r = 1.525;
  body.add(turned(p.steel, [[r, 5.4], [r, 21.2]]), turned(p.grey, [[2.35, 1.3], [2.3, 2.6], [r + 0.03, 5.6]]), turned(p.dark, [[r + 0.02, 21.2], [r + 0.02, 22.2]]), turned(p.steel, [[r, 22.2], [r, 24.4]]), turned(p.white, [[r + 0.04, 24.4], [r + 0.04, 31.2]]));
  for (let i = 0; i < 5; i++) body.add(band(p.grey, r + 0.015, 7.5 + i * 3, 0.08));
  for (const angle of [0.4, 3.5]) body.add(duct(p.white, r + 0.12, angle, 4.4, 17, 0.5));
  for (const angle of [1.2, 2.2, 4.6]) body.add(duct(p.white, r + 0.06, angle, 24.6, 6.4, 0.14));
  for (const x of [-1.5, 1.5]) body.add(bell(p, 0.6, 0, 1.7, x, 0));
  body.add(bell(p, 0.42, 0.3, 1.4, 0, 0));
  const fairing = turned(p.white, [[r + 0.02, 31.2], [r + 0.02, 35.2], [0.62, 38.9], [0.4, 39.5], [0.2, 39.8], [0, 39.9]]);
  return { body, fairing, height: 39.9, room: { y: 33.2, radius: 1.45 }, engines: [[-1.5, 0, 0.6, 34], [1.5, 0, 0.6, 34], [0, 0, 0.42, 26]], solid: false, wide: 1.4 };
}

function atlasV(p: Paints): Rocket {
  const body = new Group(), r = 1.905;
  body.add(turned(p.copper, [[r, 2.6], [r, 32.4]]), turned(p.white, [[r + 0.1, 1.9], [r + 0.06, 5]]), turned(p.white, [[r, 32.4], [r, 33.6], [2.7, 36], [2.7, 39]]), band(p.dark, 2.71, 38.7, 0.25));
  for (const angle of [0.2, 3.3]) body.add(duct(p.white, r + 0.05, angle, 5, 27, 0.3));
  for (const z of [-0.85, 0.85]) body.add(bell(p, 0.72, 0.2, 2, 0, z));
  const engines: Rocket['engines'] = [[0, -0.85, 0.72, 44], [0, 0.85, 0.72, 44]];
  // Five solid motors, not evenly spaced: the pipes need room.
  for (const angle of [0.55, 1.35, 2.15, 4.2, 5.2]) {
    const x = Math.cos(angle) * 2.85, z = Math.sin(angle) * 2.85;
    body.add(turned(p.white, [[0.79, 1.9], [0.79, 15.8], ...nose(0.79, 15.8, 2.6, 1.3)], x, z), bell(p, 0.62, 0.3, 1.6, x, z), band(p.dark, 0.8, 5, 0.12, x, z), band(p.dark, 0.8, 11, 0.12, x, z));
    engines.push([x, z, 0.62, 40]);
  }
  const fairing = turned(p.white, [[2.7, 39], [2.7, 52.4], ...nose(2.7, 52.4, 7.3, 1.75)]);
  return { body, fairing, height: 59.7, room: { y: 42.6, radius: 2.5 }, engines, solid: true, wide: 2.2 };
}

/** The same first stage without solid motors and with the narrow nose. */
function atlas401(p: Paints): Rocket {
  const body = new Group(), r = 1.905;
  body.add(turned(p.copper, [[r, 2.6], [r, 32.4]]), turned(p.white, [[r + 0.1, 1.9], [r + 0.06, 5]]), turned(p.white, [[r, 32.4], [r, 34.6]]), turned(p.steel, [[1.55, 34.6], [1.525, 35.4], [1.525, 44.6]]), band(p.dark, r + 0.01, 34.3, 0.3));
  for (const angle of [0.2, 3.3]) body.add(duct(p.white, r + 0.05, angle, 5, 27, 0.3));
  for (const angle of [1.4, 4.4]) body.add(duct(p.white, 1.56, angle, 35.6, 8.6, 0.14));
  for (const z of [-0.85, 0.85]) body.add(bell(p, 0.72, 0.2, 2, 0, z));
  const fairing = turned(p.white, [[1.53, 44.6], [2.1, 45.8], [2.1, 52.6], [1.2, 55.6], [0.5, 57], [0.25, 57.25], [0, 57.3]]);
  return { body, fairing, height: 57.3, room: { y: 48, radius: 1.95 }, engines: [[0, -0.85, 0.72, 44], [0, 0.85, 0.72, 44]], solid: false, wide: 1.9 };
}

/** Nine solid motors around a thin first stage; six of them burn from the ground. */
function delta2(p: Paints): Rocket {
  const body = new Group(), r = 1.22, engines: Rocket['engines'] = [[0, 0, 0.72, 26]];
  body.add(turned(p.teal, [[r, 2.4], [r, 25.4]]), turned(p.white, [[r + 0.02, 25.4], [r + 0.02, 27.6]]), turned(p.teal, [[r, 27.6], [r, 29.4]]), band(p.dark, r + 0.02, 14.2, 0.18), bell(p, 0.72, 0.2, 2.2, 0, 0));
  for (const angle of [0.35, 3.5]) body.add(duct(p.white, r + 0.05, angle, 3, 21, 0.2));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.2, x = Math.cos(a) * 1.86, z = Math.sin(a) * 1.86;
    body.add(turned(p.white, [[0.5, 1.7], [0.585, 2.1], [0.585, 14.6], ...nose(0.585, 14.6, 1.9, 1.15)], x, z), bell(p, 0.46, 0.5, 1.3, x, z), band(p.grey, 0.597, 8.2, 0.1, x, z));
    if (i % 3) engines.push([x, z, 0.46, 30]);
  }
  const fairing = turned(p.white, [[r, 29.4], [1.45, 30.2], [1.45, 34.6], [0.95, 36.9], [0.4, 38.2], [0.2, 38.45], [0, 38.5]]);
  return { body, fairing, height: 38.5, room: { y: 32, radius: 1.35 }, engines, solid: true, wide: 2.4 };
}

/** Two large solid motors lift it; the engines of the first stage only start on the way. */
function titan4(p: Paints): Rocket {
  const body = new Group(), core = 1.525, side = 3.35;
  body.add(turned(p.grey, [[core, 3], [core, 34.4]]), band(p.dark, core + 0.02, 26.4, 1.2), band(p.white, core + 0.02, 14, 0.5), turned(p.white, [[core, 34.4], [2.54, 36.4], [2.54, 37.4]]));
  for (const angle of [0.9, 2.3, 4.1, 5.4]) body.add(duct(p.white, core + 0.05, angle, 4, 29));
  for (const z of [-0.75, 0.75]) body.add(bell(p, 0.62, 1, 2.2, 0, z));
  for (const x of [-side, side]) {
    body.add(turned(p.white, [[1.72, 2], [1.6, 3.4], [1.6, 30.6], ...nose(1.6, 30.6, 3.7, 1.2)], x), bell(p, 1.42, 0, 2.2, x, 0));
    for (let i = 0; i < 3; i++) body.add(band(p.grey, 1.62, 11.4 + i * 9.2, 0.34, x));
  }
  const fairing = turned(p.white, [[2.54, 37.4], [2.54, 50.6], [1.75, 53.6], [0.7, 55.7], [0.35, 56], [0, 56.1]]);
  for (const angle of [0, 2.1, 4.2]) body.add(duct(p.grey, 2.55, angle, 37.6, 12.8, 0.08));
  return { body, fairing, height: 56.1, room: { y: 43, radius: 2.4 }, engines: [[-side, 0, 1.42, 64], [side, 0, 1.42, 64]], solid: true, wide: 1.7 };
}

/** Its first stage is one tank with six thinner ones around it, an engine under each. */
function proton(p: Paints): Rocket {
  const body = new Group(), r = 2.05, engines: Rocket['engines'] = [];
  body.add(turned(p.white, [[r, 2.4], [r, 20.6]]), turned(p.dark, [[1.7, 20.6], [1.7, 21.8]]), turned(p.white, [[r, 21.8], [r, 37.2]]), turned(p.dark, [[1.75, 37.2], [1.75, 37.9]]), turned(p.white, [[r, 37.9], [r, 44.4]]), band(p.grey, r + 0.02, 28.6, 0.3), band(p.grey, r + 0.02, 43.6, 0.3));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26, x = Math.cos(a) * 2.88, z = Math.sin(a) * 2.88;
    body.add(turned(p.white, [[0.72, 1.6], [0.81, 2.6], [0.81, 17.4], ...nose(0.81, 17.4, 2.2, 1.2)], x, z), bell(p, 0.7, 0, 1.9, x, z), band(p.grey, 0.825, 9.4, 0.16, x, z));
    engines.push([x, z, 0.7, 40]);
  }
  for (const angle of [0.8, 2.9, 5]) body.add(duct(p.grey, r + 0.05, angle, 22, 15, 0.18));
  const fairing = turned(p.white, [[r, 44.4], [2.2, 45.2], [2.2, 52.2], [1.5, 55], [0.6, 56.8], [0, 57.2]]);
  return { body, fairing, height: 57.2, room: { y: 46, radius: 2 }, engines, solid: false, wide: 3.7 };
}

function ariane5(p: Paints): Rocket {
  const body = new Group(), r = 2.7, side = 4.4;
  body.add(turned(p.cream, [[r, 3.4], [r, 30.2]]), turned(p.white, [[2.3, 2.6], [r, 3.4]]), turned(p.white, [[r, 30.2], [r, 37.4]]), band(p.dark, r + 0.02, 30, 0.35), band(p.dark, r + 0.02, 35.9, 0.25), bell(p, 1.05, 0, 3, 0, 0));
  for (const angle of [1.3, 4.5]) body.add(duct(p.white, r + 0.08, angle, 4, 26, 0.34));
  for (const x of [-side, side]) {
    body.add(turned(p.white, [[1.75, 1.7], [1.53, 3.2], [1.53, 27.6], ...nose(1.53, 27.6, 4, 1.2)], x), bell(p, 1.45, 0, 2.1, x, 0));
    for (let i = 0; i < 4; i++) body.add(band(p.grey, 1.545, 6 + i * 6.4, 0.18, x));
  }
  const fairing = turned(p.white, [[r, 37.4], [r, 47.4], ...nose(r, 47.4, 7.3, 1.75)]);
  return { body, fairing, height: 54.7, room: { y: 40, radius: 2.5 }, engines: [[-side, 0, 1.45, 60], [side, 0, 1.45, 60], [0, 0, 1.05, 34]], solid: true, wide: 6.1 };
}

/** Three first stages side by side. */
function delta4Heavy(p: Paints): Rocket {
  const body = new Group(), r = 2.55, side = 5.35;
  for (const x of [-side, 0, side]) {
    body.add(turned(p.rust, [[r, 3.4], [r, 24], [r, 24.05], [r, 38.6]], x), turned(p.white, [[1.9, 2], [r, 3.6], [r, 6.2]], x), band(p.white, r + 0.02, 25.6, 3.2, x), bell(p, 1.22, 0, 2.6, x, 0));
    body.add(x ? turned(p.white, [[r, 38.6], [r, 41], ...nose(r, 41, 6.4, 1.35)], x) : turned(p.white, [[r, 38.6], [r, 52]]));
    for (const angle of [1.1, 2]) { const pipe = duct(p.white, r + 0.05, angle, 6, 32, 0.3); pipe.position.x += x; body.add(pipe); }
  }
  body.add(band(p.dark, r + 0.02, 46.4, 0.25), band(p.dark, r + 0.02, 51.8, 0.25));
  const fairing = turned(p.white, [[r, 52], [r, 64.2], ...nose(r, 64.2, 6.5, 1.7)]);
  return { body, fairing, height: 70.7, room: { y: 54.6, radius: 2.35 }, engines: [[-side, 0, 1.22, 58], [0, 0, 1.22, 58], [side, 0, 1.22, 58]], solid: false, wide: 7.9 };
}

/** NASA's model; what it carries stays behind the doors of its bay. */
function shuttle(p: Paints, model?: Object3D): Rocket {
  const body = new Group();
  if (model) body.add(model.clone());
  const fairing = new Mesh(new BufferGeometry(), p.white);
  fairing.geometry.setAttribute('position', new CylinderGeometry(0.001, 0.001, 0.001).getAttribute('position'));
  return { body, fairing, height: 56.1, room: { y: 24, radius: 1 }, engines: [[-6.36, 0, 1.7, 70], [6.36, 0, 1.7, 70], [-1.47, 7.56, 1.1, 24, 6], [1.47, 7.56, 1.1, 24, 6], [0, 10.3, 1.1, 24, 6.6]], solid: true, wide: 8.3 };
}

const FLAG = { high: 5.4, pole: 30 };
/** A flag in the wind on its pole; `clock` counts the seconds. */
function flagpole(p: Paints, picture: Texture, clock: { value: number }): Group {
  const group = new Group(), wide = FLAG.high * (picture.userData.shape as number);
  const cloth = new MeshStandardMaterial({ map: picture, side: DoubleSide, roughness: 0.85 });
  cloth.onBeforeCompile = (shader) => {
    shader.uniforms.uClock = clock;
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'uniform float uClock;\nvoid main() {')
      .replace('#include <beginnormal_vertex>', 'float wave = uv.x * 7.5 - uClock * 5.2 + uv.y * 1.1;\nvec3 objectNormal = normalize(vec3(-cos(wave) * .55 * smoothstep(0., .3, uv.x), 0., 1.));')
      .replace('#include <begin_vertex>', 'vec3 transformed = position + vec3(0., -.35 * uv.x * uv.x, sin(wave) * .62 * smoothstep(0., .4, uv.x));');
  };
  const flag = new Mesh(new PlaneGeometry(wide, FLAG.high, 40, 8).translate(wide / 2 + 0.12, 0, 0), cloth);
  flag.position.y = FLAG.pole - FLAG.high / 2 - 0.4;
  group.add(turned(p.white, [[0.2, -TABLE], [0.11, FLAG.pole], [0.24, FLAG.pole + 0.05], [0, FLAG.pole + 0.4]]), flag);
  return group;
}

export interface Pad { rocket: Rocket; standing: Group; arms: Object3D[] }

/** A rocket on its pad. Everything but the rocket stays behind. */
export function buildPad(name: RocketName, flags: Texture[], clock: { value: number }, model?: Object3D): Pad {
  const p = materials(), rocket = { titan, atlas, atlasV, proton, ariane5, delta4Heavy, shuttle, delta2, titan4, atlas401 }[name](p, model), { standing, arms } = buildSite(name, p, rocket.height, rocket.wide);
  let across = 24;
  flags.forEach((picture) => {
    const pole = flagpole(p, picture, clock);
    pole.position.set(across, 0, 12);
    across += FLAG.high * (picture.userData.shape as number) + 2;
    pole.rotation.y = -0.35;
    standing.add(pole);
  });
  rocket.body.traverse((part) => { if (part instanceof Mesh) part.castShadow = part.receiveShadow = true; });
  return { rocket, standing, arms };
}

/** Lights that stand around the pad at night. */
export const FLOOD = new Color('#ffe9c8');
export const flame = () => new CylinderGeometry(1, 0.25, 1, 28, 24, true).translate(0, -0.5, 0) as BufferGeometry;
