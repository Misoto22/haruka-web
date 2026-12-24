// The space station with every detail, small enough for a page: node make.mjs <NASA's original.glb> <result.pack>
// Needs uv for hidden.py. Leaves out what nobody can see, and normals where a face is flat; packs pictures for the graphics card.
import { fork, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { clearNodeTransform, compactPrimitive, dedup, dequantize, flatten, join as joined, meshopt, prune, quantize, simplifyPrimitive, weld } from '@gltf-transform/functions';
import draco from 'draco3dgltf';
import { encodeToKTX2 } from 'ktx2-encoder';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

/** How far a face may move, in metres, and the size of the model's unit; how straight a normal has to be to count as flat. */
const ERROR = 0.015, METRES = 10.8, FLAT = Math.cos((5 * Math.PI) / 180);
/** Largest side of a picture: of colours, of colours that are far larger than what is around them, of relief, of metal and roughness. */
const SIDES = { colour: 2048, huge: 1024, relief: 1024, metal: 512 };
/** A picture shrinks as it moves away, and thin struts with it; a low threshold keeps them whole. */
const HOLES = 0.25;

/** One of several workers that encode pictures. */
async function encode(folder, worker, workers) {
  const imageDecoder = async (bytes) => {
    const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), width: info.width, height: info.height };
  };
  for (const { i, kind, side } of JSON.parse(readFileSync(join(folder, 'pictures.json'))).filter((_, n) => n % workers === worker)) {
    const picture = await sharp(join(folder, `${i}.picture`)).resize(side, side, { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer(), colour = kind === 'colour';
    writeFileSync(join(folder, `${i}.ktx2`), await encodeToKTX2(new Uint8Array(picture), {
      isUASTC: false, qualityLevel: kind === 'metal' ? 128 : 230, compressionLevel: 2, generateMipmap: true,
      isNormalMap: kind === 'relief', isSetKTX2SRGBTransferFunc: colour, isPerceptual: colour, imageDecoder,
    }));
  }
}

const indices = (document, buffer, values) => document.createAccessor().setType('SCALAR').setArray(new Uint32Array(values)).setBuffer(buffer);
const primitives = (root) => root.listMeshes().flatMap((mesh) => mesh.listPrimitives().map((part) => ({ mesh, part })));

/** Where all three normals point straight out the graphics card can work them out itself. */
function split(document, buffer, mesh, part) {
  const at = part.getAttribute('POSITION').getArray(), out = part.getAttribute('NORMAL').getArray();
  const index = part.getIndices()?.getArray() ?? Uint32Array.from({ length: at.length / 3 }, (_, i) => i), flat = [], round = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    const u = [0, 1, 2].map((k) => at[b + k] - at[a + k]), v = [0, 1, 2].map((k) => at[c + k] - at[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], size = Math.hypot(...n);
    if (size < 1e-14) continue;
    const straight = [a, b, c].every((k) => (out[k] * n[0] + out[k + 1] * n[1] + out[k + 2] * n[2]) / ((Math.hypot(out[k], out[k + 1], out[k + 2]) || 1) * size) >= FLAT);
    (straight ? flat : round).push(index[i], index[i + 1], index[i + 2]);
  }
  if (!flat.length) return;
  if (round.length) {
    const rest = part.clone().setIndices(indices(document, buffer, round));
    mesh.addPrimitive(rest);
    compactPrimitive(rest);
  }
  compactPrimitive(part.setIndices(indices(document, buffer, flat)).setAttribute('NORMAL', null));
}

async function make(original, result) {
  const folder = mkdtempSync(join(tmpdir(), 'station-'));
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule(), 'meshopt.encoder': MeshoptEncoder });
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const document = (await io.read(original)).setLogger(new Logger(Logger.Verbosity.ERROR)), root = document.getRoot(), [buffer] = root.listBuffers();
  for (const extension of root.listExtensionsUsed()) if (extension.extensionName.includes('draco')) extension.dispose();

  for (const { part } of primitives(root)) for (const name of part.listSemantics()) if (name.startsWith('COLOR')) part.setAttribute(name, null);
  // Never the meshes: two wings that share one would both end up in the place of the last.
  await document.transform(dedup({ propertyTypes: ['Accessor', 'Material', 'Texture'] }), flatten(), prune({ keepAttributes: false }));
  for (const node of root.listNodes()) if (node.getMesh()) clearNodeTransform(node);
  for (const { mesh, part } of primitives(root)) split(document, buffer, mesh, part);
  await document.transform(quantize({ quantizePosition: 16, quantizeNormal: 8, quantizeTexcoord: 14, quantizationVolume: 'scene' }), weld());
  for (const { mesh, part } of primitives(root)) {
    const place = part.getAttribute('POSITION'), low = place.getMinNormalized([]), high = place.getMaxNormalized([]);
    const scale = mesh.listParents().find((parent) => parent.propertyType === 'Node')?.getWorldScale()[0] ?? 1, size = Math.max(...high.map((v, k) => v - low[k])) * scale;
    simplifyPrimitive(part, { simplifier: MeshoptSimplifier, ratio: 0, error: Math.min(0.02, ERROR / METRES / size) });
  }
  await document.transform(prune({ keepAttributes: false }), dequantize({ pattern: /^(POSITION|TEXCOORD)/ }), joined({ keepNamed: false, keepMeshes: false }));

  const parts = primitives(root);
  parts.forEach(({ mesh, part }, i) => {
    const w = mesh.listParents().find((parent) => parent.propertyType === 'Node').getWorldMatrix(), place = part.getAttribute('POSITION'), at = [];
    const points = new Float32Array(place.getCount() * 3);
    for (let n = 0; n < place.getCount(); n++) {
      place.getElement(n, at);
      for (let k = 0; k < 3; k++) points[n * 3 + k] = w[k] * at[0] + w[4 + k] * at[1] + w[8 + k] * at[2] + w[12 + k];
    }
    writeFileSync(join(folder, `${i}.points`), points);
    writeFileSync(join(folder, `${i}.faces`), new Uint32Array(part.getIndices().getArray()));
  });
  writeFileSync(join(folder, 'parts.json'), JSON.stringify(parts.map(({ part }) => ({ holes: part.getMaterial()?.getAlphaMode() !== 'OPAQUE' }))));

  const materials = root.listMaterials(), textures = root.listTextures(), pictures = [];
  textures.forEach((texture, i) => {
    const kind = materials.some((m) => m.getBaseColorTexture() === texture) ? 'colour' : materials.some((m) => m.getNormalTexture() === texture) ? 'relief' : materials.some((m) => m.getMetallicRoughnessTexture() === texture) ? 'metal' : '';
    if (!kind) return texture.dispose();
    const [side] = texture.getSize();
    writeFileSync(join(folder, `${i}.picture`), texture.getImage());
    pictures.push({ i, kind, side: Math.min(side, side > SIDES.colour ? SIDES.huge : SIDES[kind]) });
  });
  writeFileSync(join(folder, 'pictures.json'), JSON.stringify(pictures));
  const workers = Math.min(8, availableParallelism());
  await Promise.all(Array.from({ length: workers }, (_, n) => new Promise((done, fail) => {
    fork(import.meta.filename, ['encode', folder, n, workers]).on('exit', (code) => (code ? fail(new Error(`worker ${n} failed`)) : done()));
  })));
  execFileSync('uv', ['run', join(import.meta.dirname, 'hidden.py'), folder], { stdio: 'inherit' });

  parts.forEach(({ part }, i) => {
    const kept = readFileSync(join(folder, `${i}.kept`)), index = part.getIndices().getArray();
    const left = [...kept].flatMap((keep, n) => (keep ? [index[n * 3], index[n * 3 + 1], index[n * 3 + 2]] : []));
    if (!left.length) part.dispose();
    else if (left.length < index.length) compactPrimitive(part.setIndices(indices(document, buffer, left)));
  });
  document.createExtension(KHRTextureBasisu).setRequired(true);
  for (const { i } of pictures) textures[i].setImage(new Uint8Array(readFileSync(join(folder, `${i}.ktx2`)))).setMimeType('image/ktx2').setURI('');
  for (const material of materials) if (material.getAlphaMode() === 'BLEND') material.setAlphaMode('MASK').setAlphaCutoff(HOLES);
  await document.transform(prune({ keepAttributes: false }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, quantizeNormal: 8, quantizeTexcoord: 12, quantizationVolume: 'scene' }));
  writeFileSync(result, gzipSync(await io.writeBinary(document), { level: 9 }));
}

const [, , first, ...rest] = process.argv;
if (first === 'encode') await encode(rest[0], Number(rest[1]), Number(rest[2]));
else await make(first, rest[0]);
