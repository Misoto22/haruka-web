import { inApp } from './apps';
import { count } from './count';
import { language, onLanguage, t, type Language } from './i18n';
import { isTold, type Stories, type Told } from './stories/types';

/** Each language comes when somebody reads in it. The build writes the same words into the page of the place (`scripts/pages.mjs`). */
const SHELVES: Record<Language, () => Promise<{ stories: Stories }>> = {
  en: () => import('./stories/en'), 'zh-Hans': () => import('./stories/zh'), 'zh-Hant': () => import('./stories/zh-Hant'), ja: () => import('./stories/ja'),
};
const dialog = document.querySelector<HTMLDialogElement>('#reading')!, list = dialog.querySelector('dl')!, heading = dialog.querySelector('h2')!;
let shown: { key: Told; name: () => string } | null = null;

const make = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text });
async function fill() {
  const wanted = shown!, spoken = language, { stories } = await SHELVES[spoken]();
  // Something else may have been asked for since.
  if (shown !== wanted || language !== spoken) return false;
  heading.textContent = wanted.name();
  list.replaceChildren(...stories[wanted.key].flatMap(([question, answer]) => [make('dt', question), make('dd', answer)]));
  return true;
}
async function open(key: Told, name: () => string) {
  shown = { key, name };
  count('use', 'reading');
  if (!await fill() || dialog.open) return;
  dialog.showModal();
  list.scrollTop = 0;
}

/** The button of a card that has more to tell. In the apps the card is their own, and nothing could be laid over it. */
export const readOn = (key: string, name: () => string): [string, () => void, true][] => (isTold(key) && !inApp ? [[t.ui.readOn, () => void open(key, name), true]] : []);

dialog.querySelector<HTMLElement>('.close')!.onclick = () => dialog.close();
dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
dialog.addEventListener('keydown', (e) => e.stopPropagation());
onLanguage(() => { if (dialog.open) void fill(); });
