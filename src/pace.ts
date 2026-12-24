/** Watches how long the pictures take. Every pixel of the screen is drawn as long as a hundred and twenty pictures a second come out; only a graphics card that cannot do both gets fewer pixels to fill. */
export class Pace {
  /** So many pictures make one judgement. */
  private static readonly SPAN = 60;
  /** Milliseconds: a hundred and twenty pictures a second, but for the odd one. */
  private static readonly ENOUGH = 1000 / 112;
  /** Milliseconds: slower than about fifty pictures a second is seen as a stutter, and is worth more sharpness. */
  private static readonly STUTTER = 21;
  /** Each step leaves this share of the pixels along a side, down to the least for smoothness or against stutter. */
  private static readonly STEP = 0.84;
  private static readonly LEAST = 0.7;
  private static readonly LAST = 0.5;
  private readonly beats: number[] = [];
  private share = 1;
  /** The usual time with every pixel. */
  private full = 0;
  private settled = false;
  private slow = false;
  /** Milliseconds between two pictures of the screen itself. */
  private screen = Infinity;

  constructor(private readonly change: (share: number) => void) {}

  /** Called for every picture of the screen, also when nothing is drawn: then its own pace shows. */
  see(milliseconds: number) {
    if (milliseconds > 3) this.screen = Math.min(this.screen, milliseconds);
  }

  beat(milliseconds: number) {
    if (this.settled || this.beats.push(milliseconds) < Pace.SPAN) return;
    // A pause while something loads says nothing about the drawing.
    const usual = this.beats.sort((a, b) => a - b).slice(0, -3).reduce((sum, beat) => sum + beat) / (Pace.SPAN - 3);
    this.beats.length = 0;
    this.full ||= usual;
    if (usual < Math.max(Pace.ENOUGH, this.screen * 1.08)) { this.slow = false; return; }
    // Once may be chance: something loaded, or the window went to another screen.
    if (!this.slow) { this.slow = true; return; }
    this.slow = false;
    const next = this.share * Pace.STEP;
    if (next >= (usual < Pace.STUTTER ? Pace.LEAST : Pace.LAST)) { this.set(next); return; }
    this.settled = true;
    // Something else holds the pictures back, such as a battery saver: then they may as well be sharp.
    if (usual > this.full * 0.93) this.set(1);
  }

  /** Something else is looked at, which may be easier to draw: all pixels again. */
  again() {
    this.beats.length = 0;
    this.settled = this.slow = false;
    this.full = 0;
    if (this.share < 1) this.set(1);
  }

  private set(share: number) {
    this.share = share;
    this.change(share);
  }
}
