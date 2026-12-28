import { CRAFTS } from './crafts';

/** Who took the pictures that a map is made of, and when. A date is as exact as its source: a day, a month or a year. */
export interface Shot {
  /** Key of the spacecraft, or the name of one that is not shown here. */
  by: string;
  tool: string;
  from: string;
  to?: string;
}
export type How = 'light' | 'radar' | 'heat';
const galileo = { by: 'galileo', tool: 'SSI', from: '1996', to: '2001' }, voyager1 = { by: 'voyager1', tool: 'ISS' }, voyager2 = { by: 'voyager2', tool: 'ISS' };
const hubble = { by: 'hubble', tool: 'WFC3' }, dawn = { by: 'dawn', tool: 'FC' }, cassini = { by: 'cassini', tool: 'ISS' };
export const SEEN: Record<string, { how?: How; shots: Shot[] }> = {
  mercury: { shots: [{ by: 'messenger', tool: 'MDIS', from: '2011-03-18', to: '2015-04-30' }] },
  venus: { how: 'radar', shots: [{ by: 'magellan', tool: 'SAR', from: '1990-09', to: '1992-09' }] },
  earth: { shots: [{ by: 'Terra', tool: 'MODIS', from: '2004-08' }, { by: 'Suomi NPP', tool: 'VIIRS', from: '2016' }] },
  moon: { shots: [{ by: 'lro', tool: 'LROC', from: '2010-01-21', to: '2013-05-01' }] },
  mars: { shots: [{ by: 'viking1', tool: 'VIS', from: '1976', to: '1980' }, { by: 'Viking 2', tool: 'VIS', from: '1976', to: '1978' }] },
  jupiter: { shots: [{ ...cassini, from: '2000-12-11', to: '2000-12-12' }] },
  io: { shots: [{ ...voyager1, from: '1979-03-05' }, galileo] },
  europa: { shots: [{ ...voyager2, from: '1979-07-09' }, galileo] },
  ganymede: { shots: [{ ...voyager1, from: '1979-03-06' }, { ...voyager2, from: '1979-07-09' }, galileo] },
  callisto: { shots: [{ ...voyager1, from: '1979-03-06' }, { ...voyager2, from: '1979-07-08' }, galileo] },
  saturn: { shots: [{ ...hubble, from: '2018-06-06' }] },
  enceladus: { shots: [{ ...cassini, from: '2005', to: '2014' }] },
  titan: { how: 'heat', shots: [{ ...cassini, from: '2004-07', to: '2017-09' }] },
  uranus: { shots: [{ ...hubble, from: '2023-09-17' }] },
  neptune: { shots: [{ ...hubble, from: '2021-09-06' }] },
  triton: { shots: [{ ...voyager2, from: '1989-08-25' }] },
  pluto: { shots: [{ by: 'newHorizons', tool: 'LORRI, MVIC', from: '2015-07-14' }] },
  ceres: { shots: [{ ...dawn, from: '2015-08-17', to: '2015-10-23' }] },
  vesta: { shots: [{ ...dawn, from: '2011-10' }] },
};

/** The spacecraft, where it is one of ours. */
export const takerOf = ({ by }: Shot) => CRAFTS.find(({ key }) => key === by);
const partOf = (day: string, end: boolean) => {
  const [year, month, date] = day.split('-').map(Number);
  return month ? Date.UTC(year, month - 1 + (end && !date ? 1 : 0), date || (end ? 0 : 1), 12) : Date.UTC(year, end ? 11 : 0, end ? 31 : 1, 12);
};
/** The middle of the time in which the pictures were taken. */
export const momentOf = ({ from, to = from }: Shot) => (partOf(from, false) + partOf(to, true)) / 2;
/** The span of days, months or years, as far as the source tells it. */
export function spanWords({ from, to = from }: Shot, region: string) {
  const exact = from.split('-').length;
  const write = new Intl.DateTimeFormat(region, { timeZone: 'UTC', year: 'numeric', ...(exact > 1 && { month: 'short' }), ...(exact > 2 && { day: 'numeric' }) });
  const a = partOf(from, false), b = partOf(to, exact < 3);
  return to === from ? write.format(a) : write.formatRange(a, b);
}
