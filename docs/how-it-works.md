# How it works

Every destination has an address of its own in every language, such as `/mars/` and `/ja/mars/` (`src/address.ts`). The build writes a
page for each with its title, words and facts already in it, and the sitemap (`scripts/pages.mjs`); in the browser the address follows
the journey (`src/visited.ts`). `pnpm cards` draws the pictures that go with shared links (`public/cards/`) from a finished build.

The first picture needs about 530 KB: the page, the 8,783 brightest or named stars and a
small map of the Earth. The other stars, small maps and large maps follow in that order or
when they are first looked at. Every pixel of the screen is
drawn, as often as the screen can show it; only a graphics card that cannot reach 120 pictures
a second gets fewer pixels (`src/pace.ts`). Phones and tablets keep what suits them for the next visit, and draw thirty pictures
a second while only the sky turns.

Scroll or pinch to change distance, drag to turn, click a planet or star to go
there, arrow keys for the next one. The scale on the right can be dragged.

The interface speaks Simplified and Traditional Chinese, English and Japanese
(`src/locales/`; TypeScript makes sure no text is missing). Sources and thanks are
on the credits page (`src/credits.ts`).

Words that light up under the pointer explain themselves when clicked, and the glossary lists them all
(`src/glossary.ts`; the texts are in `src/locales/`), each with a link to its Wikipedia article in the language of the page.

The button at the top right, or F, fills the whole screen; the buttons then hide until the pointer moves.
Two fingers on a trackpad turn the view, and a pinch zooms. Installed from the browser, or after "keep everything" in the
panel, the page also works without a connection (`src/worker.js`).

"Read more" on a card opens two or three questions about the place or landing with their answers (`src/reading.ts`). They stand in `src/stories/`, one
file per language, which is fetched when it is first needed; the build also writes them into the page of the place. To add a place, put
its key into `TOLD` (`src/stories/types.ts`): TypeScript then asks for it in every language. A place that is not there has no button.

A map says which spacecraft took it (`src/seen.ts`); a click leads to that craft, and to that moment of its flight.

The button at the top left opens a panel with everything that can be visited, the layers,
the music, the language, the glossary and the credits. The short row at the bottom holds the
same places as pictures, one kind at a time.

- **Moons** and **spacecraft** are reached from the row on their planet's card, from the panel
  or by a click on their dot. While a planet is looked at, they go around it: their time runs fast
  (the innermost moon needs 40 seconds), but equally fast for all moons of a planet, so
  their speeds beside each other are true (`src/moving.ts`).
- **Spacecraft**: eighteen. Those at work, and those on their way out, are where they are today; those whose work
  has ended (MESSENGER, Magellan, Viking 1, Galileo, Cassini, Dawn) are on an orbit from their working days, and the card says from when. A model is fetched when somebody goes there.
  Their flights can be retraced from the launch on (`src/route.ts`, `src/trace.ts`, `src/launch.ts`).
  The rockets are built in code at their real size (`src/rockets.ts`).
- **Landings** (`src/ground.ts`, `src/landers.ts`, `src/landings.ts`): the ground of another world is a scene of its own, in metres,
  and covers the sky while it is open. It is a net of rings that lie closer together towards the middle; a crash cuts its hole into them.
  Its landers are built by `scripts/landers/`. Dust and stones fly by a formula in the shader, so any moment can be drawn without those before it.
- **True sizes** (`src/sizes.ts`): in a close-up a planet stands behind its moon as through a long lens, so their sizes
  do not compare. The button on the card puts the planet, its moons and the Earth beside each other at one scale; on the Sun's card, the Sun and its planets.
- **Layers** (`#layers`): spacecraft, the orbits, the edge of the solar wind, and 24 constellations
  drawn between their real stars. Orbits are solid lines that fade behind the planet;
  constellations are blue dashes. Leaving the constellations leads back to where one was. Fly out
  and they fall apart, because the stars are at very different distances.

## Old browsers

The program is written for browsers of today. The build writes it a second time for those that cannot read it, down to Chromium 63,
which Samsung's televisions of 2019 have (`scripts/old.mjs`): in older JavaScript, with the Rust as JavaScript too, and with a style
sheet that says the same in older words. `src/old/` adds what is missing there. A line in the head of the page asks for it only where
it is needed; other browsers load none of it. Those devices have a weak graphics card, so there the picture gets every
line of the screen only while it is at rest, and fewer in motion, as many as they keep up with (`src/old/pace.ts`). It has no glass, no
smooth edges, not the finest maps and models, and not the costliest parts of the shaders (`CHANGES` in `scripts/old.mjs`). On Samsung's televisions a line at the top says how fast it runs (`src/old/gauge.ts`).
A new function of the browser that is used in `src/` may need a substitute in `src/old/patches.ts`.

## Visits

`src/count.ts` tells the site which link a visitor came by, which places and functions are used, and roughly for how long; `server/`
adds that up by day, country, device and language in a Cloudflare D1 database (`server/visits.sql`). There are no cookies and no
addresses. Copies of the site elsewhere send nothing. `pnpm visits [days]` prints the sums. Apps such as Instagram often hide where a
link stood, so links that are shared carry a name: `https://haruka.pro/?from=instagram`. The page removes it from the address at once.

## Low orbits

The space station and Hubble leave their computed place within weeks, so the page asks `/api/orbits` for the latest orbits before it
draws. `server/orbits.js` gets them from the SatNOGS DB and others that pass on the same measurements (CelesTrak does not answer Cloudflare), at most every six hours and only when somebody asks, and keeps the last ones in
the same D1 database. Without an answer after a second and a half the page uses those in `src/crafts.json`, as copies of the site elsewhere always do.

## Search engines and language models

Besides a page for every destination there is `/about/` in every language (`scripts/about.mjs`), `llms.txt` with a sentence and
`llms-full.txt` with the facts and questions of every place, and structured data that ties each page to its entry at Wikidata
(`scripts/wikidata.json`). The panel links to every place, to `/about/` and to the other languages with real links, because search
engines press no buttons. `pnpm site` tells the search engines of IndexNow what has changed.
