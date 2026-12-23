# Heliosphere: how it is put together

The brief is `docs/HELIOSPHERE_PROMPT.md`; the visual reference is `docs/previews/`.

## Modules

| Path | Job |
|---|---|
| `src/content/portfolio.ts` | every word on the site and the résumé |
| `src/engine/` | renderer and ink post-process (`core`), building blocks (`kit`), signs (`text`), walkers and people avoidance (`walkers`), shots (`camera`), one running world (`runner`), models, input, colours (`palette`) |
| `src/characters/` | little-me and the neighbours: loading, tinting, procedural walk / idle / wave / sit / type |
| `src/system/` | the star system (`star`) and the app: flights, story mode, navigation, deep links (`app`) |
| `src/worlds/<id>/` | one lazy chunk per world, built on arrival and disposed on leaving |
| `src/ui/` | corner icons, progress dots, loader, offscreen mirror, posters, 2D page |
| `src/audio/` | effects (Howler) and live-synthesised world soundscapes, off by default |

## Kept from before

`portfolio.ts`, Recruiter mode and its prerender, résumé builder, audio pipeline, quality tiers and the 2D fallback, Vercel config, SEO tags.

## Removed

The solar-system scenes, 3D glass cards, planet textures and their bake script and source maps, `postprocessing`, old plans and screenshots.

## Notes

- Worlds are separate scenes. The ship's arrival frames the small world exactly like the big one's opening shot, and a half-second dip hides the swap.
- Static geometry is merged per material after a world is built; people over the horizon are skipped; the shadow map is drawn once per frame.
- Character animation is procedural (bones driven from code), because no Blender was available to bake clips.
- Flights use a hand-written Bezier path rather than GSAP: one curve did not justify the library.
