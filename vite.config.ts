import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { writePages } from './scripts/pages.mjs';

/** Needed to open the page at all; everything else is kept as it is met, or all at once on request. */
const FIRST = /^(index\.html|assets\/|stars|galaxies\.json|manifest|icon|maps\/earth-small|.*-ball\.webp$)/;

/** Where the site stands. */
const SITE = `https://${/"pattern": "([^"]+)"/.exec(readFileSync('wrangler.jsonc', 'utf8'))![1]}`;

/** Writes a page for every destination, then the worker with the list of all files, and the same list for the page. */
function offline(): Plugin {
  let out = '', app = false;
  return {
    name: 'offline', apply: 'build',
    configResolved(config) { out = resolve(config.root, config.build.outDir); app = config.mode === 'app'; },
    async closeBundle() {
      // Nobody shares a link from inside the app.
      if (app) rmSync(join(out, 'cards'), { recursive: true, force: true }); else await writePages(out, SITE);
      const names = readdirSync(out, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => relative(out, join(entry.parentPath, entry.name)));
      const files = Object.fromEntries(names.filter((name) => !/^(sw\.js|files\.json|places\.json|(robots|llms|llms-full|indexnow-[a-f0-9]+)\.txt|sitemap\.xml|cards\/|_|\.)|(?<!^index)\.html$/.test(name)).sort().map((name) => {
        const bytes = readFileSync(join(out, name));
        return [name, [createHash('sha256').update(bytes).digest('hex').slice(0, 10), bytes.length, FIRST.test(name) ? 1 : 0]];
      }));
      writeFileSync(join(out, 'files.json'), JSON.stringify(files));
      writeFileSync(join(out, 'sw.js'), readFileSync('src/worker.js', 'utf8').replace('{}; /*FILES*/', `${JSON.stringify(files)};`));
    },
  };
}

/** Where the apps stand in the App Store; one without an address is announced as coming. */
const { MAC_APP_URL: mac = null, PAD_APP_URL: pad = null, TV_APP_URL: tv = null } = process.env;
const APPS = [{ key: 'mac', url: mac }, { key: 'tablet', url: pad }, { key: 'phone', url: pad }, { key: 'tv', url: tv }];

export default defineConfig({ plugins: [offline()], define: { APPS: JSON.stringify(APPS), SITE: JSON.stringify(SITE) }, server: { port: 2460, strictPort: true } });
