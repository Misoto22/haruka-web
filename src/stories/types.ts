/** Every destination that has more to read than its card says. A place that is not here simply has no button for it. */
export const TOLD = [
  'sun', 'mercury', 'venus', 'earth', 'moon', 'iss', 'hubble', 'chandra', 'webb', 'parker', 'lro', 'mars', 'viking1', 'vesta', 'c67p', 'ceres',
  'dawn', 'jupiter', 'io', 'europa', 'ganymede', 'callisto', 'galileo', 'junoProbe', 'saturn', 'enceladus', 'titan', 'cassini', 'uranus',
  'neptune', 'triton', 'pluto', 'newHorizons', 'pioneer11', 'pioneer10', 'voyager2', 'voyager1', 'messenger', 'magellan', 'proxima',
  'sirius', 'vega', 'arcturus', 'aldebaran', 'polaris', 'antares', 'betelgeuse', 'rigel', 'deneb', 'trappist1', 'trappist1b',
  'trappist1c', 'trappist1d', 'trappist1e', 'trappist1f', 'trappist1g', 'trappist1h', 'm42', 'm1', 'crabpulsar', 'm16',
  'carina', 'tuc47', 'omegacen', 'm13', 'sgra', 'gaiabh1', 'cygx1', 'm87star', 'ton618', 'm54', 'lmc', 'smc', 'm31', 'm33', 'm82', 'm81',
  'cena', 'ngc253', 'm83', 'm101', 'm51', 'm104', 'm87', 'Ari', 'Tau', 'Gem', 'Cnc', 'Leo', 'Vir', 'Lib', 'Sco', 'Sgr', 'Cap', 'Aqr', 'Psc',
  'Ori', 'UMa', 'UMi', 'Cas', 'Cyg', 'Lyr', 'Aql', 'CMa', 'Peg', 'And', 'Oph', 'Cru',
  'apollo11', 'apollo12', 'apollo14', 'apollo15', 'apollo16', 'apollo17', 'luna9', 'lunokhod1', 'change3', 'change4', 'change5',
  'change6', 'chandrayaan3', 'slim', 'blueGhost', 'luna2', 'lcross', 'falcon9', 'chandrayaan2', 'luna25', 'beresheet', 'hakutoR',
  'ranger7', 'curiosity', 'perseverance', 'opportunity', 'spirit', 'zhurong', 'viking1Lander', 'viking2', 'pathfinder', 'insight',
  'phoenix', 'mars3', 'mars2', 'polarLander', 'beagle2', 'schiaparelli', 'venera7', 'venera13', 'huygens',
] as const;
export type Told = (typeof TOLD)[number];
export const isTold = (key: string): key is Told => (TOLD as readonly string[]).includes(key);

/** Questions that people ask about a place, and answers that can stand alone. Every language has the same ones in the same order. */
export type Stories = Record<Told, [question: string, answer: string][]>;
