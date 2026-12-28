/** What the program and three.js use and Chromium 63 does not have yet. Only as much of each as is needed here. */
import { Gunzip } from 'three/examples/jsm/libs/fflate.module.js';
import { START } from './pace';

type Any = Record<string, unknown>;
/** Adds what is missing, and leaves alone what is there. */
function add(to: object, all: Any) {
  for (const [name, value] of Object.entries(all)) if (!(name in to)) Object.defineProperty(to, name, { value, configurable: true, writable: true });
}

add(window, { globalThis: window, queueMicrotask: (run: () => void) => void Promise.resolve().then(run) });

// --- lists and words ---
const at = function (this: ArrayLike<unknown>, n: number) { return this[n < 0 ? this.length + n : n]; };
function flat(list: unknown[], depth = 1): unknown[] {
  return list.reduce<unknown[]>((all, one) => { if (depth > 0 && Array.isArray(one)) all.push(...flat(one, depth - 1)); else all.push(one); return all; }, []);
}
add(Array.prototype, {
  at,
  flat(this: unknown[], depth?: number) { return flat(this, depth); },
  flatMap(this: unknown[], run: (one: unknown, n: number, all: unknown[]) => unknown, self?: unknown) { return flat(this.map(run, self)); },
});
/** More than ten that are equal lost their order there, and the planets have to come before their moons. */
if (Array.from({ length: 600 }, (_, n) => n).sort((a, b) => (a % 3) - (b % 3)).some((n, i, all) => i > 0 && all[i - 1] % 3 === n % 3 && all[i - 1] > n)) {
  const sort = Array.prototype.sort as (this: unknown[], by: (a: [unknown, number], b: [unknown, number]) => number) => [unknown, number][];
  Array.prototype.sort = function (this: unknown[], by: (a: unknown, b: unknown) => number = (a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0)) {
    const sorted = sort.call(this.map((one, n) => [one, n]), ([a, m], [b, n]) => (a === undefined || b === undefined ? Number(a === undefined) - Number(b === undefined) : by(a, b)) || m - n);
    sorted.forEach(([one], n) => { this[n] = one; });
    return this;
  };
}
add(Object.getPrototypeOf(Int8Array.prototype) as object, { at });
add(String.prototype, {
  at,
  replaceAll(this: string, from: string | RegExp, to: string) { return typeof from === 'string' ? this.split(from).join(to) : this.replace(from, to); },
  * matchAll(this: string, finder: RegExp) {
    const own = new RegExp(finder.source, finder.flags);
    for (let found = own.exec(this); found; found = own.exec(this)) { if (!found[0]) own.lastIndex++; yield found; }
  },
});
add(Object, { fromEntries: (all: Iterable<[string, unknown]>) => { const made: Any = {}; for (const [name, value] of all) made[name] = value; return made; } });
add(Promise, {
  allSettled: (all: Iterable<unknown>) => Promise.all([...all].map((one) => Promise.resolve(one).then((value) => ({ status: 'fulfilled', value }), (reason: unknown) => ({ status: 'rejected', reason })))),
});
add(Promise.prototype, {
  finally(this: Promise<unknown>, run: () => unknown) { return this.then((value) => Promise.resolve(run()).then(() => value), (error: unknown) => Promise.resolve(run()).then(() => { throw error; })); },
});
/** Without it a little memory stays taken. */
add(window, { FinalizationRegistry: class { register() {} unregister() {} }, WeakRef: class { constructor(private readonly one: object) {} deref() { return this.one; } } });
add(Intl, { DisplayNames: class { of(code: string) { return code; } } });
add(Intl.DateTimeFormat.prototype, { formatRange(this: Intl.DateTimeFormat, from: Date, to: Date) { const [a, b] = [this.format(from), this.format(to)]; return a === b ? a : `${a} – ${b}`; } });

