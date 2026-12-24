/** Shows who came from where: `pnpm visits [days]` (30 unless told otherwise). Asks the database with the login of wrangler. */
import { execFileSync } from 'node:child_process';

const days = Math.max(1, Math.trunc(Number(process.argv[2] ?? 30)) || 30), since = `day > date('now', '-${days} days')`;
const PARTS = {
  Source: `SELECT source AS name, SUM(CASE WHEN event = 'visit' THEN times ELSE 0 END) AS visits, SUM(CASE WHEN event = 'stay' AND detail = '30s' THEN times ELSE 0 END) AS "30 s or more", SUM(CASE WHEN event = 'stay' AND detail = '120s' THEN times ELSE 0 END) AS "2 min or more" FROM visits WHERE ${since} GROUP BY source ORDER BY visits DESC LIMIT 30`,
  Day: `SELECT day AS name, SUM(times) AS visits FROM visits WHERE ${since} AND event = 'visit' GROUP BY day ORDER BY day DESC LIMIT 31`,
  Country: `SELECT country AS name, SUM(times) AS visits FROM visits WHERE ${since} AND event = 'visit' GROUP BY country ORDER BY visits DESC LIMIT 20`,
  Device: `SELECT device AS name, SUM(times) AS visits FROM visits WHERE ${since} AND event = 'visit' GROUP BY device ORDER BY visits DESC`,
  Language: `SELECT language AS name, SUM(times) AS visits FROM visits WHERE ${since} AND event = 'visit' GROUP BY language ORDER BY visits DESC`,
  Place: `SELECT detail AS name, SUM(times) AS visits FROM visits WHERE ${since} AND event = 'place' GROUP BY detail ORDER BY visits DESC LIMIT 20`,
  Used: `SELECT detail AS name, SUM(times) AS visits FROM visits WHERE ${since} AND event = 'use' GROUP BY detail ORDER BY visits DESC`,
};
const answer = JSON.parse(execFileSync('pnpm', ['dlx', 'wrangler', 'd1', 'execute', 'haruka-visits', '--remote', '--json', '--command', Object.values(PARTS).join('; ')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }));
Object.keys(PARTS).forEach((title, n) => {
  console.log(`\n${title}, last ${days} days`);
  if (answer[n].results.length) console.table(Object.fromEntries(answer[n].results.map(({ name, ...sums }) => [name, sums]))); else console.log('  nothing yet');
});
