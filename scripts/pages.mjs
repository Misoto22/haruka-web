/**
 * Writes a page for every destination in every language into the finished build: the page itself with its address, title, words
 * and facts already in it. Search engines and shared links read those; in a browser the program then takes over.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createServer } from 'vite';
import { ABOUT } from './about.mjs';
import { lostPage } from './lost.mjs';
import { TOKENS } from './tokens.mjs';

/** The number of each destination at Wikidata, which says beyond doubt what a page is about. */
const WIKIDATA = JSON.parse(readFileSync('scripts/wikidata.json', 'utf8'));

/** The modules expect a page; nothing here looks at one. */
function pretendPage() {
  const nothing = new Proxy(function () {}, { get: (_, name) => (name === Symbol.toPrimitive ? () => '' : name === Symbol.iterator ? function* () {} : name === 'length' ? 0 : name === 'then' ? undefined : nothing), apply: () => nothing, construct: () => nothing, set: () => true, has: () => true });
  const stand = {
    getComputedStyle: () => nothing,
    document: nothing, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, localStorage: { getItem: () => null, setItem() {} }, location: { pathname: '/', search: '', hash: '' }, history: nothing,
    ResizeObserver: class { observe() {} }, MutationObserver: class { observe() {} }, CSS: { supports: () => false }, Image: class {}, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, window: globalThis, self: globalThis, screen: { width: 1280, height: 800 },
  };
  const before = Object.fromEntries(Object.keys(stand).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const [name, value] of Object.entries(stand)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  return () => { for (const [name, was] of Object.entries(before)) { if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name]; } };
}

const safe = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** What stands in a script must not end it. */
const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

/** Questions and their answers as structured data. */
const questions = (all) => all.map(([question, answer]) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } }));

