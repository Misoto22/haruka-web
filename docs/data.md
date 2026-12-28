# What is real, and where it comes from

- **Stars**: position, brightness and colour from the HYG catalogue, distances from
  Gaia as Stellarium's catalogue lists them; the brightest stars, which dazzle Gaia, keep
  those of Hipparcos. Stars without a usable distance are left out (119,322 of 119,626 rows
  remain). Checked star by star against Stellarium: directions agree within 0.05°. A star's
  temperature and size are estimates from its spectral type or colour and its
  brightness; its surface is drawn, not photographed.
- **Planets**: maps from NASA, sizes to scale, positions computed for today from
  JPL's approximate Keplerian elements (`pnpm places` compares them with JPL
  Horizons: within 0.1°), asteroids from the elements in JPL's
  Small-Body Database. The shader adds a little fine relief
  to most of them where a close-up asks for more than the map holds. Only
  small bodies that a spacecraft has photographed from close by are shown. Halos are
  exaggerated, and light always comes from beside or above the viewer, except while a probe flies past a planet: then the
  Sun stands where it stood. The Earth is lit from the side, so that the lamps of its cities show. Its polar lights are drawn: they lie around the magnetic poles and at
  their real height, but do not follow the weather of the day.
- **Milky Way**: from the solar system it is a photograph of the real sky, brightened, in its real direction.
  In the view of the whole solar system the planets are drawn far larger than life,
  or they would be invisible. Their poles point where the IAU has them, so rings and moons share one plane; only
  Pluto is upright, as in the pictures of New Horizons. The giant planets, Vesta and Ceres are as much shorter from pole to
  pole than across as they really are (`flat` in `data/bodies.json`); for the others, under 1 %, it cannot be seen.
- **Colours of planets and moons** are close to what the eye would see, made a little stronger. Two exceptions: Venus is the radar map of its
  ground and Titan the ground in infrared, as both would be plain balls of haze. The Sun is orange here by custom; from space it is white.
  How fast bodies turn is our own choice, the same for most; that Venus and Uranus turn the other way is real.
  Worlds without air that could be seen have no halo.
- **Moons**: real sizes and distances around their planet, and orbits fitted to JPL
  Horizons for 2024 to 2031 (at most 1.2° off in those years). In the close-up of a moon
  its planet stands behind it larger than from where the viewer is, as a long lens
  would show it from farther away. Each turns the right side to its planet (`near`), so with the planet behind it the far side
  is seen. The Moon and Triton (`facing`) are seen from the planet's side instead: that is the face that we know from
  the sky, and the only one that Voyager 2 saw well.
