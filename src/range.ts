import { clamp } from './curves';

/**
 * Lets a slider follow the pointer from wherever it is pressed, however far the pointer strays from the line.
 * A browser's own slider lets go as soon as a finger moves up or down, and some take hold only of the knob.
 */
export function drag(input: HTMLInputElement) {
  const least = Number(input.min), most = Number(input.max);
  let held: number | null = null;
  const put = (value: number) => {
    const before = input.value;
    // The browser rounds it to a step.
    input.value = String(clamp(value, least, most));
    if (input.value !== before) input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const follow = (e: PointerEvent) => { const box = input.getBoundingClientRect(); put(least + ((e.clientX - box.left) / box.width) * (most - least)); };
  // The browser's own dragging would do the same once more.
  for (const type of ['mousedown', 'touchstart']) input.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  input.addEventListener('pointerdown', (e) => {
    if (e.button || held !== null) return;
    held = e.pointerId;
    input.setPointerCapture(held);
    input.focus({ preventScroll: true });
    follow(e);
  });
  input.addEventListener('pointermove', (e) => { if (e.pointerId === held) follow(e); });
  for (const type of ['pointerup', 'pointercancel'] as const) input.addEventListener(type, (e) => {
    if (e.pointerId !== held) return;
    held = null;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

/** Two fingers on a trackpad, or a wheel, move it as well: to the right or upwards for more. A page follows the fingers, so that it counts a move to the left as going right. */
export function wheel(input: HTMLInputElement) {
  const PIXELS = 400;
  let value = 0, timer = 0;
  input.addEventListener('wheel', (e) => {
    if (e.ctrlKey) return;
    e.preventDefault();
    // Small movements add up between the steps.
    if (!timer) value = Number(input.value);
    clearTimeout(timer);
    timer = window.setTimeout(() => { timer = 0; }, 300);
    value = clamp(value + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? -e.deltaX : e.deltaY) / PIXELS, Number(input.min), Number(input.max));
    input.value = String(value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, { passive: false });
}
