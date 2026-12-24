<div align="center">

# Haruka

**From the surface of the Earth to the edge of the known galaxies, in one continuous shot.**

[**haruka.pro**](https://haruka.pro) · [中文](https://haruka.pro/zh-hans/) · [繁體](https://haruka.pro/zh-hant/) · [日本語](https://haruka.pro/ja/)

<a href="https://haruka.pro"><img src="docs/pictures/journey.webp" width="960" alt="The camera leaves the Earth, passes the planets, 119,322 stars and the Milky Way, then visits Saturn, the space station, the Orion Nebula and a black hole"></a>

</div>

## TL;DR

- **What:** a 3D map of the universe in the browser. Scroll to leave the Earth, click anything to fly there. Nothing to install, no account.
- **Real:** maps from NASA missions, 119,322 stars at their measured distances, planets and spacecraft where they are today.
- **83 places:** planets, moons, 18 spacecraft, 24 constellations, nebulae, clusters, galaxies and the black hole in the middle of ours.
- **Fast:** the first picture needs about 400 KB, and it runs as smoothly as your screen can show.
- **Made with:** Rust (WebAssembly) for where things are, three.js and GLSL for how they look, TypeScript without a framework.
- **Try it:** open [haruka.pro](https://haruka.pro), or `pnpm install && pnpm dev`.

## A look around

| | |
|:---:|:---:|
| [<img src="docs/pictures/saturn.webp" alt="Saturn and its rings">](https://haruka.pro/saturn/)<br>**Saturn**, from Hubble's own maps | [<img src="docs/pictures/black-hole.webp" alt="The black hole Sagittarius A*">](https://haruka.pro/sagittarius-a-black-hole/)<br>**Sagittarius A\***, its light bent in the shader |
| [<img src="docs/pictures/station.webp" alt="The International Space Station above the Earth">](https://haruka.pro/international-space-station/)<br>**The space station**, NASA's own model above the Earth | [<img src="docs/pictures/orion.webp" alt="The constellation Orion between its real stars">](https://haruka.pro/constellations/orion/)<br>**Orion**, which falls apart when you fly out |
| [<img src="docs/pictures/jupiter.webp" alt="Jupiter">](https://haruka.pro/jupiter/)<br>**Jupiter**, as Cassini saw it | [<img src="docs/pictures/earth.webp" alt="The Earth at night with its polar lights">](https://haruka.pro/)<br>**The Earth**, with the lamps of its cities |

## What you can do

- **Fly** from a planet to the nearest galaxies and back without a cut.
- **Retrace a mission** from the launch pad on: Voyager, Cassini, Juno, Parker, Webb and others.
- **Compare true sizes** of a planet, its moons and the Earth beside each other.
- **Look things up:** every place has facts, sources and an address of its own, in English, 简体中文, 繁體中文 and 日本語.
- **Take it along:** installed from the browser, it works without a connection.

| To | Do |
|---|---|
| go closer or farther | scroll, pinch, or drag the scale on the right |
| turn | drag |
| go somewhere | click it, or arrow keys for the next one |
| fill the screen | <kbd>F</kbd> |

## Run it

It needs [Node](https://nodejs.org), [pnpm](https://pnpm.io), and [Rust](https://rustup.rs) with `rustup target add wasm32-unknown-unknown`.

```bash
pnpm install
pnpm dev      # http://localhost:2460
pnpm build    # typecheck and static files in dist/
pnpm test     # the Rust core
pnpm places   # compares the planets with JPL Horizons
```

| Folder | Holds |
|---|---|
| `core/` | where everything is and how the camera moves (Rust) |
| `src/` | the page: drawing, words, controls |
| `public/` | maps, models, pictures, music, stars |
| `server/` | adds up visits: daily sums, no cookies, nobody recognised |
| `scripts/` | how the files in `public/` were made, and the prerendered pages |

## Read more

- [How it works](docs/how-it-works.md): addresses, layers, spacecraft, what is loaded when.
- [What is real, and where it comes from](docs/data.md): what is measured, what is drawn, and the source of every file.

## Licence

The code is under the [GNU AGPL, version 3](LICENSE): use, change and share it, and whoever puts a changed version online shares its source too.

Maps, pictures, models, music and star data are not ours to license. Each keeps the terms of [its source](docs/data.md); the stars rest on
ESA's Gaia and Hipparcos, whose data are not for commercial use without permission. NASA, ESA and the others do not endorse this project.
