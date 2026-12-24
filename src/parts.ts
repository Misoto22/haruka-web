import type { Vector3Tuple } from 'three';

/**
 * Where the parts of the space station are in NASA's model, in its own measure (10.8 m to 1): their middle, and how far
 * the hull reaches from there. Read from the names and boxes in the original file, without the arms and cables that
 * belong to them there.
 */
export const PARTS = {
  zvezda: [[2.95, -0.45, 0], [0.62, 0.2, 0.2]],
  zarya: [[1.67, -0.46, 0], [0.58, 0.19, 0.19]],
  unity: [[0.45, -0.48, 0], [0.26, 0.21, 0.21]],
  destiny: [[-0.25, -0.48, 0], [0.4, 0.21, 0.21]],
  harmony: [[-1.0, -0.48, 0], [0.33, 0.21, 0.21]],
  columbus: [[-1.13, -0.48, 0.62], [0.21, 0.21, 0.32]],
  kibo: [[-1.12, -0.48, -0.85], [0.21, 0.21, 0.52]],
  kiboStore: [[-1.13, -0.08, -1.01], [0.21, 0.19, 0.21]],
  kiboPorch: [[-1.22, -0.7, -1.68], [0.24, 0.12, 0.28]],
  tranquility: [[0.47, -0.48, -0.5], [0.21, 0.21, 0.31]],
  cupola: [[0.45, -0.8, -0.68], [0.14, 0.1, 0.14]],
  leonardo: [[-0.08, -0.48, -0.68], [0.3, 0.21, 0.21]],
  beam: [[0.86, -0.49, -0.68], [0.19, 0.15, 0.15]],
  bishop: [[0.45, -0.49, -0.97], [0.12, 0.12, 0.1]],
  quest: [[0.47, -0.5, 0.5], [0.2, 0.2, 0.28]],
  poisk: [[2.63, 0.1, 0], [0.12, 0.22, 0.12]],
  rassvet: [[1.13, -0.85, 0], [0.11, 0.3, 0.11]],
  nauka: [[2.4, -1.21, 0], [0.2, 0.6, 0.2]],
  prichal: [[2.4, -2.03, 0], [0.17, 0.18, 0.17]],
  docking: [[-1.5, -0.5, 0], [0.16, 0.12, 0.12]],
  canadarm: [[-0.63, -1.05, 0.19], [0.1, 0.1, 0.1]],
  dextre: [[-0.43, -0.82, -0.27], [0.12, 0.12, 0.12]],
  truss: [[0.1, 0.03, 0], [0.2, 0.2, 4.2]],
  radiators: [[1.6, 0.05, -1.37], [0.7, 0.05, 0.4]],
  ams: [[0.09, 0.36, 2.18], [0.22, 0.2, 0.18]],
  wings: [[1.9, -0.45, 3.9], [1.6, 0.05, 0.9]],
} satisfies Record<string, [middle: Vector3Tuple, reach: Vector3Tuple]>;
export type Part = keyof typeof PARTS;
export type Nation = 'us' | 'ru' | 'eu' | 'jp' | 'ca' | 'it';
/** Whom a part belongs to, and who built it where that is somebody else. The spectrometer belongs to many. */
export const OWNERS: Partial<Record<Part, [owner: Nation, builder?: Nation]>> = {
  zvezda: ['ru'], zarya: ['us', 'ru'], unity: ['us'], destiny: ['us'], harmony: ['us', 'it'], columbus: ['eu'],
  kibo: ['jp'], kiboStore: ['jp'], kiboPorch: ['jp'], tranquility: ['us', 'it'], cupola: ['us', 'it'], leonardo: ['us', 'it'],
  beam: ['us'], bishop: ['us'], quest: ['us'], poisk: ['ru'], rassvet: ['ru'], nauka: ['ru'], prichal: ['ru'], docking: ['us'],
  canadarm: ['ca'], dextre: ['ca'], truss: ['us'], radiators: ['us'], wings: ['us'],
};
export const PART_KEYS = Object.keys(PARTS) as Part[];

/** How far along a line the box of a part begins, as a share of the step `way`; Infinity when the line misses it. */
function enters(eye: Vector3Tuple, way: Vector3Tuple, part: Part): number {
  const [middle, reach] = PARTS[part];
  let from = 0, to = Infinity;
  for (let i = 0; i < 3; i++) {
    const a = (middle[i] - reach[i] - eye[i]) / way[i], b = (middle[i] + reach[i] - eye[i]) / way[i];
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
  }
  return from <= to ? from : Infinity;
}
/** The first part on a line of sight. */
export function firstOn(eye: Vector3Tuple, way: Vector3Tuple): Part | null {
  let first: Part | null = null, least = Infinity;
  for (const key of PART_KEYS) { const far = enters(eye, way, key); if (far < least) { least = far; first = key; } }
  return first;
}
/** Whether no other part stands before the middle of this one. */
export function isPlain(eye: Vector3Tuple, part: Part): boolean {
  const [middle] = PARTS[part], way = middle.map((m, i) => m - eye[i]) as Vector3Tuple, own = enters(eye, way, part);
  return PART_KEYS.every((key) => key === part || enters(eye, way, key) >= own);
}
