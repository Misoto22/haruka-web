/**
 * Looks at the finished build in a real browser: `pnpm watch`. It flies between destinations and measures every picture on the way,
 * so that a flash, a wall of light or a black page is found before anybody sees it. Needs a build, and Chrome or its headless
 * shell under CHROME; the pictures are made by the processor, so no graphics card is needed.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, preview } from 'vite';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
/** From, to, and by how much the mean brightness (0 to 255) may change between two pictures, 40 ms apart. */
const FLIGHTS = [
  ['m87-black-hole', 'm87-galaxy', 20], ['m87-galaxy', 'm87-black-hole', 20], ['sagittarius-a-black-hole', 'cygnus-x-1-black-hole', 20], ['m87-black-hole', 'ton-618-black-hole', 20],
  ['ton-618-black-hole', 'sagittarius-a-black-hole', 20], ['sagittarius-a-black-hole', 'm87-black-hole', 20], ['saturn', 'mars', 20], ['earth', 'andromeda-galaxy', 20],
  ['m87-black-hole', 'earth', 20], ['earth', 'betelgeuse', 20], ['crab-nebula', 'crab-pulsar', 30],
];
const HOLES = ['sagittarius-a-black-hole', 'm87-black-hole', 'cygnus-x-1-black-hole', 'gaia-bh1-black-hole', 'ton-618-black-hole'];
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const limit = (work, ms, what) => Promise.race([work, wait(ms).then(() => { throw new Error(`${what} took longer than ${ms / 1000} s`); })]);

/**
 * The page's clock stands still until it is told to go on: then a slow machine sees the same pictures as a fast one. The day is always
 * the same as well, since the planets stand elsewhere at another hour; at this one the flight to Betelgeuse leads close past the Earth.
 */
const CLOCK = `(() => {
  const Real = Date, ahead = Real.UTC(2026, 11, 25, 14, 15) - Real.now();
  Date = class extends Real {
    constructor(...all) { if (all.length) super(...all); else super(Real.now() + ahead); }
    static now() { return Real.now() + ahead; }
  };
  Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });
  let now = performance.now(), last = 0, asked = new Map();
  performance.now = () => now;
  requestAnimationFrame = (f) => { asked.set(++last, f); return last; };
  cancelAnimationFrame = (id) => asked.delete(id);
  const beat = (ms) => { now += ms; const all = asked; asked = new Map(); all.forEach((f) => f(now)); };
  window.pass = (n, ms) => { for (let i = 0; i < n; i++) beat(ms); };
  window.light = () => {
    const gl = document.querySelector('#sky').getContext('webgl2'), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, all = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, all);
    let sum = 0, n = 0;
    for (let i = 1; i < all.length; i += 404, n++) sum += all[i];
    return sum / n;
  };
  window.film = (n, ms) => Array.from({ length: n }, () => { beat(ms); return Math.round(light()); });
})()`;

