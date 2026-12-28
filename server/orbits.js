/**
 * The low orbits as measured lately, one answer for the website and all apps: `/api/orbits`. They are asked for at most every six hours,
 * and only when somebody wants to know; until there are new ones, everybody gets the last. CelesTrak, from which `scripts/crafts.py`
 * takes them, does not answer Cloudflare, so these come from others who pass on the same measurements.
 */
const HOUR = 3_600_000, PAUSE = 6 * HOUR, RAD = Math.PI / 180;
/** Where each is to be had, the best first, and how its two lines are found in the answer. */
const SOURCES = {
  iss: [
    ['https://db.satnogs.org/api/tle/?norad_cat_id=25544&format=json', ([one]) => [one.tle1, one.tle2]],
    ['https://api.wheretheiss.at/v1/satellites/25544/tles', ({ line1, line2 }) => [line1, line2]],
  ],
  hubble: [['https://tle.ivanstanojevic.me/api/tle/20580', ({ line1, line2 }) => [line1, line2]]],
};
const NUMBERS = { iss: '25544', hubble: '20580' };

/** Every line ends with the sum of its digits, in which a minus counts as one. */
const whole = (line) => line.length === 69 && [...line.slice(0, 68)].reduce((sum, c) => sum + (c === '-' ? 1 : Number(c) || 0), 0) % 10 === Number(line[68]);

/** A circle over the Earth's equator, whose node the flattened Earth turns, out of two-line elements; the same sums as in `scripts/crafts.py`. */
export function low(number, [first, second], now) {
  if (!whole(first) || !whole(second) || first.slice(2, 7) !== number || second.slice(2, 7) !== number) throw new Error('not its two lines');
  const at = Date.UTC(2000 + Number(first.slice(18, 20)), 0, 0) + Number(first.slice(20, 32)) * 24 * HOUR;
  // Some lists hold forecasts beside what was measured.
  if (!(at < now + HOUR && at > now - 14 * 24 * HOUR)) throw new Error(`measured ${new Date(at).toISOString()}`);
  const [i, node, , pericenter, mean, turns] = [[8, 16], [17, 25], [26, 33], [34, 42], [43, 51], [52, 63]].map(([from, to]) => Number(second.slice(from, to)));
  if (![i, node, pericenter, mean].every(Number.isFinite) || !(turns > 10 && turns < 17)) throw new Error('not a low orbit');
  const km = (398_600.4418 * (86_400 / turns / (2 * Math.PI)) ** 2) ** (1 / 3);
  return { km, i, node, nodeRate: -2.06474e14 * km ** -3.5 * Math.cos(i * RAD), along: (pericenter + mean) % 360, rate: turns * 360, epoch: at / (24 * HOUR) + 2_440_587.5 - 2_451_545 };
}

/** Keeps the first good answer. */
async function renew(db, key) {
  for (const [url, lines] of SOURCES[key]) {
    try {
      const answer = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
      if (!answer.ok) throw new Error(String(answer.status));
      const fresh = JSON.stringify(low(NUMBERS[key], lines(await answer.json()), Date.now()));
      await db.prepare('UPDATE orbits SET low = ? WHERE key = ?').bind(fresh, key).run();
      return;
    } catch (error) { console.error(`${key} from ${new URL(url).host}: ${error}`); }
  }
}

export async function orbits(request, env, ctx) {
  const headers = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
  if (request.method !== 'GET') return new Response(null, { status: 405, headers });
  const url = new URL(request.url), key = url.origin + url.pathname, kept = await caches.default.match(key);
  if (kept) return kept;
  const db = env.VISITS, now = Date.now();
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS orbits (key TEXT PRIMARY KEY, low TEXT, asked INTEGER NOT NULL) WITHOUT ROWID'),
    ...Object.keys(SOURCES).map((name) => db.prepare('INSERT OR IGNORE INTO orbits VALUES (?, NULL, 0)').bind(name)),
  ]);
  // Of all who come at once only one changes a row, and that one asks. What was never known is tried again sooner.
  const { results: due } = await db.prepare('UPDATE orbits SET asked = ?1 WHERE asked < CASE WHEN low IS NULL THEN ?1 - 600000 ELSE ?2 END RETURNING key').bind(now, now - PAUSE).all();
  if (due.length) ctx.waitUntil(Promise.all(due.map((row) => renew(db, row.key))));
  const { results } = await db.prepare('SELECT key, low FROM orbits WHERE low IS NOT NULL').all();
  if (!results.length) return new Response(null, { status: 503, headers });
  // While new ones are on their way, the old ones are not worth keeping.
  if (!due.length) headers['Cache-Control'] = 'public, max-age=1800';
  const answer = Response.json(Object.fromEntries(results.map((row) => [row.key, JSON.parse(row.low)])), { headers });
  if (!due.length) ctx.waitUntil(caches.default.put(key, answer.clone()));
  return answer;
}
