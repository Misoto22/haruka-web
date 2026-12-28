/**
 * Writes `src/card/ready.json` and `ready-long.json`: the shaders of the site in the language of WebGPU, and which of them the first picture of each place needs.
 * Without it they would be translated on every visit, by a program that has to be fetched first. To be run when shaders have changed;
 * whatever is missing there still works, only later. Needs a build, and Chrome, or its headless shell under CHROME, with more flags under FLAGS:
 * `pnpm shaders [key …]`; with keys only these places are seen again, and the rest stays.
 * `pnpm shaders --check` only says whether shaders in the sources have changed since all of it was written.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', TABS = 4, FILE = 'src/card/ready.json', LONG = 'src/card/ready-long.json';
/** Letters from which on a shader is kept apart: those of spacecraft and landings, a quarter of all but most of the text. */
const APART = 25_000;
/** What is only seen on the way: a launch, and a probe that is caught by its planet. */
const WAYS = { moon: "astro.route('lro')", jupiter: "astro.route('junoProbe')" };
/** Seconds that a page may take for its first picture, before it stops waiting for it by itself, and that it is watched afterwards. */
const MOST = 19, AFTER = 3;
/** Both files as one, and back; in the orders the numbers of the long ones are -1, -2 and so on. */
function joined(short, long) {
  const back = (n) => (n < 0 ? short.codes.length - 1 - n : n);
  return {
    names: { ...short.names, ...Object.fromEntries(Object.entries(long.names).map(([name, n]) => [name, n + short.codes.length])) }, codes: [...short.codes, ...long.codes], places: short.places, sources: short.sources,
    orders: short.orders.map((one) => ({ ...one, vertex: { ...one.vertex, code: back(one.vertex.code) }, fragment: { ...one.fragment, code: back(one.fragment.code) } })),
  };
}
function write({ names, codes, orders, places, sources }) {
  const short = [], long = [], at = codes.map((code) => (code.length < APART ? short.push(code) - 1 : -long.push(code)));
  const some = (good) => Object.fromEntries(Object.entries(names).filter(([, n]) => good(at[n])).map(([name, n]) => [name, at[n] < 0 ? -1 - at[n] : at[n]]));
  const there = orders.map((one) => ({ ...one, vertex: { ...one.vertex, code: at[one.vertex.code] }, fragment: { ...one.fragment, code: at[one.fragment.code] } }));
  writeFileSync(FILE, `${JSON.stringify({ names: some((n) => n >= 0), codes: short, orders: there, places, sources })}\n`);
  writeFileSync(LONG, `${JSON.stringify({ names: some((n) => n < 0), codes: long })}\n`);
}
/**
 * A fingerprint of all GLSL in the sources: the texts marked as such, and single lines elsewhere that can only be GLSL. Beside them what translates it, and three.js, whose own shaders are used too.
 * Pieces without any such word go unnoticed, so it is a reminder and no proof.
 */
