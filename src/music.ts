import holes from '../data/holes.json';
import { count } from './count';
import { clamp } from './curves';
import { onLanguage, t } from './i18n';
import { sign } from './icons';
import { drag, wheel } from './range';
import { pick } from './ui';
import { HOST, THEME, WORLDS } from './worlds';

interface Track { key: string; title?: string; by: string; seconds: number; cover?: string }
/** What can be heard. The track after the last one is the first of the same album. */
export const ALBUMS = {
  /** By Scott Buckley, CC BY 4.0. */
  music: [
    { key: 'aurora', title: 'Aurora', by: 'Scott Buckley', seconds: 499 },
    { key: 'shadows-and-dust', title: 'Shadows and Dust', by: 'Scott Buckley', seconds: 408 },
    { key: 'the-spaces-between', title: 'The Spaces Between', by: 'Scott Buckley', seconds: 261 },
    { key: 'aphelion', title: 'Aphelion', by: 'Scott Buckley', seconds: 422 },
  ],
  /** For the black holes, by the same composer under the same licence. */
  holes: [
    { key: 'horizons', title: 'Horizons', by: 'Scott Buckley', seconds: 293 },
    { key: 'katabasis', title: 'Katabasis', by: 'Scott Buckley', seconds: 590 },
    { key: 'decoherence', title: 'Decoherence', by: 'Scott Buckley', seconds: 618 },
    { key: 'emergent', title: 'Emergent', by: 'Scott Buckley', seconds: 231 },
  ],
  /** What the Voyagers carry: the greetings and sounds themselves, and three of the pieces in other recordings that may be used freely. */
  record: [
    { key: 'record-greetings', by: 'NASA', seconds: 265, cover: 'record' },
    { key: 'record-earth', by: 'NASA', seconds: 739, cover: 'record' },
    { key: 'record-bach', by: 'Lexington Bach Choir Orchestra', seconds: 317, cover: 'plaque' },
    { key: 'record-mozart', by: 'Siam Philharmonic Orchestra', seconds: 191, cover: 'plaque' },
    { key: 'record-beethoven', by: 'Musopen', seconds: 500, cover: 'plaque' },
  ],
} satisfies Record<string, Track[]>;
/** What each black hole, the pulsar and the worlds of another star are heard with, once somebody asks for it. The quiet hole has the quietest piece. */
const THEMES = Object.fromEntries([...holes.map(({ key, music }) => [key, music]), ['crabpulsar', 'decoherence'], ...[HOST, ...WORLDS].map(({ key }) => [key, THEME])]);
type Album = keyof typeof ALBUMS;
const NAMES = Object.keys(ALBUMS) as Album[], ALL: Track[] = NAMES.flatMap((name): Track[] => ALBUMS[name]);
const albumOf = (key: string) => NAMES.find((name) => ALBUMS[name].some((track) => track.key === key))!;
const titleOf = ({ key, title }: Track) => title ?? t.record[key.slice('record-'.length) as keyof typeof t.record];

/** Puts the cover of a track into a box. Those without one of their own are called like the track. */
export const coverOf = (cover: string) => `url("${import.meta.env.BASE_URL}music/covers/${cover}.webp")`;
const wear = (box: HTMLElement, { key, cover = key }: Track) => { box.dataset.cover = coverOf(cover); if (looked) dressed(box); };
const dressed = (box: HTMLElement) => box.style.setProperty('--ball', box.dataset.cover!);
/** The covers are fetched when the page with the music first comes into view: at the start the line belongs to the sky. */
let looked = false;
{
  const page = pick('#page-hear'), watch = new IntersectionObserver((all) => {
    if (!all.some(({ isIntersecting }) => isIntersecting)) return;
    looked = true;
    watch.disconnect();
    page.querySelectorAll<HTMLElement>('[data-cover]').forEach(dressed);
  });
  watch.observe(page);
}

