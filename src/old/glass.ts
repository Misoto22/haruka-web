/** Called once for each picture, so it also counts them for `gauge.ts`. */
export const drawn = { count: 0 };

/** In place of `src/glass.ts`: copying the whole picture for the glass takes such a graphics card longer than drawing it. `old.css` gives the panes a plain ground. */
export class Glass {
  constructor(_panes: unknown) {}
  draw(_renderer: unknown) { drawn.count++; }
}