function sources() {
  const all = createHash('sha256').update(JSON.parse(readFileSync('node_modules/three/package.json', 'utf8')).version);
  for (const file of ['src/card/glsl.ts', 'src/card/chunks.ts']) all.update(readFileSync(file));
  for (const file of globSync('src/*.ts').sort()) {
    const text = readFileSync(file, 'utf8'), marked = /\/\* glsl \*\/\s*`(?:[^`\\]|\\.)*`/gs;
    for (const [one] of text.matchAll(marked)) all.update(one);
    for (const line of text.replace(marked, '').split('\n')) if (/\b(vec[234]|mat[34]|uniform|varying|sampler2D|gl_[A-Z]\w+)\b[ (]|#include </.test(line)) all.update(line.trim());
  }
  return all.digest('hex').slice(0, 16);
}
if (process.argv[2] === '--check') {
  const same = JSON.parse(readFileSync(FILE, 'utf8')).sources === sources();
  console.log(same ? 'The shaders written down are those of the sources.' : `Shaders have changed since ${FILE} was written, so Safari would open the site later. Run: pnpm build && pnpm shaders`);
  process.exit(same ? 0 : 1);
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const only = process.argv.slice(2), of = sources(), before = [FILE, LONG].map((file) => readFileSync(file, 'utf8')), { names, codes, orders, places } = only.length ? joined(...before.map((text) => JSON.parse(text))) : { names: {}, codes: [], orders: [], places: {} };
const codeAt = new Map(codes.map((code, n) => [code, n])), orderAt = new Map(orders.map((one, n) => [JSON.stringify(one), n]));
const numberOf = (all, at, key, one) => { if (!at.has(key)) { at.set(key, all.length); all.push(one); } return at.get(key); };
const codeOf = (code) => numberOf(codes, codeAt, code, code);
// The pages are to ask for everything themselves.
write({ names: {}, codes: [], orders: [], places: {} });

const server = await createServer({ server: { port: 2464, strictPort: true, hmr: false }, logLevel: 'error' });
await server.listen();
const profile = mkdtempSync(join(tmpdir(), 'shaders-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--mute-audio', '--no-first-run', '--enable-unsafe-webgpu', ...(process.env.FLAGS?.split(' ') ?? []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const missing = [];
try {
  const port = await new Promise((done, fail) => { chrome.on('error', fail); chrome.stderr.on('data', (data) => { const found = /127\.0\.0\.1:(\d+)/.exec(data); if (found) done(found[1]); }); });
  const all = Object.entries(JSON.parse(readFileSync('dist/places.json', 'utf8'))), todo = all.filter(([, key]) => !only.length || only.includes(key));
  await Promise.all(Array.from({ length: TABS }, async () => {
    const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const socket = new WebSocket(webSocketDebuggerUrl), waiting = new Map();
    let last = 0;
    await new Promise((done) => { socket.onopen = done; });
    socket.onmessage = ({ data }) => { const { id, result, error } = JSON.parse(data); if (error) throw new Error(error.message); waiting.get(id)?.(result); waiting.delete(id); };
    const ask = (method, params = {}) => new Promise((done) => { waiting.set(++last, done); socket.send(JSON.stringify({ id: last, method, params })); });
    const run = async (expression) => (await Promise.race([ask('Runtime.evaluate', { expression, returnByValue: true }), wait(20_000)]))?.result?.value;
    await ask('Page.enable');
    await ask('Emulation.setDeviceMetricsOverride', { width: 160, height: 90, deviceScaleFactor: 1, mobile: false });
    await ask('Emulation.setFocusEmulationEnabled', { enabled: true });
    // Only for Safari are pipelines told to workers, and written down there. Nothing is compiled or drawn, so that no graphics card is needed.
    await ask('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(navigator, 'vendor', { get: () => 'Apple' }); Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }); GPU.prototype.getPreferredCanvasFormat = () => 'bgra8unorm';
      GPUDevice.prototype.createRenderPipelineAsync = async () => ({}); GPUDevice.prototype.createRenderPipeline = () => ({}); GPUQueue.prototype.submit = () => {};
      for (const name of ['setPipeline', 'setBindGroup', 'draw', 'drawIndexed']) GPURenderPassEncoder.prototype[name] = () => {};
      { const Real = Worker; Worker = function (url, how) { return String(url).includes('maker') ? { postMessage() { setTimeout(() => this.onmessage()); }, terminate() {} } : new Real(url, how); }; }
      window.told = { names: {}, orders: [], first: null };
      addEventListener('translated', ({ detail: [name, code] }) => { told.names[name] = code; });
      addEventListener('ordered', ({ detail }) => { told.orders.push(detail); });
      addEventListener('settled', () => { told.first ??= told.orders.length; });` });
    for (let next = todo.shift(); next; next = todo.shift()) {
      const [path, key] = next;
      await ask('Page.navigate', { url: `http://localhost:2464/${path}?card` });
      let here = false;
      for (let s = 0; s < MOST && !here; s++) { await wait(1000); here = await run("told.first !== null && document.body.classList.contains('here')"); }
      if (!here) missing.push(key);
      if (WAYS[key]) await run(`${WAYS[key]}, 0`);
      await wait(AFTER * (WAYS[key] ? 4 : 1) * 1000);
      const { names: found, orders: asked, first } = JSON.parse(await run('JSON.stringify(told)') ?? '{"names":{},"orders":[],"first":0}');
      for (const [name, code] of Object.entries(found)) names[name] = codeOf(code);
      // The longest take longest, so they go first.
      if (here) {
        places[key] = asked.slice(0, first).map((one) => {
          const { groups, vertex, fragment, rest } = JSON.parse(one), short = { groups, vertex: { ...vertex, code: codeOf(vertex.code) }, fragment: { ...fragment, code: codeOf(fragment.code) }, rest };
          return [fragment.code.length, numberOf(orders, orderAt, JSON.stringify(short), short)];
        }).sort((a, b) => b[0] - a[0]).map(([, n]) => n);
      }
      console.log(key, here ? places[key].length : 'not here', codes.length);
    }
    socket.close();
  }));
} finally {
  chrome.kill();
  await server.close();
  await wait(500);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
const good = Object.keys(places).length;
// After a few places only, the others may still be old; so may they be if one was not seen.
if (good) write({ names, codes, orders, places, sources: only.length || missing.length ? JSON.parse(before[0]).sources : of }); else [FILE, LONG].forEach((file, n) => writeFileSync(file, before[n]));
console.log(`${good} places, ${codes.length} shaders, ${orders.length} pipelines${missing.length ? `; not seen: ${missing.join(' ')}` : ''}`);
process.exit(missing.length ? 1 : 0);
