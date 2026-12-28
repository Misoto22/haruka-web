// Whose maps, pictures and figures these are. `native/credits.mjs` takes them from here too: nothing but types may be imported.
import type { Words } from './locales/types';

const DAWN = 'NASA/JPL-Caltech/UCLA/MPS/DLR/IDA', OPAL = 'NASA/ESA/STScI, OPAL (PI: A. Simon)';
const USGS = 'https://astrogeology.usgs.gov/search/map/', PHOTOJOURNAL = 'https://science.nasa.gov/photojournal/', MAST = 'https://archive.stsci.edu/hlsp/opal/';

export const LICENCES = {
  by: ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  bySa: ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  by3: ['CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/'],
  by25: ['CC BY 2.5', 'https://creativecommons.org/licenses/by/2.5/'],
  byNc: ['CC BY-NC 3.0 IGO', 'https://creativecommons.org/licenses/by-nc/3.0/igo/'],
  cc0: ['CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  mit: ['MIT', 'https://opensource.org/license/mit'],
} satisfies Record<string, [string, string]>;
/** Terms in words of ours, and the page that states them. */
export const TERMS: Partial<Record<Term, string>> = { nasa: 'https://www.nasa.gov/nasa-brand-center/images-and-media/', free: 'https://github.com/nasa/NASA-3D-Resources#readme' };
export type Term = keyof Words['works']['terms'];
export type Change = keyof Words['works']['changes'];
export type Licence = keyof typeof LICENCES | Term;

/** Who made the map of each body, where it is, what it is called there, how it may be used and what was changed here. */
export const IMAGES: Record<string, [who: string, url: string, title: string, licence: Licence, changes?: Change[]]> = {
  mercury: ['NASA/JHU APL/Arizona State University/Carnegie Science', `${USGS}mercury_messenger_mdis_basemap_md3_color_global_mosaic_665m`, 'Mercury MESSENGER MDIS Basemap MD3 Color Global Mosaic 665m; relief and poles from the Global Basemap BDR 166m', 'open', ['corrected', 'filled']],
  venus: ['NASA/JPL-Caltech/USGS', `${USGS}venus_magellan_global_c3_mdir_synthetic_color_mosaic_4641m`, 'Venus Magellan Global C3-MDIR Synthetic Color Mosaic 4641m', 'open'],
  earth: ['NASA Earth Observatory', 'https://visibleearth.nasa.gov/collection/1484/blue-marble', 'Blue Marble Next Generation', 'nasa'],
  moon: ['NASA’s Scientific Visualization Studio', 'https://svs.gsfc.nasa.gov/4720', 'CGI Moon Kit', 'nasa'],
  mars: ['NASA/JPL-Caltech/USGS', `${USGS}mars_viking_global_color_mosaic_925m`, 'Mars Viking Global Color Mosaic 925m', 'open', ['corrected', 'contrast']],
  jupiter: ['NASA/JPL/Space Science Institute', `${PHOTOJOURNAL}cassinis-best-maps-of-jupiter-cylindrical-map/`, 'Cassini’s Best Maps of Jupiter (Cylindrical Map)', 'nasa'],
  saturn: [OPAL, `${MAST}opal-saturn-cycle-25`, 'OPAL - Saturn Cycle 25', 'opal', ['corrected', 'filled']],
  uranus: [OPAL, `${MAST}opal-uranus-cycle-31`, 'OPAL - Uranus Cycle 31', 'opal', ['corrected', 'contrast', 'filled']],
  neptune: [OPAL, `${MAST}opal-neptune-cycle-28`, 'OPAL - Neptune Cycle 28', 'opal', ['corrected', 'contrast', 'filled']],
  pluto: ['NASA/JHUAPL/SwRI/LPI', `${USGS}pluto_new_horizons_lorri_mvic_global_mosaic_300m`, 'Pluto New Horizons LORRI - MVIC Global Mosaic 300m', 'open', ['tinted', 'filled']],
  io: ['NASA/JPL/USGS', `${USGS}io_galileo_ssi_voyager_color_merged_global_mosaic_1km`, 'Io Galileo SSI / Voyager Color Merged Global Mosaic 1km', 'open', ['corrected']],
  europa: ['NASA/JPL/USGS', `${USGS}Europa/Voyager-Galileo/Europa_Voyager_GalileoSSI_global_mosaic_500m`, 'Europa Voyager - Galileo SSI Global Mosaic 500m', 'open', ['tinted', 'filled']],
  ganymede: ['NASA/JPL/USGS', `${USGS}ganymede_voyager_galileo_ssi_color_global_mosaic_1_4km`, 'Ganymede Voyager - Galileo SSI Color Global Mosaic 1.4km', 'open', ['corrected', 'contrast', 'filled']],
  callisto: ['NASA/JPL/USGS', `${USGS}callisto_galileo_voyager_global_mosaic_1km`, 'Callisto Galileo/Voyager Global Mosaic 1km', 'open', ['tinted', 'filled']],
  enceladus: ['NASA/JPL-Caltech/Space Science Institute/Lunar and Planetary Institute', `${PHOTOJOURNAL}color-maps-of-enceladus-2014/`, 'Color Maps of Enceladus - 2014', 'nasa', ['tinted']],
  titan: ['NASA/JPL-Caltech/Univ. Arizona', `${PHOTOJOURNAL}titan-mosaic-the-surface-under-the-haze/`, 'Titan Mosaic: The Surface Under the Haze', 'nasa', ['tinted']],
  triton: ['NASA/JPL/Lunar and Planetary Institute, Paul Schenk', `${USGS}triton_voyager_2_global_color_mosaic_600m`, 'Triton Voyager 2 Global Color Mosaic 600m', 'open', ['corrected', 'filled']],
  ceres: [DAWN, `${PHOTOJOURNAL}colorized-map-of-ceres-mercator-projection/`, 'Colorized Map of Ceres (Mercator Projection)', 'nasa', ['projection', 'filled']],
  vesta: [DAWN, `${USGS}vesta_dawn_fc_hamo_global_mosaic_60m`, 'Vesta Dawn FC HAMO Global Mosaic 60m', 'open', ['filled']],
  c67p: ['ESA/Rosetta/MPS for OSIRIS Team; DLR; LAM/PSI', 'https://doi.org/10.26007/34vg-8s07', 'Shape models of 67P/C-G, RO-C-MULTI-5-67P-SHAPE-V2.0: SHAP4S and SHAP5', 'cc0'],
};
/** Asked for by the OPAL team, word for word. */
export const OPAL_TEXT = 'This work used data acquired from the NASA/ESA HST Space Telescope, associated with OPAL program (PI: Simon, GO13937), and archived by the Space Telescope Science Institute, which is operated by the Association of Universities for Research in Astronomy, Inc., under NASA contract NAS 5-26555. All maps are available at http://dx.doi.org/10.17909/T9G593.';

const JPL = 'NASA/JPL Solar System Dynamics', SSD = 'https://ssd.jpl.nasa.gov/';
type Thing = keyof Words['works']['things'];
/** What it is here, then its title, author, page, licence and changes. */
export type Source = [Thing, string, string, string, Licence, Change[]?];
export const SKY: Source[] = [
  ['lamps', 'Black Marble 2016 (VIIRS)', 'NASA Earth Observatory / GIBS', 'https://nasa-gibs.github.io/gibs-api-docs/', 'nasa', ['lamps']],
  ['band', 'The Milky Way panorama', 'ESO/S. Brunier', 'https://www.eso.org/public/images/eso0932a/', 'by', ['calmed']],
];
export const DATA: Source[] = [
  ['stars', 'HYG Database v4.2', 'David Nash', 'https://www.astronexus.com/projects/hyg', 'bySa', ['converted']],
  ['stars', 'Gaia, in the star catalogue of Stellarium', 'ESA/Gaia/DPAC; Stellarium developers', 'https://github.com/Stellarium/stellarium/tree/master/stars/hip_gaia3', 'byNc'],
  ['clusters', 'Galactic Globular Cluster Database', 'H. Baumgardt et al.', 'https://people.smp.uq.edu.au/HolgerBaumgardt/globular/', 'facts'],
  ['galaxies', 'Updated Nearby Galaxy Catalog', 'I. D. Karachentsev, D. I. Makarov and E. I. Kaisina', 'https://arxiv.org/abs/1303.5328', 'facts'],
  ['orbits', 'Approximate Positions of the Planets', JPL, `${SSD}planets/approx_pos.html`, 'facts'],
  ['probes', 'Horizons System', JPL, `${SSD}horizons/`, 'facts'],
  ['low', 'CelesTrak', 'T. S. Kelso', 'https://celestrak.org', 'facts'],
  ['low', 'SatNOGS DB', 'Libre Space Foundation', 'https://db.satnogs.org', 'bySa'],
  ['low', 'Where the ISS at?', 'wheretheiss.at', 'https://wheretheiss.at', 'facts'],
  ['low', 'TLE API', 'Ivan Stanojević', 'https://tle.ivanstanojevic.me', 'facts'],
  ['minor', 'Small-Body Database', JPL, `${SSD}tools/sbdb_lookup.html`, 'facts'],
  ['worlds', 'Refining the Transit-timing and Photometric Analysis of TRAPPIST-1', 'E. Agol et al.', 'https://arxiv.org/abs/2010.01074', 'facts'],
  ['worlds', 'TRAPPIST-1: Global Results of the Spitzer Exploration Science Program Red Worlds', 'E. Ducrot et al.', 'https://arxiv.org/abs/2006.13826', 'facts'],
  ['reading', 'Wikipedia', 'Wikipedia contributors', 'https://www.wikipedia.org', 'bySa'],
];
