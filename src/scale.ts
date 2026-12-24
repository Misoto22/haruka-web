import { END, stopAt } from './core';
import { t } from './i18n';
import { PC_AU, PC_LY, AU_KM } from './bodies';

export { END, closerBy, distanceAt, placeOf } from './core';

const LY_AU = PC_AU / PC_LY;

/** Light-years from which the whole galaxy is in view, from which its large neighbour is as well, and from which the nearest cluster of galaxies is. */
export const [GALAXY, NEIGHBOURS, REALM] = [3, 4, 5].map((quarter) => Math.round(stopAt(quarter) / LY_AU));
/** The whole journey is one number: 0 is a planet filling the screen, 1 the galaxy, GROUP the galaxy with its neighbour, and END the galaxies around them. */
export const GROUP = END - 0.25;

export function inWords(au: number): string {
  const km = au * AU_KM;
  if (km < 1) return t.metres(Number((km * 1000).toPrecision(2)));
  if (km < 1e8) return t.km(km);
  return au < 0.05 * LY_AU ? t.au(au) : t.ly(au / LY_AU);
}
