import {
  BoxGeometry, CanvasTexture, CircleGeometry, CylinderGeometry, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, type Object3D, Quaternion, RepeatWrapping, SphereGeometry, SRGBColorSpace, Vector2, Vector3,
} from 'three';
import type { RocketName } from './rockets';

/**
 * What stands around the rocket, in metres; the rocket's foot is y = 0 and the ground lies TABLE below it.
 * Each site has what its real one is known for, at about its real size and place; how it is put together is simplified.
 */
export const TABLE = 2.65;
const FLOOR = -TABLE;

interface Plan {
  /** Half the width of the platform, along x and along z, and the holes in it for the fire: x, z, half sizes. */
  table: [number, number];
  holes: [x: number, z: number, w: number, d: number][];
  /** The trench that leads the fire away: half its width, and how far it reaches to each side. */
  trench: [half: number, back: number, front: number];
  /** Lattice masts against lightning: x, z, height. */
  masts: [x: number, z: number, high: number][];
  /** Tank of the water that is poured over the pad against the noise: x, z, height, radius, and whether it is a ball. */
  water?: [x: number, z: number, high: number, radius: number, ball: boolean];
  /** Round tanks for what must be kept cold: x, z, radius. */
  balls: [x: number, z: number, radius: number][];
  /** The building on rails that has rolled back: x, z, width, depth, height. */
  shed?: [x: number, z: number, w: number, d: number, h: number];
  tower: 'open' | 'closed' | 'red';
  /** Metres that the tower stands above the rocket. */
  over: number;
}
const PLANS: Record<RocketName, Plan> = {
  shuttle: { table: [20, 17], holes: [[-6.4, 0, 3.1, 3.4], [6.4, 0, 3.1, 3.4], [0, 9.2, 4.2, 3.6]], trench: [8.8, 62, 62], masts: [[-11.5, -3, 0]], water: [62, -92, 88, 8.4, false], balls: [[104, -118, 9.4], [-96, -128, 10.6]], shed: [-46, -36, 15, 30, 40], tower: 'red', over: 19 },
  atlasV: { table: [9.5, 9.5], holes: [[0, 0, 4.2, 4.2]], trench: [5.4, 46, 34], masts: [[-40, -44, 104], [44, -40, 104], [58, 44, 104]], water: [84, -104, 58, 7, true], balls: [[-88, -106, 7]], tower: 'closed', over: 4 },
  atlas401: { table: [9.5, 9.5], holes: [[0, 0, 4.2, 4.2]], trench: [5.4, 46, 34], masts: [[-40, -44, 104], [44, -40, 104], [58, 44, 104]], water: [84, -104, 58, 7, true], balls: [[-88, -106, 7]], tower: 'closed', over: 4 },
  delta2: { table: [7, 7], holes: [[0, 0, 3.1, 3.1]], trench: [4.6, 34, 26], masts: [[46, -42, 52]], balls: [[74, -86, 4.6]], shed: [-42, -74, 16, 18, 54], tower: 'open', over: 5 },
  titan4: { table: [11, 9.5], holes: [[-3.35, 0, 2.3, 2.5], [3.35, 0, 2.3, 2.5]], trench: [6.6, 48, 36], masts: [[-46, -46, 88], [50, -44, 88], [60, 42, 88], [-56, 40, 88]], balls: [[-88, -106, 7], [92, -98, 6]], shed: [-46, -90, 26, 26, 80], tower: 'open', over: 5 },
  titan: { table: [10, 9], holes: [[-3.35, 0, 2.1, 2.4], [3.35, 0, 2.1, 2.4]], trench: [6.4, 46, 34], masts: [[-44, -46, 64], [48, -42, 64]], balls: [[-88, -106, 7], [92, -98, 5]], shed: [-46, -84, 24, 24, 72], tower: 'open', over: 5 },
  atlas: { table: [7.5, 7.5], holes: [[0, 0, 3, 3]], trench: [4.4, 34, 26], masts: [[44, -40, 46]], balls: [[78, -84, 5.5]], shed: [-44, -78, 17, 19, 58], tower: 'open', over: 5 },
  proton: { table: [8, 8], holes: [[0, 0, 4.4, 4.4]], trench: [6, 44, 34], masts: [[-46, -50, 98], [50, -46, 98], [62, 42, 98]], balls: [], shed: [-52, -96, 22, 24, 62], tower: 'open', over: 3 },
  ariane5: { table: [11, 10], holes: [[-4.1, 0, 2.3, 2.5], [4.1, 0, 2.3, 2.5], [0, 0, 1.6, 1.6]], trench: [7, 54, 38], masts: [[-42, -46, 90], [46, -42, 90], [60, 44, 90]], water: [78, -100, 90, 9, false], balls: [[-92, -112, 7.4], [-116, -98, 6]], tower: 'closed', over: 3 },
  delta4Heavy: { table: [13, 9.5], holes: [[-5.1, 0, 2.3, 2.6], [0, 0, 2.3, 2.6], [5.1, 0, 2.3, 2.6]], trench: [8.6, 50, 36], masts: [[48, -44, 92], [62, 40, 92]], balls: [[88, -112, 10], [-96, -118, 6.5]], shed: [-48, -98, 28, 36, 100], tower: 'open', over: 4 },
};

