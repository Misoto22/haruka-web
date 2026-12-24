import { clamp } from './curves';

/**
 * Lets a row of buttons be dragged. Where not all of it fits, it moves along and glides on; where it does,
 * the button under the finger lights up, and letting go chooses it. Two fingers on a trackpad do the same.
 */
const GLIDE = 0.94, REST = 260;
export function slide(row: HTMLElement) {
  let from: { id: number; x: number; scroll: number } | null = null, moved = false, speed = 0, last = 0, under: HTMLElement | null = null, frame = 0, timer = 0, at: number | null = null;
  const long = () => row.scrollWidth > row.clientWidth + 2;
  const across = () => getComputedStyle(row).display === 'flex';
  const middle = (node: Element) => { const box = node.getBoundingClientRect(); return box.left + box.width / 2; };
  const light = (node: HTMLElement | null) => { if (node === under) return; under?.classList.remove('under'); under = node; node?.classList.add('under'); };
  const nearest = (x: number) => ([...row.children] as HTMLElement[]).filter((node) => node instanceof HTMLButtonElement).reduce<HTMLElement | null>((best, node) => (!best || Math.abs(middle(node) - x) < Math.abs(middle(best) - x) ? node : best), null);
  const choose = () => { const node = under; light(null); at = null; if (node && !['aria-current', 'aria-pressed'].some((name) => node.getAttribute(name) === 'true')) node.click(); };
  const glide = () => {
    speed *= GLIDE;
    row.scrollLeft -= speed;
    if (Math.abs(speed) > 0.3) frame = requestAnimationFrame(glide);
  };
  // A finger moves a long row by itself; a short one would only be tugged at.
  const settle = () => { row.style.touchAction = across() && !long() ? 'none' : ''; };
  new ResizeObserver(settle).observe(row);
  new MutationObserver(settle).observe(row, { childList: true });
  row.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(frame);
    moved = false;
    if (!across() || e.button || (long() && e.pointerType === 'touch')) return;
    from = { id: e.pointerId, x: e.clientX, scroll: row.scrollLeft };
    last = e.clientX; speed = 0;
  });
  row.addEventListener('pointermove', (e) => {
    if (!from || e.pointerId !== from.id) return;
    if (!moved && Math.abs(e.clientX - from.x) < 6) return;
    if (!moved) { moved = true; row.setPointerCapture(e.pointerId); row.classList.add('sliding'); }
    if (long()) { row.scrollLeft = from.scroll - (e.clientX - from.x); speed = speed * 0.5 + (e.clientX - last) * 0.5; } else light(nearest(e.clientX));
    last = e.clientX;
  });
  const end = (e: PointerEvent) => {
    if (!from || e.pointerId !== from.id) return;
    from = null;
    row.classList.remove('sliding');
    if (!moved) return;
    if (long()) glide(); else if (e.type === 'pointerup') { choose(); moved = false; } else light(null);
    // The click that follows a drag belongs to the drag.
    setTimeout(() => { moved = false; });
  };
  row.addEventListener('pointerup', end);
  row.addEventListener('pointercancel', end);
  row.addEventListener('click', (e) => { if (moved && e.isTrusted) { e.stopPropagation(); e.preventDefault(); } }, true);
  row.addEventListener('dragstart', (e) => e.preventDefault());
  row.addEventListener('wheel', (e) => {
    if (e.ctrlKey || !across()) return;
    e.preventDefault();
    const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (long()) { row.scrollLeft += by; return; }
    const now = row.querySelector('[aria-current=true], [aria-pressed=true]') ?? row.firstElementChild, box = row.getBoundingClientRect();
    if (!now) return;
    at = clamp(((at ?? middle(now)) + by * 0.6 - box.left) / box.width) * box.width + box.left;
    light(nearest(at));
    clearTimeout(timer);
    timer = window.setTimeout(choose, REST);
  }, { passive: false });
}
