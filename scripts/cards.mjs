/**
 * Pictures for shared links, 1200 × 630: every destination as the page itself draws it, without words.
 * Needs a finished build and Google Chrome, which runs without a window and with a profile of its own: `pnpm cards [key …]`.
 * Without a graphics card, `ANGLE=swiftshader` lets the processor draw them.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { preview } from 'vite';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', TABS = 4;
/** Places where something came down: whoever asks for less motion finds it on the ground already. */
const LANDED = new Set([...readFileSync('src/landings.ts', 'utf8').matchAll(/\{ key: '(\w+)'/g)].map(([, key]) => key));
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const pages = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/[^/]+\/((?!zh-|ja\/)[^<]*)<\/loc>.*?<image:loc>/g)].map(([, path]) => path);
const server = await preview({ preview: { port: 2462, strictPort: true }, logLevel: 'error' }), site = 'http://localhost:2462/';
const profile = mkdtempSync(join(tmpdir(), 'cards-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--use-angle=${process.env.ANGLE ?? 'metal'}`, ...(process.env.ANGLE ? ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []), '--hide-scrollbars', '--mute-audio', '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
try {
  const port = await new Promise((done, fail) => { chrome.on('error', fail); chrome.stderr.on('data', (data) => { const found = /127\.0\.0\.1:(\d+)/.exec(data); if (found) done(found[1]); }); });
  // The page tells the name under which a destination is kept.
  const names = JSON.parse(readFileSync('dist/places.json', 'utf8')), only = process.argv.slice(2);
  const todo = pages.map((path) => [path, names[path] ?? 'home']).filter(([, key]) => !only.length || only.includes(key));
  mkdirSync('public/cards', { recursive: true });
  await Promise.all(Array.from({ length: TABS }, async () => {
    const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const socket = new WebSocket(webSocketDebuggerUrl), waiting = new Map();
    let last = 0;
    await new Promise((done) => { socket.onopen = done; });
    socket.onmessage = ({ data }) => { const { id, result, error } = JSON.parse(data); if (error) throw new Error(error.message); waiting.get(id)?.(result); waiting.delete(id); };
    const ask = (method, params = {}) => new Promise((done) => { waiting.set(++last, done); socket.send(JSON.stringify({ id: last, method, params })); });
    await ask('Page.enable');
    await ask('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
    await ask('Emulation.setFocusEmulationEnabled', { enabled: true });
    for (let next = todo.shift(); next; next = todo.shift()) {
      const [path, key] = next;
      await ask('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: LANDED.has(key) ? 'reduce' : 'no-preference' }] });
      await ask('Page.navigate', { url: site + path });
      // The ground of another world shows itself once its shaders are there, which takes the processor long.
      if (LANDED.has(key)) await ask('Runtime.evaluate', { awaitPromise: true, expression: "new Promise((done) => { const watch = setInterval(() => { if (performance.getEntriesByName('ground').length) { clearInterval(watch); setTimeout(done, 3000); } }, 200); })" });
      // Until nothing has been fetched for a while: then its pictures are there and have faded in.
      await ask('Runtime.evaluate', { awaitPromise: true, expression: `new Promise((done) => { const watch = setInterval(() => {
        const last = Math.max(...performance.getEntriesByType('resource').map((one) => one.responseEnd));
        if (performance.now() > 3500 && performance.now() - last > 2000 || performance.now() > 12000) { clearInterval(watch); done(); }
      }, 100); })` });
      await ask('Runtime.evaluate', { expression: "document.head.append(Object.assign(document.createElement('style'), { textContent: 'body > :not(#sky), body::before { opacity: 0 !important; transition: none !important } #tour, #card .actions, #side { display: none !important }' }))" });
      await wait(400);
      const { data } = await ask('Page.captureScreenshot', { format: 'jpeg', quality: 84 });
      writeFileSync(`public/cards/${key}.jpg`, Buffer.from(data, 'base64'));
      console.log(key);
    }
    socket.close();
  }));
} finally {
  chrome.kill();
  await server.close();
  await wait(500);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(0);
