/** Where people and their machines have come down on other worlds, softly or not. Nothing here needs a page. */

/** What stands there in the end: one of NASA's models, or one built by `scripts/landers/`; both in `public/landers/`. */
export type Figure =
  | 'curiosity' | 'perseverance' | 'insight' | 'lem' | 'lemRover' | 'viking' | 'mer'
  | 'luna9' | 'lunokhod' | 'change' | 'changeReturn' | 'vikram' | 'slim' | 'blueGhost' | 'pathfinder' | 'phoenix' | 'zhurong' | 'mars3' | 'beagle' | 'venera7' | 'venera' | 'huygens'
  | 'sphere' | 'ranger' | 'stage' | 'beresheet' | 'luna25' | 'hakuto' | 'polar' | 'disc' | 'mars2';
/** On engines to the ground; let down on ropes by a flying crane; wrapped in airbags; below a parachute; by the drag of the air alone; or falling onto it. */
export type Arrival = 'engine' | 'crane' | 'bags' | 'chute' | 'drag' | 'fall' | 'burn';

export interface Landing {
  key: string;
  latin: string;
  /** Key of the body that it stands on. */
  world: 'moon' | 'mars' | 'venus' | 'titan' | 'mercury' | 'jupiter' | 'saturn';
  /** Degrees north and east. */
  at: [lat: number, lon: number];
  /** In universal time. */
  day: string;
  figure: Figure;
  arrival: Arrival;
  agencies: string[];
  /** Last sign of life, as exact as it is known; `now` for one that still works. Left out where nothing worked after the arrival. */
  until?: string;
  /** Kilometres driven, in the end or so far. */
  driven?: number;
  /** How many degrees the Sun stood above the ground then (JPL Horizons). Below 0 it was night. Left out where the moment or the place is not known well enough. */
  sun?: number;
  /** Where the Earth stood over a place on the Moon: how many degrees clockwise from the Sun, seen from above, and how high. */
  earth?: [turn: number, height: number];
  /** On the floor of a crater that the Sun never reaches, or in the dust storm that covered all of Mars in 1971. */
  sky?: 'shade' | 'storm';
  /** Degrees between the ground and the way of what crashed. */
  angle?: number;
  /** Kilometres per second at which it struck, where that is known. */
  speed?: number;
  /** Radius in metres of the hole that it left: measured from orbit, or else a guess. */
  crater?: number;
  /** How hilly the ground is there, from 0 to 1. */
  relief?: number;
}

