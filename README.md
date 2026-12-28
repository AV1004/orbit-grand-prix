# Heliosphere

**Live:** https://valay-orbit.vercel.app · 2D version: https://valay-orbit.vercel.app/?mode=2d

The portfolio of **Valay Andhariya**, full stack developer, as a small star system of tiny hand-drawn worlds. Tap a world, a little ship flies you there, and little-me walks you through it.

Vite, TypeScript and vanilla Three.js. No React, no game engine.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run build` | TODO check, typecheck, production build into `dist/` |
| `npm run audio` | Regenerates the sound effects in `public/audio/` |
| `npm run resume` | Regenerates the résumé PDF from `portfolio.ts` (needs Chromium: set `CHROME_PATH`) |

Requires Node 23.6+ (scripts run TypeScript directly).

## The worlds

| World | What it holds |
|---|---|
| Reactor Core | the star; story mode starts here |
| Origin + Academy moon | home in an Ahmedabad pol, about me, education |
| Career Spire | one terrace per job |
| Workshop Archipelago | projects on floating islands |
| Tech Cube | skills, one district per face |
| Ring World | racing, snooker, pool, bowling |
| Arcade Asteroid | favourite films and games |
| Thali Planet | favourite food |
| Escape Island | beach, trail, summit campfire |
| Signal Asteroid | contact |

## Controls

- Tap a world to fly there. Then tap the right of the screen for next, the left third for back; arrows and Space work too, Esc leaves.
- On Career Spire, tap a building and a board with the work done there rises out of its sign. A small star twinkles on other things that answer a tap, such as the chai stall or a kite.
- Drag looks around, pinch or wheel zooms. Signs with links open when tapped.
- Corner icons: back, story mode, one-minute tour, night / morning, theme, sound (off by default), orbit speed, recruiter mode. Long-press for hands-free story mode.
- Every world and link is also in an offscreen list for keyboards and screen readers. Reduced motion replaces flights with quick cuts.

## Useful addresses

- `?mode=2d` or `?mode=3d`: force a version. The 2D page is baked into `index.html` at build time and never downloads three.js.
- `?tour`: starts the one-minute tour, for people in a hurry.
- `#career/2`, or `?world=career&phase=1`: open a world at a phase (the first counts from 1, the second from 0).
- `?quality=high|medium|low`, `?debug`: force a quality tier, show frame rate and draw calls.

Devices without WebGL 2, with Data Saver on or with little memory get the 2D page. Quality steps down by itself when the frame rate drops.

Visitor numbers come from Vercel Web Analytics (`src/utils/stats.ts`): worlds opened and links followed, without cookies or personal details.

See `docs/HELIOSPHERE_PLAN.md` for the code layout, `docs/CHECKLIST.md` for open points and `CREDITS.md` for licences.
