/** Draws the badges of README.md from the logos of simple-icons: `node scripts/badges.mjs`. */
import { mkdirSync, writeFileSync } from 'node:fs';
import * as icons from 'simple-icons';

/** Logo, words, how wide the words are, and the colour of the brand, or one near it that is seen on a white and on a black page. */
const BADGES = [
  ['Rust', 'Rust', 32, '#b7410e'],
  ['Webassembly', 'WebAssembly', 94, '#654ff0'],
  ['Threedotjs', 'three.js', 53, '#30363d'],
  ['Webgl', 'WebGL', 51, '#a31515'],
  ['Typescript', 'TypeScript', 74, '#3178c6'],
  ['Vite', 'Vite', 27, '#8b3dff'],
  ['Cloudflareworkers', 'Cloudflare Workers', 135, '#c2570c'],
  ['Python', 'Python', 48, '#2f6d9f'],
];
const HIGH = 36;

mkdirSync('docs/badges', { recursive: true });
for (const [key, words, long, colour] of BADGES) {
  const { path } = icons[`si${key}`], wide = 14 + 18 + 9 + long + 16;
  writeFileSync(`docs/badges/${key.toLowerCase()}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${HIGH}" viewBox="0 0 ${wide} ${HIGH}" role="img" aria-label="${words}">
  <rect width="${wide}" height="${HIGH}" rx="8" fill="${colour}"/>
  <path transform="translate(14 9) scale(.75)" fill="#fff" d="${path}"/>
  <text x="41" y="23" textLength="${long}" lengthAdjust="spacingAndGlyphs" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif" font-size="15" font-weight="500" fill="#fff">${words}</text>
</svg>
`);
}
