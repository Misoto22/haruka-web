import { fill as fillCredits } from './credits';
import { fill as fillGlossary } from './glossary';
import { LANGUAGES, language, t } from './i18n';
import { sidebar } from './sidebar';
import { layout, measure } from './theme';
import { pick } from './ui';

/**
 * On the iPhone the tab bar, the pages behind it and the sheet about a body are those of iOS (`native/Pad/Pages.swift`);
 * on the iPad the same pages are in a card over the sky (`native/Pad/Side.swift`).
 * This page keeps drawing the sky and keeps every word and setting: it tells the app what there is, read from its own
 * pages, which stay hidden, and presses its own buttons for the app.
 */
interface Bridge { postMessage(part: { name: string; json: string }): void }
const bridge = (window as { webkit?: { messageHandlers?: { phone?: Bridge } } }).webkit?.messageHandlers?.phone;

const all = (selector: string, within: ParentNode = document) => [...within.querySelectorAll<HTMLElement>(selector)];
const textOf = (within: ParentNode, selector: string) => within.querySelector(selector)?.textContent?.trim() ?? '';
const linkOf = (within: ParentNode, selector: string) => { const link = within.querySelector<HTMLAnchorElement>(selector); return link ? { title: link.textContent!.trim(), url: link.href } : null; };
/** The file of a picture that a style names. */
const fileOf = (picture: HTMLElement | null) => /url\(["']?(.*?)["']?\)/.exec(picture?.dataset.ball ?? picture?.style.getPropertyValue('--ball') ?? '')?.[1].replace(import.meta.env.BASE_URL, '') ?? '';

/** A drawing as a picture, for iOS reads no paths; white, to be tinted there. The figure of a constellation has stars, and lines between them. */
const stamps = new Map<string, string>();
const stampOf = (drawing: SVGSVGElement | null) => {
  if (!drawing) return '';
  const key = drawing.innerHTML;
  if (!stamps.has(key)) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 144, height: 144 }), pen = canvas.getContext('2d')!;
    const way = new Path2D(drawing.querySelector('path')!.getAttribute('d')!), stars = drawing.querySelectorAll('circle');
    pen.scale(144 / drawing.viewBox.baseVal.width, 144 / drawing.viewBox.baseVal.height);
    pen.fillStyle = '#fff';
    pen.strokeStyle = 'rgb(255 255 255 / .45)';
    pen.lineWidth = 0.7;
    if (stars.length) pen.stroke(way);
    else { pen.translate(5, 5); pen.scale(14 / 24, 14 / 24); pen.fill(way); }
    for (const { cx, cy, r } of stars) { pen.beginPath(); pen.arc(cx.baseVal.value, cy.baseVal.value, r.baseVal.value, 0, 7); pen.fill(); }
    stamps.set(key, canvas.toDataURL().split(',')[1]);
  }
  return stamps.get(key)!;
};
/** How something looks: a picture, a drawing or only a colour. */
const lookOf = (one: HTMLElement | null) => ({ picture: fileOf(one), sign: stampOf(one?.querySelector<SVGSVGElement>('em svg') ?? null), color: one?.style.getPropertyValue('--c') ?? '' });