const server = await preview({ preview: { port: 2463, strictPort: true }, logLevel: 'error' }), site = 'http://localhost:2463/';
const profile = mkdtempSync(join(tmpdir(), 'watch-'));
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const faults = [];
const check = (good, text) => { console.log(`${good ? 'ok  ' : 'BAD '} ${text}`); if (!good) faults.push(text); };
/** On the way to a black hole the goal comes into view once and stays there: the angle to it may only fall. */
async function steady() {
  const { Quaternion, Vector3 } = await import('three');
  const source = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  // The page fetches its core, and here is no page.
  const web = globalThis.fetch;
  globalThis.fetch = (at, ...rest) => (at === '/src/core.wasm' ? new Response(readFileSync('src/core.wasm')) : web(at, ...rest));
  const { Dive } = await source.ssrLoadModule('/src/dive.ts');
  // Places in parsecs from the Sun: two in the Milky Way, two far outside of it.
  const places = { sgra: [-400, -800, 8_100], cygx1: [600, 1_500, -1_500], m87star: [9e6, 1.3e7, 4e6], ton618: [-2e9, 1.5e9, -2e9] };
  const end = (at, yaw, lift, away) => {
    const eye = new Vector3(Math.cos(lift) * Math.sin(yaw), Math.sin(lift), Math.cos(lift) * Math.cos(yaw)), turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -lift));
    return { at: new Vector3(...at), eye: eye.multiplyScalar(away), turn };
  };
  for (const from of Object.keys(places)) for (const to of Object.keys(places)) if (from !== to) {
    let worst = 0;
    for (const [yaw, lift] of [[0.3, 0.1], [2.4, 0.3], [-1.9, 0.05], [-0.4, 0.45]]) {
      const a = end(places[from], yaw, lift, 1e-5), b = end(places[to], yaw + 1.7, 0.12, 1e-5), dive = new Dive(a, b);
      let least = Infinity;
      for (let t = 0; t <= 1; t += 0.005) {
        dive.go(t);
        const goal = dive.anchor === b.at ? dive.beside.clone().negate() : b.at.clone().sub(dive.eye), angle = goal.angleTo(new Vector3(0, 0, -1).applyQuaternion(dive.turn)) * 180 / Math.PI;
        // What is this close to the middle is in the picture.
        if (least < 30) worst = Math.max(worst, angle - least);
        least = Math.min(least, angle);
      }
    }
    check(worst < 12, `${from} to ${to}: the goal stays in view, off by ${worst.toFixed(1)} degrees at most`);
  }
  globalThis.fetch = web;
  await source.close();
}

