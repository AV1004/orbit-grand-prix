# Credits

Almost everything in valay.orbit is original to this project. The exceptions
are two Earth source maps and the font, listed below with their licences.

## Original assets (made for this site)

| What | How it was made |
|---|---|
| Planet, Moon, Sun and ring textures (`public/textures/*.webp`) | Baked by `scripts/textures.ts` from procedural noise (storms, Jupiter's red spot, Saturn's polar storms, craters and mountains). Earth is traced from the maps below and recoloured |
| Spaceship, station, satellites, rover bases, lander, monument, race car, balls, bowling pin, cartridges, thali, samosa, ice crystals | Low-poly primitives in `src/space/` and `src/sections/` |
| Film posters and game labels | Original abstract SVG illustrations in `src/ui/posters.ts`. Titles appear as plain text; no official artwork, logos or character designs |
| Sounds (`public/audio/*.wav`) | Synthesised from oscillators and filtered noise by `scripts/audio.ts` |
| Favicon, OG image | Hand-written SVG; a render of this site |
| Photo (`public/images/valay.webp`) | Valay's own photo |
| Project screenshots (`public/projects/*.webp`) | Screenshots of Valay's own projects |

The race car on Uranus is a generic open-wheel shape in plain colours: no real team, livery, sponsor, logo or driver likeness. Driver names appear only as plain text.

## Third-party assets

| Asset | Source | Licence |
|---|---|---|
| Earth day map (`tools/textures/src/earth-day-sss.jpg`), used to trace coastlines, ice and dry land | [Solar System Scope](https://www.solarsystemscope.com/textures/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (recoloured and stylised) |
| Earth city lights (`tools/textures/src/earth-night-nasa.png`) | NASA Earth Observatory "Earth at Night", via the three.js examples | Public domain (NASA) |
| Space Grotesk font (`public/fonts/`) | Florian Karsten, via [Fontsource](https://fontsource.org/fonts/space-grotesk) | SIL Open Font License 1.1 |

## Open-source libraries

| Library | Licence |
|---|---|
| [three.js](https://threejs.org) | MIT |
| [troika-three-text](https://github.com/protectwise/troika) | MIT |
| [postprocessing](https://github.com/pmndrs/postprocessing) | Zlib |
| [howler.js](https://howlerjs.com) | MIT |
| [Vite](https://vite.dev), [TypeScript](https://www.typescriptlang.org), [sharp](https://sharp.pixelplumbing.com) (build only) | MIT, Apache-2.0, Apache-2.0 |
