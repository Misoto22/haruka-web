import { inApp } from './apps';
import { CRAFTS, titleOf } from './crafts';
import { LANDINGS, MODELS, type Figure } from './landings';
import { DEEP } from './deep';
import { onLanguage, t } from './i18n';
import { brand, sign, sourceLink } from './icons';
import { ALBUMS, coverOf } from './music';
import { DATA, IMAGES, LICENCES, OPAL_TEXT, SKY, TERMS, type Change, type Licence, type Source, type Term } from './sources';
import { ballOf, pick } from './ui';

/** One line of the credits: what it is here, then title, author, source, licence and changes, as Creative Commons recommends. */
interface Work { thing: string; title: string; who?: string; url: string; licence: Licence; changes?: Change[]; /** The small picture of it. */ ball?: string }
const CAPE: Source[] = [
  ['cape', 'USGS Imagery (The National Map)', 'USGS', 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer', 'open', ['merged']],
  ['cape', 'Sentinel-2 cloudless 2016 (s2maps.eu)', 'EOX IT Services GmbH; contains modified Copernicus Sentinel data 2016', 'https://s2maps.eu', 'by', ['merged']],
  ['florida', 'Blue Marble Next Generation', 'NASA Earth Observatory / GIBS', 'https://nasa-gibs.github.io/gibs-api-docs/', 'nasa', ['merged']],
  ['shuttle', 'Space Shuttle (orbiter, tank and boosters)', 'NASA', 'https://github.com/nasa/NASA-3D-Resources', 'free'],
  ['flags', 'Flags of the United States, Kazakhstan, Russia, France, Japan, Canada, Italy and Europe', 'Wikimedia Commons', 'https://commons.wikimedia.org/wiki/Sovereign-state_flags', 'open'],
];
const COMMONS = 'https://commons.wikimedia.org/wiki/File:';
const MUSIC: Source[] = [
  ...[...ALBUMS.music, ...ALBUMS.holes].map(({ key, title, by }): Source => ['music', title, by, `https://www.scottbuckley.com.au/library/${key}/`, 'by', ['evened']]),
  ['record', 'The Sounds of Earth, and Record Cover (photographs)', 'NASA', `${COMMONS}The_Sounds_of_Earth_Record_Cover_-_GPN-2000-001978.jpg`, 'nasa'],
  ['record', 'Greetings in 55 Languages', 'NASA', `${COMMONS}Voyager_Golden_Record_-_Greetings_In_55_Languages.mp3`, 'open', ['evened']],
  ['record', 'The Sounds of Earth', 'NASA', 'https://science.nasa.gov/mission/voyager/golden-record-contents/sounds/', 'open', ['evened']],
  ['record', 'Bach: Brandenburg Concerto No. 2, first movement', 'Vince DiMartino and the Lexington Bach Choir Orchestra', `${COMMONS}IMSLP83563_-_Brandenburg_Concerto_No.2_in_F_major,_BWV_1047_(Bach,_Johann_Sebastian)_-_1._(Allegro).ogg`, 'by3', ['evened']],
  ['record', 'Mozart: Der Hölle Rache, from The Magic Flute', 'Trisdee na Patalung; Sandra Partridge, Siam Philharmonic Orchestra', `${COMMONS}Der_Hoelle_Rache.ogg`, 'by25', ['evened']],
  ['record', 'Beethoven: Symphony No. 5, first movement', 'Musopen', `${COMMONS}Ludwig_van_Beethoven_-_symphony_no._5_in_c_minor,_op._67_-_i._allegro_con_brio.ogg`, 'open', ['evened']],
];
const TOOLS: Source[] = [
  ['render', 'three.js', 'three.js authors', 'https://threejs.org', 'mit'],
  ['glass', 'Liquid Glass UI', 'Bilal Abdullah Gürşen', 'https://liquidglass.onemorethink.dev', 'mit'],
  ['icons', 'Simple Icons', 'Simple Icons contributors', 'https://github.com/simple-icons/simple-icons', 'cc0'],
];
const IDEAS: Source[] = [
  ['look', '@thebuggeddev on X', 'The Bugged Dev', 'https://x.com/thebuggeddev/status/2039675306982961369', 'idea'],
  ['journey', '100,000 Stars', 'Google Chrome Experiments', 'https://stars.chromeexperiments.com', 'idea'],
];

const dialog = pick<HTMLDialogElement>('#credits');
const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...inside: (string | Node)[]) => {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...inside);
  return node;
};

