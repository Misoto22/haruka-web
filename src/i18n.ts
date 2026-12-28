import { read } from './address';
import { spanWords, type Shot } from './seen';
import { en } from './locales/en';
import { ja } from './locales/ja';
import type { Words } from './locales/types';
import { zh } from './locales/zh';
import { zhHant } from './locales/zh-Hant';

/** Code, own name, short name for narrow screens. The first is the default. */
export const LANGUAGES = [
  ['en', 'English', 'EN'], ['zh-Hans', '简体中文', '简'], ['zh-Hant', '繁體中文', '繁'], ['ja', '日本語', '日'],
] as const;
export type Language = (typeof LANGUAGES)[number][0];

const WORDS: Record<Language, Words> = { 'zh-Hans': zh, 'zh-Hant': zhHant, en, ja };
const KEY = 'lightyears.language';
const listeners: (() => void)[] = [];

function first(): Language {
  // In an app the system says which.
  const { haruka } = window as { haruka?: string };
  if (haruka) return haruka in WORDS ? haruka as Language : LANGUAGES[0][0];
  // An address may name one.
  const { code } = read(location.pathname.slice(import.meta.env.BASE_URL.length));
  if (code) return code;
  let kept: string | null = null;
  try { kept = localStorage.getItem(KEY); } catch { /* storage may be blocked */ }
  if (kept && kept in WORDS) return kept as Language;
  return LANGUAGES[0][0];
}

export let language = first();
/** The words of the current language. Read it when needed; never keep a part of it. */
export let t = WORDS[language];

const touch = matchMedia('(pointer: coarse)');
function dress() {
  document.documentElement.lang = language;
  type Key = keyof Words['ui'];
  for (const node of document.querySelectorAll<HTMLElement>('[data-t]')) node.textContent = t.ui[(touch.matches && node.dataset.tTouch ? node.dataset.tTouch : node.dataset.t) as Key];
  for (const node of document.querySelectorAll<HTMLElement>('[data-t-label]')) node.ariaLabel = t.ui[node.dataset.tLabel as Key];
  for (const node of document.querySelectorAll<HTMLInputElement>('[data-t-hint]')) node.placeholder = t.ui[node.dataset.tHint as Key];
}
dress();

export function speak(next: Language) {
  language = next;
  t = WORDS[next];
  try { localStorage.setItem(KEY, next); } catch { /* lasts until the page closes */ }
  dress();
  listeners.forEach((run) => run());
}

export const onLanguage = (run: () => void) => { listeners.push(run); };

/** What `run` gives in each language. The current one stays; `run` must not change anything. */
export function inEvery<T>(run: (code: Language) => T): T[] {
  const now = language;
  try { return LANGUAGES.map(([code]) => { language = code; t = WORDS[code]; return run(code); }); } finally { language = now; t = WORDS[now]; }
}

const steady: [node: HTMLElement, words: () => string[]][] = [];
/** Keeps the room of the longest of its words, so that nothing moves when they change. Each language has its own: with room for a longer one, words would stand unevenly. */
export function hold(node: HTMLElement, words: () => string[]) {
  steady.push([node, words]);
  // It can be measured once it is on the screen.
  let seen = false;
  new ResizeObserver(() => { const now = node.offsetWidth > 0; if (now && !seen) reserve(steady.find(([other]) => other === node)!); seen = now; }).observe(node);
}
function reserve([node, words]: (typeof steady)[number]) {
  const kept = [...node.childNodes];
  node.style.minWidth = '';
  const width = Math.max(...words().map((text) => { node.textContent = text; return node.offsetWidth; }));
  node.replaceChildren(...kept);
  if (width) node.style.minWidth = `${width}px`;
}
addEventListener('resize', () => steady.forEach(reserve));
onLanguage(() => steady.forEach(reserve));

/** British dates, as the English words are. */
const region = () => (language === 'en' ? 'en-GB' : language);
/** Parts of a day (`1990-01-31`) in the current language, in its order. */
export const dayParts = (day: string, options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }) =>
  new Intl.DateTimeFormat(region(), { timeZone: 'UTC', ...options }).formatToParts(new Date(`${day}T00:00Z`));
export const spanOf = (shot: Shot) => spanWords(shot, region());
export const dayWords = (day: string, options?: Intl.DateTimeFormatOptions) => dayParts(day, options).map((p) => p.value).join('');
