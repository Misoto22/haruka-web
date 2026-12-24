/** How the words of the card are set; the build sets them in the same way (`scripts/pages.mjs`), so that nothing moves when the program takes over. */
export const WIDE = /[\u3000-\u9fff\uff00-\uffef]/;

/** How long a heading is, for the style sheet to choose its size. */
export function sizeOf(title: string) {
  const room = [...title].reduce((sum, c) => sum + (WIDE.test(c) ? 1 : 0.6), 0);
  return room > 9 ? 'longer' : room > 5.1 ? 'long wider' : room > 3.7 ? 'long' : '';
}

/** As on an instrument: the figures large, their units small. A name with a number in it stays as it is. */
export function bitsOf(value: string): ['b' | 'small' | '', string][] {
  // A pad's number stays in one piece.
  const said = value.replace(/-(?=\d)/g, '\u2011');
  return /^[^A-Z]*\d/.test(said) ? said.split(/(\d[\d.,\u2011:]*)/).filter(Boolean).map((bit) => [/^\d/.test(bit) ? 'b' : 'small', bit]) : [['', said]];
}
