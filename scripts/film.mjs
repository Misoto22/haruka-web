/**
 * The film and the pictures of README.md, taken from a finished build: `pnpm film` (needs Google Chrome, ffmpeg, and cwebp and img2webp of libwebp).
 * The page gets a clock that only goes on when a picture has been taken, so none is missing however long one takes.
 * `film/haruka.mp4` is the whole film with its music, `docs/pictures/journey.webp` the same without sound for the head of README.md.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { preview } from 'vite';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', RATE = 60, PORT = 2463;
/** Seconds in which one scene fades into the next. */
const FADE = 0.6;
/** Where, how many seconds, how many times as fast as life, how far the pointer drags the sky in a second, and what is pressed at the start. */
const SCENES = [['', 13, 3, 0, '#tour'], ['saturn/', 3.4, 1, 34], ['jupiter/', 3, 1, 34], ['international-space-station/', 3.4, 1, 40], ['orion-nebula/', 3, 1, 22], ['sagittarius-a-black-hole/', 6, 1, 26]];
const LENGTH = SCENES.reduce((sum, [, seconds]) => sum + seconds, 0) - FADE * (SCENES.length - 1);
/** Words of the film: the name of the place, and the name of the page over the last seconds. */
const WORDS = `(last) => {
  document.head.append(Object.assign(document.createElement('style'), { textContent: 'body > :not(#sky, .film), body::before { opacity: 0 !important; transition: none !important } .film { position: fixed; inset: 0; z-index: 9; pointer-events: none; font-weight: 200; color: #fff } .film p { position: absolute; margin: 0; left: 96px; bottom: 84px; font-size: 54px; letter-spacing: .06em } .film div { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 26px; background: #000; opacity: 0; font-size: 128px; letter-spacing: .14em } .film small { font-size: 34px; letter-spacing: .1em; opacity: .75 }' }));
  const film = Object.assign(document.createElement('section'), { className: 'film', innerHTML: '<p></p><div><span>Haruka</span><small>haruka.pro</small></div>' });
  document.body.append(film);
  const name = film.querySelector('p'), end = film.querySelector('div'), part = (t, from, long) => Math.min(1, Math.max(0, (t - from) / long));
  if (location.pathname !== '/') name.textContent = document.querySelector('h1').textContent;
  window.words = (t, all) => { name.style.opacity = part(t, .5, .6) * (last ? 1 - part(t, all - 2.9, .4) : 1); if (last) end.style.opacity = part(t, all - 2.7, .9); };
}`;
/** Pictures with everything that stands on the page. */
const STILLS = [['', 'earth'], ['saturn/', 'saturn'], ['international-space-station/', 'station'], ['constellations/orion/', 'orion'], ['sagittarius-a-black-hole/', 'black-hole'], ['jupiter/', 'jupiter']];
const CLOCK = `(() => {
  const real = requestAnimationFrame.bind(window), from = performance.now();
  let now = from, last = 0, asked = new Map(), free = true;
  performance.now = () => now;
  window.requestAnimationFrame = (then) => { asked.set(++last, then); return last; };
  window.cancelAnimationFrame = (id) => asked.delete(id);
window.step = (ms, times) => new Promise((done) => real(() => { for (let i = 0; i < times; i++) { now += ms; const all = asked; asked = new Map(); all.forEach((then) => then(now)); } real(() => real(done)); }));
  const run = (stamp) => { if (free) { now = Math.max(now, stamp); const all = asked; asked = new Map(); all.forEach((then) => then(now)); } real(run); };
  window.hold = () => { free = false; };
  real(run);
})()`;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' }), work = mkdtempSync(join(tmpdir(), 'film-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(work, 'profile')}`, '--use-angle=metal', '--hide-scrollbars', '--mute-audio', '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
try {
  const port = await new Promise((done, fail) => { chrome.on('error', fail); chrome.stderr.on('data', (data) => { const found = /127\.0\.0\.1:(\d+)/.exec(data); if (found) done(found[1]); }); });
  async function open(path, width, height, clock) {
    const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const socket = new WebSocket(webSocketDebuggerUrl), waiting = new Map();
    let last = 0;
    await new Promise((done) => { socket.onopen = done; });
    socket.onmessage = ({ data }) => { const { id, result, error } = JSON.parse(data); if (error) throw new Error(error.message); waiting.get(id)?.(result); waiting.delete(id); };
    const ask = (method, params = {}) => new Promise((done) => { waiting.set(++last, done); socket.send(JSON.stringify({ id: last, method, params })); });
    const run = (expression) => ask('Runtime.evaluate', { expression, awaitPromise: true });
    await ask('Page.enable');
    await ask('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await ask('Emulation.setFocusEmulationEnabled', { enabled: true });
    if (clock) await ask('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
    await ask('Page.navigate', { url: `http://localhost:${PORT}/${path}` });
    await wait(6000);
    const shoot = async (file, format = 'png') => writeFileSync(file, Buffer.from((await ask('Page.captureScreenshot', { format, quality: format === 'jpeg' ? 96 : undefined })).data, 'base64'));
    const mouse = (type, x) => ask('Input.dispatchMouseEvent', { type, x, y: 620, button: 'left', buttons: 1, clickCount: 1 });
    return { run, mouse, shoot, close: () => socket.close() };
  }

  mkdirSync('docs/pictures', { recursive: true });
  await Promise.all(STILLS.map(async ([path, name]) => {
    const page = await open(path, 1440, 810, false), file = join(work, `${name}.png`);
    await page.shoot(file);
    page.close();
    execFileSync('cwebp', ['-quiet', '-q', '86', file, '-o', `docs/pictures/${name}.webp`]);
  }));

  await Promise.all(SCENES.map(async ([path, seconds, pace, drag, press], n) => {
    const page = await open(path, 1920, 1080, true), folder = join(work, `scene-${n}`);
    mkdirSync(folder);
    await page.run(`(${WORDS})(${n === SCENES.length - 1})`);
    await page.run(`hold(); ${press ? `document.querySelector('${press}').click()` : ''}`);
    if (drag) await page.mouse('mousePressed', 300);
    for (let frame = 0; frame < seconds * RATE; frame++) {
      if (drag) await page.mouse('mouseMoved', 300 + (frame / RATE) * drag);
      await page.run(`words(${frame / RATE}, ${seconds}); step(${1000 / RATE}, ${pace})`);
      await page.shoot(join(folder, `${String(frame).padStart(4, '0')}.jpg`), 'jpeg');
    }
    page.close();
  }));

  mkdirSync('film', { recursive: true });
  const film = 'film/haruka.mp4', inputs = SCENES.flatMap((_, n) => ['-framerate', String(RATE), '-i', join(work, `scene-${n}`, '%04d.jpg')]);
  let at = 0;
  const joined = SCENES.slice(1).map((_, n) => { at += SCENES[n][1] - FADE; return `[${n ? `j${n}` : '0:v'}][${n + 1}:v]xfade=transition=fade:duration=${FADE}:offset=${at.toFixed(3)}[j${n + 1}]`; });
  const sound = `[${SCENES.length}:a]atrim=0:${LENGTH},afade=t=in:d=1,afade=t=out:st=${LENGTH - 2.5}:d=2.5[sound]`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-i', 'public/music/aurora.m4a', '-filter_complex', [...joined, `[j${SCENES.length - 1}]fade=t=out:st=${LENGTH - 0.6}:d=0.6,format=yuv420p[picture]`, sound].join(';'),
    '-map', '[picture]', '-map', '[sound]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-maxrate', '24M', '-bufsize', '48M', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', film]);

  const small = join(work, 'small');
  mkdirSync(small);
  execFileSync('ffmpeg', ['-v', 'error', '-i', film, '-vf', 'fps=15,scale=960:-1:flags=lanczos', join(small, '%04d.png')]);
  execFileSync('img2webp', ['-loop', '0', '-kmin', '0', '-kmax', '1', '-lossy', '-q', '45', '-m', '4', '-d', '67', ...readdirSync(small).sort().map((name) => join(small, name)), '-o', 'docs/pictures/journey.webp']);
  console.log(film, `${Math.round(statSync(film).size / 1e6)} MB, ${LENGTH.toFixed(1)} s`);
  for (const name of readdirSync('docs/pictures')) console.log(name, `${Math.round(statSync(join('docs/pictures', name)).size / 1000)} KB`);
} finally {
  chrome.kill();
  await server.close();
  await wait(500);
  rmSync(work, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(0);
