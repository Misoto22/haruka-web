import { CylinderGeometry, DoubleSide, FrontSide, Group, Mesh, MeshStandardMaterial, type Object3D, RepeatWrapping, SphereGeometry, SRGBColorSpace, type Texture, TextureLoader, Vector2, Vector3 } from 'three';
import { load } from './hull';
import type { Figure } from './landings';

/** Landers in metres, standing on y = 0 and facing +z. Most are built by `scripts/landers/`; their files hold shapes and shade, and get their paints here. */

/** Pictures that all of them share: creases, quilting and cloth as slopes, cells and a flag in colour. */
const pictures = new Map<string, Texture>();
function picture(name: string, coloured: boolean) {
  let map = pictures.get(name);
  if (!map) {
    map = new TextureLoader().load(`${import.meta.env.BASE_URL}landers/${name}.webp`);
    map.wrapS = map.wrapT = RepeatWrapping;
    // Models in this format count from the top of a picture.
    map.flipY = false;
    map.anisotropy = 8;
    if (coloured) map.colorSpace = SRGBColorSpace;
    pictures.set(name, map);
  }
  return map;
}
/** Colour, how much it is metal, how rough it is, and the picture of its slopes with their depth, or that of its colour. */
type Paint = [color: string, metalness: number, roughness: number, slopes?: string, deep?: number];
const PAINTS = {
  gold: ['#d9a04a', 0.95, 0.3, 'foil', 1], amber: ['#a8602a', 0.9, 0.36, 'foil', 1], silver: ['#c9ced6', 0.95, 0.28, 'foil', 0.9], black: ['#1d1d20', 0.6, 0.4, 'foil', 0.8], plate: ['#a9a8a2', 0.55, 0.46, 'foil', 0.12], polish: ['#c4c6c9', 0.95, 0.26, 'foil', 0.07],
  white: ['#dcd9d2', 0.02, 0.55], cloth: ['#cfcac0', 0.02, 0.8, 'quilt', 1], suit: ['#d8d5ce', 0, 0.85, 'weave', 1], boot: ['#6d7076', 0, 0.85, 'weave', 1], glove: ['#8d8d8c', 0, 0.8, 'weave', 1], bag: ['#c9ab84', 0, 0.85, 'weave', 1], tile: ['#4a3527', 0.05, 0.9, 'weave', 1],
  metal: ['#a9adb2', 0.85, 0.42], dark: ['#26282c', 0.4, 0.55], nozzle: ['#4a423d', 0.8, 0.4], mesh: ['#c9a25c', 0.8, 0.45], rust: ['#8a6a4c', 0.5, 0.6], orange: ['#b8552a', 0.02, 0.7], yellow: ['#e9b92c', 0.02, 0.7], red: ['#c4372c', 0.02, 0.6], blue: ['#2f4f9c', 0.02, 0.5],
  visor: ['#c98a2e', 1, 0.09], glass: ['#11151b', 0.6, 0.08], cells: ['cells', 0.5, 0.25], flag: ['flag', 0, 0.85],
} satisfies Record<string, Paint>;
export type PaintName = keyof typeof PAINTS;
/** The paints of one scene, as each scene throws its own away. `shaded` ones take the shade that a model brings along. */
export class Paints {
  private readonly made = new Map<string, MeshStandardMaterial>();
  get(name: PaintName, shaded = false) {
    const key = `${name}${shaded}`, [color, metalness, roughness, slopes, deep = 1] = PAINTS[name] as Paint, painted = !color.startsWith('#');
    let paint = this.made.get(key);
    if (!paint) {
      paint = new MeshStandardMaterial({ color: painted ? '#ffffff' : color, metalness, roughness, vertexColors: shaded, side: shaded && name !== 'flag' ? FrontSide : DoubleSide, ...(painted && { map: picture(color, true) }), ...(slopes && { normalMap: picture(slopes, false), normalScale: new Vector2(deep, -deep) }) });
      this.made.set(key, paint);
    }
    return paint;
  }
}

