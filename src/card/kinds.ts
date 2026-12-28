/** The numbers by which formats and settings are named; `card/src/kinds.rs` has the same. */
import {
  AlwaysDepth, ClampToEdgeWrapping, DstAlphaFactor, DstColorFactor, EqualDepth, FloatType, GreaterDepth, GreaterEqualDepth, HalfFloatType, LessDepth, LessEqualDepth, LinearFilter, LinearMipmapLinearFilter, LinearMipmapNearestFilter,
  MirroredRepeatWrapping, NearestMipmapLinearFilter, NeverDepth, NotEqualDepth, OneFactor, OneMinusDstAlphaFactor, OneMinusDstColorFactor, OneMinusSrcAlphaFactor, OneMinusSrcColorFactor, RedFormat, RepeatWrapping, RGFormat, SrcAlphaFactor,
  SrcColorFactor, SRGBColorSpace, type Texture, ZeroFactor,
  RGB_ETC1_Format, RGB_ETC2_Format, RGB_S3TC_DXT1_Format, RGBA_ASTC_4x4_Format, RGBA_BPTC_Format, RGBA_ETC2_EAC_Format, RGBA_S3TC_DXT1_Format, RGBA_S3TC_DXT5_Format,
} from 'three';

export const DEPTHS = 5;
/** Packed pictures: BC7, ASTC, ETC2 with and without alpha, BC3 and BC1. */
const PACKED: number[][] = [[RGBA_BPTC_Format], [RGBA_ASTC_4x4_Format], [RGBA_ETC2_EAC_Format], [RGB_ETC2_Format, RGB_ETC1_Format], [RGBA_S3TC_DXT5_Format], [RGBA_S3TC_DXT1_Format, RGB_S3TC_DXT1_Format]];
export function formatOf({ format, type, colorSpace }: Pick<Texture, 'format' | 'type' | 'colorSpace'>): number {
  const wide = type === HalfFloatType ? 1 : type === FloatType ? 2 : 0;
  const packed = PACKED.findIndex((all) => all.includes(format));
  if (packed >= 0) return 11 + 2 * packed + Number(colorSpace === SRGBColorSpace);
  if (format === RedFormat) return [2, 7, 9][wide];
  if (format === RGFormat) return [6, 8, 8][wide];
  return wide ? wide + 2 : colorSpace === SRGBColorSpace ? 1 : 0;
}
const WRAPS: number[] = [ClampToEdgeWrapping, RepeatWrapping, MirroredRepeatWrapping];
export function samplerOf(map: Texture): number {
  const { minFilter: small, magFilter } = map, soft = ([LinearFilter, LinearMipmapLinearFilter, LinearMipmapNearestFilter] as number[]).includes(small), between = small === LinearMipmapLinearFilter || small === NearestMipmapLinearFilter;
  const sizes = between || small === LinearMipmapNearestFilter, deep = 'wrapR' in map ? (map.wrapR as number) : ClampToEdgeWrapping;
  return WRAPS.indexOf(map.wrapS) | (WRAPS.indexOf(map.wrapT) << 2) | (WRAPS.indexOf(deep) << 4) | (Number(magFilter === LinearFilter) << 6) | (Number(soft) << 7) | (Number(between) << 8) | (Number(!!map.userData.compares) << 9) | (Number(sizes) << 10) | (Math.min(16, map.anisotropy) << 16);
}
const FACTORS: number[] = [ZeroFactor, OneFactor, SrcColorFactor, OneMinusSrcColorFactor, SrcAlphaFactor, OneMinusSrcAlphaFactor, DstColorFactor, OneMinusDstColorFactor, DstAlphaFactor, OneMinusDstAlphaFactor];
export const factorOf = (factor: number) => FACTORS.indexOf(factor);
const COMPARES: number[] = [NeverDepth, AlwaysDepth, LessDepth, LessEqualDepth, EqualDepth, GreaterEqualDepth, GreaterDepth, NotEqualDepth];
export const compareOf = (depth: number) => COMPARES.indexOf(depth);
/** Vertex formats by kind of number and how many: single precision, bytes from 0 to 1 and from -1 to 1, and short ones. */
export function cornerOf(values: ArrayLike<number>, size: number, normalized: boolean, padded = false): number | null {
  if (values instanceof Float32Array) return size - 1;
  if (!normalized) return null;
  // Three of them are read together with what fills them up to four, where there is something.
  const four = size === 4 || (size === 3 && padded);
  if (four && values instanceof Uint8Array) return 4;
  if (four && values instanceof Int8Array) return 5;
  if (values instanceof Int16Array) return size === 2 ? 6 : four ? 7 : null;
  return size === 2 && values instanceof Uint16Array ? 8 : null;
}
