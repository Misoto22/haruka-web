/** Puts shaders together as `WebGLProgram` of three.js does, down to plain GLSL without conditions, for the kinds of material that three.js brings along. */
import { ShaderChunk } from 'three';

const include = (text: string): string => text.replace(/^[ \t]*#include +<([\w./]+)>/gm, (_, name: string) => {
  const chunk = (ShaderChunk as Record<string, string>)[name];
  if (chunk === undefined) throw new Error(`no chunk ${name}`);
  return include(chunk);
});
const unroll = (text: string) => text.replace(/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g, (_, from: string, to: string, body: string) =>
  Array.from({ length: Math.max(0, Number(to) - Number(from)) }, (_, n) => body.replace(/\[\s*i\s*\]/g, `[ ${n + Number(from)} ]`).replace(/UNROLLED_LOOP_INDEX/g, String(n + Number(from)))).join(''));

/** What a condition of the preprocessor comes to. Names without a value count as 0. */
function holds(condition: string, names: Map<string, string>): boolean {
  const words = condition.replace(/\bdefined\s*(?:\(\s*(\w+)\s*\)|(\w+))/g, (_, a?: string, b?: string) => (names.has((a ?? b)!) ? '1' : '0')).match(/\w+|&&|\|\||[<>=!]=|[<>!()+*-]/g) ?? [];
  let at = 0;
  const one = (): number => {
    const word = words[at++];
    if (word === '!') return Number(!one());
    if (word === '-') return -one();
    if (word === '(') { const value = level(0); at++; return value; }
    const value = names.get(word) ?? word;
    return Number.parseFloat(value) || 0;
  };
  const steps: Record<string, (a: number, b: number) => number>[] = [
    { '||': (a, b) => Number(!!a || !!b) }, { '&&': (a, b) => Number(!!a && !!b) }, { '==': (a, b) => Number(a === b), '!=': (a, b) => Number(a !== b) },
    { '<': (a, b) => Number(a < b), '>': (a, b) => Number(a > b), '<=': (a, b) => Number(a <= b), '>=': (a, b) => Number(a >= b) }, { '+': (a, b) => a + b, '-': (a, b) => a - b }, { '*': (a, b) => a * b },
  ];
  const level = (n: number): number => {
    if (n === steps.length) return one();
    let value = level(n + 1);
    while (words[at] in steps[n]) { const step = steps[n][words[at++]]; value = step(value, level(n + 1)); }
    return value;
  };
  return !!level(0);
}

/** Leaves out what conditions leave out, and writes plain names for what they stand for. Those that take something in brackets stay. */
function settle(text: string): string {
  const names = new Map<string, string>(), out: string[] = [];
  /** For each condition we are in: whether its lines count, and whether one of its branches has counted yet. */
  const within: { on: boolean; done: boolean; above: boolean }[] = [];
  const spoken = (line: string): string => line.replace(/\b[A-Za-z_]\w*\b/g, (word) => { const value = names.get(word); return value ? spoken(value) : word; });
  for (const line of text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').split('\n')) {
    const [, order, rest = ''] = /^\s*#\s*(\w+)\s*(.*?)\s*$/.exec(line) ?? [], here = within.at(-1), on = here?.on ?? true;
    if (order === 'if' || order === 'ifdef' || order === 'ifndef') {
      const yes = on && (order === 'if' ? holds(rest, names) : names.has(rest) === (order === 'ifdef'));
      within.push({ on: yes, done: yes, above: on });
    } else if (order === 'elif' || order === 'else') {
      const yes = here!.above && !here!.done && (order === 'else' || holds(rest, names));
      Object.assign(here!, { on: yes, done: here!.done || yes });
    } else if (order === 'endif') within.pop();
    else if (!on) continue;
    else if (order === 'define') {
      const [, name, brackets, value] = /^(\w+)(\([^)]*\))?\s*(.*)$/.exec(rest)!;
      if (brackets) out.push(`#define ${name}${brackets} ${spoken(value)}`); else names.set(name, value);
    } else if (order === 'undef') names.delete(rest);
    else if (order !== 'pragma' && order !== 'extension' && line.trim()) out.push(spoken(line));
  }
  return out.join('\n');
}

export interface Counts { directional: number; point: number; hemisphere: number; shadows: number }
/** `defines` come first, as lines. */
export function assembled(text: string, defines: string, counts: Counts = { directional: 0, point: 0, hemisphere: 0, shadows: 0 }): string {
  // The card turns light into display values itself.
  const whole = include(text.replace(/#include <colorspace_fragment>/g, 'gl_FragColor = cardShown(gl_FragColor);'))
    .replace(/NUM_DIR_LIGHTS/g, String(counts.directional)).replace(/NUM_POINT_LIGHTS/g, String(counts.point)).replace(/NUM_HEMI_LIGHTS/g, String(counts.hemisphere)).replace(/NUM_DIR_LIGHT_SHADOWS/g, String(counts.shadows))
    .replace(/\b(?:NUM_[A-Z_]+|UNION_CLIPPING_PLANES)\b/g, '0');
  return settle(`${defines}\n${unroll(whole)}`);
}
