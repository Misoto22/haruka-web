import { pathOf, PREFIX, read, stopOf, titleIn } from './address';
import { inApp } from './apps';
import { count } from './count';
import { language, onLanguage, speak, t, type Language } from './i18n';

/** Keeps the address of the page in step with what is looked at, so that it can be shared, and the way back leads to the last stop. */
const BASE = import.meta.env.BASE_URL, FIRST = 'earth';
const here = () => read(location.pathname.slice(BASE.length));
/** What the address asked for. The first page opens with the Earth, but keeps its own address until somebody leaves. */
export const asked = inApp ? null : here().key;
let at: string | null = asked, seen = asked ?? FIRST;
/** Where the way back leads, until the journey has set off. */
let awaited: { key: string; until: number } | null = null;
const moved: (() => void)[] = [];
/** Runs `run` now, and again whenever the address of the page changes. */
export const onPlace = (run: () => void) => { moved.push(run); run(); };

const write = () => {
  document.title = titleIn(t, at);
  moved.forEach((run) => run());
  const path = BASE + pathOf(language, at);
  return path === location.pathname ? null : path + location.search + location.hash;
};
function settle() {
  if (inApp) return;
  const path = write();
  if (path) history.replaceState(null, '', path);
}
settle();
onLanguage(settle);

/** Called for every picture. */
export function follow(key: string) {
  if (inApp || key === seen) { awaited = null; return; }
  if (awaited && performance.now() < awaited.until && key !== awaited.key) return;
  awaited = null;
  seen = key;
  count('place', key);
  // A star has no page of its own.
  at = stopOf(key) ? key : null;
  const path = write();
  if (path) history.pushState(null, '', path);
}

export function onReturn(go: (key: string) => void) {
  if (inApp) return;
  addEventListener('popstate', () => {
    const { code, key } = here();
    at = key;
    const last = seen;
    seen = key ?? FIRST;
    awaited = { key: seen, until: performance.now() + 6_000 };
    if ((code ?? 'en') !== language) speak(code ?? 'en'); else write();
    if (seen !== last) go(seen);
  });
}
/** A place that can also be opened in a new tab. */
export const linkTo = (key: string) => (inApp || !stopOf(key) ? null : BASE + pathOf(language, key));
/** The place that is looked at, in another language. */
export const linkIn = (code: Language) => (inApp ? null : BASE + pathOf(code, at));
/** The page about this site, in the language that is spoken. */
export const storyLink = () => `${BASE}${PREFIX[language]}about/`;
/** The first page, in the language that is spoken. */
export const homeLink = () => BASE + pathOf(language, null);
