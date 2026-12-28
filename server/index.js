/** The one program behind the page: adds up visits (`src/count.ts`), sends pieces of the music and tells where the low orbits are (`orbits.js`). Everything else is a file. */
import broken from '../dist/500.html';
import files from '../dist/files.json';
import { orbits } from './orbits.js';

const EVENTS = new Set(['visit', 'stay', 'place', 'use']), WORD = /^[\w.-]{1,40}$/, DEVICES = new Set(['phone', 'tablet', 'computer']);
const LANGUAGES = new Set(['en', 'zh-Hans', 'zh-Hant', 'ja']), MOST = 60, LARGEST = 4_000;
const ROBOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit/i;

async function count(request, env) {
  if (request.method !== 'POST') return 405;
  if (request.headers.get('Origin') !== new URL(request.url).origin) return 403;
  if (ROBOT.test(request.headers.get('User-Agent') ?? 'bot')) return 204;
  const text = await request.text();
  if (text.length > LARGEST) return 413;
  let told;
  try { told = JSON.parse(text); } catch { return 400; }
  const { source, device, language, events } = told ?? {};
  if (!WORD.test(source) || !DEVICES.has(device) || !LANGUAGES.has(language) || !Array.isArray(events) || !events.length || events.length > MOST) return 400;
  if (!events.every((one) => Array.isArray(one) && EVENTS.has(one[0]) && WORD.test(one[1]))) return 400;
  const day = new Date().toISOString().slice(0, 10), country = request.cf?.country ?? 'XX';
  const add = env.VISITS.prepare('INSERT INTO visits VALUES (?, ?, ?, ?, ?, ?, ?, 1) ON CONFLICT DO UPDATE SET times = times + 1');
  await env.VISITS.batch(events.map(([event, detail]) => add.bind(day, source, event, detail, country, device, language)));
  return 204;
}

/** A piece of a sound: the files' own server sends the whole of it whatever is asked for, which Safari refuses, and no player can jump in it. */
async function sound(request, env, path) {
  // The files come without their length here, so it is taken from the list that the build writes.
  const answer = await env.ASSETS.fetch(request), size = files[path]?.[1], headers = new Headers(answer.headers);
  if (answer.status !== 200 || !size) return answer;
  headers.set('Accept-Ranges', 'bytes');
  const [, first, last] = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') ?? '') ?? [], mark = request.headers.get('If-Range');
  // Several pieces at once, or a piece of an older version, are answered with all of it.
  if ((!first && !last) || (mark && mark !== answer.headers.get('ETag'))) return new Response(answer.body && answer.body.pipeThrough(new FixedLengthStream(size)), { headers });
  const from = first ? Number(first) : Math.max(0, size - Number(last)), to = first && last ? Math.min(Number(last), size - 1) : size - 1;
  if (from > to) {
    await answer.body?.cancel();
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  headers.set('Content-Range', `bytes ${from}-${to}/${size}`);
  headers.set('Content-Length', String(to - from + 1));
  if (!answer.body) return new Response(null, { status: 206, headers });
  const reader = answer.body.getReader();
  let at = 0;
  const part = new ReadableStream({
    async pull(controller) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return controller.close();
        const start = Math.max(0, from - at), end = Math.min(value.length, to + 1 - at);
        at += value.length;
        if (end > start) controller.enqueue(value.subarray(start, end));
        if (at > to) { controller.close(); return reader.cancel(); }
        if (end > start) return;
      }
    },
    cancel: (reason) => reader.cancel(reason),
  });
  return new Response(part.pipeThrough(new FixedLengthStream(to - from + 1)), { status: 206, headers });
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url), visit = pathname === '/api/visit', api = visit || pathname === '/api/orbits';
    try {
      if (pathname.startsWith('/music/')) return await sound(request, env, pathname.slice(1));
      if (pathname === '/api/orbits') return await orbits(request, env, ctx);
      return visit ? new Response(null, { status: await count(request, env), headers: { 'Cache-Control': 'no-store' } }) : await env.ASSETS.fetch(request);
    } catch (error) {
      console.error(error);
      return new Response(api ? null : broken, { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
  },
};