export async function writePages(out, site) {
  const leave = pretendPage(), web = globalThis.fetch;
  globalThis.fetch = (at, ...rest) => {
    const file = String(at).endsWith('core.wasm') ? 'src/core.wasm' : /^\/stars[\w.-]*$/.test(at) ? `public${at}` : null;
    return file ? Promise.resolve(new Response(readFileSync(file))) : web(at, ...rest);
  };
  const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true }, define: { APPS: '[]' } });
  try {
    const load = (path) => server.ssrLoadModule(path);
    const { PREFIX, STOPS, nameIn, pathOf, titleIn } = await load('/src/address.ts');
    const i18n = await load('/src/i18n.ts'), { SOLAR } = await load('/src/bodies.ts'), { DEEP } = await load('/src/deep.ts'), { factsOf, deepFacts, siteFacts, siteKind, starAbout, starFacts } = await load('/src/facts.ts'), { landingOf } = await load('/src/landings.ts'), { FAMOUS } = await load('/src/famous.ts'), catalogue = await (await load('/src/stars.ts')).Catalogue.load(), { bitsOf, sizeOf } = await load('/src/setting.ts');
    const { TOLD } = await load('/src/stories/types.ts'), stories = Object.fromEntries(await Promise.all(Object.entries({ en: 'en', 'zh-Hans': 'zh', 'zh-Hant': 'zh-Hant', ja: 'ja' }).map(async ([code, file]) => [code, (await load(`/src/stories/${file}.ts`)).stories])));
    for (const key of TOLD) for (const code in stories) if (stories[code][key].length !== stories.en[key].length) throw new Error(`${key} has not the same questions in ${code}`);
    // The style sheet comes with the page: one journey to the server less before anything can be shown.
    const template = readFileSync(join(out, 'index.html'), 'utf8').replace(/<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/, (_, sheet) => `<style>${readFileSync(join(out, sheet), 'utf8')}</style>`), codes = i18n.LANGUAGES.map(([code]) => code), today = new Date().toISOString().slice(0, 10);
    const address = (code, key) => `${site}/${pathOf(code, key)}`;
    const pictureOf = (key) => { const own = `cards/${key ?? 'home'}.jpg`; return `${site}/${existsSync(join(out, own)) ? own : 'cards/home.jpg'}`; };

    const plainOf = (value) => bitsOf(value).map(([, text]) => text).join('').replace(/\s+/g, ' ').trim();
    /** Eyebrow, name, sentence and facts of a destination. */
    const wordsOf = (stop) => {
      const { t } = i18n, key = stop?.key ?? null, body = SOLAR.find((one) => one.key === (key ?? 'earth')), deep = DEEP.find((one) => one.key === key), figure = stop?.kind === 'figure' && t.constellations[key], star = stop?.kind === 'star' && catalogue.find(FAMOUS[key]);
      const site = landingOf(key);
      return site ? [`${t.names[site.world]} · ${siteKind(site)}`, ...t.landings[key], siteFacts(site)]
        : star ? [star.latin, star.name, starAbout(star), starFacts(star)]
        : figure ? [figure[1], figure[0], figure[2], []]
        : deep ? [t.ui[deep.kind], t.deep[key][0], t.deep[key][1], deepFacts(deep)]
          : [body.latin === t.names[body.key] ? t.ui[body.kind ?? 'planet'] : body.latin, t.names[body.key], t.bodies[body.key].about, factsOf(body)];
    };
    const pageOf = (code, stop) => {
      const { t } = i18n, key = stop?.key ?? null, body = SOLAR.find((one) => one.key === (key ?? 'earth')), deep = DEEP.find((one) => one.key === key), figure = stop?.kind === 'figure';
      const [eyebrow, name, about, facts] = wordsOf(stop);
      const title = titleIn(t, key), told = key ? about : t.ui.pitch, url = address(code, key), full = stop ? nameIn(t, stop) : t.ui.title, picture = pictureOf(key), story = stories[code][key] ?? [];
      // The first picture that the page draws, under the name that the program asks for (`Globe` and `Picture`). A star and a black hole are drawn without one.
      const first = deep ? existsSync(join(out, `deep/${key}.webp`)) && `/deep/${key}-ball.webp` || deep.world && deep.world !== 'host' && `/maps/${key}-small.webp` : figure || stop?.kind === 'star' || stop?.kind === 'site' || body.craft || body.star || body.kind === 'comet' ? null : `/maps/${body.key}${body.fine ? '-small' : ''}.webp`;
      const data = [{
        '@context': 'https://schema.org', ...(key ? {
          '@type': story.length ? ['WebPage', 'FAQPage'] : 'WebPage', name: title, description: told, url, inLanguage: code, isAccessibleForFree: true, primaryImageOfPage: picture, dateModified: today,
          isPartOf: { '@type': 'WebSite', name: t.ui.title, url: `${site}/` }, about: { '@type': 'Thing', name: full, description: about, ...(WIKIDATA[key] ? { sameAs: `https://www.wikidata.org/wiki/${WIKIDATA[key]}` } : {}), ...(facts.length ? { additionalProperty: facts.map(([term, value]) => ({ '@type': 'PropertyValue', name: term, value: plainOf(value) })) } : {}) },
          breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: t.ui.title, item: address(code, null) }, { '@type': 'ListItem', position: 2, name: full, item: url }] },
          ...(story.length ? { mainEntity: questions(story) } : {}),
        } : {
          '@graph': [
            { '@type': 'WebSite', name: t.ui.title, url: `${site}/`, inLanguage: codes },
            { '@type': 'WebApplication', name: t.ui.title, url, description: told, inLanguage: code, image: picture, applicationCategory: 'EducationalApplication', operatingSystem: 'Any', browserRequirements: 'WebGL 2', isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' } },
          ],
        }),
      }];
      const head = [
        `<meta name="description" content="${safe(told)}" />`, `<link rel="canonical" href="${url}" />`,
        ...codes.map((other) => `<link rel="alternate" hreflang="${other}" href="${address(other, key)}" />`), `<link rel="alternate" hreflang="x-default" href="${address(codes[0], key)}" />`,
        '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />',
        `<meta property="og:type" content="website" />`, `<meta property="og:site_name" content="${safe(t.ui.title)}" />`, `<meta property="og:title" content="${safe(title)}" />`, `<meta property="og:description" content="${safe(told)}" />`,
        `<meta property="og:url" content="${url}" />`, `<meta property="og:locale" content="${{ en: 'en_GB', 'zh-Hans': 'zh_CN', 'zh-Hant': 'zh_TW', ja: 'ja_JP' }[code]}" />`,
        `<meta property="og:image" content="${picture}" />`, '<meta property="og:image:width" content="1200" />', '<meta property="og:image:height" content="630" />', `<meta property="og:image:alt" content="${safe(full)}" />`,
        '<meta name="twitter:card" content="summary_large_image" />', `<script type="application/ld+json">${json(data[0])}</script>`,
      ].join('\n    ');
      const links = (all) => `<ul>${all.map((one) => `<li><a href="/${pathOf(code, one.key)}">${safe(nameIn(t, one))}</a></li>`).join('')}</ul>`;
      // For readers without scripts, and for the engines that run none.
      const plain = `<noscript><nav><p><a href="/${PREFIX[code]}about/">${safe(ABOUT[code].title)}</a></p><h2>${safe(t.seo.places)}</h2>${links(STOPS.filter(({ kind }) => kind !== 'figure'))}<h2>${safe(t.seo.constellations)}</h2>${links(STOPS.filter(({ kind }) => kind === 'figure'))}`
        + `<h2>${safe(t.ui.language)}</h2><ul>${i18n.LANGUAGES.map(([other, own]) => `<li><a hreflang="${other}" lang="${other}" href="/${pathOf(other, key)}">${own}</a></li>`).join('')}</ul></nav></noscript>`;
      const put = (html, from, to) => { if (!html.includes(from)) throw new Error(`the page has no ${from}`); return html.replace(from, () => to); };
      let html = template.replace(/<html lang="[^"]*">/, `<html lang="${code}">`).replace(/<title>.*?<\/title>/, () => `<title>${safe(title)}</title>\n    ${head}`);
      html = html.replace(/(<[^>]*\bdata-t="(\w+)"[^>]*>)(?=<\/)/g, (_, tag, word) => tag + safe(t.ui[word]));
      html = put(html, '<a id="brand" href="/"', `<a id="brand" href="/${pathOf(code, null)}"`);
      html = put(html, '<p class="eyebrow"></p>', `<p class="eyebrow">${safe(eyebrow)}</p>`);
      html = put(html, '<h1></h1>', `<h1 class="${sizeOf(name)}"${sizeOf(name) && short.has(key) ? " data-tall" : ""}>${safe(name)}</h1>`);
      html = put(html, '<p class="about"></p>', `<p class="about">${safe(about)}</p>`);
      html = html.replace(/(<section id="card"[\s\S]*?)<dl><\/dl>/, (_, before) => `${before}<dl>${facts.map(([term, value]) => `<div><dt>${safe(term)}</dt><dd>${bitsOf(value).map(([tag, text]) => (tag ? `<${tag}>${safe(text)}</${tag}>` : safe(text))).join('')}</dd></div>`).join('')}</dl>`);
      if (story.length) html = html.replace(/(<h2 id="reading-title">)(<\/h2>[\s\S]*?<dl>)/, (_, before, between) => `${before}${safe(name)}${between}${story.map(([question, answer]) => `<dt>${safe(question)}</dt><dd>${safe(answer)}</dd>`).join('')}`);
      html = put(html, '</body>', `${plain}\n  </body>`);
      html = put(html, '<a id="story" href="/about/"', `<a id="story" href="/${PREFIX[code]}about/"`);
      // Its own picture comes first instead of the Earth's.
      if (first) html = put(html, '/maps/earth-small.webp', first);
      else html = html.replace(/\s*<link rel="preload" href="[^"]*earth-small[^>]*>/, '');
      return html;
    };

    // Names that need the largest letters in one language at least.
    const short = new Set();
    i18n.inEvery(() => { for (const { key } of [...SOLAR, ...DEEP]) if (!sizeOf(i18n.t.names[key] ?? i18n.t.deep[key][0])) short.add(key); });
    /** Plain text on a page of its own: what this is, how exact it is, and what is only drawn. */
    const aboutPage = (code) => {
      const { title, back, updated, lead, ask } = ABOUT[code], at = (other) => `${site}/${PREFIX[other]}about/`, home = `/${PREFIX[code]}`;
      const data = { '@context': 'https://schema.org', '@type': 'FAQPage', name: title, url: at(code), inLanguage: code, dateModified: today, isPartOf: { '@type': 'WebSite', name: 'Haruka', url: `${site}/` }, mainEntity: questions(ask) };
      return `<!doctype html>
<html lang="${code}">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#000000">
<title>${safe(title)}</title>
<meta name="description" content="${safe(lead)}"><link rel="canonical" href="${at(code)}">
${codes.map((other) => `<link rel="alternate" hreflang="${other}" href="${at(other)}">`).join('')}<link rel="alternate" hreflang="x-default" href="${at(codes[0])}">
<meta property="og:type" content="article"><meta property="og:title" content="${safe(title)}"><meta property="og:description" content="${safe(lead)}"><meta property="og:url" content="${at(code)}"><meta property="og:image" content="${pictureOf(null)}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon-32.png" sizes="32x32">
<script type="application/ld+json">${json(data)}</script>
<style>${TOKENS}body{margin:0;background:#000;color:var(--soft);font-size:var(--text-m);line-height:1.7}main{max-width:680px;margin:0 auto;padding:56px 24px 96px}a{color:var(--accent);text-decoration:none}a:hover{color:var(--bright)}.name{color:var(--bright);font-weight:300;letter-spacing:.14em}h1{margin:48px 0 20px;color:var(--bright);font-weight:200;font-size:clamp(30px,6vw,44px);line-height:1.25;text-wrap:balance}h2{margin:44px 0 8px;color:var(--bright);font-weight:400;font-size:var(--text-l);line-height:1.4}p{margin:0}.lead{font-size:var(--text-l);color:var(--bright)}.open{display:inline-block;margin:28px 0 0}footer{margin-top:64px;padding-top:20px;border-top:1px solid var(--line);font-size:var(--text-s);color:var(--dim)}nav{display:flex;flex-wrap:wrap;gap:4px 20px;margin-bottom:10px}</style>
</head>
<body><main>
<a class="name" href="${home}">Haruka</a>
<h1>${safe(title)}</h1>
<p class="lead">${safe(lead)}</p>
<a class="open" href="${home}">${safe(back)} →</a>
${ask.map(([question, answer]) => `<h2>${safe(question)}</h2>\n<p>${safe(answer)}</p>`).join('\n')}
<footer><nav>${i18n.LANGUAGES.filter(([other]) => other !== code).map(([other, own]) => `<a hreflang="${other}" lang="${other}" href="/${PREFIX[other]}about/">${own}</a>`).join('')}</nav>${safe(updated)} <time datetime="${today}">${today}</time></footer>
</main></body>
</html>
`;
    };
    const all = codes.map((code) => [`${PREFIX[code]}about/index.html`, aboutPage(code)]);
    i18n.inEvery((code) => {
      for (const stop of [null, ...STOPS]) all.push([`${pathOf(code, stop?.key ?? null)}index.html`, pageOf(code, stop)]);
    });
    for (const [name, html] of all) { mkdirSync(dirname(join(out, name)), { recursive: true }); writeFileSync(join(out, name), html); }

    const { t } = i18n;
    writeFileSync(join(out, '404.html'), lostPage('lost', PREFIX));
    // The program at the server takes this one with it (`server/index.js`).
    writeFileSync(join(out, '500.html'), lostPage('broken', PREFIX));
    const entries = [null, ...STOPS.map(({ key }) => key)].flatMap((key) => codes.map((code) => `<url><loc>${address(code, key)}</loc><lastmod>${today}</lastmod>${codes.map((other) => `<xhtml:link rel="alternate" hreflang="${other}" href="${address(other, key)}"/>`).join('')}<xhtml:link rel="alternate" hreflang="x-default" href="${address(codes[0], key)}"/><image:image><image:loc>${pictureOf(key)}</image:loc></image:image></url>`));
    for (const code of codes) entries.push(`<url><loc>${site}/${PREFIX[code]}about/</loc><lastmod>${today}</lastmod>${codes.map((other) => `<xhtml:link rel="alternate" hreflang="${other}" href="${site}/${PREFIX[other]}about/"/>`).join('')}</url>`);
    writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.join('\n')}\n</urlset>\n`);
    // The same for language models, in their own format: a short list, and everything in one file.
    const { title: _, lead, ask } = ABOUT.en, answers = ask.map(([question, answer]) => `### ${question}\n\n${answer}`).join('\n\n');
    const groups = [[t.seo.places, STOPS.filter(({ kind }) => kind !== 'figure')], [t.seo.constellations, STOPS.filter(({ kind }) => kind === 'figure')]];
    const list = (all) => all.map((stop) => `- [${nameIn(t, stop)}](${address('en', stop.key)}): ${wordsOf(stop)[2]}`).join('\n');
    const told = (all) => all.map((stop) => { const [, , about, facts] = wordsOf(stop); return `### ${nameIn(t, stop)}\n\n${[about, ...(stories.en[stop.key] ?? []).map(([question, answer]) => `**${question}** ${answer}`)].join('\n\n')}\n\n${[...facts.map(([term, value]) => `- ${term}: ${plainOf(value)}`), `- Page: ${address('en', stop.key)}`].join('\n')}`; }).join('\n\n');
    const top = `# ${t.ui.title}\n\n> ${lead}\n\n`;
    writeFileSync(join(out, 'llms.txt'), `${top}- [About, accuracy and sources](${site}/about/)\n- [Every place with its facts](${site}/llms-full.txt)\n\n${groups.map(([title, all]) => `## ${title}\n\n${list(all)}`).join('\n\n')}\n`);
    writeFileSync(join(out, 'llms-full.txt'), `${top}## Questions\n\n${answers}\n\n${groups.map(([title, all]) => `## ${title}\n\n${told(all)}`).join('\n\n')}\n`);
    // For `scripts/cards.mjs`.
    writeFileSync(join(out, 'places.json'), JSON.stringify(Object.fromEntries(STOPS.map(({ key }) => [pathOf('en', key), key]))));
    writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
    console.log(`${all.length} pages for ${site}, ${Math.round(all.reduce((sum, [name]) => sum + statSync(join(out, name)).size, 0) / 1e6)} MB`);
  } finally { await server.close(); globalThis.fetch = web; leave(); }
}
