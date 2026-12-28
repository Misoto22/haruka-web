import type { WebGLRenderer } from 'three';
import { again } from '../again';
import type { Card } from './card';

/** Set for the rest of the visit once wgpu has failed here. */
const FAILED = 'lightyears.webgl';
function giveUp() {
  try { sessionStorage.setItem(FAILED, '1'); } catch { return false; }
  // WebGL cannot have a canvas that WebGPU had.
  location.reload();
  return true;
}
/**
 * wgpu, where the browser can and has a graphics card for it; nothing where three.js draws with WebGL. `?webgl` and `?card` ask for one of them.
 * Safari takes long for the many large shaders of spacecraft and landings (`models`): a visit that begins with one stays with WebGL, which opens them no later than before.
 */
export async function cardFor(canvas: HTMLCanvasElement, place: string, models: boolean): Promise<Card | null> {
  const asked = new URLSearchParams(location.search);
  let coming: Promise<typeof import('./card')>;
  try {
    if (!navigator.gpu || asked.has('webgl') || sessionStorage.getItem(FAILED)) return null;
    if (models && navigator.vendor.startsWith('Apple') && !asked.has('card')) return null;
    // Most who have the one have the other, so it does not wait for the answer.
    coming = import('./card');
    coming.catch(() => {});
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter || (adapter.info?.isFallbackAdapter && !asked.has('card'))) return null;
  } catch { return null; }
  try {
    const card = await coming.then(({ Card }) => Card.open(canvas, place));
    void card.lost.then(() => again() || giveUp());
    return card;
  } catch (error) {
    console.warn('no wgpu here', error);
    // The page is about to begin again.
    if (giveUp()) await new Promise(() => {});
    return null;
  }
}

/** The card that stands in for the renderer of three.js, if it does; asked without loading it. */
export const cardOf = (renderer: WebGLRenderer): Card | null => ('pasting' in renderer ? (renderer as unknown as Card) : null);

/** Draws something that is done ahead or only once, and tells whether all of it was drawn: wgpu leaves out what is still being compiled. */
export function complete(renderer: WebGLRenderer, draw: () => void): boolean {
  const card = cardOf(renderer);
  if (card) return card.complete(draw);
  draw();
  return true;
}
