<div align="center">

# Haruka

**From the surface of the Earth to the edge of the known galaxies, in one continuous shot.**

[**haruka.pro**](https://haruka.pro) · [中文](https://haruka.pro/zh-hans/) · [繁體](https://haruka.pro/zh-hant/) · [日本語](https://haruka.pro/ja/)

<a href="https://www.rust-lang.org"><img src="docs/badges/rust.svg" height="36" alt="Rust"></a>
<a href="https://webassembly.org"><img src="docs/badges/webassembly.svg" height="36" alt="WebAssembly"></a>
<a href="https://threejs.org"><img src="docs/badges/threedotjs.svg" height="36" alt="three.js"></a>
<a href="https://www.khronos.org/webgl/"><img src="docs/badges/webgl.svg" height="36" alt="WebGL"></a>
<a href="https://www.typescriptlang.org"><img src="docs/badges/typescript.svg" height="36" alt="TypeScript"></a>
<a href="https://vite.dev"><img src="docs/badges/vite.svg" height="36" alt="Vite"></a>
<a href="https://workers.cloudflare.com"><img src="docs/badges/cloudflareworkers.svg" height="36" alt="Cloudflare Workers"></a>
<a href="https://www.python.org"><img src="docs/badges/python.svg" height="36" alt="Python"></a>

<a href="https://haruka.pro"><img src="docs/pictures/journey.webp" width="960" alt="From the Earth past the space station, with Cassini to Saturn and with Voyager 1 out of the solar system, to Scorpius, the black hole in the middle of the Milky Way and the galaxies"></a>

</div>

## TL;DR

- **What:** a 3D map of the universe in the browser. Scroll to leave the Earth, click anything to fly there. Nothing to install, no account.
- **Real:** maps from NASA missions, 119,322 stars at their measured distances, planets and spacecraft where they are today.
- **149 places:** planets, moons, a comet, 18 spacecraft, 41 landing sites and crashes, ten bright stars, the seven planets of the star TRAPPIST-1, 24 constellations, nebulae, clusters, galaxies, a pulsar and five black holes, each filmed in a way of its own.
- **Fast:** the first picture needs about 530 KB, and it runs as smoothly as your screen can show.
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
- **Stand where they came down:** the Apollo crews, the rovers of Mars, Huygens on Titan, and the probes that crashed. Each one comes down again before you.
- **Compare true sizes** of a planet, its moons and the Earth beside each other.
- **Look things up:** every place has facts, sources and an address of its own, in English, 简体中文, 繁體中文 and 日本語.
- **Take it along:** installed from the browser, it works without a connection.

| To | Do |
|---|---|
| go closer or farther | scroll, pinch, or drag the scale on the right |
| turn | drag |
| go somewhere | click it, or arrow keys for the next one |
| fill the screen | <kbd>F</kbd> |

## What it is built with

| | |
|---|---|
| **Rust → WebAssembly** | positions of planets, moons and spacecraft, and the way the camera flies |
| **three.js** | the scene: globes, models, stars and nebulae |
| **wgpu on WebGPU** | draws that scene where the browser and its graphics card can; everywhere else three.js draws it with WebGL 2 |
| **GLSL** | our own shaders for air, city lights, rings, rocket smoke and the light bent by the black hole |
| **TypeScript** | the page and its controls, strict and without a framework |
| **Vite** | the build, and a prerendered page for every place in four languages |
| **Cloudflare Workers** | the site, close to whoever opens it |
| **Python** | turns the raw maps and catalogues into the files in `public/` |

## Run it

It needs [Node](https://nodejs.org), [pnpm](https://pnpm.io), and [Rust](https://rustup.rs) with `rustup target add wasm32-unknown-unknown`.

```bash
pnpm install
pnpm dev      # http://localhost:2460
pnpm build    # typecheck and static files in dist/
pnpm test     # the Rust core
pnpm places   # compares the planets with JPL Horizons
pnpm watch    # flies between destinations in a real browser, and measures every picture
```

| Folder | Holds |
|---|---|
| `core/` | where everything is and how the camera moves (Rust) |
| `src/` | the page: drawing, words, controls |
| `public/` | maps, models, pictures, music, stars |
| `server/` | adds up visits (daily sums, no cookies, nobody recognised) and passes on the latest low orbits |
| `scripts/` | how the files in `public/` were made, and the prerendered pages |

## Read more

- [How it works](docs/how-it-works.md): addresses, layers, spacecraft, what is loaded when.
- [What is real, and where it comes from](docs/data.md): what is measured, what is drawn, and the source of every file.

## Licence

The code is under the [GNU AGPL, version 3](LICENSE): use, change and share it, and whoever puts a changed version online shares its source too.

Maps, pictures, models, music and star data are not ours to license. Each keeps the terms of [its source](docs/data.md); the stars rest on
ESA's Gaia and Hipparcos, whose data are not for commercial use without permission. NASA, ESA and the others do not endorse this project.
