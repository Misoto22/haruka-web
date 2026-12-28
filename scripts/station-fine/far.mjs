// The space station as it is seen from afar, first half: node far.mjs <iss-fine.pack> <folder>, then `uv run far.py <folder> <result.glb>`.
// Takes the detailed model apart by material and leaves out faces. All faces of a material are thinned together and joined
// where they meet, or thin plates would fall into pieces.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

/** How far a face may move, in metres, and the size of the model's unit. */
const ERROR = 0.05, METRES = 10.8;
/** Pieces with more square metres than this are wings, radiators and hulls. Both sides of a wing are so close that they would show through each other. */
const WIDE = 15, CLOSE = 0.002;
/** So many metres of error count for it when a picture slides by its whole width. */
const DRIFT = 1;
/** Faces of one material. */
const MANY = 16_000;
/** From afar loose pieces shorter than this, and rails and cables thinner than this around, are less than a pixel; in metres. */
const SHORT = 0.5, THIN = 0.25;

const [, , pack, folder] = process.argv, require = createRequire(import.meta.url), basis = '../../node_modules/three/examples/jsm/libs/basis/basis_transcoder';
mkdirSync(folder, { recursive: true });
await Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready]);
// It is an ordinary script, which a module's folder would not let `require` run.
const maker = { exports: {} };
new Function('module', 'exports', 'require', '__filename', '__dirname', readFileSync(new URL(`${basis}.js`, import.meta.url), 'utf8'))(maker, maker.exports, require, import.meta.filename, import.meta.dirname);
const { KTX2File, initializeBasis } = await maker.exports({ wasmBinary: readFileSync(new URL(`${basis}.wasm`, import.meta.url)) });
initializeBasis();

function decode(bytes) {
  const file = new KTX2File(new Uint8Array(bytes)), RGBA = 13;
  if (!file.isValid() || !file.startTranscoding()) throw new Error('This picture cannot be read');
  const { origWidth: width, origHeight: height } = file.getImageLevelInfo(0, 0, 0), out = new Uint8Array(file.getImageTranscodedSizeInBytes(0, 0, 0, RGBA));
  if (!file.transcodeImage(out, 0, 0, 0, RGBA, 0, -1, -1)) throw new Error('This picture cannot be unpacked');
  file.close(); file.delete();
  return { data: out.subarray(0, width * height * 4), width, height };
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const root = (await io.readBinary(new Uint8Array(gunzipSync(readFileSync(pack))))).getRoot(), groups = new Map();
for (const node of root.listNodes()) for (const part of node.getMesh()?.listPrimitives() ?? []) {
  const material = part.getMaterial(), group = groups.get(material) ?? { points: [], spots: [], faces: [], known: new Map() };
  groups.set(material, group);
  const w = node.getWorldMatrix(), place = part.getAttribute('POSITION'), spot = part.getAttribute('TEXCOORD_0'), at = [], uv = [0, 0], index = part.getIndices().getArray();
  const own = Uint32Array.from({ length: place.getCount() }, (_, i) => {
    place.getElement(i, at); spot?.getElement(i, uv);
    const p = [0, 1, 2].map((k) => w[k] * at[0] + w[4 + k] * at[1] + w[8 + k] * at[2] + w[12 + k]), key = `${p.map((v) => Math.round(v * 2e4))} ${uv.map((v) => Math.round(v * 4096))}`;
    let id = group.known.get(key);
    if (id === undefined) { group.known.set(key, id = group.points.length / 3); group.points.push(...p); group.spots.push(...uv); }
    return id;
  });
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [own[index[i]], own[index[i + 1]], own[index[i + 2]]];
    if (a !== b && b !== c && c !== a) group.faces.push(a, b, c);
  }
}

/** Without the faces where the picture is only a hole. */
function solid(faces, spots, { data, width, height }, least) {
  const kept = [], IN = [[1 / 3, 1 / 3], [0.1, 0.1], [0.8, 0.1], [0.1, 0.8], [0.45, 0.1], [0.1, 0.45], [0.45, 0.45]];
  const point = (v, side) => Math.min(side - 1, Math.floor((v - Math.floor(v)) * side));
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = faces.slice(i, i + 3), at = (k, v, w) => spots[a * 2 + k] * (1 - v - w) + spots[b * 2 + k] * v + spots[c * 2 + k] * w;
    if (IN.some(([v, w]) => data[(point(at(1, v, w), height) * width + point(at(0, v, w), width)) * 4 + 3] >= least)) kept.push(a, b, c);
  }
  return kept;
}