const Y = new Vector3(0, 1, 0);
/** Many beams and blocks of one paint, drawn as one. */
class Steel {
  private list: Matrix4[] = [];
  beam(a: Vector3, b: Vector3, thick: number) {
    const way = b.clone().sub(a), length = way.length();
    this.list.push(new Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(Y, way.normalize()), new Vector3(thick, length, thick)));
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, turn = 0) {
    this.list.push(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(Y, turn), new Vector3(w, h, d)));
  }
  mesh(material: MeshStandardMaterial) {
    const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), material, this.list.length);
    this.list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.frustumCulled = false;
    return mesh;
  }
}
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** A square mast of four posts and crossed struts, narrower towards the top. */
function lattice(steel: Steel, x: number, z: number, foot: number, high: number, wide: number, top: number, bays: number, thick: number) {
  const at = (i: number, f: number) => { const half = (wide + (top - wide) * f) / 2; return v(x + (i % 4 === 0 || i % 4 === 3 ? -half : half), foot + high * f, z + (i % 4 < 2 ? -half : half)); };
  for (let i = 0; i < 4; i++) steel.beam(at(i, 0), at(i, 1), thick);
  for (let b = 0; b < bays; b++) for (let i = 0; i < 4; i++) {
    steel.beam(at(i, (b + 1) / bays), at(i + 1, (b + 1) / bays), thick * 0.6);
    if ((b + i) % 2) steel.beam(at(i, b / bays), at(i + 1, (b + 1) / bays), thick * 0.45); else steel.beam(at(i + 1, b / bays), at(i, (b + 1) / bays), thick * 0.45);
  }
}

/** Posts and two rails along a line. */
function railing(steel: Steel, a: Vector3, b: Vector3) {
  const n = Math.max(1, Math.round(a.distanceTo(b) / 1.6)), high = 1.1;
  for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); steel.beam(p, p.clone().setY(p.y + high), 0.05); }
  for (const y of [high, high * 0.55]) steel.beam(a.clone().setY(a.y + y), b.clone().setY(b.y + y), 0.05);
}
const around = (x: number, z: number, w: number, d: number, y: number) => [v(x - w, y, z - d), v(x + w, y, z - d), v(x + w, y, z + d), v(x - w, y, z + d)];

