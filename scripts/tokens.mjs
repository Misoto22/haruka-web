import { readFileSync } from 'node:fs';

/** The tokens of the style sheet, for pages that stand without it. */
export const TOKENS = readFileSync(new URL('../src/tokens.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/ ?([{};,]) ?/g, '$1').replace(/: /g, ':').trim();
