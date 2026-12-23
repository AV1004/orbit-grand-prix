# Credits

Everything you see and hear in Orbit Grand Prix is original to this project.
No third-party art, models, textures, sounds, logos or characters are used.

## Original assets (made for this site)

| What | How it was made |
|---|---|
| 3D models (`public/models/*.glb`): car, gantry, pit wall, screens, garages, grandstand, lamps, pier, shack, observatory, launch pad, trees, rocks, satellite | Modelled from primitives and baked in Blender by `tools/blender/build_assets.py` |
| Planet, terrain, track, water, sky, moons, ring station, birds, arcade cabinet, effects | Procedural geometry and shaders in `src/world/` |
| Sound effects (`public/audio/*.wav`) | Synthesised from oscillators and filtered noise by `scripts/audio.ts` |
| "My Shelf" posters | Original abstract SVG illustrations in `src/ui/posters.ts`. Titles are shown as plain text; no official artwork, logos or character designs |
| Thali, samosa, favicon, photo placeholder | Hand-written SVG |
| Project screenshots (`public/projects/*.webp`) | Screenshots of Valay's own projects, from his previous portfolio |
| OG image (`public/og-image.jpg`) | A render of this site |

The car is a generic open-wheel racer: no real team, livery, sponsor or driver.

## Open-source libraries

| Library | License |
|---|---|
| [three.js](https://threejs.org) | MIT |
| [postprocessing](https://github.com/pmndrs/postprocessing) | Zlib |
| [GSAP](https://gsap.com) | GSAP Standard "no charge" license |
| [howler.js](https://howlerjs.com) | MIT |
| [Vite](https://vite.dev), [TypeScript](https://www.typescriptlang.org) (build only) | MIT, Apache-2.0 |
| [Blender](https://www.blender.org) as the `bpy` Python module (asset build only, not shipped) | GPL-2.0-or-later (applies to Blender itself, not to its output) |

Fonts: the system UI font stack; no web fonts are downloaded.

## Little-me character
- Based on "Cute Anime Boy" from CGTrader (Royalty Free licence), edited by the site owner: black hair, black full-length pants. Used only inside this site; not for resale or separate download.
