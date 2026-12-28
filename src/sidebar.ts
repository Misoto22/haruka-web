import { onLanguage, t } from './i18n';
import { sign } from './icons';
import { pull } from './pull';
import { layout } from './theme';
import { linkTo } from './visited';
import { ballOf, pick, type Entry, type Part } from './ui';

const KEY = 'lightyears.menu';
const side = pick('#side'), pane = pick('.pane'), grip = pick('.grip'), button = pick('#menu'), index = pick('#index'), find = pick<HTMLInputElement>('.search input'), clear = pick('.search button'), none = pick('#none');
const tabs = [...side.querySelectorAll<HTMLElement>('[role=tab]')], pages = [...side.querySelectorAll<HTMLElement>('[role=tabpanel]')];
/** Beside the sky there is room for it from this width on; on a smaller page it lies over the sky. */
const roomy = matchMedia('(width > 1200px) and (height > 500px)');
button.append(sign('menu'), sign('cross'));

export const sidebar = {
  /** Pixels that it takes from the sky. */
  get width() { return document.body.classList.contains('sided') && roomy.matches ? side.offsetLeft + side.offsetWidth : 0; },
  /** The page that is open, or nothing. */
  get page() { return isOpen() ? tabs[page]?.id.slice('tab-'.length) ?? '' : ''; },
  turn,
  show(page: string) { open(pick(`#tab-${page}`)); turn(true); },
  /** After a choice: the sky comes first where both do not fit. */
  yield() { if (!roomy.matches) turn(false); },
};

function turn(on: boolean) {
  document.body.classList.toggle('sided', on);
  // On a phone the tabs stay at the lower edge, and the sheet rises above them.
  side.inert = !on && !layout.phone;
  pane.inert = !on;
  button.ariaExpanded = String(on);
  button.ariaLabel = on ? t.ui.close : t.ui.menu;
  if (roomy.matches) try { localStorage.setItem(KEY, on ? 'open' : ''); } catch { /* lasts until the page closes */ }
}
/** The pages lie side by side and are swiped, or a tab brings one; the light on the tabs goes along with the finger. */
const sheets = pick('.leaves'), row = pick('.tabs');
let page = -1;

/** The pane is as high as what lies on it. From page to page, and when something opens, it flows from one height to the other. */
const still = matchMedia('(prefers-reduced-motion: reduce)');
let high = 0, flowing = 0, then = 0;
const rest = pages.map((one) => {
  const scroll = one.querySelector<HTMLElement>('.scroll')!;
  return () => {
    const last = [...scroll.children].filter((child) => (child as HTMLElement).offsetHeight).at(-1) as HTMLElement | undefined;
    return scroll.offsetTop - one.offsetTop + (last ? last.offsetTop + last.offsetHeight : 0) + parseFloat(getComputedStyle(scroll).paddingBottom);
  };
});
function wanted() {
  const at = sheets.scrollLeft / (sheets.clientWidth || 1), low = Math.max(0, Math.floor(at)), part = at - low;
  const one = rest[Math.min(low, rest.length - 1)](), two = part > 0.001 && rest[low + 1] ? rest[low + 1]() : one;
  return Math.min(one + (two - one) * part + grip.offsetHeight, side.clientHeight - (pick('.bar').offsetHeight && pick('.bar').offsetHeight + 10));
}
function flow(stamp = 0) {
  const to = wanted(), dt = stamp && then ? Math.min(0.05, (stamp - then) / 1000) : 1 / 120;
  then = stamp;
  high = high && document.body.classList.contains('sided') && !still.matches ? high + (to - high) * (1 - Math.exp(-dt * 13)) : to;
  if (Math.abs(to - high) < 0.4) high = to;
  pane.style.height = `${high}px`;
  flowing = high === to ? 0 : requestAnimationFrame(flow);
  if (!flowing) then = 0;
}
const settle = () => { if (!flowing) flowing = requestAnimationFrame(flow); };
{
  const watch = new ResizeObserver(settle);
  watch.observe(side);
  for (const one of side.querySelectorAll('.scroll > *')) watch.observe(one);
}

function mark() {
  settle();
  roll();
  const at = sheets.scrollLeft / (sheets.clientWidth || 1), now = Math.round(at);
  pages.forEach((one, n) => one.style.setProperty('--off', String(Math.min(1, Math.abs(at - n)))));
  if (now === page) return;
  page = now;
  for (const [n, tab] of tabs.entries()) {
    tab.ariaSelected = String(n === now);
    tab.tabIndex = n === now ? 0 : -1;
    pages[n].inert = n !== now;
  }
}
sheets.addEventListener('scroll', mark, { passive: true });

/**
 * The drop of glass on the tabs. It swims after the page that is shown, or after the finger that holds it:
 * it stretches while it is fast, grows while it is held, and swings a little when it arrives.
 */
