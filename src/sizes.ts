import type { Slot } from './globe';
import { pick } from './ui';

/** One globe of a comparison: its radius in km, how far its rings reach in radii, and what stands below it. */
export interface Sized { km: number; reach: number; name: string; detail: string; main: boolean; go: () => void }
interface Field { left: number; right: number; top: number; bottom: number }

/** Room in pixels for the words below a globe, between two globes, and the least width of one. */
const WORDS = 46;
const wide = ({ km, reach }: Sized, scale: number, least: number) => Math.max(2 * km * reach * scale, least);

/** Beside each other at one scale: in one row, or on a tall screen with the first one above the others. */
function arrange(all: Sized[], { left, right, top, bottom }: Field, tall: boolean): { x: number; y: number; radius: number }[] {
  const width = right - left, height = bottom - top, least = tall ? 62 : 74, gap = tall ? 8 : 22;
  // The planets beside the Sun need a row of their own on any screen.
  const most = tall ? 5 : 8, rows = tall || all.length > most ? [all.slice(0, 1), ...Array.from({ length: Math.ceil((all.length - 1) / most) }, (_, i) => all.slice(1 + i * most, 1 + (i + 1) * most))] : [all];
  const across = (row: Sized[], scale: number) => row.reduce((sum, one) => sum + wide(one, scale, least), gap * (row.length - 1));
  const high = (row: Sized[], scale: number) => 2 * Math.max(...row.map(({ km }) => km)) * scale + WORDS;
  let small = 0, large = height / all[0].km;
  for (let i = 0; i < 40; i++) {
    const scale = (small + large) / 2;
    if (rows.every((row) => across(row, scale) <= width) && rows.reduce((sum, row) => sum + high(row, scale), gap * (rows.length - 1)) <= height) small = scale; else large = scale;
  }
  const used = rows.reduce((sum, row) => sum + high(row, small), gap * (rows.length - 1));
  let from = top + (height - used) / 2;
  return rows.flatMap((row) => {
    const middle = from + (high(row, small) - WORDS) / 2;
    let x = left + (width - across(row, small)) / 2;
    from += high(row, small) + gap;
    return row.map((one) => {
      const room = wide(one, small, least), place = { x: x + room / 2, y: middle, radius: one.km * small };
      x += room + gap;
      return place;
    });
  });
}

/** Globes at their true sizes beside each other. It says where each stands; the page draws them. */
export class Sizes {
  private readonly box = document.createElement('div');
  private readonly words: HTMLElement[];
  private places: ReturnType<typeof arrange> = [];
  private size = '';

  constructor(private readonly all: Sized[], private readonly tall: () => boolean) {
    this.box.id = 'sizes';
    this.words = all.map(({ name, detail, main, go }) => {
      const button = document.createElement('button'), small = document.createElement('small');
      button.classList.toggle('main', main);
      small.textContent = detail;
      button.append(name, small);
      button.onclick = go;
      return button;
    });
    this.box.append(...this.words);
    pick('#labels').after(this.box);
  }

  /** Each globe's place, as a slot of the picture. */
  slots(): Slot[] {
    const size = `${innerWidth} ${innerHeight} ${document.body.className}`;
    if (size !== this.size) {
      this.size = size;
      const tall = this.tall(), card = pick('#card').getBoundingClientRect(), low = pick('#parts').getBoundingClientRect(), scale = pick('#ruler').getBoundingClientRect();
      const field = tall ? { left: 20, right: innerWidth - 20, top: 64, bottom: innerHeight * 0.53 } : { left: card.right + 36, right: Math.min(scale.left - 24, innerWidth - 90), top: 70, bottom: low.top - 14 };
      this.places = arrange(this.all, field, tall);
      this.places.forEach(({ x, y, radius }, i) => { this.words[i].style.transform = `translate(${x.toFixed(1)}px, ${(y + radius * (this.all[i].reach > 1 ? 1.4 : 1) + 8).toFixed(1)}px) translateX(-50%)`; });
    }
    return this.places.map(({ x, y, radius }) => ({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2, radius: radius / (innerHeight / 2), bright: 1 }));
  }

  /** Which one is at a point of the screen. */
  at(x: number, y: number) { return this.all.find((_, i) => { const p = this.places[i]; return p && Math.hypot(p.x - x, p.y - y) < Math.max(p.radius, 14); }); }
  show(gain: number) { this.box.style.opacity = String(Math.max(0, gain * 2 - 1)); this.box.inert = gain < 0.9; }
  close() { this.box.remove(); }
}
