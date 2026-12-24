/** Lets a sheet at the lower edge be pulled down with a finger, from anywhere on it that is not scrolled itself. */
export function pull(sheet: HTMLElement, able: () => boolean, close: () => void) {
  let from: { x: number; y: number; at: number; scroll: HTMLElement | null } | null = null, by = 0, held = false;
  sheet.addEventListener('touchstart', (e) => {
    const on = e.target as HTMLElement, { clientX: x, clientY: y } = e.touches[0];
    from = able() && e.touches.length === 1 && !(on instanceof HTMLInputElement) ? { x, y, at: e.timeStamp, scroll: on.closest<HTMLElement>('.scroll, #card') } : null;
    by = 0;
    held = false;
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (!from) return;
    const across = Math.abs(e.touches[0].clientX - from.x), down = e.touches[0].clientY - from.y;
    if (!held) {
      if (Math.max(across, Math.abs(down)) < 6) return;
      if (down < across || (from.scroll?.scrollTop ?? 0) > 0) { from = null; return; }
      held = true;
      sheet.style.transition = 'none';
    }
    e.preventDefault();
    by = Math.max(0, down);
    sheet.style.translate = `0 ${by}px`;
  }, { passive: false });
  const end = (e: TouchEvent) => {
    if (held && from && (by > 90 || by / (e.timeStamp - from.at) > 0.5)) close();
    if (held) { sheet.style.transition = ''; sheet.style.translate = ''; }
    from = null;
    held = false;
  };
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
}