const drop = pick('.drop');
let place = 0, speed = 0, grown = 0, rolling = 0, rolledAt = 0, held: number | null = null;
function roll() { if (!rolling) { rolledAt = 0; rolling = requestAnimationFrame(swim); } }
function swim(stamp: number) {
  const aim = held ?? sheets.scrollLeft / (sheets.clientWidth || 1), big = held === null ? 0 : 1;
  let dt = rolledAt ? Math.min(0.05, (stamp - rolledAt) / 1000) : 1 / 120;
  rolledAt = stamp;
  if (still.matches) { place = aim; speed = 0; grown = 0; } else for (; dt > 0; dt -= 1 / 240) {
    const step = Math.min(dt, 1 / 240);
    speed += ((aim - place) * 620 - speed * 34) * step;
    place += speed * step;
    grown += (big - grown) * (1 - Math.exp(-step * 16));
  }
  const stretch = Math.min(0.32, Math.abs(speed) * 0.035);
  // However it stretches, it stays inside the bar, with a little of the bar around it.
  const size = drop.offsetWidth || 1, spare = 3 / size, wide = Math.min(1 + stretch + grown * 0.1, tabs.length), tall = Math.min(1 - stretch * 0.45 + grown * 0.16, 1 + 6 / (drop.offsetHeight || 1));
  const at = Math.min(Math.max(place, (wide - 1) / 2 - spare), tabs.length - 1 - (wide - 1) / 2 + spare);
  drop.style.transform = `translateX(${at * 100}%) scale(${wide}, ${tall})`;
  // What lies under the glass looks a little larger.
  tabs.forEach((tab, n) => tab.style.setProperty('--near', String(Math.max(0, 1 - Math.abs(place - n)) * (0.35 + 0.65 * grown))));
  const done = held === null && Math.abs(aim - place) < 0.0005 && Math.abs(speed) < 0.004 && grown < 0.004;
  rolling = done ? 0 : requestAnimationFrame(swim);
}
{
  let from: number | null = null, slid = false;
  const under = (x: number) => { const box = row.getBoundingClientRect(), wide = tabs[0].offsetWidth; return Math.min(tabs.length - 1, Math.max(0, (x - box.left) / wide - 0.5)); };
  row.addEventListener('pointerdown', (e) => { if (e.button) return; from = e.clientX; slid = false; });
  row.addEventListener('pointermove', (e) => {
    if (from === null) return;
    if (!slid && Math.abs(e.clientX - from) < 5) return;
    if (!slid) { slid = true; turn(true); row.setPointerCapture(e.pointerId); sheets.style.scrollSnapType = 'none'; }
    held = under(e.clientX);
    sheets.scrollTo({ left: held * sheets.clientWidth, behavior: 'instant' });
    roll();
  });
  const free = () => {
    from = null;
    if (held === null) return;
    const to = Math.round(held);
    held = null;
    open(tabs[to]);
    // Snapping would jump there at once.
    setTimeout(() => { if (held === null) sheets.style.scrollSnapType = ''; }, 600);
    roll();
  };
  row.addEventListener('pointerup', free);
  row.addEventListener('pointercancel', free);
  // Letting go is not a click on the tab where it began.
  row.addEventListener('click', (e) => { if (slid) { e.stopPropagation(); slid = false; } }, true);
}
const open = (tab: HTMLElement) => sheets.scrollTo({ left: tabs.indexOf(tab) * sheets.clientWidth, behavior: 'smooth' });
let wide = 0;
new ResizeObserver(() => {
  // Its height changes all the time, on the way to another page as well.
  if (sheets.clientWidth === wide) return;
  wide = sheets.clientWidth;
  sheets.scrollTo({ left: page * wide, behavior: 'instant' });
  mark();
}).observe(sheets);
for (const [n, tab] of tabs.entries()) {
  tab.onclick = () => {
    if (!layout.phone) return open(tab);
    if (isOpen()) return page === n ? turn(false) : open(tab);
    sheets.scrollTo({ left: n * sheets.clientWidth, behavior: 'instant' });
    turn(true);
  };
  tab.onkeydown = (e) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = tabs[(n + by + tabs.length) % tabs.length];
    open(next);
    next.focus();
  };
}
mark();
const isOpen = () => document.body.classList.contains('sided');
let kept = '';
try { kept = localStorage.getItem(KEY) ?? ''; } catch { /* storage may be blocked */ }
turn(kept === 'open' && roomy.matches && !layout.phone);
button.onclick = () => turn(!isOpen());
pick('#sky').addEventListener('pointerdown', () => sidebar.yield());
// The keys move what has the focus here, not the journey.
side.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Escape' && find.value) { find.value = ''; find.dispatchEvent(new Event('input')); } else if (e.key === 'Escape') { turn(false); button.focus(); }
});
onLanguage(() => turn(isOpen()));
grip.onclick = () => turn(false);
pull(pane, () => layout.phone, () => turn(false));
addEventListener('resize', () => { if (pane.inert === isOpen() || side.inert === (isOpen() || layout.phone)) turn(isOpen()); });
// The sheet stands on the keyboard while something is typed.
for (const change of ['resize', 'scroll']) visualViewport?.addEventListener(change, () => side.style.setProperty('--keys', `${Math.max(0, innerHeight - visualViewport!.height - visualViewport!.offsetTop)}px`));