function licenceOf(licence: Licence): Node {
  if (licence in LICENCES) {
    const [name, url] = LICENCES[licence as keyof typeof LICENCES];
    return sourceLink(name, url, url.includes('creativecommons'));
  }
  const words = t.works.terms[licence as Term], url = TERMS[licence as Term];
  return url ? sourceLink(words, url, false) : element('span', '', words);
}

/** One row: a picture of it, or the sign of the site it comes from, with its name and author. The rest shows once it is opened. */
function line({ thing, title, who, url, licence, changes, ball }: Work, alone: boolean): HTMLElement {
  const { works } = t, picture = element('i', '');
  if (ball) picture.style.setProperty('--ball', ball); else picture.append(brand(url));
  const changed = changes ? [element('p', 'changed', works.changed + changes.map((key) => works.changes[key]).join(works.comma))] : [];
  const name = element('span', '', element('b', '', alone ? thing : title), ...(who ? [element('small', '', who)] : []));
  return element('li', '', element('details', '', element('summary', '', picture, name, sign('forth')),
    element('div', 'more', sourceLink(title, url), element('p', 'terms', licenceOf(licence)), ...changed)));
}

/** Spacecraft that share a model share a line. */
function models(): Work[] {
  const sources = [...new Set(CRAFTS.flatMap(({ craft }) => craft!.source ?? []))];
  return sources.map((url) => {
    const alike = CRAFTS.filter(({ craft }) => craft!.source === url);
    return { ball: ballOf(`crafts/${alike[0].craft!.file}`), thing: alike.map(({ key }) => t.names[key]).join(t.works.comma), title: titleOf(url), who: 'NASA', url, licence: url.includes('github') ? 'free' : 'nasa', changes: alike[0].key === 'iss' ? ['baked', 'mirrored'] : undefined };
  });
}

/** The same for what stands on the ground of other worlds. */
function landers(): Work[] {
  const all = Object.entries(MODELS) as [Figure, [string, string]][];
  return all.filter(([, [, url]], i) => all.findIndex(([, [, other]]) => other === url) === i).map(([figure, [title, url]]) => {
    const there = LANDINGS.filter((one) => MODELS[one.figure]?.[1] === url);
    return { ball: ballOf(`landers/${figure}`), thing: there.length ? there.map(({ key }) => t.landings[key][0]).join(t.works.comma) : title, title, who: 'NASA', url, licence: 'nasa' };
  });
}

export function fill() {
  const { groups, notes, things } = t.works;
  const listed = (rows: Source[]): Work[] => rows.map(([thing, title, who, url, licence, changes]) => ({ thing: things[thing], title, who, url, licence, changes, ball: thing === 'record' ? coverOf('record') : undefined }));
  const music = listed(MUSIC).map((work, n) => ({ ...work, ball: work.ball ?? coverOf([...ALBUMS.music, ...ALBUMS.holes][n].key) }));
  const parts: [string, Work[], string?][] = [
    [groups.maps, [...Object.entries(IMAGES).map(([key, [who, url, title, licence, changes]]) => ({ ball: ballOf(`maps/${key}`), thing: t.names[key], title, who, url, licence, changes })), ...listed(SKY)], `${notes.maps}\n${OPAL_TEXT}`],
    [groups.deep, DEEP.flatMap(({ key, image }) => (image ? [{ key, image }] : [])).map(({ key, image: [who, url, title] }) => ({ ball: ballOf(`deep/${key}`), thing: t.deep[key][0], title, who, url, licence: 'by', changes: key === 'm31' ? ['foreground'] : undefined })), notes.deep],
    [groups.crafts, [...models(), ...landers()], notes.crafts],
    [groups.launch, listed(CAPE), notes.launch],
    [groups.music, music],
    [groups.data, listed(DATA)],
    [groups.tools, listed(TOOLS)],
    [groups.ideas, listed(IDEAS)],
    [groups.drawn, [], notes.drawn],
    ...(inApp ? [] : [[groups.privacy, [], notes.privacy] as [string, Work[], string]]),
  ];
  pick('#credits .works').replaceChildren(...parts.map(([title, works, note]) => element('section', '',
    element('h3', '', title), ...(works.length ? [element('ul', '', ...works.map((work) => line(work, works.filter(({ thing }) => thing === work.thing).length === 1)))] : []), ...(note ? [element('p', 'note', note)] : []))));
}

pick('#about').onclick = () => { fill(); dialog.showModal(); };
pick('#credits .close').onclick = () => dialog.close();
dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
dialog.addEventListener('keydown', (e) => e.stopPropagation());
onLanguage(() => { if (dialog.open) fill(); });