try {
  await steady();
  let said = '';
  const port = await limit(new Promise((done, fail) => {
    chrome.on('error', fail);
    chrome.on('exit', (code) => fail(new Error(`the browser stopped with ${code}: ${said}`)));
    chrome.stderr.on('data', (data) => { said += data; const found = /127\.0\.0\.1:(\d+)/.exec(said); if (found) done(found[1]); });
  }), 30_000, 'the browser');

  /** A page of its own; `lost` is a file whose first answer gets lost. */
  const open = async (path, { width = 400, height = 225, mobile = false, lost } = {}) => {
    const { webSocketDebuggerUrl, id: tab } = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const socket = new WebSocket(webSocketDebuggerUrl), waiting = new Map(), errors = [];
    let last = 0, dropped = false;
    await new Promise((done) => { socket.onopen = done; });
    const ask = (method, params = {}) => limit(new Promise((done, fail) => { waiting.set(++last, { done, fail }); socket.send(JSON.stringify({ id: last, method, params })); }), 180_000, `${path || 'home'}: ${method}`);
    socket.onmessage = ({ data }) => {
      const { id, result, error, method, params } = JSON.parse(data);
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === 'Fetch.requestPaused') {
        const visit = params.request.url.endsWith('/api/visit');
        if (visit || !dropped) { dropped ||= !visit; void ask('Fetch.failRequest', { requestId: params.requestId, errorReason: 'ConnectionReset' }); } else void ask('Fetch.continueRequest', { requestId: params.requestId });
      }
      if (!id) return;
      if (error) waiting.get(id).fail(new Error(error.message)); else waiting.get(id).done(result);
      waiting.delete(id);
    };
    const run = async (expression) => {
      const { result, exceptionDetails } = await ask('Runtime.evaluate', { expression, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    await ask('Page.enable');
    await ask('Runtime.enable');
    await ask('Network.enable');
    await ask('Network.setCacheDisabled', { cacheDisabled: true });
    await ask('Network.setBypassServiceWorker', { bypass: true });
    await ask('Fetch.enable', { patterns: [{ urlPattern: '*/api/visit' }, ...(lost ? [{ urlPattern: `*${lost}` }] : [])] });
    await ask('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
    await ask('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    if (mobile) await ask('Emulation.setTouchEmulationEnabled', { enabled: true });
    await ask('Page.navigate', { url: `${site}${path}${path && '/'}?webgl` });
    // `here` is set once the picture of what is looked at has come.
    let here = false;
    for (let i = 0; i < 80 && !here; i++) { await wait(250); here = await run(`window.pass && document.readyState === 'complete' && (pass(6, 40), document.body.classList.contains('here'))`); }
    for (let i = 0; i < 5; i++) { await wait(400); await run('pass(10, 40)'); }
    return { here, run, errors, dropped: () => dropped, close: () => { socket.close(); return fetch(`http://127.0.0.1:${port}/json/close/${tab}`); } };
  };

  for (const [from, to, most] of FLIGHTS) {
    const page = await open(from), light = [];
    await page.run(`history.pushState(null, '', '/${to}/'); dispatchEvent(new PopStateEvent('popstate')); pass(1, 1)`);
    // What is on its way for the arrival has time to come.
    await wait(1500);
    for (let i = 0; i < 12; i++) light.push(...await page.run('film(15, 40)'));
    const step = Math.max(...light.slice(1).map((one, i) => Math.abs(one - light[i])));
    check(step <= most, `${from} to ${to}: brightness up to ${Math.max(...light)}, largest step ${step}`);
    check(light.at(-1) > 4, `${to}: something is seen on arrival (${light.at(-1)})`);
    check(!page.errors.length, `${from} to ${to}: no errors ${page.errors.join(' ')}`);
    await page.close();
  }
  for (const path of [...HOLES, 'betelgeuse', 'enceladus', 'crab-pulsar']) {
    const page = await open(path);
    const words = await page.run(`document.querySelector('#card .about').textContent.length * (getComputedStyle(document.querySelector('#card')).visibility === 'visible')`);
    check(page.here && words > 40 && (await page.run('film(2, 40)')).at(-1) > 1 && !page.errors.length, `${path}: picture and words ${page.errors.join(' ')}`);
    await page.close();
  }
  // On the ground of another world: what came down there is seen, and the way back leads to that world. Only the crash is followed to its end: these scenes are heavy for a processor.
  for (const [path, world] of [['curiosity', 'mars'], ['beresheet', 'moon'], ['huygens', 'titan']]) {
    const page = await open(path), light = [];
    for (let i = 0; i < 40 && !(await page.run("document.body.classList.contains('grounded') && !document.querySelector('#sky').style.opacity")); i++) { await wait(250); await page.run('pass(4, 40)'); }
    for (let i = 0; i < (path === 'beresheet' ? 8 : 2); i++) { await page.run('pass(16, 40)'); light.push(...await page.run('film(1, 40)')); }
    const [at, words] = await page.run("[location.pathname, document.querySelector('#card .about').textContent.length]");
    check(Math.min(...light) > 1 && words > 40 && at === `/${path}/`, `${path}: the ground is seen (${light.join(' ')})`);
    await page.run("[...document.querySelectorAll('#card .actions button')].at(-1).click(); pass(40, 40)");
    check(await page.run("location.pathname") === `/${world}/` && !page.errors.length, `${path}: back to ${world} ${page.errors.join(' ')}`);
    await page.close();
  }
  for (const [width, height] of [[667, 375], [844, 390]]) {
    const page = await open('saturn', { width, height, mobile: true });
    const [words, tabs, row, far] = await page.run(`['#card', '#parts', '#list', '#where b'].map((one) => { const range = document.createRange(); range.selectNodeContents(document.querySelector(one)); const { left, right, top, bottom } = (one.endsWith(' b') ? range : document.querySelector(one)).getBoundingClientRect(); return { left, right, top, bottom }; })`);
    const apart = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
    check(apart(words, tabs) && apart(far, row), `${width} x ${height}: words, tabs and the row stay apart`);
    await page.close();
  }
  const page = await open('saturn', { lost: '/maps/saturn.webp' });
  check(page.dropped() && page.here && (await page.run('film(2, 40)')).at(-1) > 1, 'saturn: a picture that got lost is asked for again');
  await page.close();
} finally {
  chrome.removeAllListeners('exit');
  chrome.kill();
  await new Promise((done) => server.httpServer.close(done));
  await wait(300);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
if (faults.length) { console.error(`\n${faults.length} of the checks failed`); process.exit(1); }
process.exit(0);