/** The faces of all pieces that can be seen from afar, first those of the wide ones. A piece is what hangs together. */
function seen(at, faces) {
  const spots = new Map(), above = [];
  const same = Uint32Array.from({ length: at.length / 3 }, (_, i) => {
    const key = [0, 1, 2].map((k) => Math.round(at[i * 3 + k] * 5e3)).join(' ');
    if (!spots.has(key)) { spots.set(key, above.length); above.push(above.length); }
    return spots.get(key);
  });
  const top = (i) => { while (above[i] !== i) i = above[i] = above[above[i]]; return i; };
  for (let i = 0; i < faces.length; i += 3) for (const k of [1, 2]) above[top(same[faces[i + k]])] = top(same[faces[i]]);
  const pieces = new Map(), from = (i, k) => at[i * 3 + k] * METRES;
  for (let i = 0; i < faces.length; i += 3) {
    const id = top(same[faces[i]]), piece = pieces.get(id) ?? { low: [1e9, 1e9, 1e9], high: [-1e9, -1e9, -1e9], area: 0, faces: [] }, [a, b, c] = faces.slice(i, i + 3);
    pieces.set(id, piece);
    for (const p of [a, b, c]) for (const k of [0, 1, 2]) { piece.low[k] = Math.min(piece.low[k], from(p, k)); piece.high[k] = Math.max(piece.high[k], from(p, k)); }
    const u = [0, 1, 2].map((k) => from(b, k) - from(a, k)), v = [0, 1, 2].map((k) => from(c, k) - from(a, k));
    piece.area += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    piece.faces.push(a, b, c);
  }
  const shown = [...pieces.values()].filter(({ low, high, area }) => {
    const long = Math.hypot(...high.map((v, k) => v - low[k]));
    return long >= SHORT && area / long >= THIN;
  });
  return [true, false].map((wide) => new Uint32Array(shown.flatMap(({ area, faces }) => ((area > WIDE) === wide ? faces : []))));
}

const parts = [];
let before = 0, after = 0;
for (const [material, { points, spots, faces }] of groups) {
  const n = parts.length, texture = material?.getBaseColorTexture(), picture = texture && decode(texture.getImage());
  const at = new Float32Array(points), holes = picture && material.getAlphaMode() === 'MASK' ? material.getAlphaCutoff() * 255 : 0;
  const [wide, small] = seen(at, holes ? solid(faces, spots, picture, holes) : faces);
  const fewer = (some, error, ...how) => (some.length ? MeshoptSimplifier.simplifyWithAttributes(some, at, 3, new Float32Array(spots), 2, [DRIFT / METRES, DRIFT / METRES], null, 0, error / METRES, ['ErrorAbsolute', 'Prune', ...how])[0] : some);
  // Where a picture is cut the faces stay, or the cells of the wings would run into each other. Small things have so many cuts that this leaves too much of them.
  let rest = fewer(small, ERROR);
  if (rest.length / 3 > MANY) rest = fewer(small, ERROR, 'Permissive');
  const plates = fewer(wide, CLOSE), left = new Uint32Array([...plates, ...rest]);
  before += faces.length / 3; after += left.length / 3;
  if (!left.length) continue;
  writeFileSync(join(folder, `${n}.points`), at);
  writeFileSync(join(folder, `${n}.spots`), new Float32Array(spots));
  writeFileSync(join(folder, `${n}.faces`), left);
  if (picture) { const { data, width, height } = picture; await sharp(data, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 1 }).toFile(join(folder, `${n}.png`)); }
  parts.push({ name: material?.getName() ?? '', colour: material?.getBaseColorFactor() ?? [1, 1, 1, 1], picture: !!texture, faces: left.length / 3 });
}
writeFileSync(join(folder, 'parts.json'), JSON.stringify(parts));
console.log(`${before} faces, ${after} left`, parts.sort((a, b) => b.faces - a.faces).slice(0, 8).map(({ name, faces }) => `${name} ${faces}`));
