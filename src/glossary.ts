import { language, onLanguage, t } from './i18n';
import { sourceLink } from './icons';

type Term = keyof typeof ARTICLES;
type Entry = { key: Term; name: string; text: string; also: string[] };

/** Every term, in the order of the page that lists them, with its article at Wikipedia in English, Chinese and Japanese. */
const ARTICLES = {
  constellation: ['Constellation', '星座', '星座'], ecliptic: ['Ecliptic', '黄道', '黄道'], au: ['Astronomical unit', '天文單位', '天文単位'], lightYear: ['Light-year', '光年', '光年'],
  luminosity: ['Luminosity', '光度', '光度 (天文学)'], spectrum: ['Stellar classification', '恒星分类', 'スペクトル分類'], dwarf: ['Dwarf planet', '矮行星', '準惑星'], asteroid: ['Asteroid', '小行星', '小惑星'],
  nebula: ['Nebula', '星云', '星雲'], remnant: ['Supernova', '超新星', '超新星'], globular: ['Globular cluster', '球狀星團', '球状星団'], blackHole: ['Black hole', '黑洞', 'ブラックホール'],
  localGroup: ['Local Group', '本星系群', '局所銀河群'], heliopause: ['Heliosphere', '太陽圈', '太陽圏'], oort: ['Oort cloud', '奥尔特云', 'オールトの雲'],
};
/** Which of the articles a language reads, and where; Chinese has one article in two scripts. */
const SHELVES = { en: [0, 'en.wikipedia.org/wiki'], 'zh-Hans': [1, 'zh.wikipedia.org/zh-cn'], 'zh-Hant': [1, 'zh.wikipedia.org/zh-tw'], ja: [2, 'ja.wikipedia.org/wiki'] } as const;
const more = (key: Term) => {
  const [column, shelf] = SHELVES[language];
  return sourceLink(t.ui.wikipedia, `https://${shelf}/${encodeURIComponent(ARTICLES[key][column].replaceAll(' ', '_'))}`);
};
const entries = (): Entry[] => (Object.keys(ARTICLES) as Term[]).map((key) => { const [name, text, ...also] = t.terms[key]; return { key, name, text, also }; });

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => Object.assign(document.createElement(tag), { textContent: text, className });
const dialog = document.querySelector<HTMLDialogElement>('#glossary')!, note = document.querySelector<HTMLElement>('#term')!;

let words = new Map<string, Entry>(), finder = /$^/g;
function learn() {
  words = new Map(entries().flatMap((entry) => [entry.name, ...entry.also].map((name) => [name.toLowerCase(), entry] as const)));
  const names = [...words.keys()].sort((a, b) => b.length - a.length).map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  finder = new RegExp(`(?<![A-Za-z])(?:${names.join('|')})(?![A-Za-z])`, 'gi');
}
learn();

/** Marks the terms in the texts of one box, each at its first place. */
export function marker(): (text: string) => (string | Node)[] {
  const seen = new Set<Entry>();
  return (text) => {
    const parts: (string | Node)[] = [];
    let from = 0;
    for (const { 0: found, index } of text.matchAll(finder)) {
      const entry = words.get(found.toLowerCase())!;
      if (seen.has(entry)) continue;
      seen.add(entry);
      const button = make('button', found, 'term');
      button.onclick = () => tell(button, entry);
      parts.push(text.slice(from, index), button);
      from = index + found.length;
    }
    return [...parts, text.slice(from)];
  };
}

/** A small note beside the word; it leaves by itself when something else is touched. */
function tell(from: HTMLElement, { key, name, text }: Entry) {
  note.replaceChildren(make('h3', name), make('p', text), more(key), Object.assign(make('button', t.ui.allTerms), { onclick: openGlossary }));
  note.showPopover();
  const at = from.getBoundingClientRect(), { offsetWidth: width, offsetHeight: height } = note, edge = 12;
  const below = at.bottom + edge + height < innerHeight;
  note.style.left = `${Math.max(edge, Math.min(at.left - 18, innerWidth - width - edge))}px`;
  note.style.top = `${below ? at.bottom + 8 : Math.max(edge, at.top - height - 8)}px`;
}

export function fill() {
  document.querySelector('#glossary dl')!.replaceChildren(...entries().flatMap(({ key, name, text }) => {
    const about = make('dd', text);
    about.append(more(key));
    return [make('dt', name), about];
  }));
}

export function openGlossary() {
  note.hidePopover();
  fill();
  dialog.showModal();
  document.querySelector('#glossary dl')!.scrollTop = 0;
}
document.querySelector<HTMLElement>('#words')!.onclick = openGlossary;
dialog.querySelector<HTMLElement>('.close')!.onclick = () => dialog.close();
dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
dialog.addEventListener('keydown', (e) => e.stopPropagation());
// Escape closes the note only, not what is chosen behind it.
addEventListener('keydown', (e) => { if (e.key === 'Escape' && note.matches(':popover-open')) { e.stopImmediatePropagation(); e.preventDefault(); note.hidePopover(); } }, { capture: true });
onLanguage(() => { learn(); note.hidePopover(); if (dialog.open) fill(); });
