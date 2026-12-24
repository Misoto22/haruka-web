/**
 * The glass of iOS itself, in the app for the iPad and the iPhone. It bends only what lies in a view below it,
 * so the sky is drawn in a page of its own at the very bottom (`Sky` in `native/Pad/App.swift`), the system's
 * panes lie over that, and this page with its words and buttons on top lets both through.
 */
interface Bridge { postMessage(panes: unknown): void }
const bridge = (window as { webkit?: { messageHandlers?: { glass?: Bridge } } }).webkit?.messageHandlers?.glass;

/** The canvas to draw on: a new one in the page below, or the given one where there is no such glass. */
export function pageBelow(canvas: HTMLCanvasElement) {
  const below = bridge && window.open('', 'sky');
  if (!below) return canvas;
  document.documentElement.classList.add('system');
  const drawn = below.document.createElement('canvas');
  below.document.documentElement.style.background = '#000';
  below.document.head.append(Object.assign(below.document.createElement('meta'), { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' }));
  below.document.body.style.cssText = 'margin: 0; overflow: hidden';
  drawn.style.cssText = 'display: block; width: 100vw; height: 100vh';
  below.document.body.replaceChildren(drawn);
  // The shade behind the words belongs under the glass too: the same rules and states draw it there.
  for (const rules of document.querySelectorAll('link[rel=stylesheet], style')) below.document.head.append(below.document.importNode(rules, true));
  const follow = () => {
    below.document.body.className = document.body.className;
    below.document.body.dataset.mode = document.body.dataset.mode ?? '';
  };
  new MutationObserver(follow).observe(document.body, { attributeFilter: ['class', 'data-mode'] });
  follow();
  return drawn;
}

/** Panes over the sky, and what is made of glass inside of them. */
const PANES = '#tour, #card .sheet, #card .actions button, #route .play, #side .bar, #side .pane';
const INSIDE = '.drop, .search, .kind, #layers [role=switch], .player button.play, .albums [aria-current=true], #tongue .glide, .pages button';

export class SystemGlass {
  private sent = '';
  private readonly names = new WeakMap<Element, string>();
  private named = 0;
  private name(on: HTMLElement) {
    // A button of the card is another one for each body, in the same place.
    if (on.closest('#card .actions')) return `action${[...on.parentElement!.children].indexOf(on)}`;
    if (!this.names.has(on)) this.names.set(on, `pane${this.named++}`);
    return this.names.get(on)!;
  }

  /** Tells the app where the panes are, whenever that has changed. */
  draw() {
    const panes = [...document.querySelectorAll<HTMLElement>(`${PANES}, #side :is(${INSIDE})`)].flatMap((on) => {
      const box = on.getBoundingClientRect(), holder = on.parentElement!.closest<HTMLElement>('.bar, .pane') ?? (on.closest('.opened .actions') && document.querySelector<HTMLElement>('#card .sheet')), around = holder?.getBoundingClientRect();
      // The other pages of the menu wait beside it.
      if (around && (box.right <= around.left || box.left >= around.right || box.bottom <= around.top || box.top >= around.bottom)) return [];
      if (box.width < 2 || !on.checkVisibility({ visibilityProperty: true })) return [];
      let shown = 1;
      for (let one: HTMLElement | null = on; one && one !== document.body; one = one.parentElement) shown *= Number(getComputedStyle(one).opacity);
      const round = Math.min(parseFloat(getComputedStyle(on).borderTopLeftRadius) || 0, box.width / 2, box.height / 2);
      const lit = on.matches('.drop, [aria-checked=true], [aria-current=true]');
      return [{ id: this.name(on), holder: holder && this.name(holder), lit, x: box.x, y: box.y, width: box.width, height: box.height, round, shown: shown > 0.5 }];
    });
    const now = JSON.stringify(panes);
    if (now === this.sent) return;
    this.sent = now;
    bridge!.postMessage(panes);
  }
}