const NASA = ['NASA'], SOVIET = ['Lavochkin'], CNSA = ['CNSA'], ISRO = ['ISRO'];
/** On each world, those that most people look for come first: where names would touch each other, the later ones stay away. */
export const LANDINGS: Landing[] = [
  { key: 'apollo11', latin: 'Apollo 11', world: 'moon', at: [0.6741, 23.473], day: '1969-07-20', figure: 'lem', arrival: 'engine', sun: 10.7, earth: [183, 59], agencies: NASA, until: '1969-07-21', relief: 0.1 },
  { key: 'apollo17', latin: 'Apollo 17', world: 'moon', at: [20.1908, 30.7717], day: '1972-12-11', figure: 'lemRover', arrival: 'engine', sun: 13.3, earth: [145, 45], agencies: NASA, until: '1972-12-14', driven: 35.7, relief: 1 },
  { key: 'change4', latin: 'Chang’e 4', world: 'moon', at: [-45.4446, 177.5991], day: '2019-01-03', figure: 'change', arrival: 'engine', sun: 31.5, agencies: CNSA, relief: 0.35 },
  { key: 'apollo15', latin: 'Apollo 15', world: 'moon', at: [26.1322, 3.6339], day: '1971-07-30', figure: 'lemRover', arrival: 'engine', sun: 12, earth: [107, 69], agencies: NASA, until: '1971-08-02', driven: 27.9, relief: 1 },
  { key: 'change3', latin: 'Chang’e 3', world: 'moon', at: [44.12, -19.51], day: '2013-12-14', figure: 'change', arrival: 'engine', sun: 24.4, earth: [32, 42], agencies: CNSA, relief: 0.15 },
  { key: 'apollo12', latin: 'Apollo 12', world: 'moon', at: [-3.0124, -23.4216], day: '1969-11-19', figure: 'lem', arrival: 'engine', sun: 5.1, earth: [356, 61], agencies: NASA, until: '1969-11-20', relief: 0.15 },
  { key: 'apollo16', latin: 'Apollo 16', world: 'moon', at: [-8.973, 15.5002], day: '1972-04-21', figure: 'lemRover', arrival: 'engine', sun: 14.8, earth: [234, 77], agencies: NASA, until: '1972-04-24', driven: 26.7, relief: 0.6 },
  { key: 'chandrayaan3', latin: 'Chandrayaan-3', world: 'moon', at: [-69.373, 32.319], day: '2023-08-23', figure: 'vikram', arrival: 'engine', sun: 8.6, earth: [257, 13], agencies: ISRO, until: '2023-09', driven: 0.1, relief: 0.4 },
  { key: 'luna9', latin: 'Луна-9', world: 'moon', at: [7.13, -64.37], day: '1966-02-03', figure: 'luna9', arrival: 'bags', sun: 3.4, earth: [8, 29], agencies: SOVIET, until: '1966-02-06', relief: 0.15 },
  { key: 'lunokhod1', latin: 'Луноход-1', world: 'moon', at: [38.238, -34.997], day: '1970-11-17', figure: 'lunokhod', arrival: 'engine', sun: 49.7, earth: [299, 33], agencies: SOVIET, until: '1971-09-14', driven: 10.5, relief: 0.15 },
  { key: 'change5', latin: 'Chang’e 5', world: 'moon', at: [43.0576, -51.9161], day: '2020-12-01', figure: 'changeReturn', arrival: 'engine', sun: 37.5, earth: [347, 29], agencies: CNSA, until: '2020-12', relief: 0.1 },
  { key: 'change6', latin: 'Chang’e 6', world: 'moon', at: [-41.6385, -153.9852], day: '2024-06-01', figure: 'changeReturn', arrival: 'engine', sun: 36.7, agencies: CNSA, until: '2024-06', relief: 0.4 },
  { key: 'apollo14', latin: 'Apollo 14', world: 'moon', at: [-3.6453, -17.4714], day: '1971-02-05', figure: 'lem', arrival: 'engine', sun: 10.3, earth: [7, 66], agencies: NASA, until: '1971-02-06', relief: 0.35 },
  { key: 'slim', latin: 'SLIM', world: 'moon', at: [-13.316, 25.251], day: '2024-01-19', figure: 'slim', arrival: 'engine', sun: 37.2, earth: [215, 68], agencies: ['JAXA'], until: '2024-04', relief: 0.4 },
  { key: 'blueGhost', latin: 'Blue Ghost Mission 1', world: 'moon', at: [18.56, 61.81], day: '2025-03-02', figure: 'blueGhost', arrival: 'engine', sun: 3.4, earth: [167, 26], agencies: ['Firefly Aerospace', 'NASA'], until: '2025-03-16', relief: 0.2 },
  { key: 'luna2', latin: 'Луна-2', world: 'moon', at: [29.1, 0], day: '1959-09-13', figure: 'sphere', arrival: 'fall', sun: 39.1, earth: [54, 55], angle: 60, agencies: ['OKB-1'], speed: 3.3, crater: 8, relief: 0.4 },
  { key: 'lcross', latin: 'LCROSS', world: 'moon', at: [-84.675, -48.725], day: '2009-10-09', figure: 'stage', arrival: 'fall', sun: 6.5, earth: [66, 7], sky: 'shade', angle: 86, agencies: NASA, speed: 2.5, crater: 13, relief: 1 },
  { key: 'falcon9', latin: 'Falcon 9 · 2025-010D', world: 'moon', at: [19.4759, -93.2862], day: '2026-08-05', figure: 'stage', arrival: 'fall', sun: 69.2, angle: 56, agencies: ['SpaceX'], speed: 2.4, crater: 9, relief: 0.5 },
  { key: 'chandrayaan2', latin: 'Vikram · Chandrayaan-2', world: 'moon', at: [-70.881, 22.784], day: '2019-09-06', figure: 'vikram', arrival: 'fall', sun: 6.3, earth: [277, 21], angle: 45, agencies: ISRO, crater: 1.5, relief: 0.5 },
  { key: 'luna25', latin: 'Луна-25', world: 'moon', at: [-57.865, 61.36], day: '2023-08-19', figure: 'luna25', arrival: 'fall', sun: 3.6, earth: [208, 15], angle: 4, agencies: ['Roscosmos'], crater: 5, relief: 0.6 },
  { key: 'beresheet', latin: 'Beresheet', world: 'moon', at: [32.5956, 19.3496], day: '2019-04-11', figure: 'beresheet', arrival: 'fall', sun: 9.3, earth: [124, 51], angle: 8, agencies: ['SpaceIL', 'IAI'], crater: 4, relief: 0.15 },
  { key: 'hakutoR', latin: 'Hakuto-R Mission 1', world: 'moon', at: [47.581, 44.094], day: '2023-04-25', figure: 'hakuto', arrival: 'fall', sun: 11.4, earth: [124, 25], angle: 88, agencies: ['ispace'], crater: 1.5, relief: 0.4 },
  { key: 'ranger7', latin: 'Ranger 7', world: 'moon', at: [-10.6, -20.58], day: '1964-07-31', figure: 'ranger', arrival: 'fall', sun: 22.4, earth: [128, 67], angle: 64, agencies: NASA, speed: 2.6, crater: 7, relief: 0.1 },

  { key: 'curiosity', latin: 'Mars Science Laboratory', world: 'mars', at: [-4.5895, 137.4417], day: '2012-08-06', figure: 'curiosity', arrival: 'crane', sun: 34, agencies: NASA, until: 'now', driven: 38.2, relief: 1 },
  { key: 'perseverance', latin: 'Mars 2020', world: 'mars', at: [18.4447, 77.4508], day: '2021-02-18', figure: 'perseverance', arrival: 'crane', sun: 39.5, agencies: NASA, until: 'now', driven: 45.2, relief: 0.6 },
  { key: 'opportunity', latin: 'MER-B', world: 'mars', at: [-1.9462, -5.5266], day: '2004-01-25', figure: 'mer', arrival: 'bags', sun: 70.9, agencies: NASA, until: '2018-06-10', driven: 45.2, relief: 0.05 },
  { key: 'spirit', latin: 'MER-A', world: 'mars', at: [-14.5718, 175.4785], day: '2004-01-04', figure: 'mer', arrival: 'bags', sun: 56.8, agencies: NASA, until: '2010-03-22', driven: 7.7, relief: 0.4 },
  { key: 'zhurong', latin: 'Tianwen-1', world: 'mars', at: [25.066, 109.925], day: '2021-05-14', figure: 'zhurong', arrival: 'engine', sun: 63.4, agencies: CNSA, until: '2022-05', driven: 1.9, relief: 0.1 },
  { key: 'viking1Lander', latin: 'Viking 1', world: 'mars', at: [22.697, -48.222], day: '1976-07-20', figure: 'viking', arrival: 'engine', sun: 39, agencies: NASA, until: '1982-11', relief: 0.15 },
  { key: 'pathfinder', latin: 'Sojourner', world: 'mars', at: [19.13, -33.22], day: '1997-07-04', figure: 'pathfinder', arrival: 'bags', sun: -34.5, agencies: NASA, until: '1997-09-27', driven: 0.1, relief: 0.3 },
  { key: 'insight', latin: 'InSight', world: 'mars', at: [4.5024, 135.6234], day: '2018-11-26', figure: 'insight', arrival: 'engine', sun: 55, agencies: NASA, until: '2022-12-15', relief: 0.05 },
  { key: 'phoenix', latin: 'Phoenix', world: 'mars', at: [68.2188, -125.7492], day: '2008-05-25', figure: 'phoenix', arrival: 'engine', sun: 30.6, agencies: NASA, until: '2008-11-02', relief: 0.05 },
  { key: 'viking2', latin: 'Viking 2', world: 'mars', at: [47.97, 134.26], day: '1976-09-03', figure: 'viking', arrival: 'engine', sun: 51, agencies: NASA, until: '1980-04', relief: 0.1 },
  { key: 'mars3', latin: 'Марс-3', world: 'mars', at: [-45, -158], day: '1971-12-02', figure: 'mars3', arrival: 'chute', sun: 37.6, sky: 'storm', agencies: SOVIET, until: '1971-12-02', relief: 0.3 },
  { key: 'schiaparelli', latin: 'ExoMars EDM', world: 'mars', at: [-2.07, -6.21], day: '2016-10-19', figure: 'disc', arrival: 'fall', sun: 62.3, angle: 86, agencies: ['ESA', 'Roscosmos'], speed: 0.15, crater: 1.2, relief: 0.05 },
  { key: 'mars2', latin: 'Марс-2', world: 'mars', at: [-45, -30], day: '1971-11-27', figure: 'mars2', arrival: 'fall', sky: 'storm', angle: 50, agencies: SOVIET, crater: 5, relief: 0.4 },
  { key: 'polarLander', latin: 'Mars Polar Lander', world: 'mars', at: [-76, 165], day: '1999-12-03', figure: 'polar', arrival: 'fall', sun: 18.7, angle: 90, agencies: NASA, crater: 0.8, relief: 0.2 },
  { key: 'beagle2', latin: 'Beagle 2', world: 'mars', at: [11.5265, 90.4295], day: '2003-12-25', figure: 'beagle', arrival: 'bags', sun: 54.8, agencies: ['ESA', 'UK Space Agency'], relief: 0.1 },

  { key: 'venera13', latin: 'Венера-13', world: 'venus', at: [-7.5, 303], day: '1982-03-01', figure: 'venera', arrival: 'drag', sun: 56.6, agencies: SOVIET, until: '1982-03-01', relief: 0.1 },
  { key: 'venera7', latin: 'Венера-7', world: 'venus', at: [-5, 351], day: '1970-12-15', figure: 'venera7', arrival: 'chute', sun: -15.6, agencies: SOVIET, until: '1970-12-15', relief: 0.15 },
  { key: 'huygens', latin: 'Huygens', world: 'titan', at: [-10.573, 167.665], day: '2005-01-14', figure: 'huygens', arrival: 'chute', sun: 56, agencies: ['ESA', 'NASA', 'ASI'], until: '2005-01-14', relief: 0.15 },
];

