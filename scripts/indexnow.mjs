/** Tells Bing and the others of IndexNow which pages have changed, after they are online. The key is no secret: it only shows, as a file of the site, that the site itself is asking. */
import { readdirSync, readFileSync } from 'node:fs';

const file = readdirSync('public').find((name) => name.startsWith('indexnow-')), urls = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url), { origin, host } = new URL(urls[0]);
const answer = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host, key: readFileSync(`public/${file}`, 'utf8').trim(), keyLocation: `${origin}/${file}`, urlList: urls }) });
console.log(`IndexNow: ${answer.status} for ${urls.length} pages`);
