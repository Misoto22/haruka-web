import { Vector3, type WebGLRenderer } from 'three';
import { bodyOf, EARTH, placeAt, type Body } from './bodies';
import { CRAFTS } from './crafts';
import { clamp, ease, mix, smooth, steps } from './curves';
import { BURNS, HELD } from './burns';
import { awayAt, climbOf, endOf, passedAt, flownAt, launchOf, passAt, type Pass } from './flights';
import { dayWords, t } from './i18n';
import { sign } from './icons';
import type { Launch } from './launch';
import { besideAt } from './moving';
import { inWords } from './scale';
import { SITES, type Site } from './sites';
import { layout } from './theme';
import { pick, type Fact } from './ui';
import { AU_KM, DAY } from './units';

const noon = (day: string) => Date.parse(`${day}T12:00Z`);
const HOME = 'launch', END = 'now', OVER = 'end', EDGE = 'edge';
/** Seconds on the way to a stop and at it, and seconds of a jump. */
const LEG = 3.2, REST = 1.4, JUMP = 1.3;
/** Seconds for one turn around the Sun, or around the point behind the Earth, which takes half a year, where there are many of them, and for all of them at most. */
const TURN = 1.25, TURNS = 27;
const YEAR = 365.25;
/** From 0 to 1 at an even pace, but for the beginning and the end: many turns must not whirl in the middle. */
const evenly = (t: number, soft = 0.1) => (t < soft ? t * t / (2 * soft) : t > 1 - soft ? 1 - soft - (1 - t) ** 2 / (2 * soft) : t - soft / 2) / (1 - soft);
/** The larger of two, without a sudden turn where one takes over from the other. */
const larger = (a: number, b: number, soft: number) => (b <= a - soft ? a : b >= a + soft ? b : a + (b - a + soft) ** 2 / (4 * soft));
const WAIT = 4;
/** And before that, while the view is still what it was: a launch that comes late is worth more than none. */
const HOLD = 12;
/** How much of the line the launch takes, where the way from one stop to the next is 1. */
const HEAD = 0.7;

/** Where the solar wind ends, in AU: what the probes measured that have crossed it. */
const crossings = CRAFTS.flatMap(({ way, craft }) => (craft!.stops ?? []).filter(([key]) => key === EDGE).map(([, day]) => way!.at(noon(day)).length()));
export const HELIOPAUSE = crossings.reduce((sum, r) => sum + r, 0) / crossings.length;

/** When a probe left the solar wind, if it is known to have. */
export const leftAt = ({ craft }: Body) => { const stop = craft?.stops?.find(([key]) => key === EDGE); return stop && noon(stop[1]); };

/** Seconds that a stop is shown from close by, and how long the view takes to get there and back. */
const SCENE = { pass: 10.5, burn: 8, near: 2.4, back: 2 };
/** Where a planet catches the probe: seconds at which its engine starts and stops, at which the view begins to draw back, and at which the first round is over. */
const CATCH = { lit: 4.6, out: 7.8, back: 9.6, round: 16.6, end: 17.4 };
const lengthOf = ({ pass }: Pick<Scene, 'pass'>) => (pass?.caught ? CATCH.end : pass ? SCENE.pass : SCENE.burn);
/** The same moments in the time that `passed` counts. */
const marks = ({ at, half, caught }: Pass) => { const [lit, out] = caught!.burn.map((time) => (time - at) / half), end = (caught!.end - at) / half; return { lit, out, back: Math.max(out * 1.5, Math.min(1, end / 4)), end }; };
/** A stop that is worth a closer look: the hours around a fly-by, or an engine that burns. */
export interface Scene { key: string; stop: number; pass?: Pass; t: number; gain: number; live: boolean }

/** The flight of one probe from its launch until today, and the line that it is told on. */
export class Route {
  readonly keys: string[];
  readonly times: number[];
  /** Place on the line: whole numbers are stops, which stand equally far apart. */
  private pos: number;
  /** The same, going on evenly while the clock lingers at a stop. */
  private run: number;
  private jump: { from: number; to: number; t: number; seconds: number; then?: () => void } | null = null;
  private playing = false;
  private range = pick<HTMLInputElement>('#route input');
  leaving = false;
  /** The launch, while it is shown before the line sets off. */
  lift: Launch | null = null;
  private launch: Launch | null = null;
  private closed = false;
  /** Whether the launch cannot come at all. */
  private missed = false;
  /** Seconds to go on waiting for the launch to load; without it the line sets off. */
  wait = 0;
  /** Seconds to go on showing what is there, before it goes dark for a launch that has not loaded. */
  private hold = 0;
  /** Set while the picture goes dark, because what comes next lies years away. */
  private cut: object | null = null;
  /** Whether the line goes on by itself after the launch. */
  private onward = false;
  /** How much nearer or farther than usual the viewer stands, as a logarithm, and where that is going. */
  zoom = 0;
  wanted = 0;

