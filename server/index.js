/** The one program behind the page: adds up visits (`src/count.ts`). Everything else is a file. */
import broken from '../dist/500.html';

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

export default {
  async fetch(request, env) {
    const visit = new URL(request.url).pathname === '/api/visit';
    try {
      return visit ? new Response(null, { status: await count(request, env), headers: { 'Cache-Control': 'no-store' } }) : await env.ASSETS.fetch(request);
    } catch (error) {
      console.error(error);
      return new Response(visit ? null : broken, { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
  },
};
