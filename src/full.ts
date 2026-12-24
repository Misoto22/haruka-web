import { t } from './i18n';
import { sign } from './icons';
import { pick } from './ui';

/** The whole screen for the sky: the browser goes away, and after a while of quiet the words do too, but for the story of a flight. */
const QUIET = 4_000;
type Old = { webkitRequestFullscreen?: () => void; webkitExitFullscreen?: () => void; webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean };
const page = document.documentElement as HTMLElement & Old, file = document as Document & Old, button = pick('#full');
const isFull = () => !!(document.fullscreenElement ?? file.webkitFullscreenElement);

export function toggleFull() {
  if (isFull()) { if (document.exitFullscreen) void document.exitFullscreen(); else file.webkitExitFullscreen?.(); return; }
  if (page.requestFullscreen) page.requestFullscreen({ navigationUI: 'hide' }).catch((error: unknown) => console.warn('no full screen', error));
  else page.webkitRequestFullscreen?.();
}

let timer = 0;
function wake() {
  document.body.classList.remove('quiet');
  clearTimeout(timer);
  // Whoever reads a list or has reached a button with the keyboard still needs it.
  if (isFull()) timer = window.setTimeout(() => { if (!document.querySelector('dialog[open], .sided #side, :focus-visible:not(canvas)')) document.body.classList.add('quiet'); }, QUIET);
}
function show() {
  button.replaceChildren(sign(isFull() ? 'window' : 'full'));
  button.ariaLabel = button.title = isFull() ? t.ui.leaveFull : t.ui.full;
  wake();
}
export function watchFull() {
  button.hidden = !(document.fullscreenEnabled || file.webkitFullscreenEnabled);
  button.onclick = toggleFull;
  for (const kind of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(kind, show);
  for (const kind of ['pointermove', 'pointerdown', 'wheel', 'keydown']) addEventListener(kind, wake, { passive: true });
  show();
}
