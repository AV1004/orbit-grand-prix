# valay.orbit

**Live:** https://valay-orbit.vercel.app · 2D version: https://valay-orbit.vercel.app/?mode=2d

The portfolio of **Valay Andhariya**, full stack developer, as a small interactive solar system. Every planet holds one part of the portfolio: tap it, the camera rides behind a little spaceship along a curved path, the ship parks in orbit, and the section opens in glass cards beside the planet.

Built with Vite, TypeScript and vanilla Three.js (no React, no game engine). Text in 3D is crisp SDF type (troika-three-text); bloom from postprocessing; sound through Howler.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | TODO check + typecheck + production build into `dist/` |
| `npm run textures` | Re-bakes the planet textures in `public/textures/` (`scripts/textures.ts`, needs `sharp`) |
| `npm run audio` | Regenerates the synthesised sounds in `public/audio/` |
| `npm run resume` | Regenerates `public/Valay_Andhariya_Resume.pdf` from `src/content/portfolio.ts` (needs Chromium: set `CHROME_PATH`) |

Requires Node 23.6+ (scripts run TypeScript directly).

## The system

| Body | Section | What happens there |
|---|---|---|
| Sun | Home | Name and role float in the corona; a short hello up close |
| Mercury | Contact | A beacon dish; "Send signal" opens an email |
| Venus | About | The clouds part to reveal the photo, bio beside it |
| Earth | Experience | City lights over India (Ahmedabad beacon), a space station for the current role, a satellite for freelance |
| Moon | Education + résumé | An engraved monument; the lunar lander downloads the PDF |
| Mars | Projects | Client work as rover bases (no screenshots, no names), personal projects as satellites with screenshots |
| Asteroid belt | More projects | Tap an asteroid to pull it close |
| Jupiter | Skills | Each band is a skill group; its skills lift off as chips. Drag to spin |
| Saturn | Films | Original poster art rides the rings like a reel. Drag to spin |
| Uranus | Sports | F1 (drivers as plain text), snooker, pool, bowling as small orbiting objects |
| Neptune | Games | Cartridges with original label art |
| Pluto | Food + facts | A thali, a samosa (tap it), facts drifting as ice crystals |

Real order, axial tilts and inclinations; sizes and distances compressed; orbital speeds follow Kepler's third law (Earth's year is about two minutes at Normal speed). The Moon orbits Earth, the belt drifts, and the odd shooting star crosses the sky.

### Controls

- **Tap / click** a planet to fly there. Tap again (or press <kbd>Esc</kbd>) during a flight to skip it.
- **Drag** (one finger) to orbit the camera; **pinch** or the wheel to zoom.
- **Drag on the open content** (two fingers on touch) to spin it: Jupiter's chips, Saturn's reel, Earth itself.
- **Keyboard:** <kbd>Tab</kbd> reaches an offscreen list of planets (the focused one glows and shows as a pill), arrow keys step through them, <kbd>Enter</kbd> opens, <kbd>Esc</kbd> goes back. The list mirrors every card's content for screen readers.
- Corner buttons: back, theme (**Real**, black and white, is the default; **Hologram** is cyan), sound (off by default), orbit speed (Pause / Slow / Normal / Fast), recruiter mode. Theme, sound and speed are remembered.
- Reduced motion: flights become quick fade cuts, nothing drifts on its own, shooting stars are off.

### Recruiter mode (2D)

`vite/prerender.ts` bakes a complete, accessible 2D portfolio into `index.html` at build time, from the same `src/content/portfolio.ts`. Crawlers, no-JS and no-WebGL visitors get it, and three.js is never downloaded in this mode.

- `?mode=2d` / `?mode=3d` force a mode (shareable); the visitor's last choice is remembered.
- 3D falls back to 2D automatically without WebGL 2, with Data Saver on, on low-memory / low-core devices, or if it keeps running very slowly even after the quality step-down.
- `?quality=high|medium|low` forces a quality tier.

## Performance

- First load in 3D: about 1.6 MB (app code ~220 KB gzipped, textures 1.2 MB, fonts). Each planet's section code and assets load only when you first visit it.
- Planets are faceted icosahedra with baked equirectangular textures, looked up per pixel from object space (no seams). Height maps add craters and mountains on the rocky bodies.
- Quality tiers cap the pixel ratio (2 / 1.5 / 1) and turn bloom off on low; an FPS watchdog drops to bloom-off at pixel ratio 1 before offering the 2D page.

## Deploy

Vercel builds every push to `main` (`vercel.json`: `npm run build` → `dist/`). The build first runs `scripts/check-todos.ts`, which fails on any `TODO:` left in `portfolio.ts`.

See `docs/CHECKLIST.md` for what only you can replace or confirm, and `CREDITS.md` for licences.

## Layout

```
src/content/portfolio.ts   all site + résumé content (single source of truth)
src/space/                 solar system, materials, sky, ship, camera rig, input, app loop
src/sections/              one file per body (sun.ts … pluto.ts) + shared card/props helpers
src/ui/                    3D glass cards (card3d.ts), corner buttons, keyboard mirror, loader,
                           posters, 2D page renderers (sections.ts)
src/audio/                 Howler wrapper (sound off by default)
src/utils/                 noise, preferences, quality tiers
vite/prerender.ts          bakes the 2D recruiter page into index.html
scripts/                   textures, audio, résumé, TODO check
tools/textures/src/        source maps for Earth (see CREDITS.md)
```