// --- streams ---
/** What comes in goes through `turn`, which passes on what it makes of it. */
function through(turn: (part: Uint8Array, last: boolean, on: (made: Uint8Array) => void) => void) {
  let to: ReadableStreamDefaultController<Uint8Array>;
  const readable = new ReadableStream<Uint8Array>({ start(controller) { to = controller; } }), on = (made: Uint8Array) => to.enqueue(made);
  const guarded = (run: () => void) => { try { run(); } catch (error) { to.error(error); throw error; } };
  return {
    readable,
    writable: new WritableStream<Uint8Array>({
      write(part) { guarded(() => turn(part, false, on)); }, close() { guarded(() => { turn(new Uint8Array(0), true, on); to.close(); }); }, abort(error) { to.error(error); },
    }),
  };
}
add(window, {
  DecompressionStream: class {
    constructor() {
      let pass: (made: Uint8Array) => void;
      const gunzip = new Gunzip((made: Uint8Array) => { if (made.length) pass(made); });
      return through((part, last, on) => { pass = on; gunzip.push(part, last); });
    }
  },
  TransformStream: class {
    constructor({ transform }: { transform: (part: Uint8Array, to: { enqueue: (made: Uint8Array) => void }) => void }) { return through((part, last, enqueue) => { if (!last) transform(part, { enqueue }); }); }
  },
});
/** Loaders ask for one; a request cannot be ended there. `AbortSignal.timeout` stays missing: `src/live.ts` then keeps the orbits it came with instead of waiting for a slow answer. */
add(window, {
  AbortController: class {
    readonly signal = Object.assign(document.createDocumentFragment(), { aborted: false });
    abort() { this.signal.aborted = true; this.signal.dispatchEvent(new Event('abort')); }
  },
  AbortSignal: { any: ([first]: unknown[]) => first },
});

