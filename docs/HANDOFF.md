# Handoff: continue Orbit Grand Prix (Phases 3–6)

You are continuing my 3D portfolio in the repo **github.com/AV1004/orbit-grand-prix** (branch `main`). Phases 1 (plan + content) and 2 (greybox) are done and pushed. Read `README.md`, `docs/PLAN.md` and `src/content/portfolio.ts` first, then build Phases 3 → 6. Stop at each phase checkpoint, summarise what changed, commit + push, and wait for my OK.

## About me and the site
- Valay Andhariya, Full Stack Developer, Ahmedabad, India. GitHub **AV1004**.
- Audience: tech recruiters and clients. It must be easy and fast to see my skills and projects.
- Vibe: cozy, warm, playful, game-like. Golden-hour light, soft shadows, toy-like low-poly world.
- Concept, "Orbit Grand Prix": a tiny low-poly planet in space. Snowy mountain with pines on one side, tropical island (sand beach, palms, turquoise shallows, small wooden pier) on the other. A race circuit wraps around the planet (kerbs, start/finish gantry, pit lane, grandstands). You drive a cute open-wheeler with gravity to the planet's centre and a chase cam. Space around it: starfield, soft nebula, distant ringed gas giant, warm sun. Small moons orbit, one per featured project.

## Hard rules (do not break)
1. **Content lives only in `src/content/portfolio.ts`.** Never invent jobs, numbers, results or testimonials. If something's missing, ask me.
2. **No client or product names anywhere** (code, copy, alt text, OG tags, commits): work is described by industry (Healthcare, Mobility, Fintech, Education, Generative AI) plus stack and integrations only. Third-party platforms integrated (Stedi, Square, QuickBooks, Peach Payments…) may be named. Never name the internship company. There is no 3D rendering business.
3. **Copyright/IP:** no real F1 teams, liveries, logos or drivers; no franchise characters, logos, posters or assets (Marvel, COD, NFS, PvZ, etc.). Everything original or CC0. The favourites shelf uses ORIGINAL illustrated posters (SVG/CSS, abstract motifs from `favourites` in portfolio.ts) with titles as plain text only.
4. Keep the existing architecture: vanilla Three.js + TS + Vite, no React. Custom arcade physics (no physics engine). Imports use `.ts` extensions and erasable TS only (no enums or parameter properties), because `npm run sim` and `npm run resume` run TS directly in Node.
5. Every change must keep `npm run build` (typecheck + build) and `npm run sim` green. Add sim checks when physics changes.

## What exists (Phase 2)
- `src/world/track.ts`: analytic circuit on the sphere (O(1) `lateralOffset`, `centerDir`, `centerTangent`, u = track longitude, start line at u = 0). Planet radius 60, lap ≈ 396 units ≈ 15 s.
- `src/world/terrain.ts`: `heightAt(dir)` shared by the planet mesh AND physics. Mountain at `MOUNTAIN_DIR` (north), lagoon basin + island at `ISLAND_DIR` (south), track flattened.
- `src/car/vehicle.ts`: 120 Hz arcade physics (radial gravity, 4-wheel ground normal, drift + release boost). `autopilot.ts` follows the centre line (has `targetU` for "drive me there").
- `src/world/app.ts`: fixed-step loop + interpolation, `lighting.ts` (car-relative golden-hour sun, one shadow light), `chaseCamera.ts`, `lapTimer.ts` (sectors, track limits, best lap in localStorage), `ui/hud.ts`.
- `boot.ts` lazy-loads the 3D chunk (initial JS ≈ 1.4 KB gz, 3D chunk ≈ 144 KB gz).
- Debug URLs: `?debug`, `?autopilot`, `?overview=<az>,<el>`.
- `scripts/resume/build.ts` makes `public/Valay_Andhariya_Resume.pdf` from portfolio.ts (needs local headless Chromium; set `CHROME_PATH` or `npx playwright install chromium-headless-shell`).

## Phase 3: World art → checkpoint
- Fix greybox art: clean snow cap + rock ridges on the mountain (not speckled), calmer meadow tints, cooler asphalt, dressed gantry.
- Animated water (shallow turquoise near shores, deeper blue, gentle waves, shore foam), beach, small wooden pier.
- Instanced pines (mountain), palms (island), rocks, grass tufts; pit lane, pit garage building, grandstands, pit-wall timing screens (placed as future zones).
- Sky: starfield, soft nebula, ringed gas giant, sun disc that matches the sun direction, a few orbiting satellites.
- Golden hour default + **night mode** toggle (starry sky, track lights and observatory glow), tweened with GSAP.
- Postprocessing: subtle bloom + soft vignette, one merged pass, disabled on low tier.
- Instancing/merged geometry everywhere, one shadow light, quality tiers (high/medium/low).

## Phase 4: Sections → checkpoint
- Zones (glowing rings you drive into or click) open HTML overlay panels (readable, keyboard-accessible, Esc to close, focus trap + restore):
  - Pit garage → About (photo placeholder, bio, location)
  - Pit wall timing screens → Experience as an F1 timing board (sector-split styling)
  - Orbiting moons → Projects (one moon per `featured` project; card with images, tech, integrations, live/GitHub links; work projects have no links or screenshots). Plus a "More projects" list.
  - Mountain summit observatory → Skills as constellations seen through a telescope
  - Beach shack → "My Shelf": original posters for films/games + food stall easter egg (Gujarati thali + samosa) + F1/space facts
  - Rocket launch pad → Contact (email, phone, GitHub, LinkedIn, Instagram, resume download). "Launch" plays a rocket animation.
- Top menu (About, Experience, Projects, Skills, Contact): autopilot drives there or the camera flies there.
- **Recruiter mode** (always-visible button): prerender a full, accessible 2D portfolio from portfolio.ts into `index.html` at build time (Vite plugin), shown instead of WebGL. Auto-fallback when no WebGL2, low deviceMemory/cores, saveData, or measured FPS < ~20. `?mode=2d` link, choice remembered.
- Copy old project screenshots from github.com/AV1004/ValayTechSphere (`Final/public/projects/*`) into `public/projects/` as compressed WebP; lazy-load images.

## Phase 5: Polish → checkpoint
- Loading screen with real progress ("Warming up tyres… 64%") + Start button (unlocks audio).
- Intro: camera swoops in from deep space to the car (skip if prefers-reduced-motion).
- Howler audio, OFF by default with toggle: engine hum (pitch by speed), wind/waves ambience, UI clicks, honk on H.
- Mobile: on-screen joystick + boost/drift button, controls hint on every device.
- Delights: fading tyre marks, kerb sparks, birds near the mountain, beach waves, Interstellar-style docking-spin easter egg (no names/assets), retro arcade cabinet homage.
- Performance pass: 60 fps mid-range laptop, ≥30 fps mid-range Android; pixel ratio caps; dispose on mode switch; total assets < 8 MB.
- Accessibility pass + prefers-reduced-motion (no swoops, no shake).

## Phase 6: Deploy → final checklist
- Deploy to Vercel. SEO meta, OG image, favicon. Lighthouse on recruiter mode: 95+ for performance, accessibility and SEO.
- Set `site.url` in portfolio.ts, re-run `npm run resume` so the resume links the portfolio, add a build check that fails if any `TODO:` remains.
- `CREDITS.md` for any CC0 assets.
- Give me a final checklist of what to replace (photo, screenshots, etc.).
