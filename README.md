# Orbit Grand Prix

The 3D portfolio of **Valay Andhariya**, full stack developer. Drive a tiny race car around a low-poly planet; each place on the planet opens a section of the portfolio.

Built with Vite, TypeScript and Three.js. No game engine and no physics library: the car runs on a hand-written arcade model with gravity pointing at the planet's centre.

> Work in progress: Phase 2 (greybox) of 6. See [docs/PLAN.md](docs/PLAN.md).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Typecheck + production build into `dist/` |
| `npm run sim` | Headless physics test: the car must lap, drift and climb without leaving the planet |
| `npm run resume` | Regenerates `public/Valay_Andhariya_Resume.pdf` from `src/content/portfolio.ts` |

Requires Node 23.6+ (scripts run TypeScript directly).

### Controls

<kbd>W A S D</kbd> / arrows to drive, <kbd>Space</kbd> to drift (release to boost), <kbd>R</kbd> to reset.

### Debug URLs

- `?debug`: FPS, draw calls and car state
- `?autopilot`: the car drives itself
- `?overview=<azimuth>,<elevation>`: view the whole planet from space

## Layout

```
src/content/portfolio.ts   all site + resume content (single source of truth)
src/world/                 planet, terrain, track, lighting, sky, lap timer, app loop
src/car/                   vehicle physics, model, input, chase camera, autopilot
src/ui/                    HUD
src/utils/                 noise and maths helpers
scripts/                   resume generator, headless physics sim
```