/** Concrete in slabs, with joints, tracks and what the fires have left; towards its rim it goes over into the photograph. */
function apronMap() {
  const canvas = document.createElement('canvas'), S = 1024;
  canvas.width = canvas.height = S;
  const c = canvas.getContext('2d')!;
  let seed = 11;
  const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, S, S);
  const slabs = 26;
  for (let y = 0; y < slabs; y++) for (let x = 0; x < slabs; x++) { c.fillStyle = `rgb(70 60 46 / ${any() * 0.16})`; c.fillRect((x / slabs) * S, (y / slabs) * S, S / slabs + 1, S / slabs + 1); }
  for (let i = 0; i < 900; i++) {
    const r = 2 + any() * 26, x = any() * S, y = any() * S, g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgb(50 42 34 / ${any() * 0.16})`); g.addColorStop(1, 'rgb(50 42 34 / 0)');
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  c.fillStyle = 'rgb(30 26 22 / .5)';
  for (let i = 0; i <= slabs; i++) { c.fillRect((i / slabs) * S, 0, 1.6, S); c.fillRect(0, (i / slabs) * S, S, 1.6); }
  // Soot along the trench.
  const soot = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.3);
  soot.addColorStop(0, 'rgb(24 20 17 / .45)'); soot.addColorStop(1, 'rgb(24 20 17 / 0)');
  c.fillStyle = soot; c.fillRect(0, 0, S, S);
  c.globalCompositeOperation = 'destination-in';
  const rim = c.createRadialGradient(S / 2, S / 2, S * 0.34, S / 2, S / 2, S * 0.5);
  rim.addColorStop(0, '#000'); rim.addColorStop(1, 'rgb(0 0 0 / 0)');
  c.fillStyle = rim; c.fillRect(0, 0, S, S);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace; map.wrapS = map.wrapT = RepeatWrapping; map.anisotropy = 8;
  return map;
}

export interface Paints { beam: MeshStandardMaterial; concrete: MeshStandardMaterial; white: MeshStandardMaterial; dark: MeshStandardMaterial; steel: MeshStandardMaterial }
export interface Works { standing: Group; arms: Object3D[] }

/** Everything on the site but the rocket and the flags. `height` and `wide` are those of the rocket. */
export function buildSite(name: RocketName, p: Paints, height: number, wide: number): Works {
  const plan = PLANS[name], standing = new Group(), steel = new Steel(), rails = new Steel(), stone = new Steel(), dark = new Steel(), lamps = new Steel();
  const far = -Math.max(11.5, wide + 5.4), [tw, td] = plan.table, half = 3, tx = far, tz = -3;
  const add = (mesh: Object3D) => { standing.add(mesh); return mesh; };

  // --- ground ---
  const apron = new Mesh(new CircleGeometry(74, 64).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#d6d0c4', map: apronMap(), roughness: 0.96, transparent: true, depthWrite: false }));
  apron.position.y = FLOOR + 0.02;
  apron.renderOrder = -2;
  add(apron);
  const [tr, back, front] = plan.trench;
  // Seen from above the trench is dark, its walls catch some light.
  const pit = new MeshStandardMaterial({ color: '#1b1815', roughness: 1 });
  const floor = new Mesh(new BoxGeometry(tr * 2, 0.02, back + front), pit);
  floor.position.set(0, FLOOR + 0.05, (front - back) / 2);
  add(floor);
  for (const x of [-tr, tr]) stone.box(x * 1.04, FLOOR + 0.45, (front - back) / 2, 0.8, 0.9, back + front);
  for (const x of [-tr, tr]) railing(rails, v(x * 1.04, FLOOR + 0.9, -back), v(x * 1.04, FLOOR + 0.9, -td - 2));
  // Rails or crawler tracks towards the hall.
  for (const x of [-tr - 5, tr + 5]) { stone.box(x, FLOOR + 0.12, -8, 1.6, 0.24, 118); dark.box(x, FLOOR + 0.28, -8, 0.16, 0.1, 118); }

  // --- platform: slabs around the holes for the fire ---
  const deep = 2.3, xs = [...new Set([-tw, tw, ...plan.holes.flatMap(([x, , w]) => [x - w, x + w])])].sort((a, b) => a - b), zs = [...new Set([-td, td, ...plan.holes.flatMap(([, z, , d]) => [z - d, z + d])])].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) {
    const x = (xs[i] + xs[i - 1]) / 2, z = (zs[j] + zs[j - 1]) / 2;
    if (!plan.holes.some(([hx, hz, w, d]) => Math.abs(x - hx) < w && Math.abs(z - hz) < d)) stone.box(x, -deep / 2 - 0.05, z, xs[i] - xs[i - 1], deep, zs[j] - zs[j - 1]);
  }
  // The rocket's weight rests on a ring of posts; the edge has rails, pipes and hatches.
  for (const [x, z, w, d] of plan.holes) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) steel.box(x + sx * w * 0.86, 0.35, z + sz * d * 0.86, 0.55, 0.8, 0.55, Math.PI / 4);
  const edge = around(0, 0, tw - 0.15, td - 0.15, 0);
  edge.forEach((a, i) => railing(rails, a, edge[(i + 1) % 4]));
  for (let x = -tw + 1.5; x < tw; x += 3) for (const z of [-td - 0.12, td + 0.12]) steel.box(x, -1.2, z, 0.22, 2, 0.24);
  for (let z = -td + 1.5; z < td; z += 3) for (const x of [-tw - 0.12, tw + 0.12]) steel.box(x, -1.2, z, 0.24, 2, 0.22);
  for (const y of [-0.5, -0.85]) for (const z of [-td - 0.32, td + 0.32]) steel.beam(v(-tw, y, z), v(tw, y, z), 0.16);
  // Stairs up from the ground.
  for (let i = 0; i < 12; i++) steel.box(tw + 0.5 + i * 0.34, -0.1 - i * 0.21, -td + 2, 0.34, 0.06, 1.5);

  // --- tower ---
  const top = height + plan.over, floors = Math.round((top - FLOOR) / 4.2), step = (top - FLOOR) / floors, level = (f: number) => FLOOR + f * step;
  lattice(steel, tx, tz, FLOOR, top - FLOOR, half * 2, half * 2, floors, 0.32);
  // Lift shaft and cables.
  lattice(steel, tx - 1.5, tz - 1.4, FLOOR, top - FLOOR + 2.6, 2, 2, floors * 2, 0.12);
  for (let i = 0; i < 4; i++) steel.box(tx + half - 0.3 - i * 0.34, (top + FLOOR) / 2, tz + half - 0.25, 0.16, top - FLOOR, 0.16);
  dark.box(tx - half + 0.5, (top + FLOOR) / 2, tz + 1.4, 0.5, top - FLOOR, 0.9);
  for (let f = 1; f <= floors; f++) {
    const y = level(f), out = half + 0.7;
    steel.box(tx, y - 0.06, tz, out * 2, 0.1, out * 2);
    const ring = around(tx, tz, out, out, y);
    ring.forEach((a, i) => railing(rails, a, ring[(i + 1) % 4]));
    // Stairs lead from floor to floor, to and fro.
    if (f < floors) for (let i = 0; i < 9; i++) { const k = (i + 0.5) / 9; steel.box(tx + (f % 2 ? 1 : -1) * (k * 3.6 - 1.8) + 0.4, y + k * step, tz + 1.7, 0.42, 0.06, 1); }
    lamps.box(tx + out, y - 0.32, tz + out, 0.3, 0.16, 0.3);
    if (f % 3 === 1) dark.box(tx + 0.9, y + 1, tz - 1.8, 1.7, 1.9, 1.3);
    if (plan.tower === 'closed' && f > floors * 0.45) steel.box(tx - out + 0.05, y - step / 2, tz, 0.08, step * 0.92, out * 1.9);
  }
  // Crane and mast on top.
  steel.beam(v(tx, top, tz), v(tx, top + 2.4, tz), 0.5);
  steel.beam(v(tx - 4, top + 2.6, tz), v(tx + 8, top + 2.6, tz), 0.42);
  steel.beam(v(tx, top + 5, tz), v(tx + 7.6, top + 2.8, tz), 0.09);
  steel.beam(v(tx, top + 2.4, tz), v(tx, top + 5, tz), 0.2);
  lattice(steel, tx - 1.5, tz - 1.4, top + 2.6, plan.tower === 'red' ? 22 : 9, 1.2, 0.3, 7, 0.09);

  // --- arms that swing away ---
  const reach = -far - half - wide, shares = name === 'shuttle' ? [0.2, 0.52, 0.84] : [0.3, 0.46, 0.62], arms = shares.map((share, n) => {
    const hinge = new Group(), arm = new Steel(), rail = new Steel(), high = 1.5, deepArm = 1.5, bays = Math.max(3, Math.round(reach / 1.4));
    hinge.position.set(far + half, height * share, -1.2);
    for (const y of [0, high]) for (const z of [-deepArm / 2, deepArm / 2]) arm.beam(v(0, y, z), v(reach, y, z), 0.16);
    for (let b = 0; b < bays; b++) for (const z of [-deepArm / 2, deepArm / 2]) {
      const a = (b / bays) * reach, c = ((b + 1) / bays) * reach;
      arm.beam(v(a, b % 2 ? high : 0, z), v(c, b % 2 ? 0 : high, z), 0.09);
      arm.beam(v(c, 0, z), v(c, high, z), 0.09);
    }
    arm.box(reach / 2, 0.02, 0, reach, 0.06, deepArm);
    railing(rail, v(0, high, deepArm / 2), v(reach, high, deepArm / 2));
    // Hoses hang below and end at a plate on the hull.
    const hose = (z: number, sag: number) => { let from = v(0, -0.1, z); for (let i = 1; i <= 8; i++) { const k = i / 8, to = v(k * reach, -0.1 - Math.sin(k * Math.PI) * sag, z); arm.beam(from, to, 0.13); from = to; } };
    hose(-0.4, 0.7); hose(0, 1); hose(0.4, 0.8);
    arm.box(reach - 0.12, 0.4, 0, 0.24, 1.5, 1.7);
    // The arm that the crew walks through ends in a white room.
    if (name === 'shuttle' && n === 1) { const room = new Mesh(new BoxGeometry(3, 2.8, 2.8), p.white); room.position.set(reach - 1.5, 1.4, 0); hinge.add(room); }
    hinge.add(arm.mesh(p.beam), rail.mesh(p.beam));
    return add(hinge);
  });

  // --- around ---
  for (const [x, z, high] of plan.masts) if (high) {
    lattice(steel, x, z, FLOOR, high * 0.82, 5.4, 1.3, 18, 0.26);
    steel.beam(v(x, FLOOR + high * 0.82, z), v(x, FLOOR + high, z), 0.2);
    stone.box(x, FLOOR + 0.4, z, 8, 0.8, 8);
  }
  // Wires from mast to mast.
  const tips = plan.masts.filter(([, , high]) => high).map(([x, z, high]) => v(x, FLOOR + high * 0.86, z));
  tips.slice(1).forEach((b, i) => { let from = tips[i]; for (let k = 1; k <= 12; k++) { const to = tips[i].clone().lerp(b, k / 12); to.y -= Math.sin((k / 12) * Math.PI) * 5; steel.beam(from, to, 0.05); from = to; } });
  if (plan.water) {
    const [x, z, high, r, ball] = plan.water;
    const shape: [number, number][] = ball ? Array.from({ length: 15 }, (_, i): [number, number] => [Math.sin((i / 14) * Math.PI) * r, -Math.cos((i / 14) * Math.PI) * r]) : [[0, -r * 1.1], [r * 0.5, -r * 0.95], [r, -r * 0.4], [r, r * 0.7], [r * 0.6, r], [0, r * 1.15]];
    const tank = new Mesh(new LatheGeometry(shape.map(([a, b]) => new Vector2(a, b)), 36), p.white);
    tank.position.set(x, FLOOR + high - r * 1.15, z);
    add(tank);
    const under = FLOOR + high - r * 1.9;
    lattice(steel, x, z, FLOOR, under - FLOOR, r * 2, r * 1.6, 6, 0.5);
    const pipe = new Mesh(new CylinderGeometry(1.1, 1.1, under - FLOOR + r, 16), p.white);
    pipe.position.set(x, (under + r + FLOOR) / 2, z);
    add(pipe);
    steel.beam(v(x, FLOOR + 0.9, z), v(tw, FLOOR + 0.9, -td), 1.1);
  }
  for (const [x, z, r] of plan.balls) {
    const ball = new Mesh(new SphereGeometry(r, 36, 24), p.white);
    ball.position.set(x, FLOOR + r * 1.25, z);
    add(ball);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; steel.beam(v(x + Math.cos(a) * r * 0.98, FLOOR, z + Math.sin(a) * r * 0.98), v(x + Math.cos(a) * r * 0.98, FLOOR + r * 1.25, z + Math.sin(a) * r * 0.98), 0.4); }
    steel.beam(v(x, FLOOR + 0.8, z), v(Math.sign(x) * tw, FLOOR + 0.8, -td), 0.5);
    stone.box(x, FLOOR + 0.2, z, r * 2.8, 0.4, r * 2.8);
  }
  if (plan.shed) {
    const [x, z, w, d, h] = plan.shed, storeys = Math.round(h / 6);
    lattice(steel, x, z, FLOOR, h, Math.min(w, d), Math.min(w, d), storeys, 0.6);
    for (let f = 0; f < storeys; f++) {
      const y = FLOOR + ((f + 0.5) / storeys) * h, tall = (h / storeys) * 0.94;
      steel.box(x, FLOOR + ((f + 1) / storeys) * h, z, w, 0.4, d);
      if (f < 1) continue;
      // Sheets hang on three sides; the one towards the rocket is open.
      for (let i = 0; i < 4; i++) { steel.box(x - w / 2, y, z + (i - 1.5) * (d / 4), 0.14, tall, (d / 4) * 0.96); steel.box(x + (i - 1.5) * (w / 4), y, z - d / 2, (w / 4) * 0.96, tall, 0.14); }
      if (f % 3) for (let i = 0; i < 2; i++) steel.box(x + (i - 0.5) * (w / 2), y, z + d / 2, (w / 2) * 0.9, tall * 0.5, 0.14);
    }
  }
  // Poles with floodlights, and the small houses for pumps and wires.
  for (const [x, z] of [[34, -30], [-34, -34], [36, 22]]) {
    lattice(steel, x, z, FLOOR, 19, 1.4, 1, 8, 0.1);
    steel.box(x, FLOOR + 19.4, z, 3.6, 0.2, 0.4);
    for (let i = 0; i < 6; i++) lamps.box(x - 1.4 + (i % 3) * 1.4, FLOOR + 19.4 + (i > 2 ? 0.9 : 0), z, 0.9, 0.7, 0.3, Math.atan2(-x, -z));
  }
  for (const [x, z, w, d, h] of [[27, -46, 12, 7, 4.2], [-27, -48, 9, 6, 3.6], [42, -58, 7, 5, 3.4], [30, -12, 4, 3, 2.6]]) { stone.box(x, FLOOR + h / 2, z, w, h, d); steel.box(x, FLOOR + h + 0.15, z, w + 0.6, 0.3, d + 0.6); dark.box(x - w * 0.2, FLOOR + 1.1, z + d / 2 + 0.03, 1.1, 2.2, 0.06); }

  const frame = p.beam.clone(), glow = new MeshStandardMaterial({ color: '#d9d4c6', emissive: '#ffe2ae', emissiveIntensity: 1.1 });
  if (plan.tower === 'red') frame.color.set('#8d5f4c');
  add(steel.mesh(frame)); add(rails.mesh(p.beam)); add(stone.mesh(p.concrete)); add(dark.mesh(p.dark)); add(lamps.mesh(glow));
  standing.traverse((part) => { if (part instanceof Mesh) { part.receiveShadow = true; part.castShadow = part !== apron && part !== floor; } });
  return { standing, arms };
}