const parts = {
  state: () => ({
    shown: layout.phone && !['routing', 'quiet'].some((name) => document.body.classList.contains(name)),
    beside: !layout.phone && !document.body.classList.contains('quiet'), sided: document.body.classList.contains('sided'),
    language: LANGUAGES.find(([code]) => code === language)![1],
    words: { sky: t.ui.stage, show: t.ui.layers, hear: t.ui.music, more: t.ui.more, go: t.ui.explore, find: t.ui.find, none: t.ui.none, language: t.ui.language, about: t.ui.read, glossary: t.ui.glossary, credits: t.ui.credits, close: t.ui.close, play: t.ui.play, pause: t.ui.pause, next: t.ui.next, previous: t.ui.previous, volume: t.ui.volume, timeline: t.ui.timeline, wikipedia: t.ui.wikipedia },
  }),
  go: () => all('#index .chapter').map((box) => ({
    id: box.dataset.part!, title: textOf(box, '.head b'),
    entries: all('[data-key]', box).map((item) => ({ id: item.dataset.key!, name: textOf(item, 'span'), detail: textOf(item, 'small'), picture: fileOf(item.querySelector('i')), under: item.classList.contains('under') })),
  })),
  show: () => ({
    layers: all('#layers [data-layer]').map((one) => ({ id: one.dataset.layer!, title: textOf(one, 'span'), note: textOf(one, 'small'), on: one.ariaChecked === 'true' })),
    look: textOf(document, '#layers .look'),
  }),
  hear: () => {
    const tune = pick('#tune'), value = (selector: string) => Number(tune.querySelector<HTMLInputElement>(selector)!.value);
    const albums: { title: string; note: string; tracks: { id: string; title: string; length: string; cover: string }[] }[] = [];
    for (const one of tune.querySelector('.albums')!.children as HTMLCollectionOf<HTMLElement>) {
      if (one.tagName === 'H3') albums.push({ title: one.textContent!, note: '', tracks: [] });
      else if (one.tagName === 'P') albums.at(-1)!.note = one.textContent!;
      else albums.at(-1)!.tracks.push({ id: one.dataset.track!, title: textOf(one, 'span'), length: textOf(one, 'small'), cover: fileOf(one.querySelector('i')) });
    }
    return {
      title: textOf(tune, '.title'), cover: fileOf(tune.querySelector('.heading .cover')), by: textOf(tune, '.by'), playing: !!tune.querySelector('.sounding'), track: tune.querySelector<HTMLElement>('.albums [aria-current=true]')?.dataset.track ?? '',
      along: value('.along input'), at: textOf(tune, '.along .at'), whole: textOf(tune, '.along .whole'), volume: value('.volume input'), albums,
    };
  },
  card: () => {
    const card = pick('#card'), title = textOf(card, 'h1'), listed = all('#index [data-key]').find((item) => textOf(item, 'span') === title);
    const look = lookOf(document.querySelector<HTMLElement>('#list [aria-current=true]')), heard = card.querySelector<HTMLElement>('.heard')!;
    return {
      eyebrow: textOf(card, '.eyebrow'), title, ...look, picture: (listed && fileOf(listed.querySelector('i'))) || look.picture, about: textOf(card, '.about'), source: linkOf(card, '.source a'),
      facts: all('dl > div', card).map((row) => ({ term: textOf(row, 'dt'), value: textOf(row, 'dd') })),
      seenBy: textOf(card, '.seen h2'), seen: all('.seen > :not(h2)', card).map((row) => ({ name: row.querySelector('span')?.firstChild?.textContent ?? '', detail: textOf(row, 'small'), goes: row.tagName === 'BUTTON' })),
      heard: heard.hidden ? null : { title: textOf(heard, 'b'), detail: textOf(heard, 'small'), playing: heard.classList.contains('sounding') },
      around: all('.around button', card).map((one) => ({ name: one.textContent!, picture: fileOf(one) })),
      actions: all('.actions button', card).map((one) => one.textContent!),
    };
  },
  /** What stands beside it, to go on to. */
  row: () => all('#list > button').map((one) => ({ id: one.dataset.key!, name: textOf(one, 'b'), detail: textOf(one, 'small'), ...lookOf(one), on: one.ariaCurrent === 'true' })),
  read: () => {
    fillGlossary();
    fillCredits();
    return {
      glossary: all('#glossary dt').map((term) => { const about = term.nextElementSibling!; return { name: term.textContent!, text: about.firstChild!.textContent!, url: linkOf(about, 'a')!.url }; }),
      credits: all('#credits .works > section').map((group) => ({
        title: textOf(group, 'h3'), note: textOf(group, '.note'),
        works: all('li', group).map((row) => ({ name: textOf(row, 'b'), who: textOf(row, 'small'), picture: fileOf(row.querySelector('i')), sign: stampOf(row.querySelector('summary i svg')), source: linkOf(row, '.more > a')!, licence: linkOf(row, '.terms a'), terms: textOf(row, '.terms'), changed: textOf(row, '.changed') })),
      })),
    };
  },
};
type Name = keyof typeof parts;

if (bridge) {
  const sent = new Map<Name, string>(), due = new Set<Name>();
  const suit = () => {
    layout.app = layout.phone;
    document.documentElement.classList.toggle('tabbed', layout.phone);
    document.documentElement.classList.toggle('beside', !layout.phone);
  };
  // At once, so that nothing that belongs to the website alone is seen first.
  measure();
  suit();
  const tell = (...names: Name[]) => {
    if (!due.size) setTimeout(() => {
      suit();
      for (const name of due) {
        const json = JSON.stringify(parts[name]());
        if (sent.get(name) !== json) bridge.postMessage({ name, json });
        sent.set(name, json);
      }
      due.clear();
    }, 30);
    for (const name of names) due.add(name);
  };
  const watch = (name: Name, selector: string, attributeFilter: string[], deep = true) => new MutationObserver(() => tell(name)).observe(pick(selector), { attributeFilter, ...(deep ? { subtree: true, childList: true, characterData: true } : {}) });
  watch('state', 'body', ['class'], false);
  watch('go', '#index', []);
  watch('show', '#layers', ['aria-checked']);
  watch('hear', '#tune', ['aria-current']);
  watch('card', '#card', ['hidden']);
  watch('row', '#list', ['aria-current']);
  watch('card', '#list', ['aria-current']);
  addEventListener('resize', () => tell('state'));
  tell('state', 'go', 'show', 'hear', 'card', 'row', 'read');

  const press = (selector: string, n = 0) => all(selector)[n]?.click();
  /** Moves one of the sliders as a finger would. */
  const slide = (selector: string, value: number) => {
    const slider = pick<HTMLInputElement>(selector);
    slider.value = String(value);
    slider.dispatchEvent(new Event('input'));
    slider.dispatchEvent(new Event('change'));
    tell('hear');
  };
  Object.assign(window, { phone: { press, slide, side: sidebar.turn, raise: (on: boolean) => { layout.raised = on; }, cover: (on: boolean) => { document.documentElement.classList.toggle('covered', on); } } });
}
