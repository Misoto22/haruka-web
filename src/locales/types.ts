import type { Part } from '../parts';
import type { Famous } from '../famous';
import type { Site } from '../sites';
export type Pair = [string, string];
/** Terms that need explaining. */
export type Term =
  | 'constellation' | 'ecliptic' | 'au' | 'lightYear' | 'luminosity' | 'spectrum' | 'dwarf' | 'asteroid' | 'blackHole' | 'globular' | 'nebula' | 'remnant' | 'localGroup' | 'heliopause' | 'oort';

/** Everything the page says, in one language. */
export interface Words {
  /** What can be heard: the names of the albums, and what the last one is. */
  albums: Record<'music' | 'holes' | 'record' | 'note', string>;
  record: Record<'greetings' | 'earth' | 'bach' | 'mozart' | 'beethoven', string>;
  /** Keeping all files on the device; sizes in megabytes. */
  offline: { all: (mega: number) => string; part: (have: number, mega: number) => string; done: string; failed: string; install: string };
  /** The app for the Mac: `size` in megabytes. */
  apps: { soon: string };
  /** Above the spacecraft that took the pictures of a body, by how they were taken. */
  seen: Record<'light' | 'radar' | 'heat', string>;
  /** What search engines and shared links show of a place: `full` names it as people look for it, where the page is shorter. */
  seo: {
    full: Partial<Record<string, string>>; body: (name: string) => string; craft: (name: string) => string; star: (name: string) => string; past: (name: string) => string;
    site: (name: string, world: string) => string; deep: (name: string, latin: string) => string; figure: (name: string, meaning: string) => string; places: string; constellations: string;
  };
  /** Plain strings; `data-t` attributes in index.html point here. */
  ui: Record<
    | 'home' | 'pitch' | 'getApp' | 'apps' | 'more' | 'read' | 'readOn' | 'find' | 'clear' | 'none' | 'craftsNote' | 'orbitsNote' | 'windNote' | 'starsNote' | 'offlineNote' | 'offline' | 'full' | 'leaveFull' | 'title' | 'stars' | 'retrace' | 'heliopause' | 'layers' | 'orbits' | 'wind' | 'planets' | 'suns' | 'deepSky' | 'music' | 'volume' | 'noMusic'
    | 'lookUp' | 'sky' | 'list' | 'ruler' | 'hint' | 'hintTouch' | 'language' | 'credits' | 'close' | 'glossary' | 'story' | 'allTerms' | 'trueSizes' | 'wikipedia' | 'astronomy' | 'hole' | 'pulsar' | 'nebula' | 'remnant'
    | 'globular' | 'satellite' | 'spiral' | 'back' | 'midway' | 'midwayVirgo' | 'galaxies' | 'inGroup' | 'beyondGroup' | 'elliptical' | 'starburst' | 'redDwarf' | 'exoplanet' | 'painted' | 'where' | 'inDisc' | 'aboveDisc'
    | 'belowDisc' | 'middle' | 'outside' | 'guest' | 'photo' | 'away' | 'across' | 'mass' | 'failed' | 'lost' | 'again' | 'noGraphics' | 'stop' | 'flyOut' | 'allTheWay' | 'toEarth'
    | 'here' | 'galaxy' | 'solarSystem' | 'interstellar' | 'centre' | 'star' | 'noNumber' | 'next' | 'previous' | 'play' | 'pause' | 'timeline' | 'image' | 'planet'
    | 'dwarf' | 'moon' | 'asteroid' | 'comet' | 'probe' | 'telescope' | 'station' | 'crafts' | 'model' | 'landings' | 'landing' | 'crewed' | 'crash' | 'burnt' | 'watchLanding' | 'watchCrash' | 'watchBurn' | 'watchEnd' | 'explore' | 'stage' | 'menu',
    string
  >;
  /** Words of the credits. Titles and authors are not translated. */
  /** Under a comparison: the body, the largest one beside it, and how many times as wide the first is. */
  sizes(name: string, other: string, times: number): string;
  works: {
    groups: Record<'music' | 'maps' | 'deep' | 'crafts' | 'launch' | 'data' | 'tools' | 'ideas' | 'drawn' | 'privacy', string>;
    things: Record<'stars' | 'clusters' | 'galaxies' | 'orbits' | 'probes' | 'low' | 'minor' | 'worlds' | 'reading' | 'render' | 'glass' | 'icons' | 'look' | 'journey' | 'cape' | 'florida' | 'shuttle' | 'flags' | 'lamps' | 'band' | 'music' | 'record', string>;
    terms: Record<'open' | 'nasa' | 'opal' | 'free' | 'facts' | 'idea', string>;
    changes: Record<'tinted' | 'corrected' | 'filled' | 'contrast' | 'projection' | 'foreground' | 'baked' | 'mirrored' | 'converted' | 'merged' | 'lamps' | 'calmed' | 'evened', string>;
    notes: Record<'maps' | 'deep' | 'crafts' | 'launch' | 'drawn' | 'privacy', string>;
    changed: string;
    comma: string;
  };
  /** Between two sentences. */
  gap: string;
  stops: [string, string, string, string, string, string, string];
  /** Bodies and spacecraft. */
  names: Record<string, string>;
  /** Text, and a fact that is not a number. */
  bodies: Record<string, { about: string; more?: Pair }>;
  /** Name and text of each place where something came down, under its key; `src/landings.ts` has the rest. */
  landings: Record<string, [name: string, about: string]>;
  facts: Record<'diameter' | 'day' | 'year' | 'moons' | 'surface' | 'age' | 'spin' | 'circuit', (n: number) => Pair> & Record<'owner' | 'builder' | 'europe', string> & { apart(planet: string, km: string): Pair; visit(year: number, craft: string): Pair }
    /** For spacecraft; a signal in hours, a speed in kilometres a second, the year of the last contact or of the end if there is one, and the month that its orbit is from. */
    & { launched(day: string): Pair; height(km: string): Pair; signal(hours: number): Pair; speed(n: number): Pair; rocket(name: string): Pair; agencies(names: string[]): Pair; flown(years: number): Pair; zone(key: 'planets' | 'outer' | 'inside' | 'beyond'): Pair; contact(lost?: number, ended?: number): Pair; then(month: string): Pair }
    /** For planets of other stars, as multiples of the Earth's: the light that they get, and their mass. */
    & { light(times: number): Pair; weight(earths: number): Pair }
    /** For landings: the day, the world and the place on it, the last word from there, and the way that was driven. */
    & { touchdown(day: string, crash: boolean): Pair; spot(lat: number, lon: number): Pair; silent(day: string, crewed: boolean): Pair; driven(km: number): Pair; struck(n: number): Pair };
  /** Name, second name, text. */
  constellations: Record<string, [string, string, string]>;
  /** Names of stars that differ from the international ones. */
  starNames: Record<string, string>;
  /** Name and text of what lies beyond the catalogue of stars. */
  deep: Record<string, Pair>;
  /** Name, explanation, and other forms of the name that texts use. */
  terms: Record<Term, [string, string, ...string[]]>;
  metres(n: number): string;
  /** While the detailed model of a spacecraft is on its way. */
  /** The parts of the space station: name, and what it is for. */
  parts: Record<Part, [name: string, about: string]>;
  details(share: number): string;
  km(n: number): string;
  au(n: number): string;
  ly(n: number): string;
  suns(n: number): string;
  /** The flight of a probe: which side of the edge of the solar wind it is on, names of its stops that are not planets, and what happened, by `stop` or by `probe.stop`. */
  route: { zones: Record<'planets' | 'outer' | 'inside' | 'beyond', string>; far(au: string): string; high(length: string): string; site(port: Site['port'], complex: string): [string, string]; liftoff(time: string): [string, string]; nearest(name: string, km: string): [string, string]; pace(before: number, after: number): [string, string]; straight(name: string): string; unbraked: string; round(days: number): [string, string]; around(name: string): [string, string]; stops: Record<string, string>; about: Record<string, string> };
  backTo(name: string): string;
  from(name: string): string;
  flyTo(name: string): string;
  /** What there is to know about the stars that have an address of their own. */
  stars: Record<Famous, string>;
  starAbout(distance: string, years: number, year: number): string;
  brightest: string;
  starFacts(suns: string, kelvin: string, size: string, spectrum: string): Pair[];
}

/** Days, hours and minutes, and years, as the facts about a planet give them. */
export const days = (n: number) => (n < 10 ? n.toFixed(1) : plain(n));
export const years = (length: number) => { const n = length / 365.25; return n < 100 ? String(Number(n.toFixed(1))) : plain(n); };
export const isEarths = (length: number) => Math.abs(length - 365.25) < 1;
export const clock = (length: number, hour: string, minute: string, full = hour) => {
  const minutes = Math.round(length * 60), rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)}${hour} ${rest}${minute}` : `${minutes / 60}${full}`;
};
export const plain = (n: number) => Math.round(n).toLocaleString('en');
/** Three figures: more would claim to know a distance among the stars better than anyone does. */
export const three = (n: number) => Number(n.toPrecision(3));
export const short = (n: number) => (n >= 100 ? plain(n) : n >= 10 ? n.toFixed(1) : n.toFixed(2));
export const amount = (n: number) => (n >= 100 ? plain(n) : n >= 1 ? n.toFixed(1) : n.toPrecision(1));