- **Spacecraft**: ways and places from JPL Horizons, on from its last day by orbit or speed. How Jupiter, Saturn and
  Mercury caught Juno, Galileo, Cassini and MESSENGER is recorded as well, for the whole first orbit. The dashed line beside it is
  calculated: where the probe would have gone without its engine, or past a planet without gravity.
  Horizons does not have Viking 1 and Magellan. Viking 1 brakes as its navigators wrote it down: orbits before and after, and the 38 minutes
  in which the engine ran, from [Viking Navigation](https://ntrs.nasa.gov/citations/19800012912) (JPL Publication 78-38). Magellan's first orbit is reckoned back from the earliest one in
  the navigation files of JPL's [NAIF](https://naif.jpl.nasa.gov/naif/), six days later. For its last hours before Venus we assume that the motor pushed straight against its way.
  What a spacecraft still carried is there until the day it let go of it: Viking's lander, Huygens, Galileo's probe and Magellan's motor (`src/riders.ts`). Their shapes are simplified.
  The orbits of the station and Hubble are real (CelesTrak; online the [SatNOGS DB](https://db.satnogs.org), [Where the ISS at?](https://wheretheiss.at) and
  the [TLE API](https://tle.ivanstanojevic.me)) and renewed several times a day; without a network, and in
  copies of the site elsewhere, they are those of the day `scripts/crafts.py` ran. Such low orbits change within weeks, as does
  that of the Lunar Reconnaissance Orbiter, so where on them they are is then only right soon after that day. The Earth behind a spacecraft is drawn as through a lens, and
  which way each one points and turns is our own choice.
- **Landings and crashes** (`src/landings.ts`): days and places from NASA's pages and Wikipedia's
  [list of landings on extraterrestrial bodies](https://en.wikipedia.org/wiki/List_of_landings_on_extraterrestrial_bodies),
  after the pictures of the Lunar Reconnaissance Orbiter where it found them. Distances driven are as of October 2026.
  Mars 2 and 3, Mars Polar Lander and the Veneras are known to a few degrees at best, and Luna 2 to about one.
  The ground is made up: only how hilly it is, the colour of the sky, the pull of the world, how high the Sun stood at that hour, and where the Earth
  stands over the Moon follow the real place. The Sun and the Earth come from JPL Horizons. Pathfinder and Venera 7 came down at night, and LCROSS fell where the Sun
  never shines: there the picture is brighter than an eye would see it. The dust storm around Mars 2 and 3 is real, how far one sees in it is a guess. The models of Curiosity, Perseverance, InSight, Viking, Opportunity and Ingenuity
  are NASA's; the others, with the Apollo lander, its crew and their car, are built by `scripts/landers/` after photographs and drawings, in their real sizes, with small parts simplified. How each one came down is real (engines, crane,
  airbags, parachute, free fall), as are the places of the engines and, where it is known, the angle of a crash. Its pace is shortened, airbags bounce fewer times, clear flames are drawn
  so that they can be seen, and which way a lander faces is often our own choice. The last seconds before a crash are our own picture of it, as nobody saw one. Holes are as wide as they were measured for LCROSS, Falcon 9, Luna 25, Ranger 7 and MESSENGER, and guessed for the others.
- **The edge of the solar wind** (heliopause) is drawn at the mean distance at which the
  two Voyagers crossed it, about 120 AU. Its real shape is not known, least of all on the
  far side, where the drawing opens and fades. The dates of the flights are NASA's, from
  the pages of each mission; for Voyager 2's crossing its pages differ, and we use
  5 November 2018.
- **Constellations**: the stars are real; which ones are joined is our own choice
  (`scripts/figures.py`), as there is no official figure.
- **Clusters, nebulae and neighbour galaxies**: photographs at their real place,
  distance and size. All were taken from Earth or its orbit, so they always face the
  viewer: nobody knows the other side. They stand upright as they were published, not turned as on the sky. In the view of the whole galaxy the small ones
  are drawn larger, or they would be invisible. `scripts/deep.py` crops them and
  darkens the edges, and takes away the Milky Way's own stars around the Andromeda Galaxy.
- **Nearby galaxies**: 856 points of light at their catalogued place, up to about 85 million
  light-years away and nearly complete only to 36 million. Brightness and size stand for the light they give, colour
  for their type. Most lie near one plane, which the view makes level. The Virgo Cluster
  around M87 has some 1,500 galaxies, of which only M87 is shown.
  How the points are tilted is made up.
  Farther out, on the flights to and from M87\* and TON 618, the stars and galaxies that pass by are made up.
- **Stars**: size and temperature are worked out from brightness and colour, so they can be off by a third. No star but the
  Sun can be seen well from here: what moves on them is drawn. On giants like Betelgeuse the cells are as huge, the outline
  as uneven and the gas around it as wide as models and the few blurred pictures suggest; their pace is ours.
- **TRAPPIST-1 and its seven planets** (`data/worlds.json`): sizes, masses, distances and the light that reaches them are measured
  ([Agol et al. 2021](https://arxiv.org/abs/2010.01074)). Where each planet stands today follows from the times at which it
  passes in front of its star ([Ducrot et al. 2020](https://arxiv.org/abs/2006.13826)), good to about an hour. Beside the star their time runs up to
  14,000 times as fast, or nobody would see them move. Which way the orbits lie on the sky is not known; here they lie as level as they can.
  **What the planets look like is made up**: nobody has seen more of them than a point beside the star. `scripts/worlds.py` paints ground, ice,
  water and clouds to fit how warm and dense each one is, and that Webb found no thick air around the inner two. That each always turns the
  same side to the star is expected, not seen. The spots of the star are drawn; that it has some is measured. From farther away the planets are drawn larger than they are.
- **Comet 67P** (`src/comet.ts`): the shape is measured, to a few metres. The Sun, its gas and its dust are not those of today: the comet is
  shown as in early 2015, when Rosetta saw jets rise from the neck. Where the jets rise is real as far as the pictures show; their
  threads, their number and their brightness are drawn, and so are the tails. The ground is far darker than it looks, darker than coal, and nearly the same grey
  everywhere. No colour map exists: its shades follow how much of the sky each place sees, and the stains and the rubble finer than ten metres are drawn. The orbit (`data/bodies.json`) is JPL's of December 2026.
- **Enceladus**: shown with its south pole up, or its fountains would point out of the picture. They are drawn; where they
  rise is real, their height is not to scale.
- **Black holes**: calculated in the shader, not photographed. Light is followed on
  its bent way around a black hole that does not turn, through a disc whose colour,
  tilt and streaks are our own choice (the gas moves towards us on its brighter side, as it must), as are the beams of M87\*, of which the one towards us is the brighter, and how near the stars beside Cygnus X-1 and Gaia BH1 stand;
  `data/holes.json` holds what makes each one different. The second image of the disc is kept, except
  where it is only a hairline, and the thinner ones after it are left out. From afar the photographs by the Event Horizon
  Telescope stand for Sagittarius A\* and M87\*. The masses are 4.3 million, 6.5 billion, 21, 9.3 and 40.7 billion Suns
  (Sagittarius A\*, M87\*, Cygnus X-1, Gaia BH1, TON 618); that of TON 618 is uncertain by a factor of a few.
  Its distance is the one at which it is now, 5.59 Gpc; its light set out about ten billion years ago.
- **Crab Pulsar**: drawn, not photographed. That it is some 24 km wide, turns 30 times a second, sends out two beams and
  drives a wind into its nebula is known; the lines of its field, the spiral of the wind and their colours are an illustration, and
  not to scale with each other. It turns about 150 times slower here, also because flashes that fast can harm people.
- **Milky Way**: an illustration with the published size, bar angle and distance
  to the centre. The arms trail the way the Galaxy turns, but
  they are not a survey.

## Texts

The facts in the descriptions, questions and answers were checked in December 2026. These will age first:

- The nearest known black hole: Gaia BH1 until [December 2026](https://arxiv.org/abs/2612.05617), when nearer ones turned up in Gaia DR4 (preprint).
- Whether Andromeda will hit the Milky Way: about one half in a study of 2025, over 90% in [one of December 2026](https://arxiv.org/abs/2612.10982) (preprint).
- The end of the space station, the state of Voyager 1, the number of Saturn's moons, and the dates of missions still to come.

## Data

`public/` holds small derived files. To make them again from the originals:

```bash
uv run scripts/prepare.py <planet maps folder> <blue marble jpg> <blue marble land png> <hyg csv.gz> <folder with stars_[012]_0v0_*.cat>
```

- `stars-near.bin`, `stars-far.bin`, `stars.json`: derived from the
  [HYG database v4.2](https://www.astronexus.com/projects/hyg) by David Nash,
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Changes: ecliptic
  axes, quantised place (0.004° and 0.006 %), magnitude and colour, unusable distances removed. Most distances are Gaia's
  (ESA/Gaia/DPAC), read from
  [Stellarium's catalogue](https://github.com/Stellarium/stellarium/tree/master/stars/hip_gaia3). The derived
  files carry the same licence.
- `maps/earth.webp`, and `earth-large.webp` (8192 px) for whoever comes close: NASA Earth Observatory, Blue Marble
  Next Generation. The land is the layer `BlueMarble_NextGeneration` of
  [GIBS](https://nasa-gibs.github.io/gibs-api-docs/), the sea that of topography and bathymetry, August 2004. No clouds.
- `maps/earth-night.webp`: NASA Earth Observatory, Black Marble 2016 (VIIRS), through
  [GIBS](https://nasa-gibs.github.io/gibs-api-docs/). Only the lamps are kept.
- `maps/milky-way.webp`: [the Milky Way panorama](https://www.eso.org/public/images/eso0932a/), ESO/S. Brunier,
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Turned from galactic to equatorial coordinates; single stars
  and planets are taken out and the sky away from the band is darkened. Both are made by
  `uv run scripts/heavens.py <eso0932a.jpg>`.
- `maps/trappist1*`: painted by `uv run scripts/worlds.py`, no photographs and no licence of others.
- `music/`: *Aurora*, *Shadows and Dust*, *The Spaces Between*, *Aphelion* and, for the black holes, *Horizons*, *Katabasis*,
  *Decoherence* and *Emergent* by
  [Scott Buckley](https://www.scottbuckley.com.au/library/), released under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Loudness evened, compressed to AAC at 96 kbit/s:
  `ffmpeg -i in.mp3 -map 0:a -af loudnorm=I=-20:TP=-2:LRA=20 -ar 44100 -c:a aac_at -b:a 96k -movflags +faststart out.m4a`.
- `music/record-*`: what the Voyagers carry. The
  [greetings](https://commons.wikimedia.org/wiki/File:Voyager_Golden_Record_-_Greetings_In_55_Languages.mp3) and the
  [Sounds of Earth](https://science.nasa.gov/mission/voyager/golden-record-contents/sounds/)
  ([copy used](https://archive.org/details/the-golden-voyager-record)) are NASA's own. The performances of the
  music on the record are protected, so three of its pieces are here in other recordings: Bach by the Lexington Bach Choir
  Orchestra (CC BY 3.0), Mozart by the Siam Philharmonic Orchestra (CC BY 2.5), Beethoven from Musopen (public domain).
  The links are in the credits (`src/credits.ts`). Loudness evened, compressed to AAC.
- The other maps, resized and compressed:

| Original | Source | Credit | Changed here |
|---|---|---|---|
| `mercury.png` | [MESSENGER MD3 colour mosaic](https://astrogeology.usgs.gov/search/map/mercury_messenger_mdis_basemap_md3_color_global_mosaic_665m), layer `MESSENGER_Color` of the [USGS map server](https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/mercury/mercury_simp_cyl.map&SERVICE=WMS&REQUEST=GetCapabilities), 4096 px, 0° to 360° | NASA/JHU APL/Arizona State University/Carnegie Science | Brightness only, tinted grey. Relief, poles and gaps come from the [basemap BDR](https://astrogeology.usgs.gov/search/map/mercury_messenger_mdis_global_basemap_bdr_166m), layer `MESSENGER` (`mercury-grey.png`, same size) |
| `venus.tif` | [Magellan C3-MDIR synthetic colour, 8192 px](https://astrogeology.usgs.gov/search/map/venus_magellan_global_c3_mdir_synthetic_color_mosaic_4641m) | NASA/JPL-Caltech/USGS | |
| `moon.tif` | [LRO colour map, `lroc_color_poles_4k.tif`](https://svs.gsfc.nasa.gov/4720) | NASA's Scientific Visualization Studio | |
| `io.tif` | [Galileo and Voyager colour mosaic](https://astrogeology.usgs.gov/search/map/io_galileo_ssi_voyager_color_merged_global_mosaic_1km) | NASA/JPL/USGS | Less green; the orange of its infrared filter turned into the pale yellow that the eye would see |
| `europa.tif` | [Voyager and Galileo mosaic, grey](https://astrogeology.usgs.gov/search/map/Europa/Voyager-Galileo/Europa_Voyager_GalileoSSI_global_mosaic_500m) | NASA/JPL/USGS | Coloured; unseen south filled |
| `ganymede.tif` | [Voyager and Galileo colour mosaic](https://astrogeology.usgs.gov/search/map/ganymede_voyager_galileo_ssi_color_global_mosaic_1_4km) | NASA/JPL/USGS | Less green, more contrast; unseen parts filled |
| `callisto.tif` | [Voyager and Galileo mosaic, grey](https://astrogeology.usgs.gov/search/map/callisto_galileo_voyager_global_mosaic_1km) | NASA/JPL/USGS | Coloured; unseen parts filled |
| `enceladus.tif` | [Cassini colour map, PIA18435](https://science.nasa.gov/photojournal/color-maps-of-enceladus-2014/) | NASA/JPL-Caltech/Space Science Institute/Lunar and Planetary Institute | Coloured closer to what the eye would see |
| `titan.tif` | [Cassini at 938 nm, PIA22770](https://science.nasa.gov/photojournal/titan-mosaic-the-surface-under-the-haze/) | NASA/JPL-Caltech/Univ. Arizona | Coloured |
| `triton.tif` | [Voyager 2 colour mosaic](https://astrogeology.usgs.gov/search/map/triton_voyager_2_global_color_mosaic_600m) | NASA/JPL/Lunar and Planetary Institute, Paul Schenk | Coloured closer to what the eye would see; unseen north filled |
| `ceres.jpg` | [Dawn, PIA20354](https://science.nasa.gov/photojournal/colorized-map-of-ceres-mercator-projection/) | NASA/JPL-Caltech/UCLA/MPS/DLR/IDA | Mercator projection undone; the south pole, which lay in the dark, filled with ground from elsewhere on Ceres |
| `vesta.png` | [Dawn HAMO mosaic, 4096 px](https://astrogeology.usgs.gov/search/map/vesta_dawn_fc_hamo_global_mosaic_60m) | NASA/JPL-Caltech/UCLA/MPS/DLR/IDA | The north pole, which lay in the dark, filled with ground from elsewhere on Vesta |
| `mars.tif` | [Viking colour mosaic, 23059 px](https://astrogeology.usgs.gov/search/map/mars_viking_global_color_mosaic_925m) | NASA/JPL-Caltech/USGS | Brighter, relief made stronger; coloured closer to what the eye would see |
| `jupiter.jpg` | [Cassini, PIA07782](https://science.nasa.gov/photojournal/cassinis-best-maps-of-jupiter-cylindrical-map/) | NASA/JPL/Space Science Institute | |
| `saturn.tif` | [Hubble OPAL 2018a, F395N-F502N-F631N](https://archive.stsci.edu/hlsp/opal/opal-saturn-cycle-25) | OPAL, see below | Colour corrected. The south was out of view and repeats the north |
| `uranus.tif` | [Hubble OPAL 2023a, F467M-F547M-F657N](https://archive.stsci.edu/hlsp/opal/opal-uranus-cycle-31) | OPAL, see below | Coloured, belts made stronger; unseen south filled |
| `neptune.tif` | [Hubble OPAL 2021a, F467M-F547M-F657N](https://archive.stsci.edu/hlsp/opal/opal-neptune-cycle-28) | OPAL, see below | Coloured in the pale blue found by [Irwin et al. 2024](https://doi.org/10.1093/mnras/stad3761), belts made stronger; unseen north filled |
| `pluto.png` | [New Horizons mosaic, grey](https://astrogeology.usgs.gov/search/map/pluto_new_horizons_lorri_mvic_global_mosaic_300m), layer `NEWHORIZONS_PLUTO_MOSAIC` of the [USGS map server](https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/pluto/pluto_simp_cyl.map&SERVICE=WMS&REQUEST=GetCapabilities), 4096 px, 0° to 360° | NASA/JHUAPL/SwRI/LPI | Coloured close to what the eye would see; the south, which lay in the dark, filled with ground from elsewhere on Pluto |

OPAL asks for this acknowledgement:

> This work used data acquired from the NASA/ESA HST Space Telescope, associated
> with OPAL program (PI: Simon, GO13937), and archived by the Space Telescope
> Science Institute, which is operated by the Association of Universities for
> Research in Astronomy, Inc., under NASA contract NAS 5-26555. All maps are
> available at http://dx.doi.org/10.17909/T9G593.

### Spacecraft

`src/crafts.json` is made by `uv run scripts/crafts.py` (JPL Horizons and
[CelesTrak](https://celestrak.org)). `public/crafts/` holds NASA's models from
[NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources), free and without
copyright; Viking 1 was built for this page after NASA's drawings, with guessed colours; New Horizons is from [science.nasa.gov](https://science.nasa.gov/resource/new-horizons-3d-model/).
They were compressed with [glTF Transform](https://gltf-transform.dev) (meshopt, WebP
pictures of at most 1024 px). NASA's file holds the station's mirror image; `mirrored` in `src/crafts.ts` puts it right.

Whoever comes close to the station gets a second model, `iss-fine.pack`: 23 MB with 1.8 million
faces, the handrails and all the original pictures. It is fetched only then. Its pictures stay
compressed on the graphics card (KTX2). To make it (needs Node and uv):

```bash
cd scripts/station-fine && npm install && node make.mjs <original.glb> ../../public/crafts/iss-fine.pack
```

The model that everyone sees first, `iss.glb`, which the apps use as well, is made out of that one: 139,000 faces, without handrails
and cables, and all pictures in one. Run in `scripts/station-fine/`:

```bash
node far.mjs ../../public/crafts/iss-fine.pack <folder> && uv run far.py <folder> <folder>/iss.glb
npx @gltf-transform/cli meshopt <folder>/iss.glb ../../public/crafts/iss.glb --quantize-position 16
```

The names of the station's parts appear for whoever comes close. Where each part is stands in
`src/parts.ts`, read from the names and boxes in the same original file.

NASA's files were painted for older programs, so `src/finish.ts` says again what each surface is made of: foil, metal, cloth,
solar cells. `public/crafts/foil.webp` holds the creases of the foil; it comes from NASA's model of New Horizons. Where a file
gives a part no surface, as with Parker's heat shield, it is painted after photographs of the spacecraft.

`public/crafts/c67p.glb` is comet 67P, made by `uv run scripts/comet.py <folder>` out of two models in
[RO-C-MULTI-5-67P-SHAPE-V2.0](https://doi.org/10.26007/34vg-8s07) (NASA's Planetary Data System, CC0), both measured in the pictures of OSIRIS
(ESA/Rosetta/MPS for OSIRIS Team MPS/UPD/LAM/IAA/SSO/INTA/UPM/DASP/IDA): `CG_DLR_SPG_SHAP4S_4M` by F. Preusker and F. Scholten (DLR) for the north, where it is
sharper, and `CG_SPC_SHAP5_003M_CART` by L. Jorda (LAM) and R. Gaskell (PSI) for the south, which the first one hardly saw and fills with large
faces. What gets lost with the fewer faces, 170,000 of four million, is in a picture of the ground's slope (4096 px).

The small `-ball.webp` pictures are the same models, rendered at 192 px.

### Landers

`public/landers/` holds the landers in metres. Curiosity, Perseverance, InSight and Ingenuity are NASA's files, packed. All others come from Blender without its window:

```sh
pip install bpy scipy scikit-image pillow      # Python 3.13
python scripts/landers/pictures.py             # foil, quilting, cloth, cells and the flag
python scripts/landers/build.py [names...]     # the models; those of Viking and the twins are fetched from NASA
```

`kit.py` holds the parts that they are put together from. A model brings its shape and the shade in its corners; what its surfaces are made of
is said in `src/landers.ts`, by the names of the paints, so that all of them share a few small pictures.

### The launch pads

`public/launch/` and `src/cape.json` are made by `uv run scripts/cape.py`: aerial pictures of Florida
from the USGS ([The National Map](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer),
public domain) inside NASA's Blue Marble from [GIBS](https://nasa-gibs.github.io/gibs-api-docs/).
Baikonur and Kourou come from [Sentinel-2 cloudless 2016](https://s2maps.eu) by EOX IT Services GmbH
(contains modified Copernicus Sentinel data 2016, CC BY 4.0). They show the pads as they are today and are fetched
when a flight is opened. The other rockets are built in `src/rockets.ts`; the Space Shuttle is put together from the parts in
[NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) by `blender -b -P scripts/shuttle.py`. The flags are
from Wikimedia Commons.

`src/climbs.json` is made by `uv run scripts/climbs.py` from JPL Horizons: the ways from the launch pads until the
Earth is left behind, and the loops of Webb around the point behind it. `src/passes.json` is made by `uv run scripts/passes.py` from JPL Horizons: the whole ways of Juno and Parker, and
the path of every fly-by. `scripts/orbiters/caught.py` adds how planets caught four of the probes. `src/orbiters.json` holds the same for the probes that went into orbit:
`scripts/orbiters/recorded.py` reads it from Horizons, and `scripts/orbiters/computed.py` calculates the ways of
Magellan and Viking 1, which Horizons does not have, from the days on which they left and arrived. `scripts/orbiters/braked.py` then adds how these two were caught.

### Beyond the stars

`public/deep/` comes from the originals below, cropped to a square, resized and
compressed, all under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/):

```bash
uv run scripts/deep.py <folder with the originals>
```

| Object | Original | Credit |
|---|---|---|
| Sagittarius A* | [eso2208-eht-mwa](https://www.eso.org/public/images/eso2208-eht-mwa/) | EHT Collaboration |
| M87* | [eso1907a](https://www.eso.org/public/images/eso1907a/) | EHT Collaboration |
| Orion Nebula | [heic0601a](https://esahubble.org/images/heic0601a/) | NASA, ESA, M. Robberto (STScI/ESA) and the Hubble Space Telescope Orion Treasury Project Team |
| Crab Nebula | [heic0515a](https://esahubble.org/images/heic0515a/) | NASA, ESA and Allison Loll/Jeff Hester (Arizona State University). Acknowledgement: Davide De Martin (ESA/Hubble) |
| Eagle Nebula | [eso0926a](https://www.eso.org/public/images/eso0926a/) | ESO |
| Carina Nebula | [eso1250a](https://www.eso.org/public/images/eso1250a/) | ESO. Acknowledgement: VPHAS+ Consortium/Cambridge Astronomical Survey Unit |
| 47 Tucanae | [eso1302a](https://www.eso.org/public/images/eso1302a/) | ESO/M.-R. Cioni/VISTA Magellanic Cloud survey. Acknowledgement: Cambridge Astronomical Survey Unit |
| Omega Centauri | [eso0844a](https://www.eso.org/public/images/eso0844a/) | ESO |
| Hercules Cluster | [opo0840a](https://esahubble.org/images/opo0840a/) | NASA, ESA, and the Hubble Heritage Team (STScI/AURA) |
| M54 | [potw1145a](https://esahubble.org/images/potw1145a/) | ESA/Hubble & NASA |
| Large Magellanic Cloud | [eso1914a](https://www.eso.org/public/images/eso1914a/) | ESO/VMC Survey |
| Small Magellanic Cloud | [eso1714a](https://www.eso.org/public/images/eso1714a/) | ESO/VISTA VMC |
| Andromeda Galaxy | [heic1112f](https://esahubble.org/images/heic1112f/) | ESA/Hubble & Digitized Sky Survey 2. Acknowledgment: Davide De Martin (ESA/Hubble) |
| Triangulum Galaxy | [eso1424a](https://www.eso.org/public/images/eso1424a/) | ESO |
| Cigar Galaxy | [heic0604a](https://esahubble.org/images/heic0604a/) | NASA, ESA and the Hubble Heritage Team (STScI/AURA). Acknowledgment: J. Gallagher (University of Wisconsin), M. Mountain (STScI) and P. Puxley (NSF) |
| Bode's Galaxy | [heic0710a](https://esahubble.org/images/heic0710a/) | NASA, ESA and the Hubble Heritage Team (STScI/AURA). Acknowledgment: A. Zezas and J. Huchra (Harvard-Smithsonian Center for Astrophysics) |
| Centaurus A | [eso1221a](https://www.eso.org/public/images/eso1221a/) | ESO |
| Sculptor Galaxy | [eso1025a](https://www.eso.org/public/images/eso1025a/) | ESO/J. Emerson/VISTA. Acknowledgment: Cambridge Astronomical Survey Unit |
| Southern Pinwheel Galaxy | [eso0825a](https://www.eso.org/public/images/eso0825a/) | ESO |
| Pinwheel Galaxy | [heic0602a](https://esahubble.org/images/heic0602a/) | European Space Agency & NASA. Acknowledgements: K.D. Kuntz (GSFC), F. Bresolin (University of Hawaii), J. Trauger (JPL), J. Mould (NOAO), Y.-H. Chu (University of Illinois, Urbana); Davide De Martin (ESA/Hubble); Canada-France-Hawaii Telescope/J.-C. Cuillandre/Coelum; George Jacoby, Bruce Bohannan, Mark Hanna/NOAO/AURA/NSF |
| Whirlpool Galaxy | [heic0506a](https://esahubble.org/images/heic0506a/) | NASA, ESA, S. Beckwith (STScI), and The Hubble Heritage Team (STScI/AURA) |
| Sombrero Galaxy | [opo0328a](https://esahubble.org/images/opo0328a/) | NASA/ESA and The Hubble Heritage Team (STScI/AURA) |
| M87 | [heic0815f](https://esahubble.org/images/heic0815f/) | NASA, ESA, and the Hubble Heritage Team (STScI/AURA). Acknowledgment: P. Cote (Herzberg Institute of Astrophysics) and E. Baltz (Stanford University) |

Distances and masses of globular clusters: [Baumgardt et al.](https://people.smp.uq.edu.au/HolgerBaumgardt/globular/).
Distances of the centre: [GRAVITY 2019](https://arxiv.org/abs/1904.05721); Carina:
[Shull et al. 2021](https://arxiv.org/abs/2103.07922); Large Magellanic Cloud:
[Pietrzyński et al. 2019](https://arxiv.org/abs/1903.08096); Small Magellanic Cloud:
[Graczyk et al. 2020](https://arxiv.org/abs/2010.08754); Andromeda Galaxy:
[Li et al. 2021](https://arxiv.org/abs/2107.08029); Eagle Nebula: ESO's picture page.
Triangulum Galaxy: [Breuval et al. 2023](https://arxiv.org/abs/2304.00037); M101:
[Beaton et al. 2019](https://arxiv.org/abs/1908.06120); M51:
[McQuinn et al. 2016](https://arxiv.org/abs/1606.04120); M104:
[McQuinn et al. 2016](https://arxiv.org/abs/1610.03857); M87:
[EHT 2019](https://arxiv.org/abs/1906.11243); the other galaxies, and `galaxies.json`:
[Updated Nearby Galaxy Catalog](https://arxiv.org/abs/1303.5328), table `J/AJ/145/101/catalog`
at VizieR with the columns Name, RAJ2000, DEJ2000, BMag, TT and Dist, saved as
tab-separated values and turned by `python3 scripts/galaxies.py <catalogue tsv>`.

### Selling something made with this

As the sources state it, looked up in December 2026; this is not legal advice. The stars are the one part that may not be sold as
it is: ESA puts both [Gaia](https://www.cosmos.esa.int/web/gaia-users/license) and
[Hipparcos](https://www.cosmos.esa.int/web/hipparcos/catalogues), on which HYG rests, under CC BY-NC 3.0 IGO and asks for a request to
`data.licences@esa.int` [before any commercial use](https://www.cosmos.esa.int/web/esdc/terms-and-conditions).
Two teams offer the pictures on their own pages for non-commercial use only
([MESSENGER](https://messenger.jhuapl.edu/), [New Horizons](https://pluto.jhuapl.edu/Galleries/Usage-Policy.php)), so Mercury and Pluto
come from the mosaics that the USGS publishes without access constraints, asking only that the authors are named.
The rest is public domain, under NASA's guidelines or under Creative Commons licences that allow sale with credit.

NASA material may be used freely with credit, but never to suggest that NASA
endorses a product ([guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)).
Its insignia is not used here for that reason: space agencies get a drawn probe, other
sources their own mark from [Simple Icons](https://simpleicons.org).

The credits in the page give for each work its title, author, source, licence and changes, the
form that Creative Commons [recommends](https://wiki.creativecommons.org/wiki/Recommended_practices_for_attribution).
