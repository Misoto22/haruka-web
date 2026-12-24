/**
 * The film and the pictures of README.md, taken from a finished build: `pnpm film`, or `pnpm film 2 5` to try two scenes (needs Google Chrome, ffmpeg, and cwebp and img2webp of libwebp).
 * The page gets a clock that only goes on when a picture has been taken, so none is missing however long one takes.
 * `film/haruka.mp4` is the whole film with its music, `docs/pictures/journey.webp` the same without sound for the head of README.md.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { preview } from 'vite';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', RATE = 60, PORT = 2463;
/** Seconds in which one scene fades into the next, and how many are taken at once. */
const FADE = 0.6, TABS = 3;
const press = (words) => `[...document.querySelectorAll('button')].find((one) => one.textContent.includes('${words}')).click()`;
const slide = (share) => `{ const range = document.querySelector('#route .track input'); range.value = range.max * ${share}; range.dispatchEvent(new Event('input', { bubbles: true })); }`;
/**
 * `warm`: what is done before the first picture, each with the seconds the page then runs by itself. `each`: what is done for a picture, from the
 * share of the scene that is over. `pace`: how many times as fast as life. `drag`: how far the pointer moves the sky in a second. `names`: the
 * page's own names in the sky stay, and everything is drawn a quarter larger to be read in a small window.
 */
const SCENES = [
  { path: '', seconds: 3.4, drag: 12, words: ['From here', 'Earth', 'Everything is where it is today.'] },
  { path: 'international-space-station/', seconds: 3.4, drag: 40, words: ['400 km up', 'Space Station', 'NASA’s own model, above the real Earth.'] },
  { path: 'voyager-1/', seconds: 7.6, pace: 2, warm: [[press('Retrace'), 9.6]], words: ['5 September 1977', 'Voyager 1', 'Follow a mission from the launch pad.'] },
  { path: 'voyager-1/', seconds: 6.6, names: true, warm: [[press('Retrace'), 4.4], [slide(0.32), 2.5]], each: (over) => slide(0.32 + 0.68 * (over * over * (3 - 2 * over))), words: ['49 years later', 'Interstellar space', 'Its whole way, from JPL’s records.'] },
  { path: 'saturn/', seconds: 3.4, drag: 34, words: ['Mapped by Hubble', 'Saturn', 'Rings only metres thick.'] },
  { path: 'constellations/scorpius/', seconds: 7.6, pace: 1.9, names: true, at: [2.2, press('Fly out')], words: ['From the Earth', 'Scorpius', 'Fly out, and the scorpion falls apart.'] },
  { path: '', seconds: 6.6, pace: 2.6, warm: [[press('Zoom all the way out'), 21]], words: ['Out to 85 million light-years', 'Galaxies', '119,322 stars behind you, one shot.'] },
  { path: 'sagittarius-a-black-hole/', seconds: 5, drag: 26, words: ['The middle of the Milky Way', 'Sagittarius A*', 'Light, bent around a black hole.'] },
  { path: '', seconds: 5.2, end: true },
];
const LENGTH = SCENES.reduce((sum, { seconds }) => sum + seconds, 0) - FADE * (SCENES.length - 1);
/** The words of a scene in the letters of the page, and the end: the icon and the name above the edge of the Earth, as in the icon itself. */
const LOOK = `
  body > :not(#sky, .film, #labels), body::before { opacity: 0 !important; transition: none !important }
  .names > .film { zoom: .8 }
  body:not(.names) > #labels { opacity: 0 !important }
  .film { position: fixed; inset: 0; z-index: 9; pointer-events: none; color: #fff }
  .film .words { position: absolute; left: 104px; bottom: 96px; text-shadow: 0 1px 3px #0006, 0 0 40px #0009 }
  .film b { display: block; font-weight: 400; font-size: 21px; letter-spacing: .26em; text-transform: uppercase; color: #cfdeff }
  .film h2 { margin: 18px 0 20px -5px; font-weight: 100; font-size: 104px; line-height: 1; letter-spacing: -.01em }
  .film p { margin: 0; font-weight: 300; font-size: 29px; letter-spacing: .01em; color: #fffd }
  .ending { background: #000 var(--stars) 0 0 / 1920px 1080px }
  .ending #sky { transform: translate(-23.5%, 92%) scale(1.75); mask: linear-gradient(#0000 2%, #000 15%) }
  .film .end { position: absolute; inset: 0; display: grid; justify-items: center; align-content: start; padding-top: 128px }
  .film .end img { width: 168px; height: 168px }
  .film .end strong { margin: 42px 0 0; font-weight: 200; font-size: 118px; line-height: 1 }
  .film .end span { margin-top: 30px; font-weight: 300; font-size: 30px; color: #fffc }
  .film .end em { margin-top: 44px; font-style: normal; font-weight: 400; font-size: 27px; letter-spacing: .08em; color: #c4d6ff }`;