/** How the work of a probe that is shown on its orbit ended: on the ground, or as a shooting star. Under the key of the craft. */
export const ENDINGS: Landing[] = [
  { key: 'messenger', latin: 'MESSENGER', world: 'mercury', at: [54.4, -149.9], day: '2015-04-30', figure: 'ranger', arrival: 'fall', sun: 29.4, angle: 3, agencies: NASA, speed: 3.9, crater: 8, relief: 0.4 },
  { key: 'magellan', latin: 'Magellan', world: 'venus', at: [9, 0], day: '1994-10-13', figure: 'ranger', arrival: 'burn', agencies: NASA },
  { key: 'galileo', latin: 'Galileo', world: 'jupiter', at: [0, 0], day: '2003-09-21', figure: 'ranger', arrival: 'burn', sun: -38, agencies: NASA },
  { key: 'cassini', latin: 'Cassini', world: 'saturn', at: [9.4, 0], day: '2017-09-15', figure: 'ranger', arrival: 'burn', sun: 66, agencies: NASA },
];

const NASA_3D = 'https://science.nasa.gov/3d-resources/', RESOURCE = 'https://science.nasa.gov/resource/';
/** Where NASA offers the models that stand there: their titles and pages. The others are built by `scripts/landers/`. */
export const MODELS: Partial<Record<Figure | 'ingenuity', [title: string, url: string]>> = {
  curiosity: ['Curiosity Rover 3D Model', `${RESOURCE}curiosity-rover-3d-model/`], perseverance: ['Mars Perseverance Rover, 3D Model', `${RESOURCE}mars-perseverance-rover-3d-model/`], insight: ['InSight Lander 3D Model', `${RESOURCE}insight-lander-3d-model/`],
  mer: ['Mars Exploration Rover – Spirit and Opportunity', `${NASA_3D}mars-exploration-rover-spirit-and-opportunity/`], viking: ['Viking Lander', `${NASA_3D}viking-lander/`],
  ingenuity: ['Ingenuity Mars Helicopter', `${NASA_3D}ingenuity-mars-helicopter/`],
};

const byKey = new Map(LANDINGS.map((one) => [one.key, one]));
export const landingOf = (key: string | null) => (key === null ? undefined : byKey.get(key));
export const endingOf = (key: string) => ENDINGS.find((one) => one.key === key);
/** Whether nothing was left of it to work. */
export const isCrash = ({ arrival }: Landing) => arrival === 'fall' || arrival === 'burn';
