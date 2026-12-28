/** The program is told that the screen has so many lines (`patches.ts`); shares are counted from there. */
export const START = 540;
/** Median milliseconds between two pictures for each number of lines that was tried, at rest and in motion. */
export const tried = { rest: new Map<number, number>(), move: new Map<number, number>() };

interface Way { name: keyof typeof tried; at: number; ceiling: number; settled: boolean; bound: boolean; readonly slow: number; readonly aim: number }

/**
 * In place of `src/pace.ts`, which needs hundreds of pictures for each judgement: with a few pictures a second that would take minutes.
 * At rest the sky turns by less than a pixel in each picture, so a dozen a second do, and each may have every line of the screen.
 * In motion the eye wants many pictures and does not see fine lines.
 */
export class Pace {
  private static readonly SPAN = 12;
  /** Milliseconds after which fewer pictures do for a judgement, but never fewer than the least. */
  private static readonly LONG = 1200;
  private static readonly LEAST = 5;
  /** Milliseconds between two pictures at rest, once it is known what the graphics card can do. */
  private static readonly REST = 66;
  /** Milliseconds without motion after which it is rest. */
  private static readonly STILL = 350;
  private readonly lines: number[];
  /** Slower than `slow` milliseconds, fewer lines are tried; more only where they should stay below `aim`. */
  private readonly rest: Way = { name: 'rest', at: 0, ceiling: 0, settled: false, bound: false, slow: 105, aim: 85 };
  private readonly move: Way = { name: 'move', at: 0, ceiling: 0, settled: false, bound: false, slow: 42, aim: 28 };
  private way = this.move;
  private movedAt = performance.now();
  private readonly beats: number[] = [];
  /** Judged while maps still arrived, it may be wrong: at rest it is looked at again, this often and after so long. */
  private looks = 2;
  private settledAt = 0;
  /** So many pictures in a row were much too slow after all: something else is drawn now, such as a rocket on its pad. */
  private late = 0;
  /** While something loads and its shaders are made, the pictures say nothing about the drawing. */
  private from = performance.now() + 2500;

  constructor(private readonly change: (share: number) => void) {
    const all = Math.min(1080, screen.height, Math.round(innerHeight * (window as unknown as { trueRatio: number }).trueRatio));
    this.lines = [all, ...[900, 720, 540, 432, 360].filter((lines) => lines < all * 0.95)];
    this.rest.at = this.nearest(720);
    this.move.at = this.nearest(START);
  }

  private nearest(lines: number) { return Math.max(0, this.lines.findIndex((one) => one <= lines)); }

  /** Called for every picture, with whether more moves than the slow turning of the sky. */
  moves(on: boolean) {
    const now = performance.now();
    if (on) this.movedAt = now;
    const way = now - this.movedAt < Pace.STILL ? this.move : this.rest;
    if (way === this.way) {
      if (way === this.rest && way.settled && this.looks && now - this.settledAt > 6000) { this.looks--; this.anew(way); }
      return;
    }
    const before = this.lines[this.way.at];
    this.way = way;
    this.beats.length = 0;
    if (this.lines[way.at] !== before) this.set(way.at);
  }

  /** Milliseconds to wait between two pictures. */
  get pause() { return this.way === this.rest && this.rest.settled ? Pace.REST : 0; }

  readonly first = 1;

  see(_milliseconds: number) {}

  beat(milliseconds: number) {
    const { way, lines, beats } = this, name = lines[way.at];
    if (performance.now() < this.from) return;
    if (way.settled) {
      this.late = milliseconds > way.slow * 1.4 && !way.bound && way.at < lines.length - 1 ? this.late + 1 : 0;
      if (this.late > 5) this.anew(way);
      return;
    }
    const count = beats.push(milliseconds), all = beats.reduce((sum, beat) => sum + beat);
    if (count < Pace.SPAN && (count < Pace.LEAST || all < Pace.LONG)) return;
    // The first ones after a change still pay for it.
    const usual = beats.slice(2).sort((a, b) => a - b)[(count - 2) >> 1], more = tried[way.name].get(lines[way.at - 1]);
    beats.length = 0;
    tried[way.name].set(name, usual);
    // The graphics card fills areas, so the time goes with the square of the lines.
    const within = (limit: number) => lines.findIndex((one) => usual * (one / name) ** 2 <= limit);
    if (usual > way.slow) {
      // Fewer lines that win nothing are only blurred: then it is not the graphics card that is slow.
      if (more && usual > more * 0.93) { way.bound = true; this.settle(way); this.set(way.at - 1); return; }
      if (way.at === lines.length - 1) { this.settle(way); return; }
      const next = within(way.slow);
      way.ceiling = Math.max(way.at + 1, next < 0 ? lines.length - 1 : next);
      this.set(way.ceiling);
    } else {
      const next = Math.max(way.ceiling, within(way.aim));
      if (within(way.aim) >= 0 && next < way.at) this.set(next); else this.settle(way);
    }
  }

  /** Something else is looked at. It begins with as many lines as before, and is judged anew. */
  again() {
    this.beats.length = 0;
    this.from = performance.now() + 1000;
    this.looks = 2;
    this.rest.bound = this.move.bound = false;
    this.anew(this.rest);
    this.anew(this.move);
  }

  private anew(way: Way) {
    way.settled = false;
    way.ceiling = 0;
    this.late = 0;
    tried[way.name].clear();
  }

  private settle(way: Way) {
    way.settled = true;
    this.settledAt = performance.now();
  }

  private set(at: number) {
    this.way.at = at;
    this.change(this.lines[at] / START);
  }
}