type Kind = Part | 'figures';
export interface Chapter { part: Kind; title: string; entries: (Entry & { under?: boolean })[] }

/** Everything that can be visited, by kind; one kind is open at a time. */
export function buildIndex(chapters: () => Chapter[], go: (key: string, part: Kind) => void) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
  let open: Kind | '' = '';
  /** Without accents, spaces and the like, so that they need not be typed. */
  const plain = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
  const fill = () => { kinds.replaceChildren(); index.replaceChildren(kinds, ...chapters().map(({ part, title, entries }) => {
    const box = make('div', 'chapter'), kind = make('button', 'kind'), head = make('button', 'head'), all = make('div', 'all');
    box.dataset.part = part;
    // Some of them show what is inside.
    const some = make('span', 'some'), seen = part === 'planets' ? entries.filter(({ key }) => ROW.includes(key)) : [entries.find(({ key }) => FACES.includes(key)) ?? entries[0]];
    some.append(...seen.map(({ color, ball, drawing }) => {
      const picture = make('i', drawing ? 'drawn' : '');
      if (drawing) picture.innerHTML = drawing;
      if (color) picture.style.setProperty('--c', color);
      if (ball) picture.style.setProperty('--ball', ballOf(ball));
      return picture;
    }));
    kind.append(some, make('b', '', title), make('small', '', String(entries.length)));
    kind.dataset.part = part;
    kind.onclick = () => { open = part; show(); };
    kinds.append(kind);
    head.append(sign('back'), make('b', '', title), make('small', '', String(entries.length)));
    all.append(...entries.map(({ key, name, detail, kind: sort = '', color, ball, under, drawing }, n) => {
      const at = linkTo(key), item: HTMLElement = make(at ? 'a' : 'button', under ? 'under' : ''), picture = make('i', drawing ? 'drawn' : '');
      if (drawing) picture.innerHTML = drawing;
      if (at) (item as HTMLAnchorElement).href = at;
      item.style.setProperty('--n', String(Math.min(n, 12)));
      item.dataset.key = key;
      item.dataset.name = plain(`${name} ${sort} ${key}`);
      if (color) picture.style.setProperty('--c', color);
      // Pictures of a closed kind are not fetched.
      if (ball) picture.dataset.ball = ballOf(ball);
      item.append(picture, make('span', '', name), make('small', '', detail));
      item.onclick = (e) => {
        // A new tab or window is the browser's business.
        if (at && (e.metaKey || e.ctrlKey || e.shiftKey)) return;
        e.preventDefault();
        go(key, part); sidebar.yield();
      };
      return item;
    }));
    box.append(head, all);
    head.onclick = () => { open = ''; show(); };
    return box;
  })); };
  const kinds = make('div', 'kinds');
  const show = () => {
    const wanted = plain(find.value);
    let any = false;
    side.classList.toggle('finding', !!wanted);
    kinds.hidden = !!wanted || !!open;
    for (const box of index.querySelectorAll<HTMLElement>('.chapter')) {
      const items = [...box.querySelectorAll<HTMLElement>('[data-key]')];
      let found = 0;
      for (const item of items) { item.hidden = !!wanted && !item.dataset.name!.includes(wanted); if (!item.hidden) found++; }
      const on = wanted ? found > 0 : box.dataset.part === open;
      box.hidden = !on;
      any ||= !!found;
      box.classList.toggle('open', on);
      if (on) for (const picture of box.querySelectorAll<HTMLElement>('[data-ball]')) { picture.style.setProperty('--ball', picture.dataset.ball!); delete picture.dataset.ball; }
    }
    none.hidden = any;
    index.parentElement!.scrollTop = 0;
  };
  find.oninput = show;
  clear.onclick = () => { find.value = ''; show(); find.focus(); };
  find.onkeydown = (e) => { if (e.key === 'Enter') index.querySelector<HTMLElement>('.open [data-key]:not([hidden])')?.click(); };
  fill(); show();
  onLanguage(() => { fill(); show(); });
}

/** What stands for a kind: the planets in a row, or one of its kind. */
const ROW = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'], FACES = ['webb', 'apollo11', 'm42', 'm51', 'Ori'];

let marked = '';
/** Marks where the journey is. */
export function markIndex(key: string) {
  const id = `${key} ${t.ui.title} ${index.childElementCount}`;
  if (id === marked) return;
  marked = id;
  for (const item of index.querySelectorAll<HTMLElement>('[data-key]')) item.ariaCurrent = String(item.dataset.key === key);
}