/** Where a figure has another name than its file. */
const SAME: Partial<Record<Figure, string>> = { lemRover: 'lem', polar: 'phoenixFolded' };
/** What else stands or flies there, so that all of it is fetched at once. */
const ALONG: Partial<Record<Figure, string[]>> = {
  lem: ['flag', 'astronaut', 'salute'], lemRover: ['flag', 'astronaut', 'salute', 'car'], change: ['yutu'], vikram: ['pragyan'], zhurong: ['zhurongRover'], pathfinder: ['bags', 'sojourner'], mer: ['bags', 'merBase'], beagle: ['bags'], lunokhod: ['luna17'], insight: ['phoenixFolded'], phoenix: ['phoenixFolded'], curiosity: ['crane'], perseverance: ['crane', 'ingenuity'],
};
export const fetchAlong = (figure: Figure) => { for (const file of ALONG[figure] ?? []) load(file, 'landers').catch(() => {}); };

/** All that a landing needs, before anyone goes there. */
export function fetchAhead(figure: Figure) {
  load(SAME[figure] ?? figure, 'landers').catch(() => {});
  fetchAlong(figure);
}

/** NASA's models that keep their own paints: how many units of the file are a metre, and how high its feet are in it. */
const OWN: Record<string, { unit: number; foot: number }> = { curiosity: { unit: 1, foot: 0.01 }, perseverance: { unit: 1, foot: 0 }, insight: { unit: 1, foot: -0.66 }, ingenuity: { unit: 1.08, foot: -0.53 } };
/** A model in metres, on its feet. */
export async function stand(name: string, paints: Paints): Promise<Group> {
  const file = SAME[name as Figure] ?? name, model = (await load(file, 'landers')).clone(), own = OWN[file];
  if (own) {
    model.scale.multiplyScalar(1 / own.unit);
    model.position.y = -own.foot / own.unit;
  }
  model.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    const { name: paint } = part.material as MeshStandardMaterial;
    part.material = !own && paint in PAINTS ? paints.get(paint as PaintName, true) : (part.material as MeshStandardMaterial).clone();
  });
  return new Group().add(model);
}
/** The wheels of a rover, each turning around its own middle. */
export function wheelsOf(rover: Object3D) {
  const all: Object3D[] = [];
  rover.traverse((part) => { if (/^wheel(_\d+)?$/.test(part.name) && !(part instanceof Mesh)) all.push(part); });
  return all;
}

const UP = new Vector3(0, 1, 0);
type At = [number, number, number];
/** A strut from one point to another. */
export function bar(paint: MeshStandardMaterial, r: number, from: At, to: At, sides = 8) {
  const a = new Vector3(...from), way = new Vector3(...to).sub(a), mesh = new Mesh(new CylinderGeometry(r, r, way.length(), sides), paint);
  mesh.position.copy(a).addScaledVector(way, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, way.normalize());
  return mesh;
}

/** A lump that no two sides of are alike. */
export function lump(seed: number, detail: number, flat = 1) {
  const shape = new SphereGeometry(1, detail, Math.round(detail * 0.7)), at = shape.getAttribute('position'), v = new Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    const r = 1 + 0.28 * Math.sin(v.x * 2.3 + seed * 5.1) * Math.sin(v.y * 2.9 + seed) + 0.16 * Math.sin(v.z * 4.7 + seed * 2.3 + v.x * 3.1) + 0.06 * Math.sin(v.y * 11 + v.z * 9 + seed);
    at.setXYZ(i, v.x * r, v.y * r * flat, v.z * r);
  }
  shape.computeVertexNormals();
  return shape;
}
/** A torn and crumpled piece of sheet metal, about 2 across and lying flat: a ball pressed to a sheet with a few straight edges, and bent along a few creases. */
export function scrap(seed: number) {
  const shape = new SphereGeometry(1, 30, 12), at = shape.getAttribute('position'), v = new Vector3(), fold = (x: number) => Math.abs((((x % 2) + 2) % 2) - 1);
  // Each edge is a line at some distance from the middle, and the nearest one counts.
  const edges = Array.from({ length: 5 }, (_, i) => [(i + 0.35 * Math.sin(seed * 3.1 + i * 2.3)) * 1.2566, 0.52 + 0.28 * Math.sin(seed * 1.9 + i * 4.1)]);
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    const a = Math.atan2(v.z, v.x), out = Math.min(1.25, ...edges.map(([way, far]) => { const c = Math.cos(a - way); return c > 0.05 ? far / c : 9; })) * (1 + 0.04 * Math.sin(a * 9 + seed)), x = v.x * out, z = v.z * out;
    at.setXYZ(i, x, v.y * 0.03 + 0.34 * fold(x * 0.9 + z * 0.5 + seed) + 0.12 * fold(z * 2.1 - x * 1.3 + seed * 1.7) - 0.25, z);
  }
  shape.computeVertexNormals();
  return shape;
}