  /** Where the line begins: with the launch, if there is one to show. */
  private readonly head: number;
  /** What is shown from close by, and still for the moment in which the view leaves it. */
  scene: Scene | null = null;
  /** Set for what stays near the Earth: only its launch is told, and at the end the view reaches so many kilometres. */
  readonly near?: number;
  /** Set where nothing is told between the launch and today. */
  readonly short: boolean;
  /** Speeds at the stops where the probe is so fast that its places from day to day would not tell. */
  private readonly paces: (number | undefined)[];
  /** When the way to a stop ends and the way from it begins. What is shown from close by lies between them, so the clock never runs back. */
  private readonly spans: [number, number][];
  /** Seconds that the way from a stop to the next takes. */
  private readonly legs: number[];

  /** Whether it is no more, so that the line ends before today. */
  private readonly over: boolean;
  /** Until the line is first used, everything around such a one stays where it is today. */
  private fresh: boolean;

  constructor(readonly body: Body, private readonly leave: () => void, sharpness: number, private readonly still: boolean, private readonly dip: (then: () => void) => void) {
    this.near = SITES[body.key]?.near?.reach;
    this.short = !!this.near && (!SITES[body.key].near!.on || !climbOf(body));
    this.head = this.short ? 1 : SITES[body.key] && !still ? HEAD : 0;
    if (SITES[body.key]) void import('./launch').then(({ Launch }) => { if (!this.closed) this.launch = new Launch(body, sharpness, climbOf(body)); }, () => { this.wait = this.hold = 0; this.missed = true; });
    const { launched, stops = [], ended } = body.craft!;
    this.over = !!ended;
    this.fresh = this.over;
    this.keys = [HOME, ...stops.map(([key]) => key), ended ? OVER : END];
    this.paces = [undefined, ...stops.map(([, , pace]) => pace), undefined];
    this.times = [SITES[body.key] ? launchOf(body) : noon(launched), ...stops.map(([, day]) => noon(day)), ended ? noon(ended) : Date.now()];
    this.spans = this.times.map((time, i) => { const pass = !still && i && i < this.keys.length - 1 ? passAt(body, time) : undefined; return pass ? [pass.at - pass.half, endOf(pass)] : [time, time]; });
    if (SITES[body.key]) this.spans[0] = [this.times[0], awayAt(body)];
    this.legs = this.times.slice(1).map((_, i) => clamp((this.near ? (this.spans[i + 1][0] - this.spans[i][1]) / DAY / YEAR * 2 : turnsOf(body, this.spans[i][1], this.spans[i + 1][0])) * TURN, LEG, TURNS));
    this.pos = this.run = this.last;
    this.range.min = String(-this.head);
    this.range.max = String(this.last);
    this.range.oninput = () => this.drag(Number(this.range.value));
    pick('#route .play').onclick = () => {
      if (this.leaving) return;
      if (this.lift) { this.playing = !this.playing; return; }
      if (this.scene?.live) { this.playing = !this.playing; return; }
      const on = !this.playing && !this.jump && !this.cut;
      this.halt();
      if (on && this.pos >= this.last) this.rewind();
      else this.playing = on;
    };
    pick('#route .leave').onclick = () => this.leave();
    this.rule();
  }

  /** What stays near the Earth has no line behind its launch. */
  get last() { return this.short ? 0 : this.keys.length - 1; }
  /** The stop that was passed last. */
  get stop() { return this.short ? (this.head + this.mark > 0.96 && !this.jump ? 1 : 0) : Math.min(this.last, Math.floor(this.pos + 0.02)); }
  /** Whether the picture runs by itself. */
  get moving() { return this.playing || !!this.lift || !!this.scene || this.wait > 0 || this.hold > 0 || !!this.jump || !!this.cut || Math.abs(this.wanted - this.zoom) > 0.002; }
  /** Whether the launch still shows the way as it hangs on the Earth, before both can be told apart from afar. */
  get tied() { const { lift } = this; return !!lift && !!climbOf(this.body) && lift.t < lift.length - 4.8; }
  /** While it winds back, no stop is told. */
  get winding() { return !!this.cut || this.hold > 0 || (this.wait > 0 && !this.lift); }

