/**
 * Builds the page once more for browsers that cannot read it as it is written: the program in the language of 2017, its Rust as
 * JavaScript, and a style sheet without what they do not know. `src/old/` holds what is added there. Other browsers load none of it.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';

/** Television sets from 2019 on. */
const TARGET = 'chrome63';
/** Chromium learned this together with `await` at the top of a module, without which the program cannot be read. */
const MISSING = "!(window.CSS&&CSS.supports('aspect-ratio','1'))";

/** The compiled Rust as JavaScript: not every television has WebAssembly. */
function coreAsScript() {
  const folder = mkdtempSync(join(tmpdir(), 'haruka-')), tool = (name, ...args) => execFileSync(resolve('node_modules/binaryen/bin', name), args, { stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    const plain = join(folder, 'core.wasm'), script = join(folder, 'core.js');
    // What the Rust compiler uses unasked; the passes after it take away what JavaScript cannot say.
    const used = ['bulk-memory', 'sign-ext', 'nontrapping-float-to-int', 'mutable-globals', 'multivalue', 'reference-types'].map((name) => `--enable-${name}`);
    tool('wasm-opt', ...used, '--llvm-nontrapping-fptoint-lowering', '--signext-lowering', '--llvm-memory-copy-fill-lowering', 'src/core.wasm', '-o', plain);
    tool('wasm2js', '-O', plain, '-o', script);
    return readFileSync(script, 'utf8');
  } finally { rmSync(folder, { recursive: true }); }
}

/** Splits at commas that stand in no brackets. */
function split(text) {
  const all = [''];
  let depth = 0;
  for (const letter of text) {
    if ('(['.includes(letter)) depth++; else if (')]'.includes(letter)) depth--;
    if (letter === ',' && !depth) all.push(''); else all[all.length - 1] += letter;
  }
  return all.map((one) => one.trim());
}
/** The end of the bracket that opens at `from`. */
function closing(text, from) {
  let depth = 0;
  for (let i = from; i < text.length; i++) { if (text[i] === '(') depth++; else if (text[i] === ')' && !--depth) return i; }
  throw new Error(`no end: ${text}`);
}
/** How much a selector weighs, as [ids, classes]. */
const weight = (one) => [(one.match(/#[\w-]+/g) ?? []).length, (one.replace(/::[\w-]+/g, '').match(/\.[\w-]+|\[[^\]]*\]|:(?!not\b|is\b)[\w-]+/g) ?? []).length];
const heavier = (a, b) => a[0] - b[0] || a[1] - b[1];

/** One selector for each choice of `:is()`, and `:not(a, b)` as `:not(a):not(b)`. */
function plainSelectors(selector) {
  const not = /:not\(/g;
  for (let found = not.exec(selector); found; found = not.exec(selector)) {
    const end = closing(selector, found.index + 4), inside = split(selector.slice(found.index + 5, end));
    if (inside.length > 1) return plainSelectors(selector.slice(0, found.index) + inside.map((one) => `:not(${one})`).join('') + selector.slice(end + 1));
  }
  const from = selector.indexOf(':is(');
  if (from < 0) return [selector];
  const end = closing(selector, from + 3), choices = split(selector.slice(from + 4, end)), most = choices.map(weight).sort(heavier).at(-1);
  return choices.flatMap((one) => {
    // `:is()` weighs as much as its heaviest choice.
    const [ids, classes] = weight(one), more = ids < most[0] ? ':not(#\\_)'.repeat(most[0] - ids) : ':not(._)'.repeat(Math.max(0, most[1] - classes));
    const before = selector.slice(0, from), after = selector.slice(end + 1), tag = /^[a-z]/i.test(one);
    if (tag && /[\w\])-]$/.test(before)) throw new Error(`cannot be written without :is(): ${selector}`);
    const pseudo = one.indexOf('::');
    return plainSelectors(before + (pseudo < 0 ? one + more : one.slice(0, pseudo) + more + one.slice(pseudo)) + after);
  });
}

/** Places in the program that have to read differently there: [file, what stands there, what takes its place]. */
const CHANGES = [
  // Letters and digits cannot be asked for by kind.
  ['src/sidebar.ts', '/[^\\p{L}\\p{N}]/gu', String.raw`/[\0-\/:-@[-`+'`'+String.raw`{-\u00bf\u0300-\u036f\u2000-\u206f\u3000-\u303f\uff00-\uff0f]/g`],
  // None of them can draw with wgpu.
  ['src/card/which.ts', "= import('./card');", '= Promise.reject();'],
  ['src/main.ts', "drawn === canvas ? await cardFor(drawn, asked ?? 'earth', !!(landingOf(asked) ?? bodyOf(asked ?? '')?.craft)) : null", 'null'],
  // The models with every detail are too much for a television.
  ['src/hull.ts', 'if (this.fetched || !this.craft.fine) return;', 'return;'],
  ['src/hull.ts', 'shadow.mapSize.set(2048, 2048)', 'shadow.mapSize.set(512, 512)'],
  ['src/launch.ts', 'layout.phone ? 1024 : 2048, layout.phone ? 1024 : 2048', '512, 512'],
  // So are the largest maps, measured ground, grain finer than the map, and the northern lights.
  ['src/globe.ts', "matchMedia('(pointer: coarse)').matches ? 2 : 3", '2'],
  ['src/globe.ts', 'body.relief ? `maps/${body.key}-relief` : null', 'null'],
  ['src/globe.ts', 'body.finest ? `maps/${body.key}-large` : null', 'null'],
  ['src/globe.ts', 'body?.grain ?? 0', '0'],
  ['src/globe.ts', 'if (body?.lit) {', 'if (false) {'],
  ['src/globe.ts', 'new SphereGeometry(1, 160, 96)', 'new SphereGeometry(1, 96, 56)'],
  ['src/globe.ts', 'TEXTURE_MAX_ANISOTROPY_EXT, anisotropy', 'TEXTURE_MAX_ANISOTROPY_EXT, 1'],
  ['src/glsl.ts', 'vec3 base = sharpMap(vUv) * uTone;', 'vec3 base = texture2D(uMap, vUv).rgb * uTone;'],
  ['src/glsl.ts', 'float fine = .72 + .28 * noise(vec3(r * 95., 3., 7.)) * (.6 + .8 * noise(vec3(r * 310., 1., 2.)));', 'float fine = .86 + .07 * sin(r * 97.) * sin(r * 41. + 1.) + .05 * sin(r * 230.);'],
  ['src/glsl.ts', 'float grains(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++)', 'float grains(vec3 p) { float s = .047, a = .5; for (int i = 0; i < 3; i++)'],
  // Longer steps around a black hole where it is far from it.
  ['src/glsl.ts', 'clamp((r - .7) * .1, .03, 1.6)', 'clamp((r - .7) * .15, .04, 2.4)'],
  // `src/old/pace.ts` alone says how many pixels are drawn.
  ['src/main.ts', 'Math.max(Math.min(1, devicePixelRatio), Math.min(devicePixelRatio, 2) * share)', 'devicePixelRatio * share'],
  // From home the hundred thousand faint stars are not seen, but each one is still worked out.
  ['src/main.ts', 'starField.visible = uniforms', 'catalogue.geometry.setDrawRange(0, place < 0.3 ? catalogue.meta.near : Infinity);\n    starField.visible = uniforms'],
  ['src/main.ts', 'const pause = pauseOf(lively());', `pace.moves(!!flight || !!tour || !!swap || !!next || (!!sizes && sizeGain < 1) || !!route || pointers.size > 0 || goal !== place || Math.abs(yawSpeed) + Math.abs(pitchSpeed) > 4e-4);
    const pause = performance.now() - touchedAt < CALM_AFTER ? 0 : pace.pause;`],
  ['src/main.ts', 'if (!pause && was) pace.beat', 'if (!pause) pace.beat'],
  // With ten pictures a second a flight still takes its time and no longer.
  ['src/main.ts', 'Math.min(0.05, (stamp - last) / 1000)', 'Math.min(0.1, (stamp - last) / 1000)'],
  // The way of the Moon takes a processor of that kind longer to work out than the rest of the picture.
  ['src/main.ts', "if (body !== MOON) {", "if (body === MOON && count % 60) continue;\n      if (body !== MOON) {"],
];

const FLEX_GAP = new Set();
/** For PostCSS: says what the style sheet says in the words of these browsers. What stays unknown to them is left out by themselves. */
const oldWords = {
  postcssPlugin: 'old-words',
  Once(root, { Rule, Declaration }) {
    const accent = {}, start = {};
    root.walkDecls(/^--(accent|pale)$/, ({ prop, value }) => { accent[`var(${prop})`] = value; });
    root.walkAtRules('property', (rule) => { rule.walkDecls('initial-value', ({ value }) => { start[rule.params] = value; }); rule.remove(); });
    if (Object.keys(start).length) root.prepend(new Rule({ selector: ':root', nodes: Object.entries(start).map(([prop, value]) => new Declaration({ prop, value })) }));

    // `width > 860px` and `500px < height <= 1000px`.
    const side = (name, sign, size) => (sign.includes('>') ? `(min-${name}: ${size + (sign === '>' ? 0.02 : 0)}px)` : `(max-${name}: ${size - (sign === '<' ? 0.02 : 0)}px)`);
    root.walkAtRules('media', (rule) => {
      rule.params = rule.params.replace(/\(([\d.]+)px (<=?) (width|height) (<=?) ([\d.]+)px\)/g, (_, low, first, name, second, high) => `${side(name, first.replace('<', '>'), +low)} and ${side(name, second, +high)}`)
        .replace(/\((width|height) ([<>]=?) ([\d.]+)px\)/g, (_, name, sign, size) => side(name, sign, +size));
      if (/[<>]/.test(rule.params)) throw new Error(`cannot be written in the older way: ${rule.params}`);
    });

    root.walkRules((rule) => {
      if (rule.parent.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
      const all = rule.selectors.flatMap(plainSelectors).map((one) => one.replace(/:popover-open/g, '.popover-open'));
      // One that is not known makes the whole rule void, so each such one gets a rule of its own.
      const odd = all.filter((one) => /:has\(|:focus-visible|::-moz/.test(one)), even = all.filter((one) => !odd.includes(one));
      if (!even.length) { rule.remove(); return; }
      rule.selectors = even;
    });

    root.walkDecls((decl) => {
      const { prop, parent } = decl;
      let { value } = decl;
      value = value.replace(/(\d)[ds]v([hw])/g, '$1v$2').replace(/env\([^()]*\)/g, '0px');
      for (let from = value.indexOf('color-mix('); from >= 0; from = value.indexOf('color-mix(')) {
        const end = closing(value, from + 9), [, first, second] = split(value.slice(from + 10, end)), [, color, share] = /^(.*?)\s+([\d.]+)%$/.exec(first), known = accent[color];
        const hex = known && [1, 3, 5].map((n) => parseInt(known.slice(n, n + 2), 16));
        value = value.slice(0, from) + (hex && second === 'transparent' ? `rgba(${hex.join(', ')}, ${share / 100})` : second === 'transparent' ? color : second) + value.slice(end + 1);
      }
      // Colours with a share that is worked out: the older way of writing them.
      value = value.replace(/rgb\((\d+) (\d+) (\d+) \/ (?=var|calc)/g, 'rgba($1, $2, $3, ');
      if (prop === 'translate') { decl.prop = 'transform'; value = value === 'none' ? value : `translate(${splitWords(value).join(', ')})`; }
      if (prop === 'scale' || prop === 'rotate') { decl.prop = 'transform'; value = value === 'none' ? value : `${prop}(${value})`; }
      if (/^(transition|will-change)/.test(prop)) value = value.replace(/\b(translate|scale|rotate)\b/g, 'transform');
      if (prop === 'overflow' && / /.test(value)) { const [x, y] = value.split(' '); decl.before({ prop: 'overflow-x', value: x }); decl.prop = 'overflow-y'; value = y; }
      if (prop === 'scrollbar-width' && value === 'none') parent.after(new Rule({ selectors: parent.selectors.map((one) => `${one}::-webkit-scrollbar`), nodes: [new Declaration({ prop: 'display', value: 'none' })] }));
      if (prop === 'gap') {
        const siblings = Object.fromEntries(parent.nodes.filter(({ type }) => type === 'decl').map((one) => [one.prop, one.value])), [rows, columns = rows] = splitWords(value);
        const flex = siblings.display === 'flex' || siblings.display === 'inline-flex' || parent.selectors.some((one) => FLEX_GAP.has(one));
        decl.prop = 'grid-gap';
        if (flex) {
          const wraps = siblings['flex-wrap'] === 'wrap', down = /^column/.test(siblings['flex-direction'] ?? ''), back = /reverse/.test(siblings['flex-direction'] ?? '');
          parent.after(new Rule({
            selectors: parent.selectors.map((one) => (wraps ? `${one} > *` : `${one} > * + *`)),
            // A gap holds against any margin that the children have themselves.
            nodes: Object.entries(wraps ? { 'margin-right': columns, 'margin-bottom': rows } : { [down ? (back ? 'margin-bottom' : 'margin-top') : 'margin-left']: down ? rows : columns })
              .map(([prop, value]) => new Declaration({ prop, value, important: true })),
          }));
        }
      }
      if (value !== decl.value) decl.value = value;
    });
  },
};
/** Splits at spaces that stand in no brackets. */
function splitWords(text) { return split(text.replace(/\s+/g, ' ').replace(/ (?![^(]*\))/g, ',')); }
// Laid out in a row by another rule than the one with the gap.
for (const one of ['#parts', '#card .around']) FLEX_GAP.add(one);

/** Builds into `out/assets/` and writes the line that asks for it into the page. */
export async function writeOld(out, define) {
  const script = coreAsScript(), folder = mkdtempSync(join(tmpdir(), 'haruka-old-'));
  try {
    const { output } = await build({
      configFile: false, logLevel: 'error', publicDir: false, define, css: { postcss: { plugins: [oldWords] } },
      plugins: [{
        name: 'old', enforce: 'pre',
        resolveId(id, from) {
          if (id === './wasm') return '\0core';
          if ((id === './glass' || id === './pace') && /src\/main\.ts$/.test(from)) return resolve(`src/old/${id.slice(2)}.ts`);
          // The translated one stands in its place already.
          if (id === './style.css' && /src\/main\.ts$/.test(from)) return '\0nothing';
        },
        load(id) { return id === '\0core' ? script.replace(/export var (\w+) = retasmFunc\.\w+;/g, '') + '\nexport const core = retasmFunc;' : id === '\0nothing' ? 'export {};' : undefined; },
        transform(code, id) {
          // Colours of a canvas, whose share comes after a stroke only in newer words.
          if (/src\/\w+\.ts$/.test(id)) code = code.replace(/rgb\((\d+) (\d+) (\d+) \/ ([^`']+?)\)(?=[`'])/g, 'rgba($1, $2, $3, $4)');
          // The upper half of the whole numbers is an error in shaders there: the bits are moved before they are picked.
          if (id.endsWith('three.module.js')) return code.replace(/\( bits & 0x(?:A{8}|C{8}|(?:F0){4}|(?:FF00){2})u \) >> (\d)u/g, (_, by) => `( bits >> ${by}u ) & 0x${{ 1: '55555555', 2: '33333333', 4: '0F0F0F0F', 8: '00FF00FF' }[by]}u`);
          for (const [file, from, to] of CHANGES) if (id.endsWith(file)) { if (!code.includes(from)) throw new Error(`${file} has no ${from}`); code = code.replace(from, () => to); }
          return code;
        },
        // Every address in the program begins at the root of the site, so any other will do to complete it.
        renderChunk: (code) => code.replaceAll('import.meta.url', 'location.href').replaceAll('import.meta.resolve', 'undefined'),
      }],
      build: {
        outDir: folder, target: TARGET, cssTarget: TARGET, modulePreload: false, chunkSizeWarningLimit: 2000,
        rolldownOptions: { input: 'src/old/main.ts', output: { entryFileNames: 'assets/old-[hash].js', chunkFileNames: 'assets/old-[name]-[hash].js', assetFileNames: 'assets/old-[name]-[hash][extname]' } },
      },
    });
    for (const name of readdirSync(join(folder, 'assets'))) copyFileSync(join(folder, 'assets', name), join(out, 'assets', name));
    if (output.some(({ code }) => /0x[89a-f][\da-f]{7}u/i.test(code ?? ''))) throw new Error('a shader has a number that old browsers cannot read');
    const { fileName } = output.find(({ isEntry }) => isEntry), page = join(out, 'index.html');
    // The page stays dark until its words can be set as they should be.
    const line = `<script>if(${MISSING}&&'noModule'in document.createElement('script'))(function(d,s,r){r.visibility='hidden';s.type='module';s.src='/${fileName}';s.onerror=function(){r.visibility=''};d.head.appendChild(s)})(document,document.createElement('script'),document.documentElement.style)</script>`;
    writeFileSync(page, readFileSync(page, 'utf8').replace('</head>', () => `  ${line}\n  </head>`));
  } finally { rmSync(folder, { recursive: true, force: true }); }
}