const KEY = 'lightyears.music';
/** Seconds in which the music comes and goes, and in which one track gives way to another. */
const COMES = 2.5, GOES = 0.8, TURNS = 0.35;
interface Now { on: boolean; track: string }
const kept = { volume: 0.6 };
let now: Now = { on: false, track: ALL[0].key };
/** What was on before the music of a place was asked for there, to go back to. */
let before: Now | null = null;
/** The piece that belongs to where one is: on board a Voyager its record, beside a black hole or around another star a theme of its own. */
let local: string | null = null;
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<typeof kept & Now>;
  if (typeof saved.on === 'boolean') now.on = saved.on;
  if (typeof saved.volume === 'number') kept.volume = clamp(saved.volume);
  if (ALL.some(({ key }) => key === saved.track)) now.track = saved.track!;
} catch { /* blocked or damaged */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...(before ?? now), ...kept })); } catch { /* lasts until the page closes */ } };

/** Nothing is fetched before the music is first wanted. The volume goes through a gain, as iOS ignores that of the element. */
let player: { audio: HTMLAudioElement; context: AudioContext; gain: GainNode; ear: AnalyserNode } | null = null;
/** Where each track was left. */
const left = new Map<string, number>();
let loaded = '', pending = 0, failed = false;
/** How often a track had to be asked for anew, and when each one was. */
let asked = 0;
const askedAt = new Map<string, number>();

/** Tracks that the service worker has kept as a whole. */
const whole = new Set<string>();
async function look() {
  try {
    for (const { url } of await (await caches.open('lightyears')).keys()) {
      const track = /\/music\/([\w-]+)\.m4a/.exec(url)?.[1];
      if (track) whole.add(track);
    }
  } catch { /* no such place in this browser */ }
}
void look();
/** It also says whether the kept copy is wanted: a player breaks off when one sound comes from two places (`src/worker.js`). */
const addressOf = (track: string) => `${import.meta.env.BASE_URL}music/${track}.m4a${whole.has(track) && navigator.serviceWorker?.controller ? '?kept' : ''}`;
function ready() {
  if (player) return player;
  const audio = new Audio(), context = new AudioContext(), gain = context.createGain(), ear = context.createAnalyser();
  gain.gain.value = 0;
  ear.fftSize = 1024;
  ear.smoothingTimeConstant = 0.4;
  // It listens before the volume, so that quiet music moves the bars as well.
  const source = context.createMediaElementSource(audio);
  source.connect(ear);
  source.connect(gain).connect(context.destination);
  audio.onended = () => { left.delete(loaded); step(1); };
  audio.ontimeupdate = tick;
  audio.onerror = () => {
    // A player that has kept a part of the sound may refuse the rest of it from elsewhere; under another address it begins afresh.
    if (loaded && performance.now() - (askedAt.get(loaded) ?? -Infinity) > 1_500) {
      askedAt.set(loaded, performance.now());
      const at = audio.currentTime || (left.get(loaded) ?? 0);
      const address = addressOf(loaded);
      audio.src = `${address}${address.includes('?') ? '&' : '?'}${++asked}`;
      audio.currentTime = at;
      if (now.on) audio.play().catch(() => undefined);
      return;
    }
    failed = true; now.on = false; show();
  };
  return player = { audio, context, gain, ear };
}

function fade(to: number, seconds: number) {
  const { context, gain } = player!;
  gain.gain.cancelScheduledValues(context.currentTime);
  gain.gain.setTargetAtTime(to, context.currentTime, seconds / 3);
}

/** Brings what is heard in line with the settings. */
function sound() {
  clearTimeout(pending);
  if (!now.on || document.hidden) {
    if (!player) return;
    fade(0, GOES);
    pending = window.setTimeout(() => { player!.audio.pause(); void player!.context.suspend(); }, GOES * 1000);
    return;
  }
  const { audio, context } = ready();
  void context.resume();
  if (loaded !== now.track && loaded && !audio.paused && !audio.ended) {
    fade(0, TURNS);
    pending = window.setTimeout(start, TURNS * 1000);
  } else start();
}