  /** How far the view has left the line for what is shown from close by. */
  get nearness() { return this.scene ? ease(this.scene.gain) : 0; }
  /** The clock of the scene takes over while the view is still far away. */
  private get within() { return this.scene?.pass ? smooth(0, 0.35, this.scene.gain) : 0; }
  get time() {
    if (this.fresh) return Date.now();
    if (this.short) return this.times[this.stop];
    // While it leaves the Earth the clock is that of the launch.
    if (this.lift) return Math.min(this.times[0] + this.lift.flown * 1000, awayAt(this.body)) + (this.pos ? this.timeAt(this.pos) - awayAt(this.body) : 0);
    const { within, scene } = this, time = this.timeAt(this.pos);
    if (scene?.live && scene.pass) return scene.pass.at + this.passed * scene.pass.half;
    return within ? mix(time, scene!.pass!.at + this.passed * scene!.pass!.half, within) : time;
  }
  /** Time in a fly-by, from -1 to 1; it goes slower where the planet pulls hardest. After a catch it runs on for a whole round, evenly but for its two ends. */
  get passed() {
    const { t, pass } = this.scene!;
    if (pass?.caught) { const { lit, out, back, end } = marks(pass); return steps([SCENE.near * 0.5, CATCH.lit, CATCH.out, CATCH.back, CATCH.round], [-1, lit, out, back, end], t); }
    const s = clamp((t - SCENE.near * 0.5) / (SCENE.pass - SCENE.near * 0.5)) * 2 - 1;
    return s * mix(0.3, 1, Math.abs(s));
  }
  /** How far the view has drawn back from the planet to show the whole first round, from 0 to 1. */
  get wide() { const { scene } = this; return scene?.pass?.caught ? smooth(CATCH.back - 0.4, CATCH.back + 2.4, scene.t) : 0; }
  /** How far ahead the way past a planet is shown: the end of a first round would lie across its beginning, until the view is wide enough for both. */
  get soon() { const { pass } = this.scene!; if (!pass?.caught) return 1; const { back, end } = marks(pass); return back * (end / back) ** this.wide; }
  /** How strongly the engine blows. */
  get thrust() {
    const { scene } = this;
    if (!scene) return 0;
    if (!scene.pass) return smooth(2.6, 3, scene.t) * (1 - smooth(SCENE.burn - 0.8, SCENE.burn, scene.t));
    return scene.pass.caught ? smooth(CATCH.lit - 0.15, CATCH.lit + 0.15, scene.t) * (1 - smooth(CATCH.out - 0.15, CATCH.out + 0.15, scene.t)) : 0;
  }
  /** Where the probe is, in AU around the Sun. */
  get at() {
    const { time, within, scene } = this, at = flownAt(this.body, time);
    return within ? at.lerp(placeAt(scene!.pass!.planet, time).add(passedAt(scene!.pass!, time)), within) : at;
  }
  private timeAt(pos: number) {
    const i = Math.min(this.last - 1, Math.floor(pos));
    return mix(this.spans[i][1], this.spans[i + 1][0], pos - i);
  }

  /** From the Sun, in AU, how far the view should reach. At the end it takes in the edge of the solar wind as well. */
  private get span() { const h = halfWay(this.at); return 1 - h; }
  get reach() {
    const r = larger(1.3, this.at.length(), 0.25);
    // Only for those that left the planets behind the edge is worth showing.
    return this.span * mix(r, Math.max(r, r > 20 ? HELIOPAUSE : 0), smooth(this.last - 1, this.last, this.pos));
  }

  /** How fast a planet would whirl around the Sun, from 0 to 1, where the probe has long left it behind: years pass in seconds. */
  whirl({ key, orbit }: Body): number {
    // Who hardly moves is worth looking at, but those that were gone on the way there would only come and go.
    if (this.scene?.pass?.planet.key === key) return 0;
    // Beside an Earth that is held still, everything else would run around it.
    if (this.near) return key !== EARTH.key && this.pos > 0.02 && this.pos < this.last - 0.02 ? 1 : 0;
    if (!orbit || (this.pos >= this.last && !this.jump)) return 0;
    const year = (360 * 36_525) / orbit[6], { jump } = this, i = Math.min(this.last - 1, Math.max(0, Math.floor(this.pos) - (this.scene ? 1 : 0)));
    const [days, seconds] = jump ? [Math.abs(this.timeAt(jump.to) - this.timeAt(jump.from)) / DAY, jump.seconds] : [(this.times[i + 1] - this.times[i]) / DAY, this.legs[i]];
    const left = jump ? 1 : smooth(1.4, 2.4, this.at.length() / orbit[0]);
    return smooth(0.14, 0.28, days / year / seconds) * left;
  }