// --- the page ---
const nodes = (all: (Node | string)[]) => { const box = document.createDocumentFragment(); box.append(...all); return box; };
for (const kind of [Element, Document, DocumentFragment]) add(kind.prototype, { replaceChildren(this: Element, ...all: (Node | string)[]) { const box = nodes(all); while (this.firstChild) this.firstChild.remove(); this.append(box); } });
add(Element.prototype, {
  toggleAttribute(this: Element, name: string, on = !this.hasAttribute(name)) { if (on) this.setAttribute(name, ''); else this.removeAttribute(name); return on; },
  checkVisibility(this: Element, { opacityProperty = false, visibilityProperty = false } = {}) {
    if (!this.getClientRects().length) return false;
    if (visibilityProperty && getComputedStyle(this).visibility !== 'visible') return false;
    if (opacityProperty) for (let one: Element | null = this; one; one = one.parentElement) if (getComputedStyle(one).opacity === '0') return false;
    return true;
  },
});
/** Properties that stand for an attribute; the style sheet looks at the attributes. */
for (const name of ['Label', 'Current', 'Busy', 'Expanded', 'Selected', 'Checked', 'Pressed', 'ValueText', 'ValueNow', 'Hidden']) {
  const attribute = `aria-${name.toLowerCase()}`;
  if (!(`aria${name}` in Element.prototype)) Object.defineProperty(Element.prototype, `aria${name}`, {
    configurable: true, get(this: Element) { return this.getAttribute(attribute); },
    set(this: Element, value: string | null) { if (value === null) this.removeAttribute(attribute); else this.setAttribute(attribute, value); },
  });
}
if (!('inert' in HTMLElement.prototype)) Object.defineProperty(HTMLElement.prototype, 'inert', {
  configurable: true, get(this: HTMLElement) { return this.hasAttribute('inert'); }, set(this: HTMLElement, on: boolean) { this.toggleAttribute('inert', on); },
});
if (!('showPopover' in HTMLElement.prototype)) {
  const OPEN = 'popover-open', matches = Element.prototype.matches as (this: Element, what: string) => boolean;
  add(HTMLElement.prototype, {
    showPopover(this: HTMLElement) { this.classList.add(OPEN); }, hidePopover(this: HTMLElement) { this.classList.remove(OPEN); },
  });
  Element.prototype.matches = function (this: Element, what: string) { return matches.call(this, what.replace(':popover-open', `.${OPEN}`)); } as typeof Element.prototype.matches;
  addEventListener('pointerdown', ({ target }) => { for (const one of document.querySelectorAll<HTMLElement>(`[popover].${OPEN}`)) if (!one.contains(target as Node)) one.hidePopover(); }, { capture: true });
}
addEventListener('keydown', () => document.documentElement.classList.add('keys'), { capture: true });
addEventListener('pointerdown', () => document.documentElement.classList.remove('keys'), { capture: true });
if (!('translate' in document.documentElement.style)) Object.defineProperty(CSSStyleDeclaration.prototype, 'translate', {
  configurable: true, get(this: CSSStyleDeclaration) { return this.transform; }, set(this: CSSStyleDeclaration, to: string) { this.transform = to && `translate(${to.trim().split(/\s+/).join(', ')})`; },
});
/** Scrolling at once is called `auto` there. */
const scrollTo = Element.prototype.scrollTo as (this: Element, ...all: unknown[]) => void;
Element.prototype.scrollTo = function (this: Element, to?: ScrollToOptions | number, y?: number) {
  if (typeof to === 'object') scrollTo.call(this, to.behavior === 'instant' ? { ...to, behavior: 'auto' } : to); else scrollTo.call(this, to, y);
};
/** An animation says only where it begins or ends; there it has to say both. */
let partial = true;
try { document.createElement('i').animate([{ opacity: 0 }, {}], 1).cancel(); } catch { partial = false; }
if (!partial) {
  const animate = Element.prototype.animate as (this: Element, frames: Keyframe[], options?: number | KeyframeAnimationOptions) => Animation;
  Element.prototype.animate = function (this: Element, frames: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) {
    const all = Array.isArray(frames) ? frames : [{}, frames as Keyframe], now = getComputedStyle(this) as unknown as Record<string, string>;
    const whole = Object.assign({}, ...all.flatMap(Object.keys).map((name) => ({ [name]: now[name] }))) as Keyframe;
    return animate.call(this, all.map((one) => ({ ...whole, ...one })), options);
  };
}
add(window, {
  /** Looks a few times a second whether a size has changed: asking makes the browser lay out the page. */
  ResizeObserver: class {
    private readonly seen = new Map<Element, string>();
    constructor(private readonly told: (all: unknown[]) => void) { setInterval(() => { this.look(); }, 250); }
    observe(on: Element) { this.seen.set(on, ''); requestAnimationFrame(() => { this.look(); }); }
    unobserve(on: Element) { this.seen.delete(on); }
    disconnect() { this.seen.clear(); }
    private look() {
      const changed: unknown[] = [];
      this.seen.forEach((was, target) => {
        const { offsetWidth: width, offsetHeight: height } = target as HTMLElement, size = `${width} ${height}`;
        if (size !== was) { this.seen.set(target, size); changed.push({ target, contentRect: { width, height } }); }
      });
      if (changed.length) this.told(changed);
    }
  },
});

/** Nothing can be written there into a texture with fixed storage whose colours are kept as sRGB; into one whose sizes are laid out one by one it can. */
if (window.WebGL2RenderingContext) {
  const { prototype } = WebGL2RenderingContext, { texStorage2D } = prototype;
  prototype.texStorage2D = function (this: WebGL2RenderingContext, target, levels, format, width, height) {
    if (format !== this.SRGB8_ALPHA8 || target !== this.TEXTURE_2D) { texStorage2D.call(this, target, levels, format, width, height); return; }
    for (let n = 0; n < levels; n++) this.texImage2D(target, n, format, Math.max(1, width >> n), Math.max(1, height >> n), 0, this.RGBA, this.UNSIGNED_BYTE, null);
    this.texParameteri(target, this.TEXTURE_MAX_LEVEL, levels - 1);
  };
}

/** Such a device has a weak graphics card behind a large screen: `pace.ts` alone says how many pixels are drawn. */
Object.defineProperty(window, 'trueRatio', { value: devicePixelRatio });
Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => START / innerHeight });

/** Smooth edges cost several times the memory traffic, and a picture that lets the page through has to be blended with it. */
const { getContext } = HTMLCanvasElement.prototype;
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, wishes?: object) {
  return getContext.call(this, kind, kind === 'webgl2' ? { ...wishes, antialias: false, alpha: false } : wishes);
} as typeof getContext;
