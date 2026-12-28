import { ask } from './ask';
import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import { shade, unpack } from './core';
import { smooth } from './curves';
import { famousOf } from './famous';
import type { Make } from './globe';
import { t } from './i18n';
import { PC_LY } from './bodies';

export const starName = (latin: string) => t.starNames[latin] ?? latin;

/** Where the catalogue gives the type of a fainter companion, an outdated one, or one with notes in it. */
const SPECTRA: Record<string, string> = { Sirius: 'A1V', Vega: 'A0V', Polaris: 'F7Ib', Capella: 'G8III', Dubhe: 'K0III', Izar: 'K0II', Dabih: 'K0II', Mebsuta: 'G8Ib', Sadalbari: 'G8III' };

/** Surface temperatures of the hottest and coolest types, where colour says little. */
const HEAT: Record<string, [number, number][]> = {
  O: [[4, 43_000], [7, 36_500], [9, 32_000]],
  B: [[0, 28_500], [1, 24_000], [2, 20_500], [3, 17_500], [5, 15_000], [8, 11_800], [9, 10_600]],
  M: [[0, 3_850], [1, 3_680], [2, 3_550], [4, 3_200], [5, 3_050], [6, 2_850], [8, 2_500]],
};
function heatOf(spectrum: string): number | null {
  const [, type, digits] = /^([OBM])(\d(?:\.\d)?)/.exec(spectrum) ?? [];
  if (!type) return null;
  const table = HEAT[type], at = Number(digits), i = table.findIndex(([n]) => n >= at);
  if (i < 1) return table.at(i)![1];
  const [a, from] = table[i - 1], [b, to] = table[i];
  return from + ((to - from) * (at - a)) / (b - a);
}

/** How much wider these are at the equator than from pole to pole, because they spin so fast. */
const FLAT: Record<string, number> = { Vega: 0.16, Altair: 0.2, Regulus: 0.24, Achernar: 0.26 };

/** What a star looks like, from its size and heat. */
export function makeOf({ index, size, kelvin, flat }: Star): Make {
  return {
    giant: smooth(Math.log(60), Math.log(400), Math.log(size)), seed: index % 97,
    // The thinner the outer layers, the wider the cells.
    cell: Math.min(1.5, Math.max(0.5, size ** -0.16)), calm: 0.85 * smooth(7_000, 9_500, kelvin),
    // Small red stars are active and spotted.
    spots: size < 0.8 ? 1 - smooth(3_300, 4_200, kelvin) : 0, flat,
  };
}

export interface Star {
  index: number;
  /** What its address, its row and the counting of visits go by. */
  key: string;
  readonly name: string;
  /** Second name: the international one, or the catalogue number. */
  readonly latin: string;
  at: Vector3;
  lightYears: number;
  magnitude: number;
  color: string;
  kelvin: number;
  suns: number;
  /** Radius in Suns, worked out from brightness and colour. */
  size: number;
  flat: number;
  spectrum: string;
}

interface Meta {
  count: number;
  /** How many of them are in the first file. */
  near: number;
  /** Logarithms of the shortest and the longest distance. */
  reach: [number, number];
  /** Number, name, spectral type and constellation. */
  named: [number, string, string, string][];
  /** Pairs of star numbers by constellation. */
  figures: Record<string, [number, number][]>;
}

export class Catalogue {
  readonly geometry = new BufferGeometry();
  readonly named = new Map<number, { latin: string; spectrum: string }>();
  private readonly byName = new Map<string, number>();
  /** So many have arrived. */
  count = 0;
  readonly places: Float32Array;
  readonly magnitudes: Float32Array;
  readonly figures: Meta['figures'];
  private readonly hip: Uint32Array;
  private readonly tint: Uint8Array;
  private readonly shades: Uint8Array;