  /** How far above the ground something that stays near the Earth is today, in AU. */
  private apart() { return Math.max(0, (this.short ? besideAt(this.body, Date.now()) : this.at).length() - EARTH.radiusKm / AU_KM); }

  private halt() { this.playing = false; this.lift = null; if (this.scene) this.scene.live = false; this.wait = this.hold = 0; if (!this.leaving) this.jump = this.cut = null; }

  /** Anywhere on the line, the launch included. It stays there until it is told to go on. */
  private drag(value: number) {
    if (this.leaving) return;
    this.halt();
    this.fresh = false;
    this.pos = this.run = Math.max(0, value);
    if (value >= 0 || !this.launch) return;
    if (!this.launch.ready) { this.start(false); return; }
    this.onward = true;
    this.lift = this.launch;
    this.lift.at(1 + value / this.head);
  }
  /** Place of the knob: before the first stop lies the launch. */
  private get mark() {
    const { lift, jump, head } = this;
    if (lift) return this.pos - head * (1 - lift.share);
    if (this.wait > 0) return -head;
    return this.pos - (jump && !jump.to ? head * ease(jump.t) : 0);
  }
  private along(value: number) { return `${((value + this.head) / (this.last + this.head)) * 100}%`; }

  /** The moment that somebody asked for when the route was opened. */
  wish?: number;
  /** What happens once the view has come: the moment asked for, or else the launch. */
  begin(film: boolean) { if (this.wish) this.moment(this.wish); else if (film) this.rewind(); else this.fresh = false; }
  /** Back to the launch, and off from there. */
  rewind() {
    if (SITES[this.body.key] && !this.still && !this.missed && !this.launch?.ready && !this.launch?.failed) { this.hold = HOLD; return; }
    this.hold = 0;
    this.pass(0, () => this.start(true));
  }
  /** Through the dark to another place on the line: to wind back would whirl everything around the Sun. */
  private pass(to: number, then?: () => void) {
    const cut = this.cut = {};
    this.dip(() => {
      if (this.cut !== cut) return;
      this.cut = null;
      this.fresh = false;
      this.pos = this.run = to;
      then?.();
    });
  }

  /** Shows the launch, if its pictures have come by now. */
  private start(onward: boolean) {
    this.onward = onward;
    this.playing = onward;
    if (!SITES[this.body.key]) return;
    if (!this.launch?.ready) { this.wait = this.launch?.failed ? 0 : WAIT; return; }
    this.launch.t = 0;
    this.lift = this.launch;
    this.playing = true;
  }
  close() { this.closed = true; this.launch?.dispose(); }

  go(stop: number) {
    if (this.leaving) return;
    this.halt();
    if (this.short && stop > 0) return;
    const to = clamp(stop, 0, this.last), then = stop <= 0 ? () => this.start(false) : () => { this.look(stop, false); };
    if (stop <= 0 || Math.abs(to - this.pos) > 1.01) this.pass(to, then);
    else { this.fresh = false; this.jump = { from: this.pos, to, t: 0, seconds: JUMP, then }; }
  }
  /** Goes to a moment of the flight: to the stop beside it, or to where it was between two of them. */
  moment(time: number) {
    const i = this.times.findIndex((at, n) => n > 0 && n < this.last && Math.abs(at - time) < 30 * DAY);
    if (i > 0) { this.pass(i, () => { this.look(i, false); }); return; }
    const n = clamp(this.times.findIndex((at) => at > time) - 1, 0, this.last - 1), start = this.spans[n][1];
    this.pass(n + clamp((time - start) / (this.spans[n + 1][0] - start)));
  }
  /** Comes close to a stop, if there is something to see. */
  private look(stop: number, onward: boolean) {
    if (this.still) return false;
    const pass = passAt(this.body, this.times[stop]);
    if (!pass && this.keys[stop] !== BURNS[this.body.key]) return false;
    this.scene = { key: this.body.key, stop, pass, t: 0, gain: 0, live: true };
    this.onward = onward;
    this.playing = true;
    return true;
  }
  step(by: number) { this.go(by > 0 ? this.stop + 1 : Math.ceil(this.pos - 0.02) - 1); }

