import { CONSTELLATIONS } from './constellations';
import { SOLAR } from './bodies';
import { DEEP } from './deep';
import { FAMOUS, type Famous } from './famous';
import { LANDINGS, landingOf } from './landings';
import { en } from './locales/en';
import type { Words } from './locales/types';

/** Every destination has an address of its own in every language: `/mars/`, `/ja/mars/`. Nothing here needs a page, as the build writes the addresses too. */
export type Kind = 'body' | 'craft' | 'past' | 'star' | 'deep' | 'figure' | 'site';
export interface Stop { key: string; kind: Kind; slug: string }

/** The first part of an address; the default language has none. */
export const PREFIX = { en: '', 'zh-Hans': 'zh-hans/', 'zh-Hant': 'zh-hant/', ja: 'ja/' } as const;
type Code = keyof typeof PREFIX;

const slugOf = (name: string) => name.replace(/\(.*\)/, '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const { full }: { full: Partial<Record<string, string>> } = en.seo;
export const STOPS: Stop[] = [
  ...SOLAR.map(({ key, craft }): Stop => ({ key, kind: craft ? (craft.ended ? 'past' : 'craft') : 'body', slug: slugOf(full[key] ?? en.names[key]) })),
  ...LANDINGS.map(({ key }): Stop => ({ key, kind: 'site', slug: slugOf(en.landings[key][0]) })),
  ...Object.entries(FAMOUS).map(([key, latin]): Stop => ({ key, kind: 'star', slug: slugOf(latin) })),
  ...DEEP.map(({ key }): Stop => ({ key, kind: 'deep', slug: slugOf(full[key] ?? en.deep[key][0]) })),
  ...CONSTELLATIONS.map(({ key }): Stop => ({ key, kind: 'figure', slug: `constellations/${slugOf(en.constellations[key][0])}` })),
];
const byKey = new Map(STOPS.map((stop) => [stop.key, stop])), bySlug = new Map(STOPS.map((stop) => [stop.slug, stop]));
export const stopOf = (key: string | null) => (key === null ? undefined : byKey.get(key));

/** Below the folder of the site. No key: its first page. */
export const pathOf = (code: Code, key: string | null) => { const stop = stopOf(key); return PREFIX[code] + (stop ? `${stop.slug}/` : ''); };
export function read(path: string): { code: Code | null; key: string | null } {
  const code = (Object.keys(PREFIX) as Code[]).find((one) => PREFIX[one] && `${path}/`.startsWith(PREFIX[one])) ?? null;
  const slug = path.slice(code ? PREFIX[code].length : 0).replace(/(\/|\/?index\.html)$/, '');
  return { code, key: bySlug.get(slug)?.key ?? null };
}

const nameOf = (t: Words, key: string) => { const latin = FAMOUS[key as Famous]; return t.starNames[latin] ?? latin; };
/** Its name as people look for it, in words that need no picture beside them. */
export function nameIn(t: Words, { key, kind }: Stop): string {
  const { full }: { full: Partial<Record<string, string>> } = t.seo;
  return full[key] ?? (kind === 'star' ? nameOf(t, key) : kind === 'deep' ? t.deep[key][0] : kind === 'figure' ? t.constellations[key][0] : kind === 'site' ? t.landings[key][0] : t.names[key]);
}
export function titleIn(t: Words, key: string | null): string {
  const stop = stopOf(key);
  if (!stop) return `${t.ui.title} – ${t.ui.home}`;
  const name = nameIn(t, stop), { seo } = t;
  const said = stop.kind === 'deep' ? seo.deep(name, DEEP.find((one) => one.key === stop.key)!.latin) : stop.kind === 'figure' ? seo.figure(name, t.constellations[stop.key][1]) : stop.kind === 'site' ? seo.site(name, t.names[landingOf(stop.key)!.world]) : seo[stop.kind](name);
  return `${said} | ${t.ui.title}`;
}
