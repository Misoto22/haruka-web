import { bitsOf, sizeOf, WIDE } from './setting';
import { slide } from './slide';
import { clamp } from './curves';
import { underlined } from './underline';
import { inEvery, language, LANGUAGES } from './i18n';
import { marker } from './glossary';
import { sign, sourceLink } from './icons';

export const pick = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

export interface Entry {
  key: string;
  name: string;
  detail: string;
  /** What sort of thing it is, and its other name, by which it can be found as well. */
  kind?: string;
  /** Colour of the ball, where there is no picture. */
  color?: string;
  /** Small picture of it, a file in `public/`. */
  ball?: string;
  /** A drawing of it instead of a picture, as SVG. */
  drawing?: string;
  /** Diameter of the picture in pixels. */
  size?: number;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(.2, .7, .2, 1)';

/** Lets the parts of a box come in one after another. */
function rise(box: HTMLElement, gap: number, by = 8) {
  if (calm.matches) return;
  [...box.children].forEach((part, i) => part.animate([{ opacity: 0, transform: `translateY(${by}px)` }, {}], { duration: 380, delay: Math.min(i, 14) * gap, easing: EASE, fill: 'backwards' }));
}

const leaving = new Map<HTMLElement, () => void>();
/** Puts new words in a box: the old ones fade away first. The latest call wins. */
function exchange(box: HTMLElement, fresh: boolean, fill: () => void, still = false) {
  if (leaving.has(box)) { leaving.set(box, fill); return; }
  if (!fresh || calm.matches || !box.checkVisibility({ opacityProperty: true, visibilityProperty: true })) { fill(); return; }
  leaving.set(box, fill);
  const out = box.animate({ opacity: 0 }, { duration: 130, easing: 'ease-in', fill: 'forwards' });
  out.onfinish = () => {
    leaving.get(box)!();
    leaving.delete(box);
    out.cancel();
    // The same in another language stays where it is.
    if (still) box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' }); else rise(box, 28);
  };
}

/** The row may be wider than the page: its ends fade where more follows. */
function trim() {
  list.style.setProperty('--before', list.scrollLeft > 2 ? '1' : '0');
  list.style.setProperty('--after', list.scrollLeft < list.scrollWidth - list.clientWidth - 2 ? '1' : '0');
}
const list = pick('#list'), card = pick('#card'), ruler = pick('#ruler');
let shownList = '';
new ResizeObserver(trim).observe(list);
list.addEventListener('scroll', trim, { passive: true });
slide(list);
slide(pick('#parts'));

export const ballOf = (name: string) => `url(${import.meta.env.BASE_URL}${name}-ball.webp)`;

export function showList(id: string, entries: Entry[], current: string, choose: (key: string) => void, hover?: (key: string) => void) {
  const fresh = shownList !== id;
  if (fresh) {
    shownList = id;
    list.replaceChildren(...entries.map(({ key, name, detail, color, ball, size, drawing }) => {
      const button = document.createElement('button');
      button.dataset.key = key;
      if (color) button.style.setProperty('--c', color);
      if (size) button.style.setProperty('--s', `${size}px`);
      if (ball) button.style.setProperty('--ball', ballOf(ball));
      button.innerHTML = '<i></i><em></em><span><b></b><small></small></span>';
      if (drawing) button.querySelector('em')!.innerHTML = drawing;
      button.querySelector('b')!.textContent = name;
      button.querySelector('small')!.textContent = detail;
      button.onclick = () => choose(key);
      if (hover) { button.onpointerenter = () => hover(key); button.onpointerleave = () => hover(''); }
      return button;
    }));
    list.scrollLeft = list.scrollTop = 0;
    trim();
    rise(list, 16, 6);
  }
  for (const button of list.children as HTMLCollectionOf<HTMLElement>) {
    const on = button.dataset.key === current;
    if ((button.getAttribute('aria-current') === 'true') === on) continue;
    button.setAttribute('aria-current', String(on));
    // The list runs across a phone and down a wide screen; where it is not cut off, nothing moves.
    if (on) list.scrollTo({ left: button.offsetLeft + (button.offsetWidth - list.clientWidth) / 2, top: button.offsetTop + (button.offsetHeight - list.clientHeight) / 2, behavior: fresh ? 'instant' : 'smooth' });
  }
}

/** What the row can hold. */
export type Part = 'planets' | 'crafts' | 'landings' | 'stars' | 'deep' | 'galaxies';
const parts = [...document.querySelectorAll<HTMLElement>('#parts button')];
let shownPart = '';
const underline = underlined(pick('#parts'), '[aria-pressed=true]');
export function showParts(part: Part) {
  if (part === shownPart) return;
  shownPart = part;
  for (const button of parts) button.setAttribute('aria-pressed', String(button.dataset.part === part));
  underline();
}

/** What goes around the body that a card tells of. */
export interface Neighbour { name: string; ball: string; color?: string; go: () => void }

/** What it is, how much, and the flag of a country beside it. */
export type Fact = [term: string, value: string, flag?: string];
/** Who took the pictures of it, and when; a click goes back to that moment. */
export interface Witness { name: string; tool: string; when: string; craft?: string; go?: () => void }
/** A button of the card. After most of them something else is shown; one that `stays` leaves the card as it is. */
export type Action = [text: string, run: () => void, stays?: true];
type CardWords = Parameters<typeof writeCard>;
let every: CardWords[] | null = null, last: CardWords[] | null = null;
export function fillCard(...words: CardWords) {
  if (every) { every.push(words); return; }
  exchange(card, pick('#card h1').textContent !== words[1], () => { last = null; writeCard(...words); });
}
/** Fills the card with what `run` tells, and gives every part of it the room that it needs in the longest language. */
export function fillSteady(run: () => void) {
  every = [];
  inEvery(run);
  const all = every, now = all[LANGUAGES.findIndex(([code]) => code === language)];
  every = null;
  const title = pick('#card h1').textContent, same = [last, all].every((words) => words?.some(([, name]) => name === title));
  exchange(card, title !== now[1], () => { last = all; writeSteady(all, now); }, same);
}
function writeSteady(all: CardWords[], now: CardWords) {
  const page = document.documentElement, { lang } = page, parts = () => [...card.children, ...pick('#card dl').children] as HTMLElement[];
  card.ariaBusy = 'true';
  const highs = all.map((words, n) => { page.lang = LANGUAGES[n][0]; writeCard(...words); return parts().map((part) => part.offsetHeight); });
  page.lang = lang;
  writeCard(...now);
  parts().forEach((part, n) => { part.style.minHeight = `${Math.max(...highs.map((high) => high[n] ?? 0))}px`; });
  card.ariaBusy = null;
}
addEventListener('resize', () => { if (last && last.some((words) => words[1] === pick('#card h1').textContent)) writeSteady(last, last[LANGUAGES.findIndex(([code]) => code === language)]); });

function writeCard(eyebrow: string, title: string, about: string, facts: Fact[], actions: Action[] = [], source?: [string, string], around: Neighbour[] = [], seen?: { how: string; by: Witness[] }) {
  for (const part of card.children as HTMLCollectionOf<HTMLElement>) part.style.minHeight = '';
  pick('#card .seen').replaceChildren(...(seen ? [Object.assign(document.createElement('h2'), { textContent: seen.how }), ...seen.by.map(({ name, tool, when, craft, go }) => {
    const row = document.createElement(go ? 'button' : 'p'), words = document.createElement('span'), date = document.createElement('small');
    const picture = document.createElement('i');
    if (craft) picture.style.setProperty('--ball', ballOf(`crafts/${craft}`));
    words.append(name, date);
    date.textContent = `${when} · ${tool}`;
    row.append(picture, words, ...(go ? [sign('rewind')] : []));
    if (go) row.onclick = go;
    return row;
  })] : []));
  pick('#card .around').replaceChildren(...around.map(({ name, ball, color, go }) => {
    const button = document.createElement('button');
    button.append(document.createElement('i'), name);
    if (ball) button.style.setProperty('--ball', ballOf(ball)); else button.style.setProperty('--c', color!);
    button.onclick = go;
    return button;
  }));
  pick('#card .actions').replaceChildren(...actions.map(([text, run, stays]) => {
    const button = document.createElement('button');
    if (stays) button.dataset.stays = '';
    button.textContent = text;
    button.onclick = run;
    return button;
  }));
  pick('#card .eyebrow').textContent = eyebrow;
  const heading = pick('#card h1');
  heading.textContent = title;
  heading.className = sizeOf(title);
  delete heading.dataset.tall;
  pick('#card .source').replaceChildren(...(source ? [sourceLink(source[0], source[1], false)] : []));
  const mark = marker();
  pick('#card .about').replaceChildren(...mark(about));
  pick('#card dl').replaceChildren(...facts.map(([term, value, flag]) => {
    const row = document.createElement('div');
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.append(...mark(term));
    dd.append(...bitsOf(value).map(([tag, text]) => (tag ? Object.assign(document.createElement(tag), { textContent: text }) : text)));
    if (flag) { const cloth = new Image(); cloth.src = `${import.meta.env.BASE_URL}launch/flags/${flag}.webp`; cloth.alt = ''; dd.prepend(cloth); }
    row.append(dt, dd);
    return row;
  }));
}

/** True until the page has the layout of the new mode. */
export let turning = false;
/** The page comes with a layout, so that its words stand where they will stay; the first change is not one to show. */
let laid = false;

/** Changes the layout: what belongs to the old mode fades out in its place, the new fades in. The sky keeps moving. */
export function showMode(mode: string) {
  const change = () => { document.body.dataset.mode = mode; turning = false; };
  const first = !laid;
  laid = true;
  if (first || calm.matches || document.hidden || !document.startViewTransition) return change();
  turning = true;
  document.startViewTransition(change).ready.catch(() => {});
}

/** Shows which layers are on. */
export function showLayers(on: Record<string, boolean>, looking: boolean) {
  for (const button of document.querySelectorAll<HTMLElement>('#layers [data-layer]')) button.setAttribute('aria-checked', String(on[button.dataset.layer!]));
  pick('#layers .look').classList.toggle('away', !on.stars || looking);
}

export const showCard = (on: boolean) => card.classList.toggle('away', !on);
// While it fades it still speaks of the place that is being left.
card.addEventListener('click', (e) => { if (card.classList.contains('away')) { e.stopImmediatePropagation(); e.preventDefault(); } }, { capture: true });

/** Names on the ruler from the bottom to the top, evenly spaced; they depend on what the view started from. */
/** Name of a stop, and where it stands on the ruler from 0 to 1. */
export type Stop = [name: string, at: number];
let stops: Stop[] = [];
const steps = () => stops.length - 1;

/** Where a finger holds the knob; the view follows it on its own smooth way. */
let held: number | null = null, letGo = 0;
export function buildRuler(go: (place: number) => void) {
  let start: number | null = null, moved = false, grip = 0;
  const place = (y: number) => {
    const box = ruler.getBoundingClientRect();
    return clamp((box.bottom - y) / box.height);
  };
  const hold = (at: number) => { clearTimeout(letGo); held = clamp(at); ruler.classList.add('held'); go(held); };
  const free = () => { start = null; ruler.classList.remove('held'); letGo = window.setTimeout(() => { held = null; }, 900); };
  ruler.onpointerdown = (e) => {
    start = e.clientY; moved = false;
    // Whoever takes the knob itself moves it from where it is; anywhere else it comes to the finger.
    const off = clamp(Number(ruler.dataset.at)) - place(start);
    grip = Math.abs(off) * ruler.offsetHeight < 26 ? off : 0;
    ruler.setPointerCapture(e.pointerId);
  };
  ruler.onpointermove = (e) => {
    if (start === null) return;
    if (Math.abs(e.clientY - start) > 3) moved = true;
    if (moved) hold(place(e.clientY) + grip);
  };
  ruler.onpointerup = (e) => {
    if (start !== null && !moved) {
      const at = place(e.clientY), [, stop] = stops.reduce((best, s) => (Math.abs(s[1] - at) < Math.abs(best[1] - at) ? s : best));
      go(Math.abs(at - stop) < 0.05 ? stop : at);
    }
    free();
  };
  ruler.onpointercancel = free;
  // Two fingers on a trackpad, or a wheel, move the knob as well.
  ruler.addEventListener('wheel', (e) => {
    if (e.ctrlKey) return;
    e.preventDefault();
    e.stopPropagation();
    hold((held ?? clamp(Number(ruler.dataset.at))) + (e.deltaY * (e.deltaMode === 1 ? 16 : 1)) / ruler.offsetHeight);
    free();
  }, { passive: false });
  ruler.onkeydown = (e) => {
    const step = { ArrowUp: 0.02, ArrowDown: -0.02, PageUp: 1 / steps(), PageDown: -1 / steps() }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    go(clamp(Number(ruler.dataset.at) + step));
  };
}

/** Ticks of the scale. They swell around the place where the journey is, like water around a finger. */
const TICKS = 57;
const ticks = Array.from({ length: TICKS }, (_, n) => {
  const tick = document.createElement('s');
  tick.style.bottom = `${(n / (TICKS - 1)) * 100}%`;
  return tick;
});
pick('#ruler').prepend(...ticks);
let swollen = -1;
function swell(at: number) {
  if (Math.abs(at - swollen) < 0.0004) return;
  swollen = at;
  ticks.forEach((tick, n) => { tick.style.setProperty('--near', Math.exp(-(((n / (TICKS - 1) - at) / 0.055) ** 2)).toFixed(3)); });
}

let ruled = '';
export function moveRuler(at: number, words: string, wanted: Stop[]) {
  // Called for every picture, mostly with nothing new; each writing would have the browser work out the styles again.
  const now = [at.toFixed(5), held, words, wanted.join()].join('|');
  if (now === ruled) return;
  ruled = now;
  if (wanted.join() !== stops.join()) {
    stops = wanted;
    ruler.querySelectorAll('button').forEach((b) => b.remove());
    ruler.append(...stops.map(([name, up]) => {
      const button = document.createElement('button');
      button.tabIndex = -1;
      button.textContent = name;
      button.style.bottom = `${up * 100}%`;
      return button;
    }));
  }
  ruler.dataset.at = String(at);
  const clamped = clamp(at);
  pick('#ruler i').style.bottom = `${(held ?? clamped) * 100}%`;
  swell(held ?? clamped);
  ruler.setAttribute('aria-valuenow', String(Math.round(clamped * 100)));
  ruler.setAttribute('aria-valuetext', words);
  ruler.querySelectorAll('button').forEach((b, i) => {
    b.classList.toggle('on', Math.abs(clamped - stops[i][1]) < 0.05);
  });
}

export interface Label {
  /** What the label belongs to; its text when left out. */
  id?: string;
  x: number;
  y: number;
  text: string;
  detail?: string;
  /** Where the text may end instead, when there is no room on the right. */
  left?: number;
  main?: boolean;
  /** Put the text on the point instead of beside it. */
  centre?: boolean;
  /** Moves a centred text sideways: -1 ends it at the point, 1 starts it there. */
  lean?: number;
  /** Pixels from the point at which the text may also stand below or above it. */
  around?: number;
  /** Draw even where it touches another label, but never over the controls. */
  always?: boolean;
  /** Not part of what is chosen. */
  dim?: boolean;
  /** A small light at the point itself, for what is too small to be seen there. */
  lit?: boolean;
  go?: () => void;
  hover?: (on: boolean) => void;
}

/** Milliseconds between two moves of a label, and until when those that found no room stay away. */
const CALM = 1200, crowded = new Map<string, number>();
interface Tag { node: HTMLButtonElement; seen: number; side: number; off: [number, number]; turned: number }
const tags = new Map<string, Tag>();
let round = 0;

/**
 * Draws labels in order of importance and leaves out those that would overlap.
 * Each thing keeps its own label, so that it can fade in, change colour and fade out.
 */
/** Moves a label that only just leaves the screen back into it. */
const inside = (x: number, width: number) => (x + width - innerWidth < width / 3 ? Math.min(x, innerWidth - width) : x);

export function drawLabels(labels: Label[], blocked: DOMRect[], limit: number, points: { x: number; y: number }[] = []) {
  const taken = blocked.map((b) => [b.left, b.top, b.right, b.bottom]);
  const now = performance.now();
  let used = 0;
  round++;
  for (const { x: at, y: level, text, id = text, detail, main, centre, lean = 0, left, around, always, dim, lit, go, hover } of labels) {
    if (used >= limit) break;
    let tag = tags.get(id);
    if (tag?.node.dataset.round === String(round)) continue;
    if (!always && !main && (crowded.get(id) ?? 0) > now) continue;
    const width = (centre ? 14 : 24) + [...text].reduce((sum, c) => sum + (WIDE.test(c) ? 14 : 7.8), 0) + (detail ? detail.length * 7.5 + 7 : 0);
    const others = always ? taken.slice(0, blocked.length) : taken;
    const sides = [[lean ? inside(at + (width * (lean - 1)) / 2, width) : centre ? at - width / 2 - 3 : at, level]];
    if (left !== undefined) {
      sides.push([left - width, level]);
      if (around) {
        for (const by of [around, -around]) sides.push([(at + left - width - 6) / 2, level + by]);
        for (const by of [around, -around]) sides.push([at - 8, level + by * 0.75], [left - width + 8, level + by * 0.75]);
      }
    }
    // Its own point it may touch, but the points of others stay free, as they can be pressed.
    const own = left === undefined ? at : (at + left) / 2, free = points.filter((p) => Math.hypot(p.x - own, p.y - level) > 10);
    const fits = ([x, y]: number[]) =>
      !free.some((p) => p.x > x - 7 && p.x < x + width + 7 && Math.abs(p.y - y) < 18) &&
      x >= 0 && y >= 13 && x + width <= innerWidth && y + 13 <= innerHeight && !others.some((t) => x < t[2] && x + width > t[0] && y - 13 < t[3] && y + 13 > t[1]);
    // Stays on the side it is on while there is room.
    let side = tag && sides[tag.side] && fits(sides[tag.side]) ? tag.side : sides.findIndex(fits);
    // In a moving crowd a label would hop from gap to gap: it changes sides once, then rests unseen for a while.
    if (tag && side !== tag.side && !always && !main) {
      if (now - tag.turned < CALM) side = -1;
      tag.turned = now;
    }
    if (side < 0) {
      if (tag) crowded.set(id, now + CALM);
      continue;
    }
    const [x, y] = sides[side];
    taken.push([x, y - 13, x + width, y + 13]);
    const fresh = !tag;
    if (!tag) {
      const node = document.createElement('button');
      node.tabIndex = -1;
      node.append(document.createTextNode(''), document.createElement('small'));
      pick('#labels').append(node);
      tags.set(id, (tag = { node, seen: now, side, off: [x - at, y - level], turned: 0 }));
    }
    const { node, off } = tag;
    // A label that changes sides glides around its body.
    const share = 1 - Math.exp((tag.seen - now) / 110);
    off[0] += (x - at - off[0]) * share;
    off[1] += (y - level - off[1]) * share;
    tag.seen = now;
    tag.side = side;
    node.dataset.round = String(round);
    if (node.firstChild!.nodeValue !== text) node.firstChild!.nodeValue = text;
    if (node.lastChild!.textContent !== (detail ?? '')) node.lastChild!.textContent = detail ?? '';
    // A new label is drawn once unseen, so that the browser has something to fade from.
    const look = `${main ? 'main' : ''}${go ? '' : ' note'}${dim ? ' dim' : ''}${lit ? ' lit' : ''}${fresh ? ' gone' : ''}`;
    if (node.className !== look) node.className = look;
    node.style.transform = `translate(${(at + off[0]).toFixed(1)}px, ${(level + off[1] - 12).toFixed(1)}px)`;
    if (lit) { node.style.setProperty('--x', `${(-off[0]).toFixed(1)}px`); node.style.setProperty('--y', `${(12 - off[1]).toFixed(1)}px`); }
    node.onclick = go ?? null;
    node.onpointerenter = hover ? () => hover(true) : null;
    node.onpointerleave = hover ? () => hover(false) : null;
    used++;
  }
  for (const [id, { node, seen }] of tags) {
    if (seen === now) continue;
    if (now - seen > 300) { node.remove(); tags.delete(id); }
    else if (!node.classList.contains('gone')) node.classList.add('gone');
  }
}