  /** Everything returns to today in the dark, so that nobody sees a planet jump. */
  finish(then: () => void) {
    this.halt();
    this.leaving = true;
    if (this.pos >= this.last && !this.over) return then();
    this.pass(this.last, then);
  }

  tick(dt: number, still: boolean) {
    const { scene } = this;
    if (scene) {
      if (scene.live && this.playing) scene.t += dt;
      const on = scene.live && scene.t < lengthOf(scene);
      if (!on || this.playing) scene.gain = clamp(scene.gain + (on ? dt / SCENE.near : -dt / (scene.live ? SCENE.back : SCENE.back / 2)));
      if (!on && scene.gain === 0) {
        this.scene = null;
        // The line goes on from the stop itself.
        if (scene.live) { this.pos = this.run = scene.stop; this.playing = this.onward; }
      }
    }
    this.zoom += (this.wanted - this.zoom) * (still ? 1 : 1 - Math.exp(-dt * 9));
    if (this.hold > 0) {
      this.hold -= dt;
      if (this.launch?.ready || this.launch?.failed || this.missed || this.hold <= 0) { this.hold = 0; this.pass(0, () => this.start(true)); }
    } else if (this.wait > 0 && !this.lift) {
      this.wait = still || this.launch?.failed ? 0 : this.wait - dt;
      if (this.launch?.ready) { this.wait = 0; this.start(this.onward); }
    } else if (this.lift) {
      if (still) this.lift = null;
      else if (this.playing) {
        this.lift.t += dt;
        // The line sets off before the view has come to rest.
        if (this.onward && this.lift.ending) this.forward(dt);
      }
      if (this.lift?.done) { this.lift = null; this.playing = this.onward; }
    } else if (this.jump) {
      const { jump } = this;
      jump.t = still ? 1 : Math.min(1, jump.t + dt / jump.seconds);
      this.pos = this.run = mix(jump.from, jump.to, ease(jump.t));
      if (jump.t === 1) { this.jump = null; jump.then?.(); }
    } else if (this.playing && !this.scene) {
      this.forward(dt);
      if (this.run >= this.last) this.playing = false;
    }
    this.show();
  }

  private forward(dt: number) {
    if (this.short) return;
    const was = this.run, leg = this.legs[Math.min(this.last - 1, Math.floor(was))], way = leg / (leg + REST);
    this.run = Math.min(this.last, was + dt / (leg + REST));
    const i = Math.floor(this.run), there = Math.floor(was) + way, part = clamp((this.run - i) / way);
    this.pos = i + (leg > LEG * 2 ? evenly(part) : smooth(0, 1, part));
    // At the stop itself the clock is already that of the way onwards.
    if (this.run < there) this.pos = Math.min(this.pos, i + 1 - 1e-6);
    if (was < there && this.run >= there && this.look(Math.ceil(there), true)) this.pos = Math.ceil(there);
  }
  prepare(renderer: WebGLRenderer) { this.launch?.prepare(renderer); }

  /** Writes the stops under the line. */
  rule() {
    pick('#route .stops').style.setProperty('--count', `${this.keys.length}`);
    pick('#route .stops').replaceChildren(...this.keys.map((key, i) => {
      const button = document.createElement('button'), year = document.createElement('small');
      button.textContent = nameOf(key);
      year.textContent = String(new Date(this.times[i]).getUTCFullYear());
      button.append(year);
      button.style.left = this.along(this.short ? i - 1 : i || -this.head);
      button.onclick = () => this.go(i);
      return button;
    }));
    pick('#route .leave').textContent = layout.phone ? t.ui.back : t.backTo(t.names[this.body.key]);
    this.show();
  }

