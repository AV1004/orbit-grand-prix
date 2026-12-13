# Orbit Grand Prix — Plan (Phase 1)

## 1. Page architecture: 2D first, 3D as an upgrade

```
index.html  ← prerendered at build time from src/content/portfolio.ts
 ├─ <main id="recruiter">  full 2D portfolio as real HTML (SEO, no-JS, no-WebGL)
 └─ boot.ts (~5 KB)        capability check → decides the mode
      ├─ WebGL2 OK + device not weak + no ?mode=2d  → import('./world/app.ts')  (lazy chunk)
      └─ otherwise                                  → stay in recruiter mode
```

- **Recruiter mode is the base document, not a separate build.** Crawlers, Lighthouse and no-WebGL visitors get fast, static HTML. Three.js is never downloaded for them.
- A small Vite plugin (`vite/prerender-content.ts`) imports `portfolio.ts` at build time and writes the 2D markup into `index.html`. The same content objects feed the 3D panels at runtime, so there's one source of truth.
- The "Recruiter mode" button switches the mode in place: it hides the canvas, pauses the render loop and shows `#recruiter`. The choice is remembered in `localStorage` and in `?mode=2d` (shareable link for recruiters).
- "Weak device" heuristic: no WebGL2, `deviceMemory < 4`, `hardwareConcurrency < 4`, `saveData`, or a measured first-frames FPS under ~20 → offer or auto-switch to 2D.

## 2. Physics: custom arcade vehicle, no physics engine

**Choice: a hand-written raycast-style arcade car on an analytic planet.**

| | Custom arcade | cannon-es | Rapier |
|---|---|---|---|
| Bundle (gz) | ~5 KB | ~45 KB | ~500 KB+ (WASM) → breaks the 500 KB budget |
| Spherical gravity | native: gravity = −normalize(pos) | per-body force each step; RaycastVehicle assumes a world "up" → fiddly | per-body force; works, but heavy |
| Feel / tuning | full control (drift, boost, grip) | sim-like, needs heavy tuning to feel toy-like | same |
| What we lose | rigid-body stacking / knock-over props | — | — |

Why it works: the planet surface is a **function**, `r(dir) = R + terrain(dir)`. That gives exact ground height and normal anywhere, with no mesh raycasts. The car:

1. Keeps `position`, `velocity` and a heading.
2. Each fixed step (60 Hz, accumulator) does three things:
   - "Up" is `up = normalize(position)`, so gravity is `−up · g`.
   - Samples the ground at the 4 wheel points. Spring-damper suspension uses the samples, and the car's normal is the average of the wheel normals, so it pitches and rolls over terrain.
   - Splits velocity into forward and lateral parts in the local tangent frame. Grip kills lateral velocity (less while drifting), and throttle, brake and boost act along forward.
3. Re-orthonormalizes the frame (forward projected onto the tangent plane) every step, so there's no drift or flip when driving around the poles. No Euler angles are used, only quaternions and basis vectors.
4. Collides with props using static sphere/capsule colliders (trees, gantry legs, grandstands). It pushes out and reflects with damping. Off-track grass adds drag.

If we later want knock-over cones, we can lazy-load cannon-es just for those props.

## 3. Rendering and stack

- Vite + TypeScript (strict) + Three.js, latest stable at Phase 2. GSAP for camera and UI tweens, Howler for audio (off by default, unlocked on Start).
- **Low-poly procedural**: icosphere planet with vertex-colour biomes; terrain noise is masked to a snow-peak region and an island region. The track is a closed spline on the sphere, extruded as a ribbon. Kerbs, trees and rocks use `InstancedMesh`.
- **Lighting**: one directional "sun" that casts shadows (shadow frustum follows the car) plus a hemisphere light. Golden hour and night are two presets tweened with GSAP (sun colour and angle, fog, emissive track lights).
- **Post**: `pmndrs/postprocessing`, using one merged EffectPass with bloom and vignette. Disabled on low tier.
- **Budget guards**: pixel ratio capped at `min(dpr, 2)` (1.5 on mobile), one shadow light, merged static geometry, lazy project images, and `dispose()` on everything we tear down.
- Quality tiers (high / medium / low) are picked from GPU and FPS probing. They switch shadows, post-processing and instance counts.

## 4. Folder structure

```
src/
  boot.ts               mode detection, lazy-loads 3D
  content/portfolio.ts  ← all content
  world/                planet.ts terrain.ts track.ts props/ sky.ts lighting.ts water.ts zones.ts app.ts
  car/                  vehicle.ts (physics) model.ts input.ts chaseCamera.ts
  ui/                   panels/ menu.ts hud.ts loading.ts recruiter/ (2D renderer, shared with prerender)
  audio/                audio.ts (Howler wrapper)
  utils/                sphereMath.ts (tangent frames, slerp-on-sphere), quality.ts, disposal.ts
vite/prerender-content.ts
public/                 favicon, og-image, resume, project screenshots (WebP)
```

## 5. Phase checkpoints

1. **Plan** ← you are here
2. Greybox: planet, gravity, car, chase cam, track ribbon, lap timer stub
3. World art: biomes, water, trees, sky, golden hour / night
4. Sections: zones, panels, moons, menu fly-to, recruiter mode and prerender
5. Polish: loader, intro, audio, mobile joystick, easter eggs, perf and a11y passes
6. Vercel deploy and a replace-me checklist
