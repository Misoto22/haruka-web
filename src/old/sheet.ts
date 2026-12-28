import own from './old.css?inline';
import sheet from '../style.css?inline';

const UNITS: Record<string, () => number> = { px: () => 1, vw: () => innerWidth / 100, vh: () => innerHeight / 100 };
/** Pixels of a sum such as `100vw - 48px`, or nothing where it depends on something else. */
function pixels(sum: string): number | null {
  const flat = sum.replace(/calc\(/g, '(').trim();
  if (!/^\(?\s*-?[\d.]+(px|vw|vh)?(\s+[-+]\s+[\d.]+(px|vw|vh))*\s*\)?$/.test(flat)) return null;
  let total = 0;
  for (const [, sign, number, unit] of flat.matchAll(/(?:^\(?\s*|\s([-+])\s+)(-?[\d.]+)(px|vw|vh)?/g)) total += (sign === '-' ? -1 : 1) * Number(number) * (UNITS[unit] ?? UNITS.px)();
  return total;
}

/** The ends of the arguments that follow the bracket at `from`, the last one being the end of the function. */
function parts(text: string, from: number): string[] {
  const all: string[] = [];
  let depth = 0, start = from + 1;
  for (let i = from; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') { if (!--depth) { all.push(text.slice(start, i)); return all; } } else if (text[i] === ',' && depth === 1) { all.push(text.slice(start, i)); start = i + 1; }
  }
  return all;
}

/** These browsers know no `min()`, `max()` and `clamp()`: they get what comes out for the window as it is now. */
export function solved(text: string): string {
  const finder = /(^|[^\w-])(min|max|clamp)\(/g;
  let out = '', at = 0;
  for (let found = finder.exec(text); found; found = finder.exec(text)) {
    const open = found.index + found[0].length - 1, args = parts(text, open), end = open + args.join(',').length + 2;
    const values = args.map((one) => pixels(solved(one)));
    out += text.slice(at, found.index) + found[1];
    if (values.every((one): one is number => one !== null)) {
      const [first, second, third] = values;
      out += `${+(found[2] === 'clamp' ? Math.max(first, Math.min(second, third)) : Math[found[2] as 'min' | 'max'](...values)).toFixed(2)}px`;
    } else out += args[found[2] === 'clamp' ? 1 : 0];
    at = finder.lastIndex = end;
  }
  return out + text.slice(at);
}

/** Puts the translated style sheet in the place of the page's own. */
export function dress() {
  const style = document.createElement('style'), all = sheet + own;
  const write = () => { style.textContent = solved(all); };
  write();
  for (const one of document.querySelectorAll('head style, head link[rel=stylesheet]')) one.remove();
  document.head.append(style);
  addEventListener('resize', write);
}
