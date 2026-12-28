/* Keeps every file that was fetched once. The build puts the list of files with their hashes in here, so a new version only fetches what has changed. */
const FILES = {}; /*FILES*/
const CACHE = 'lightyears', ROOT = new URL('./', self.location.href).href;
const keyOf = (path) => `${ROOT}${path}?${FILES[path][0]}`;
const pathOf = (url) => { const { origin, pathname } = new URL(url); return `${origin}${pathname}`.startsWith(ROOT) ? decodeURIComponent(`${origin}${pathname}`.slice(ROOT.length)) : null; };

self.addEventListener('install', (event) => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await Promise.all(Object.keys(FILES).filter((path) => FILES[path][2]).map(async (path) => {
    if (await cache.match(keyOf(path))) return;
    // Some hosts lead from index.html to the folder, and a page that was led elsewhere cannot be opened again later.
    const answer = await fetch(path === 'index.html' ? ROOT : ROOT + path, { cache: 'no-cache' });
    if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
    await cache.put(keyOf(path), answer);
  }));
})()));

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  const cache = await caches.open(CACHE), wanted = new Set(Object.keys(FILES).map(keyOf));
  await Promise.all((await cache.keys()).filter(({ url }) => !wanted.has(url)).map((request) => cache.delete(request)));
  await self.clients.claim();
})()));

/** Players ask for pieces of a sound, and Safari insists on getting them as such. */
async function piece(answer, range) {
  const [, from, to] = /bytes=(\d+)-(\d*)/.exec(range) ?? [], all = await answer.blob();
  if (from === undefined || Number(from) >= all.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${all.size}` } });
  const end = to ? Math.min(Number(to), all.size - 1) : all.size - 1;
  // Some players give up when pieces of one sound do not carry the same marks, wherever each came from.
  const marks = Object.fromEntries(['ETag', 'Last-Modified'].flatMap((name) => (answer.headers.has(name) ? [[name, answer.headers.get(name)]] : [])));
  return new Response(all.slice(Number(from), end + 1), { status: 206, headers: { ...marks, 'Content-Type': answer.headers.get('Content-Type') ?? '', 'Content-Range': `bytes ${from}-${end}/${all.size}`, 'Content-Length': String(end + 1 - Number(from)), 'Accept-Ranges': 'bytes' } });
}

/** Sounds that are being fetched as a whole right now. */
const coming = new Set();

async function kept(path, request, event) {
  const cache = await caches.open(CACHE), range = request.headers.get('Range'), found = await cache.match(keyOf(path));
  if (range) {
    // A player breaks off when pieces of one sound come first from the network and then from here. So its address says where all of them are to come from (`src/music.ts`).
    if (new URL(request.url).searchParams.has('kept')) return found ? piece(found, range) : fetch(request);
    if (!found && !coming.has(path)) {
      // The player gets its piece from the network at once; the whole sound is kept beside it.
      coming.add(path);
      event.waitUntil(fetch(ROOT + path).then((answer) => (answer.status === 200 ? cache.put(keyOf(path), answer) : undefined)).catch(() => undefined).finally(() => coming.delete(path)));
    }
    return fetch(request).catch((error) => { if (found) return piece(found, range); throw error; });
  }
  if (found) return found;
  const answer = await fetch(request);
  // Where there is no more room, the page still gets its file.
  if (answer.status === 200) event.waitUntil(cache.put(keyOf(path), answer.clone()).catch(() => undefined));
  return answer;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') {
    // The newest page first; without a network the one that was kept.
    event.respondWith(fetch(request).catch(async () => (await (await caches.open(CACHE)).match(keyOf('index.html'))) ?? Response.error()));
    return;
  }
  const path = pathOf(request.url);
  if (path === 'files.json') event.respondWith(new Response(JSON.stringify(FILES), { headers: { 'Content-Type': 'application/json' } }));
  else if (path && path in FILES) event.respondWith(kept(path, request, event));
});
