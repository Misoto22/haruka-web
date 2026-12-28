import type { Order } from './makers';
import told from './ready.json';

/** An order with numbers of `codes` in the place of the shaders. */
type Short = Omit<Order, 'vertex' | 'fragment'> & { vertex: { code: number; rest: Order['vertex']['rest'] }; fragment: { code: number; rest: Order['fragment']['rest'] } };

interface Texts { names: Record<string, number>; codes: string[] }
/**
 * What `pnpm shaders` has written down: every shader as WGSL, by the name that `nameOf` gives to its GLSL, and what the first picture of each place
 * is drawn with. Nothing here has to be complete or up to date: what is missing is translated on the spot, which only takes longer.
 */
const { names, codes, orders, places } = told as unknown as Texts & { orders: Short[]; places: Record<string, number[]> };
/** The long ones of spacecraft and landings are apart, since most visitors look at planets first; orders have them as -1, -2 and so on. */
let long: Texts | null = null, coming: Promise<void> | null = null;
export const longOnes = () => coming ??= import('./ready-long.json').then(({ default: all }) => { long = all as unknown as Texts; });

export const wgslOf = (name: string): string | undefined => codes[names[name]] ?? long?.codes[long.names[name]];
/** Whether all that was written down is here. */
export const allHere = () => !!long;
/** What the first picture of a place is drawn with, the short ones at once and the long ones as soon as they are here. */
export function firstOf(place: string, give: (order: Order) => void) {
  const all = (places[place] ?? []).map((n) => orders[n]), isLong = ({ vertex, fragment }: Short) => vertex.code < 0 || fragment.code < 0;
  const code = (n: number) => (n < 0 ? long!.codes[-1 - n] : codes[n]);
  const send = (some: Short[]) => { for (const { groups, vertex, fragment, rest } of some) give({ groups, vertex: { code: code(vertex.code), rest: vertex.rest }, fragment: { code: code(fragment.code), rest: fragment.rest }, rest }); };
  send(all.filter((one) => !isLong(one)));
  if (all.some(isLong)) void longOnes().then(() => send(all.filter(isLong)), () => {});
}

/** A short name for a long text. */
export function nameOf(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(36) + (a >>> 0).toString(36);
}
