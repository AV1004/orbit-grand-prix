# heliosphere: Phase 1 plan

Branch: `heliosphere` (from `main` @ ad3f340). `main` stays untouched until approval.
Visual reference: `docs/solar-preview.html` (copied from the "Solar portfolio previews" artifact; target = "Mix" look).

## 1. Delete (once the new world replaces them)

| Path | Why |
|---|---|
| `src/car/*` (autopilot, chaseCamera, input, model, touch, vehicle) | no car |
| `src/world/*` (21 files: app, zones, launch, track, trackMesh, terrain, planet, water, sky, lighting, post, props, structures, assets, colliders, geo, lapTimer, layout, places, delights, effects) | replaced by `src/space/` + `src/sections/` |
| `src/ui/hud.ts`, `src/ui/panel.ts`, `src/ui/labels.ts` | no HTML side panels, no floating labels |
| `scripts/sim.ts` + `npm run sim` | no vehicle physics left to simulate |
| `public/models/*.glb` (2.2 MB) | car/track GLBs |
| `tools/blender/*`, `tools/preview/` | car-world asset pipeline (ask: delete or keep) |
| `docs/PLAN.md`, `docs/HANDOFF.md`, `docs/screenshots/p3-*…p5-*` | Orbit Grand Prix docs; replaced by this plan and new screenshots |
| `public/audio/engine.wav`, `honk.wav` | car sounds; `audio.ts` regenerates the new set |

## 2. Keep

- `src/content/portfolio.ts` + its rules (no client/product names, nothing invented, TODO build check `scripts/check-todos.ts`)
- `vite/prerender.ts` 2D Recruiter mode (`?mode=2d`), SEO head tags, JSON-LD, OG image
- `src/boot.ts` mode/fallback logic (no WebGL2, weak device, saveData, slow-FPS watchdog → 2D)
- `src/ui/sections.ts` (2D HTML renderers used by prerender + a11y mirror), `src/ui/posters.ts` (original poster SVGs → also rendered to textures for Saturn/Neptune)
- `src/ui/loader.ts` (reworded "Calibrating orbits… 64%")
- `src/utils/quality.ts`, `src/utils/noise.ts`, `src/audio/audio.ts` (sound list changes)
- `scripts/resume/`, `scripts/audio.ts`, `vercel.json`, `CREDITS.md`, `public/projects/*.webp`, favicon/OG/robots

## 3. Add

```
src/space/      scene.ts (renderer, bloom, pixel-ratio cap), bodies.ts (data: radii, distances, tilts, Kepler speeds),
                planet.ts (faceted icosahedron + textures), atmosphere.ts (fresnel rim shader), earthNight.ts (city lights),
                sun.ts (corona shader + bloom), rings.ts (Saturn), belt.ts (instanced), starfield.ts, nebula.ts (Hologram theme),
                ship.ts (original low-poly ship + engine glow + trail), flight.ts (curved camera path, park in orbit, skip),
                intro.ts (deep-space drift past Neptune), shootingStars.ts, picking.ts (generous hit spheres), controls.ts (touch/orbit/pinch)
src/sections/   sun.ts, mercury.ts, venus.ts, earth.ts, moon.ts, mars.ts, belt.ts, jupiter.ts, saturn.ts, uranus.ts, neptune.ts, pluto.ts
                (each exports { build(), open(), close(), dispose() }, lazy-imported on first visit)
src/ui/         corner.ts (icon cluster: theme, sound, orbit speed, recruiter, back; aria-labels + tooltips),
                hint.ts (first-visit "Tap a planet"), a11yMirror.ts (offscreen DOM: Tab/arrows/Enter/Esc), card3d.ts (glass/hologram card + SDF text)
src/utils/      prefs.ts (theme, speed, sound in localStorage), dispose.ts
```

New deps: `troika-three-text` (SDF text). Already present: three, gsap, postprocessing, howler.

## 4. Proposed new portfolio.ts fields (shown before any code uses them)

```ts
/** Uranus → Sports. Driver names as plain text only (no photos, helmets, logos, liveries). */
export const sports = {
  f1: {
    drivers: ['Max Verstappen', 'Lewis Hamilton', 'Kimi ???'], // ← which Kimi? (question 1)
  },
  others: ['Snooker', 'Pool', 'Bowling'], // + optional one-line note each? (question 2)
};

/** Earth → Experience: where each job's city light sits (lat, lon). */
// experience[i].coords?: [number, number]
//   eSparkBiz  (Ahmedabad) → [23.02, 72.57]
//   Meru       (Ahmedabad) → [23.02, 72.57]  (same city: lights sit side by side)
//   Freelance  (Remote / Gujarat) → ? (question 3)
```

Also: `site.url` → `https://heliosphere.vercel.app` (question 4), `package.json` name → `heliosphere`, resume PDF portfolio link regenerated.

## 5. Textures (recommendation)

- Photo-based, true colours: Solar System Scope 2K maps (CC BY 4.0, credit in CREDITS.md) + NASA Black Marble city lights for Earth's night side (public domain).
- Converted to WebP (KTX2 where it helps), 1K versions loaded first, 2K lazy per planet on open.
- Budget: ~1.8 MB textures + ~0.9 MB JS + fonts ≈ 3 MB initial, under the 5 MB cap.
- Alternative: fully procedural (like the preview). Smaller, but less "realistic" up close.

## 6. Order of work after OK

Phase 2 Space → checkpoint → Phase 3 Interaction → checkpoint → Phase 4 content (Mars, Earth, Jupiter → checkpoint → rest)
→ Phase 5 polish → Phase 6 rename + deploy (commands prepared, run only on approval).