function start() {
  const { audio } = player!;
  if (loaded !== now.track) {
    if (loaded && !audio.ended) left.set(loaded, audio.currentTime);
    loaded = now.track;
    audio.src = addressOf(loaded);
    audio.currentTime = left.get(loaded) ?? 0;
    void look();
  }
  // Refused until the page has been touched; the first touch then tries again.
  count('use', 'music');
  audio.play().catch((error: DOMException) => { if (error.name === 'NotAllowedError') addEventListener('pointerup', sound, { once: true }); });
  // The ear hears loudness by its logarithm.
  fade(kept.volume ** 2, COMES);
}
document.addEventListener('visibilitychange', () => { if (player) sound(); });

const host = pick('#tune'), part = <T extends HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
const play = part('.play'), volume = part<HTMLInputElement>('.volume input'), along = part<HTMLInputElement>('.along input'), albums = part('.albums'), heard = pick('#card .heard');
const change = () => { failed = false; keep(); sound(); show(); };
function turn(on = !now.on) {
  now.on = on;
  change();
}
/** Whether a track is what the place offers; the record is one thing with several parts. */
const isLocal = (track: string) => track === local || (!!local && albumOf(track) === 'record' && albumOf(local) === 'record');
/** Whoever asks for another track wants to hear it. Other music chosen there stays on afterwards. */
function choose(track: string) {
  if (track === now.track) return turn();
  now = { on: true, track };
  if (before && !isLocal(track)) before = null;
  change();
}
const step = (by: number) => {
  const album: Track[] = ALBUMS[albumOf(now.track)], at = album.findIndex(({ key }) => key === now.track);
  now = { on: true, track: album[(at + by + album.length) % album.length].key };
  change();
};
play.onclick = () => turn();
/** The music of a place begins when somebody touches it, never by itself. */
heard.onclick = () => {
  if (!local || isLocal(now.track)) return turn();
  before ??= { ...now };
  now = { on: true, track: local };
  change();
};
part('.before').onclick = () => step(-1);
part('.after').onclick = () => step(1);
drag(volume);
wheel(volume);
drag(along);
volume.oninput = () => { kept.volume = Number(volume.value); keep(); if (player && now.on) fade(kept.volume ** 2, 0.1); show(); };

const secondsOf = (key: string) => ALL.find((track) => track.key === key)!.seconds;
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
let dragged = false;
along.oninput = () => { dragged = true; along.style.setProperty('--at', `${Number(along.value) * 100}%`); part('.along .at').textContent = clock(Number(along.value) * secondsOf(now.track)); };
along.onchange = () => {
  dragged = false;
  const at = Number(along.value) * secondsOf(now.track);
  if (loaded === now.track) player!.audio.currentTime = at; else left.set(now.track, at);
  tick();
};
/** The bars beside what is heard are its own sound: low, middle, high and highest tones, in hertz. */
const BANDS = [[50, 180], [180, 600], [600, 2200], [2200, 8000]], calm = matchMedia('(prefers-reduced-motion: reduce)');
/** What each band is usually like, and how far it strays from that. */
const usual = BANDS.map(() => ({ level: 0, stray: 6 })), tall = BANDS.map(() => 0);
let spectrum = new Uint8Array(0), dancing = 0;
function dance() {
  if (dancing || calm.matches) return;
  let last = performance.now();
  const frame = (time: number) => {
    const dt = Math.min(Math.max(time - last, 0) / 1000, 0.1), after = (seconds: number) => 1 - Math.exp(-dt / seconds);
    last = time;
    const bars = albums.querySelectorAll<HTMLElement>('[aria-current=true] b'), sounds = now.on && player && !player.audio.paused;
    if (sounds) {
      const { ear, context } = player!, wide = context.sampleRate / ear.fftSize;
      if (spectrum.length !== ear.frequencyBinCount) spectrum = new Uint8Array(ear.frequencyBinCount);
      ear.getByteFrequencyData(spectrum);
      BANDS.forEach(([low, high], n) => {
        const from = Math.max(1, Math.round(low / wide)), to = Math.max(from + 1, Math.round(high / wide));
        let sum = 0;
        for (let bin = from; bin < to; bin++) sum += spectrum[bin];
        const level = sum / (to - from);
        // Each band is measured against itself: a long chord would otherwise hold its bar at the top.
        const own = usual[n], off = level - (own.level ||= level);
        own.level += off * after(1.6);
        own.stray += (Math.max(Math.abs(off), 2.5) - own.stray) * after(3);
        const part = level < 4 ? 0 : clamp(0.42 + (off / own.stray) * 0.36);
        tall[n] += (part - tall[n]) * after(part > tall[n] ? 0.03 : 0.11);
      });
    } else tall.forEach((part, n) => { tall[n] = part * (1 - after(0.1)); });
    bars.forEach((bar, n) => { bar.style.height = `${(3 + tall[n] * 13).toFixed(1)}px`; });
    dancing = sounds || tall.some((part) => part > 0.01) ? requestAnimationFrame(frame) : 0;
  };
  dancing = requestAnimationFrame(frame);
}
function tick() {
  if (dragged) return;
  const whole = secondsOf(now.track), at = loaded === now.track ? player!.audio.currentTime : left.get(now.track) ?? 0;
  along.value = String(at / whole);
  along.style.setProperty('--at', `${clamp(at / whole) * 100}%`);
  part('.along .at').textContent = clock(at);
  part('.along .whole').textContent = clock(whole);
}

