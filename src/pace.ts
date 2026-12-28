/**
 * Watches how long the pictures take. Every pixel of the screen is drawn as long as every picture that the screen can show comes out;
 * only a graphics card that cannot do both gets fewer pixels to fill. What it can do is kept from place to place, and tried anew now and then.
 */
export class Pace {
  /** So many pictures make one judgement, or as many as come in so many milliseconds, but never fewer than the fewest. */
  private static readonly SPAN = 60;
  private static readonly LONG = 1000;
  private static readonly FEWEST = 15;
  /** Milliseconds: a hundred and forty-four pictures a second, but for the odd one. A screen that is faster still gets no fewer pixels for it. */
  private static readonly ENOUGH = 1000 / 134;
  /** Milliseconds: slower than about fifty pictures a second is seen as a stutter, and is worth more sharpness. */
  private static readonly STUTTER = 21;
  /** Milliseconds: from here on single steps would take too long. Below it a screen of sixty may just have missed every second picture. */
  private static readonly CRAWL = 36;
  /** No screen is taken to be slower than this before fewer pixels have been tried: a steadily slow graphics card looks just the same. */
  private static readonly USUAL = 1000 / 60;
  /** Each step leaves this share of the pixels along a side, down to the least for smoothness or against stutter. */
  private static readonly STEP = 0.84;
  private static readonly LEAST = 0.7;
  private static readonly LAST = 0.5;
  /** After more pixels were too many, the next try waits for twice as many flights, up to this. */
  private static readonly PATIENCE = 4;
  private static readonly KEY = 'lightyears.pace';
  private readonly beats: number[] = [];
  private spent = 0;
  private share = 1;
  /** The most that makes sense while something other than the graphics card holds the pictures back. */
  private most = 1;
  /** The usual time with every pixel. */
  private full = 0;
  private settled = false;
  private slow = false;
  /** While more pixels are being tried: the share that was good. */
  private good = 0;
  private wait = 1;
  private patience = 1;
  /** Milliseconds between two pictures of the screen itself. */
  private screen = Pace.USUAL;
  /** Shorter ones that were seen since; a single one may be a slip of the clock. */
  private quick: number[] = [];
  private where = '';
  private wanted = 0;

  /** `battery`: a phone or tablet. It keeps its share for the next visit, and gets no pixels back that only make it hot. */
  constructor(private readonly change: (share: number) => void, private readonly battery = false) {
    if (!battery) return;
    try { this.share = Math.min(1, Math.max(Pace.LAST, Number(localStorage.getItem(Pace.KEY)) || 1)); } catch { /* storage may be blocked */ }
    if (this.share < 1) this.patience = this.wait = 2;
  }

  /** The share to begin with. */
  get first() { return this.share; }

  /** Called for every picture of the screen, also when nothing is drawn: then its own pace shows. */
  see(milliseconds: number) {
    if (milliseconds <= 3 || milliseconds > this.screen * 0.97 || this.quick.push(milliseconds) < 5) return;
    this.screen = Math.max(...this.quick);
    this.most = 1;
    this.quick = [];
  }

  /** `wanted`: the milliseconds that were meant to lie between the two, where fewer pictures are drawn than the screen can show. */
  beat(milliseconds: number, wanted = 0) {
    if (this.settled) return;
    if (wanted !== this.wanted) { this.wanted = wanted; this.clear(); }
    this.spent += milliseconds;
    const count = this.beats.push(milliseconds);
    if (count < Pace.SPAN && (count < Pace.FEWEST || this.spent < Pace.LONG)) return;
    // A pause while something loads says nothing about the drawing.
    const kept = this.beats.sort((a, b) => a - b).slice(0, -Math.ceil(count / 20)), usual = kept.reduce((sum, beat) => sum + beat) / kept.length;
    this.clear();
    if (usual < Math.max(Pace.ENOUGH, this.screen * 1.08, wanted * 1.2)) {
      this.slow = false;
      // Few pictures in time do not mean that many would be.
      if (this.good && !wanted) { this.good = 0; this.patience = this.wait = 1; this.keep(); this.more(); }
      return;
    }
    if (this.share === 1 && !wanted) this.full ||= usual;
    // Once may be chance: something loaded, or the window went to another screen. A try is over sooner.
    if (!this.slow && !this.good) { this.slow = true; return; }
    if (this.good) {
      this.patience = this.wait = Math.min(Pace.PATIENCE, this.patience * 2);
      this.set(this.good);
      this.good = 0;
      this.slow = false;
      return;
    }
    const least = usual < Pace.STUTTER ? Pace.LEAST : Pace.LAST;
    if (this.share > least) {
      // The graphics card fills areas, so the time goes with the square of the share.
      this.set(Math.max(least, this.share * (usual < Pace.CRAWL ? Pace.STEP : Math.sqrt(Math.max(Pace.USUAL, wanted) / usual))));
      return;
    }
    this.settled = true;
    if (wanted || !this.full || usual <= this.full * 0.93) return;
    // Something else holds the pictures back, such as a battery saver: then they may as well be sharp, unless that makes a tablet hotter still.
    this.screen = usual;
    this.most = this.battery ? Pace.LEAST : 1;
    this.set(this.most);
  }

  /** Something else is looked at, which may be easier to draw: a few more pixels are tried, unless that went wrong lately. */
  again() {
    this.clear();
    this.settled = this.slow = false;
    this.full = 0;
    // The window may have been moved to a screen of another pace.
    const where = `${screen.width} ${screen.height}`;
    if (where !== this.where) { this.where = where; this.screen = Pace.USUAL; this.most = 1; this.quick = []; }
    if (!this.good && this.share < this.most && --this.wait <= 0) this.more();
  }

  private more() {
    if (this.share >= this.most) return;
    this.good = this.share;
    const next = this.share / Pace.STEP;
    // The last bit is not worth a step of its own.
    this.set(next > this.most * 0.97 ? this.most : next);
  }

  private clear() {
    this.beats.length = this.spent = 0;
  }

  private set(share: number) {
    this.share = share;
    this.change(share);
    this.keep();
  }

  /** A try is not worth keeping before it went well. */
  private keep() {
    if (this.battery) try { localStorage.setItem(Pace.KEY, (this.good || this.share).toFixed(3)); } catch { /* lasts until the page closes */ }
  }
}