  private constructor(private readonly meta: Meta) {
    const { count, named } = meta;
    this.places = new Float32Array(count * 3);
    this.magnitudes = new Float32Array(count);
    this.hip = new Uint32Array(count);
    this.tint = new Uint8Array(count * 3);
    this.shades = new Uint8Array(count);
    this.figures = meta.figures;
    for (const [index, latin, spectrum] of named) {
      this.named.set(index, { latin, spectrum });
      this.byName.set(latin, index);
    }
    this.geometry.setAttribute('position', new BufferAttribute(this.places, 3));
    this.geometry.setAttribute('aMagnitude', new BufferAttribute(this.magnitudes, 1));
    this.geometry.setAttribute('aColor', new BufferAttribute(this.tint, 3, true));
  }

  /** Resolves with the stars that the naked eye sees, the named ones and those of the constellations; the others follow. */
  static async load(): Promise<Catalogue> {
    const unpacked = async (name: string, priority: RequestPriority) =>
      new Uint8Array(await new Response(new Response(await ask(`stars-${name}.bin`, priority)).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const [blob, meta] = await Promise.all([unpacked('near', 'high'), ask('stars.json', 'high').then((file) => new Response(file).json() as Promise<Meta>)]);
    const catalogue = new Catalogue(meta);
    catalogue.add(blob);
    void unpacked('far', 'low').then((rest) => catalogue.add(rest), (error: unknown) => console.warn('the faint stars did not load', error));
    return catalogue;
  }

  /** Appends the stars of one file; `pack` in `scripts/prepare.py` describes how they are written. */
  private add(blob: Uint8Array) {
    const from = this.count, { places, magnitudes, hip, shades } = unpack(blob, this.meta.reach), n = shades.length;
    this.places.set(places, from * 3);
    this.magnitudes.set(magnitudes, from);
    this.hip.set(hip, from);
    this.shades.set(shades, from);
    shades.forEach((step, i) => this.tint.set(SHADES[step], (from + i) * 3));
    this.count += n;
    this.geometry.setDrawRange(0, this.count);
    for (const attribute of Object.values(this.geometry.attributes)) (attribute as BufferAttribute).needsUpdate = true;
  }

  find(latin: string): Star {
    const index = this.byName.get(latin);
    if (index === undefined) throw new Error(`no star called ${latin}`);
    return this.star(index);
  }

  star(index: number): Star {
    const at = new Vector3().fromArray(this.places, index * 3);
    const known = this.named.get(index);
    const number = () => (this.hip[index] ? `HIP ${this.hip[index]}` : t.ui.noNumber);
    const bv = this.shades[index] / 98 - 0.4;
    const spectrum = known ? (SPECTRA[known.latin] ?? known.spectrum) : '';
    const kelvin = heatOf(spectrum) ?? 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
    const suns = 10 ** (0.4 * (4.85 - this.magnitudes[index]));
    // Light we cannot see counts too: bolometric correction after Reed (1998).
    const x = Math.log10(kelvin) - 4;
    const unseen = -8.499 * x ** 4 + 13.421 * x ** 3 - 8.131 * x ** 2 - 3.901 * x - 0.438;
    const size = Math.sqrt(suns * 10 ** (-0.4 * (unseen + 0.08))) * (5772 / kelvin) ** 2;
    return {
      index, at, key: (known && famousOf(known.latin)) ?? `star-${index}`,
      get name() { return known ? starName(known.latin) : number(); },
      get latin() { return known ? (starName(known.latin) === known.latin ? number() : known.latin) : t.ui.star; },
      lightYears: at.length() * PC_LY,
      magnitude: this.magnitudes[index],
      color: `#${new Color(...shade(this.shades[index])).getHexString('srgb-linear')}`,
      kelvin, suns,
      size: Math.min(1_500, Math.max(0.008, size)), flat: (known && FLAT[known.latin]) ?? 0,
      spectrum,
    };
  }
}

/** The colours of all 256 steps of the colour index in the files. */
const SHADES = Array.from({ length: 256 }, (_, i) => shade(i).map((c) => c * 255));