function list() {
  albums.replaceChildren(...NAMES.flatMap((name) => {
    const rows = ALBUMS[name].map((track: Track) => {
      const row = document.createElement('button'), title = document.createElement('span'), length = document.createElement('small'), bars = document.createElement('i');
      row.dataset.track = track.key;
      title.textContent = titleOf(track);
      length.textContent = clock(track.seconds);
      bars.className = 'cover';
      wear(bars, track);
      bars.append(...BANDS.map(() => document.createElement('b')));
      row.append(bars, title, length);
      row.onclick = () => choose(track.key);
      return row;
    });
    const head = Object.assign(document.createElement('h3'), { textContent: t.albums[name] });
    return name === 'record' ? [head, Object.assign(document.createElement('p'), { textContent: t.albums.note }), ...rows] : [head, ...rows];
  }));
}

function show() {
  const track = ALL.find(({ key }) => key === now.track)!, label = now.on ? t.ui.pause : t.ui.play, here = isLocal(now.track);
  play.replaceChildren(sign(now.on ? 'pause' : 'play'));
  play.ariaLabel = label;
  wear(part('.heading .cover'), track);
  part('.title').textContent = titleOf(track);
  part('.by').textContent = failed ? t.ui.noMusic : track.by;
  volume.value = String(kept.volume);
  volume.style.setProperty('--at', `${kept.volume * 100}%`);
  for (const row of albums.querySelectorAll<HTMLElement>('[data-track]')) {
    row.ariaCurrent = String(row.dataset.track === now.track);
    row.classList.toggle('sounding', row.dataset.track === now.track && now.on);
  }
  if (now.on) dance();
  heard.hidden = !local;
  heard.classList.toggle('sounding', now.on && here);
  heard.ariaLabel = here ? label : t.ui.play;
  if (local) {
    pick('#card .heard b').textContent = local === THEME ? HOST.latin : t.albums[albumOf(local)];
    pick('#card .heard i').style.backgroundImage = coverOf(ALL.find(({ key }) => key === local)!.cover ?? local);
    pick('#card .heard small').textContent = titleOf(here ? track : ALL.find(({ key }) => key === local)!);
  }
  tick();
}

/** Some places have music of their own, which can be heard there. From one black hole to the next it goes over into that of the next; whoever leaves hears again what was on. */
export function board(key: string) {
  const own = key.startsWith('voyager') ? ALBUMS.record[0].key : THEMES[key] ?? null;
  if (own === local) return;
  local = own;
  if (before && !(own && isLocal(now.track))) {
    if (own) now = { ...now, track: own };
    else { now = before; before = null; }
    sound();
  }
  show();
}

onLanguage(() => { list(); show(); });
list();
show();
if (now.on) addEventListener('pointerup', sound, { once: true });