  private show() {
    const { mark } = this;
    this.range.value = String(mark);
    this.range.style.setProperty('--at', this.along(mark));
    const { time } = this, day = dayWords(new Date(time).toISOString().slice(0, 10), this.scene?.live && this.scene.pass ? undefined : { year: 'numeric', month: 'short' }), far = this.lift && this.lift.reveal < 0.5 ? t.route.high(inWords(this.lift.height / AU_KM)) : this.near ? t.route.high(inWords(this.apart())) : t.route.far(t.au(this.at.length()));
    const write = (selector: string, text: string) => { const node = pick(selector); if (node.textContent !== text) node.textContent = text; };
    write('#route .date', day);
    write('#route .far', far);
    this.range.ariaValueText = `${day}, ${far}`;
    [...pick('#route .stops').children].forEach((node, i) => { node.classList.toggle('on', i === this.stop); node.classList.toggle('near', !!this.near || Math.abs(i - this.pos) < 1.5); });
    const play = pick('#route .play'), state = this.playing || this.winding ? 'pause' : 'play';
    if (!play.querySelector(`.${state}`)) play.replaceChildren(sign(state));
    play.ariaLabel = state === 'pause' ? t.ui.pause : t.ui.play;
  }

  /** What there is to say about the stop that was passed last. */
  words() {
    const { stop, body } = this, key = this.keys[stop], time = this.times[stop], { facts, route } = t, site = SITES[body.key] as Site | undefined;
    const pass = passAt(body, time), held = heldAt(body, key, this.keys), at = flownAt(body, time), pace = this.paces[stop] ?? (at.distanceTo(flownAt(body, time - DAY)) * AU_KM) / 86_400;
    return {
      date: dayWords(new Date(time).toISOString().slice(0, 10)), title: nameOf(key), about: route.about[`${body.key}.${key}`] ?? route.about[key],
      facts: !stop && site ? [
        // The country that the pad stands in, and the one that built the rocket.
        [...route.site(site.port, site.complex), site.flags[0]] as Fact, [...facts.rocket(body.craft!.rocket), site.flags[site.flags.length - 1]] as Fact, route.liftoff(site.at.slice(11, 16)),
      ] : this.near ? [[t.from(t.names.earth), inWords(this.apart())] as [string, string], facts.flown((time - this.times[0]) / DAY / 365.25)] : [
        [t.from(t.names.sun), t.au(at.length())] as [string, string],
        ...(stop ? [facts.flown((time - this.times[0]) / DAY / 365.25), ...(pass ? [route.nearest(t.names[pass.planet.key], inWords(pass.away / AU_KM)), pass.caught ? route.round((pass.caught.end - pass.at) / DAY) : paceWords(pass.pace)] : held ? [] : [facts.speed(pace)])] : []), held ? route.around(t.names[held]) : facts.zone(zoneOf(body, time)),
      ],
    };
  }
}

/** How often a probe goes around the Sun between two moments. */
function turnsOf(body: Body, from: number, to: number) {
  let sum = 0, was = flownAt(body, from);
  for (let time = from; time < to;) {
    time = Math.min(to, time + (was.length() < 1.6 ? 1 : 20) * DAY);
    const at = flownAt(body, time);
    sum += was.angleTo(at);
    was = at;
  }
  return sum / (2 * Math.PI);
}

/** Which world a probe goes around at a stop, if it goes around one. */
function heldAt(body: Body, key: string, keys: string[]) {
  const held = HELD[body.key] ?? {}, last = keys.slice(0, keys.indexOf(key) + 1).filter((one) => one in held).at(-1);
  return last && held[last];
}

/** A fly-by that hardly changed the speed needs only one figure. */
const paceWords = ([before, after]: [number, number]) => (Math.abs(after - before) < 0.15 ? t.facts.speed(after) : t.route.pace(before, after));

/** A stop is named after the planet that was passed there, or has a name of its own. */
export const nameOf = (key: string) => t.route.stops[key] ?? t.names[key.replace(/\d$/, '')];

export type Zone = 'planets' | 'outer' | 'inside' | 'beyond';
/** Which part of the solar system a probe is in. Nobody knows whether the silent ones have left the solar wind. */
export function zoneOf(body: Body, time: number): Zone {
  const { craft } = body;
  if (time >= (leftAt(body) ?? Infinity)) return 'beyond';
  if (flownAt(body, time).length() < bodyOf('neptune')!.orbit![0]) return 'planets';
  return craft!.lost ? 'outer' : 'inside';
}

/** Middle of the view: between the Sun and the probe, or at the probe for whoever comes closer. */
export const middleOf = (at: Vector3, zoom: number) => at.clone().multiplyScalar(mix(halfWay(at), 1, smooth(0, -1.6, zoom)));
/** Who stays near the Sun is seen around it; for the others the middle lies between. */
const halfWay = (at: Vector3) => 0.5 * smooth(0.95, 3, at.length());