const WORDS = `(scene) => {
  document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(LOOK)} }));
  const film = Object.assign(document.createElement('section'), { className: 'film' }), part = (t, from, long) => { const k = Math.min(1, Math.max(0, (t - from) / long)); return 1 - (1 - k) ** 3; };
  document.body.classList.toggle('names', !!scene.names);
  document.body.classList.toggle('ending', !!scene.end);
  film.innerHTML = scene.end ? '<div class="end"><img src="/icon-512.png"><strong>Haruka</strong><span>A 3D map of the universe, made of real data</span><em>haruka.pro</em></div>' : '<div class="words"><b></b><h2></h2><p></p></div>';
  document.body.append(film);
  const lines = [...film.firstChild.children];
  if (scene.words) lines.forEach((line, n) => { line.textContent = scene.words[n]; });
  window.words = (t) => {
    lines.forEach((line, n) => {
      const come = part(t, 0.45 + n * (scene.end ? 0.3 : 0.14), scene.end ? 1.4 : 0.9), go = scene.end ? 0 : part(t, scene.seconds - 1, 0.45);
      line.style.opacity = come * (1 - go);
      line.style.transform = 'translateY(' + (1 - come) * 22 + 'px)';
    });
    // Letters that come together end with a gap after the last one; half of it is given back so that the name stands in the middle.
    if (scene.end) { const wide = 0.16 + 0.14 * (1 - part(t, 0.75, 2.2)); lines[1].style.letterSpacing = wide + 'em'; lines[1].style.paddingLeft = wide + 'em'; }
  };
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
  async function open(path, width, height, clock, larger = 1) {
    const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const socket = new WebSocket(webSocketDebuggerUrl), waiting = new Map();
    let last = 0;
    await new Promise((done) => { socket.onopen = done; });
    socket.onmessage = ({ data }) => { const { id, result, error } = JSON.parse(data); if (error) throw new Error(error.message); waiting.get(id)?.(result); waiting.delete(id); };
    const ask = (method, params = {}) => new Promise((done) => { waiting.set(++last, done); socket.send(JSON.stringify({ id: last, method, params })); });
    const run = async (expression) => { const { exceptionDetails: wrong } = await ask('Runtime.evaluate', { expression, awaitPromise: true }); if (wrong) throw new Error(wrong.exception?.description ?? wrong.text); };
    await ask('Page.enable');
    await ask('Emulation.setDeviceMetricsOverride', { width: width / larger, height: height / larger, deviceScaleFactor: larger, mobile: false });
    await ask('Emulation.setFocusEmulationEnabled', { enabled: true });
    if (clock) await ask('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
    await ask('Page.navigate', { url: `http://localhost:${PORT}/${path}` });
    await wait(6000);
    const shoot = async (file, format = 'png', clip) => writeFileSync(file, Buffer.from((await ask('Page.captureScreenshot', { format, clip, quality: format === 'jpeg' ? 96 : undefined })).data, 'base64'));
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

  // The stars above the Earth at the end: a corner of the sky around a probe far from everything.
  const sky = await open('voyager-1/', 3840, 2160, false), stars = join(work, 'stars.jpg');
  await sky.run(`document.head.append(Object.assign(document.createElement('style'), { textContent: 'body > :not(#sky), body::before { opacity: 0 !important; transition: none !important }' }))`);
  await wait(300);
  await sky.shoot(stars, 'jpeg', { x: 0, y: 0, width: 1920, height: 1080, scale: 1 });
  sky.close();
  const behind = `document.body.style.setProperty('--stars', 'url(data:image/jpeg;base64,${readFileSync(stars).toString('base64')})')`;
  const only = process.argv.slice(2).map(Number), left = SCENES.map((scene, n) => [scene, n]).filter(([, n]) => !only.length || only.includes(n));
  await Promise.all(Array.from({ length: TABS }, async () => {
    for (let job; (job = left.shift());) {
      const [{ path, seconds, pace = 1, drag, warm = [], each, at, ...scene }, n] = job, page = await open(path, 1920, 1080, true, scene.names ? 1.25 : 1), folder = join(work, `scene-${n}`);
      mkdirSync(folder);
      for (const [what, long] of warm) { await page.run(what); await wait(long * 1000); }
      await page.run(`(${WORDS})(${JSON.stringify({ ...scene, seconds })}); hold(); ${scene.end ? behind : ''}`);
      if (drag) await page.mouse('mousePressed', 300);
      let done = false;
      for (let frame = 0; frame < seconds * RATE; frame++) {
        const now = frame / RATE;
        if (drag) await page.mouse('mouseMoved', 300 + now * drag);
        if (at && !done && now >= at[0]) { done = true; await page.run(at[1]); }
        await page.run(`${each ? each(now / seconds) : ''}; words(${now}); step(${(1000 / RATE) * pace}, 1)`);
        await page.shoot(join(folder, `${String(frame).padStart(4, '0')}.jpg`), 'jpeg');
      }
      page.close();
    }
  }));
  if (only.length) {
    // A trial: some scenes by themselves, a picture for every second.
    mkdirSync('film/trial', { recursive: true });
    for (const n of only) execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(RATE), '-i', join(work, `scene-${n}`, '%04d.jpg'), '-vf', 'select=not(mod(n\\,54)),scale=640:-1,tile=3x3', '-frames:v', '1', `film/trial/${n}.jpg`]);
    throw 0;
  }

  mkdirSync('film', { recursive: true });
  const film = 'film/haruka.mp4', inputs = SCENES.flatMap((_, n) => ['-framerate', String(RATE), '-i', join(work, `scene-${n}`, '%04d.jpg')]);
  let at = 0;
  const joined = SCENES.slice(1).map((_, n) => { at += SCENES[n].seconds - FADE; return `[${n ? `j${n}` : '0:v'}][${n + 1}:v]xfade=transition=fade:duration=${FADE}:offset=${at.toFixed(3)}[j${n + 1}]`; });
  const sound = `[${SCENES.length}:a]atrim=0:${LENGTH},afade=t=in:d=1,afade=t=out:st=${LENGTH - 2.5}:d=2.5[sound]`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-i', 'public/music/aurora.m4a', '-filter_complex', [...joined, `[j${SCENES.length - 1}]fade=t=out:st=${LENGTH - 0.6}:d=0.6,format=yuv420p[picture]`, sound].join(';'),
    '-map', '[picture]', '-map', '[sound]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-maxrate', '24M', '-bufsize', '48M', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', film]);

  const small = join(work, 'small');
  mkdirSync(small);
  execFileSync('ffmpeg', ['-v', 'error', '-i', film, '-vf', 'fps=12,scale=960:-1:flags=lanczos', join(small, '%04d.png')]);
  execFileSync('img2webp', ['-loop', '0', '-kmin', '0', '-kmax', '1', '-lossy', '-q', '42', '-m', '4', '-d', '83', ...readdirSync(small).sort().map((name) => join(small, name)), '-o', 'docs/pictures/journey.webp']);
  console.log(film, `${Math.round(statSync(film).size / 1e6)} MB, ${LENGTH.toFixed(1)} s`);
  for (const name of readdirSync('docs/pictures')) console.log(name, `${Math.round(statSync(join('docs/pictures', name)).size / 1000)} KB`);
} catch (error) {
  if (error !== 0) throw error;
} finally {
  chrome.kill();
  await server.close();
  await wait(500);
  rmSync(work, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(0);
