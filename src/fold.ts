import { onLanguage, t } from './i18n';
import { sign } from './icons';
import { pull } from './pull';
import { layout } from './theme';
import { pick } from './ui';

/**
 * On a phone the sky comes first: of a card only the name and a line or two are seen. A tap on them, or a swipe
 * upwards, unfolds the rest on a sheet of glass; a swipe downwards, or the sky, folds it again.
 */
const card = pick('#card'), sheet = card.querySelector<HTMLElement>('.sheet')!, button = card.querySelector<HTMLElement>('.fold')!, still = matchMedia('(prefers-reduced-motion: reduce)');
button.append(sign('back'));
const isOpen = () => document.body.classList.contains('opened');

export function fold(open: boolean) {
  if (open === isOpen() || (open && (!layout.phone || document.body.dataset.mode !== 'roam'))) return;
  const seen = () => new Map(([...card.children] as HTMLElement[]).filter((one) => one !== sheet && one.offsetHeight).map((one) => [one, one.getBoundingClientRect().top]));
  const before = seen();
  document.body.classList.toggle('opened', open);
  card.scrollTop = 0;
  say();
  if (still.matches) return;
  // What was there moves to its new place, the rest follows it.
  for (const [one, top] of seen()) {
    const was = before.get(one);
    one.animate([was === undefined ? { transform: 'translateY(36px)', opacity: 0 } : { transform: `translateY(${was - top}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }
}
function say() {
  button.ariaExpanded = String(isOpen());
  button.ariaLabel = isOpen() ? t.ui.close : t.ui.more;
}
onLanguage(say);
say();

new ResizeObserver(() => card.style.setProperty('--tall', `${card.offsetHeight}px`)).observe(card);
let from = 0;
card.addEventListener('touchstart', (e) => { from = e.touches[0].clientY; }, { passive: true });
card.addEventListener('touchmove', (e) => { if (!isOpen() && from - e.touches[0].clientY > 18) fold(true); }, { passive: true });
card.addEventListener('click', (e) => {
  const on = (e.target as Element).closest('a, button');
  if (on === button || (!on && !isOpen())) fold(!isOpen());
  // Something else is shown next.
  else if (on?.closest('.around, .actions, .seen') && !on.hasAttribute('data-stays')) fold(false);
});
pull(card, isOpen, () => fold(false));
pick('#sky').addEventListener('pointerdown', () => fold(false));
addEventListener('resize', () => { if (!layout.phone) fold(false); });
