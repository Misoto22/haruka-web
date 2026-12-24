import { clamp } from './curves';
import { onLanguage, t } from './i18n';
import { pick } from './ui';

/** Whatever was seen once stays on the device; here all the rest can be fetched as well, and the page installed. */
type Files = Record<string, [hash: string, bytes: number, first: number]>;
type Ask = Event & { prompt: () => Promise<unknown> };
const host = pick('#keep'), all = pick('#keep .all'), install = pick('#keep .install');
let files: Files | null = null, have = 0, total = 0, running = false, failed = false, ask: Ask | null = null;
const inMega = (bytes: number) => Math.round(bytes / 1e6);

function show() {
  const done = total > 0 && have >= total;
  all.textContent = failed ? t.offline.failed : done ? t.offline.done : running ? t.offline.part(inMega(have), inMega(total)) : t.offline.all(inMega(total - have));
  all.style.setProperty('--at', String(total ? clamp(have / total) : 0));
  all.toggleAttribute('disabled', done);
  all.ariaBusy = String(running);
  install.textContent = t.offline.install;
  install.hidden = !ask;
}

async function count() {
  const keys = new Set((await (await caches.open('lightyears')).keys()).map(({ url }) => url.split('?').at(-1)));
  have = Object.values(files!).reduce((sum, [hash, bytes]) => sum + (keys.has(hash) ? bytes : 0), 0);
  return Object.entries(files!).filter(([, [hash]]) => !keys.has(hash));
}

async function fetchAll() {
  if (running || !files) return;
  running = true; failed = false;
  show();
  // Asks the browser not to throw it away when room gets short.
  void navigator.storage?.persist?.();
  const left = await count();
  const work = async () => {
    for (let next = left.pop(); next; next = left.pop()) {
      const [name, [, bytes]] = next, answer = await fetch(import.meta.env.BASE_URL + name);
      if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
      await answer.arrayBuffer();
      have += bytes;
      show();
    }
  };
  try { await Promise.all([work(), work(), work(), work()]); } catch (error) { failed = true; left.length = 0; console.warn('not everything was kept', error); }
  running = false;
  if (!failed) await new Promise((then) => setTimeout(then, 500));
  await count();
  show();
}

addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e as Ask; show(); });
addEventListener('appinstalled', () => { ask = null; show(); });

export async function keepOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
    await navigator.serviceWorker.ready;
    files = (await (await fetch(`${import.meta.env.BASE_URL}files.json`)).json()) as Files;
  } catch (error) { console.warn('cannot be kept offline', error); return; }
  total = Object.values(files).reduce((sum, [, bytes]) => sum + bytes, 0);
  await count();
  host.hidden = false;
  all.onclick = () => void fetchAll();
  install.onclick = () => void ask?.prompt();
  onLanguage(show);
  show();
}
