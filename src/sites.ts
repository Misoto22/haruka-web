import type patches from './cape.json';
import type { RocketName } from './rockets';

export type Flag = 'us' | 'ru' | 'kz' | 'fr' | 'eu';
export interface Site {
  pad: [lat: number, lon: number];
  ground: keyof typeof patches;
  /** The spaceport, whose name is translated, and the pad's own name. */
  port: 'cape' | 'kennedy' | 'baikonur' | 'kourou';
  complex: string;
  at: string;
  rocket: RocketName;
  /** Of the country that the pad stands in, and of whoever launched there. */
  flags: Flag[];
  /** Compass direction of the climb in degrees; east if left out. */
  heading?: number;
  /** How the probe is turned inside the nose, through which one can see it at first; left out where it was folded or in a cargo bay. */
  turn?: [number, number, number];
  /** Where it stays near the Earth there is no way through the solar system to tell: how many kilometres around the Earth to show at the end, whether the rocket itself went into orbit and how many kilometres up (400 if left out), and whether its way goes on after the launch. */
  near?: { reach: number; round: boolean; high?: number; on?: boolean };
}
const LC41 = { pad: [28.58345, -80.58297], ground: 'lc41', port: 'cape', complex: 'LC-41', flags: ['us'], turn: [0, 0, 0] } satisfies Partial<Site>;
const SLC17B = { pad: [28.446, -80.5656], ground: 'slc17', port: 'cape', complex: 'SLC-17B', flags: ['us'], rocket: 'delta2' } satisfies Partial<Site>;
const LC39B = { pad: [28.62722, -80.62083], ground: 'lc39b', port: 'kennedy', complex: 'LC-39B', flags: ['us'], rocket: 'shuttle' } satisfies Partial<Site>;
/** Where and when they left, in universal time. */
export const SITES: Record<string, Site> = {
  iss: { pad: [46.0708, 62.9847], ground: 'site81', port: 'baikonur', complex: '81/23', at: '1998-11-20T06:40Z', rocket: 'proton', flags: ['kz', 'ru'], heading: 63, near: { reach: 2.6e4, round: true } },
  hubble: { ...LC39B, at: '1990-04-24T12:33Z', near: { reach: 2.6e4, round: true, high: 612 } },
  chandra: { ...LC39B, at: '1999-07-23T04:31Z', near: { reach: 4.2e5, round: false } },
  webb: { pad: [5.2403, -52.7685], ground: 'ela3', port: 'kourou', complex: 'ELA-3', at: '2021-12-25T12:20Z', rocket: 'ariane5', flags: ['fr', 'eu'], near: { reach: 5e6, round: false, on: true } },
  parker: { pad: [28.5318, -80.565], ground: 'slc37', port: 'cape', complex: 'SLC-37B', at: '2018-08-12T07:31Z', rocket: 'delta4Heavy', flags: ['us'], turn: [0, 0, 0] },
  junoProbe: { ...LC41, at: '2011-08-05T16:25Z', rocket: 'atlasV' },
  pioneer10: { pad: [28.47155, -80.5383], ground: 'lc36', port: 'cape', complex: 'LC-36A', at: '1972-03-03T01:49Z', rocket: 'atlas', flags: ['us'], turn: [0, 0, 0] },
  pioneer11: { pad: [28.4683, -80.5411], ground: 'lc36', port: 'cape', complex: 'LC-36B', at: '1973-04-06T02:11Z', rocket: 'atlas', flags: ['us'], turn: [0, 0, 0] },
  voyager2: { ...LC41, at: '1977-08-20T14:29Z', rocket: 'titan' },
  voyager1: { ...LC41, at: '1977-09-05T12:56Z', rocket: 'titan' },
  newHorizons: { ...LC41, at: '2006-01-19T19:00Z', rocket: 'atlasV' },
  lro: { ...LC41, at: '2009-06-18T21:32Z', rocket: 'atlas401', turn: undefined, near: { reach: 1.1e6, round: false } },
  viking1: { ...LC41, at: '1975-08-20T21:22Z', rocket: 'titan', turn: undefined },
  magellan: { ...LC39B, at: '1989-05-04T18:47Z' },
  galileo: { ...LC39B, at: '1989-10-18T16:53Z' },
  cassini: { pad: [28.5621, -80.5772], ground: 'slc40', port: 'cape', complex: 'SLC-40', at: '1997-10-15T08:43Z', rocket: 'titan4', flags: ['us'] },
  messenger: { ...SLC17B, at: '2004-08-03T06:15Z' },
  dawn: { ...SLC17B, at: '2007-09-27T11:34Z' },
};
