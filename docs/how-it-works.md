# How it works

Every destination has an address of its own in every language, such as `/mars/` and `/ja/mars/` (`src/address.ts`). The build writes a
page for each with its title, words and facts already in it, and the sitemap (`scripts/pages.mjs`); in the browser the address follows
the journey (`src/visited.ts`). `pnpm cards` draws the pictures that go with shared links (`public/cards/`) from a finished build.

The first picture needs about 400 KB: the page, the 8,783 brightest or named stars and a
small map of the Earth. The other stars, small maps and large maps follow in that order or
when they are first looked at. Every pixel of the screen is
drawn, as often as the screen can show it; only a graphics card that cannot reach 120 pictures
a second gets fewer pixels (`src/pace.ts`).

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
- **True sizes** (`src/sizes.ts`): in a close-up a planet stands behind its moon as through a long lens, so their sizes
  do not compare. The button on the card puts the planet, its moons and the Earth beside each other at one scale; on the Sun's card, the Sun and its planets.
- **Layers** (`#layers`): spacecraft, the orbits, the edge of the solar wind, and 24 constellations
  drawn between their real stars. Orbits are solid lines that fade behind the planet;
  constellations are blue dashes. Leaving the constellations leads back to where one was. Fly out
  and they fall apart, because the stars are at very different distances.

## Visits

`src/count.ts` tells the site which link a visitor came by, which places and functions are used, and roughly for how long; `server/`
adds that up by day, country, device and language in a Cloudflare D1 database (`server/visits.sql`). There are no cookies and no
addresses. Copies of the site elsewhere send nothing. `pnpm visits [days]` prints the sums. Apps such as Instagram often hide where a
link stood, so links that are shared carry a name: `https://haruka.pro/?from=instagram`. The page removes it from the address at once.

## Search engines and language models

Besides a page for every destination there is `/about/` in every language (`scripts/about.mjs`), `llms.txt` with a sentence and
`llms-full.txt` with the facts of every place, and structured data that ties each page to its entry at Wikidata
(`scripts/wikidata.json`). `pnpm site` tells the search engines of IndexNow what has changed.
