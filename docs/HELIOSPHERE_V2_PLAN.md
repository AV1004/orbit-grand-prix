# valay.orbit v2: planets that tell the story (Phase 1 plan)

Branch: `heliosphere` (main stays untouched until you approve).

## 1. Audit: what goes, what stays

### Delete
| What | Where |
|---|---|
| Every glass card, panel, button and chip in 3D | `src/ui/card3d.ts` (Panel, Button3D, roundedRect cards), `src/sections/card-bits.ts`, `CardHost` + `pager` in `src/sections/common.ts`, every section's `card()` |
| The Sun hello card and its meta text ("Every planet here holds a part of my story…", "Esc or the back button returns you…") | `src/sections/sun.ts` |
| Mercury/Moon/Earth/Mars/… card copy written by me ("Let's build something.", "Tap the lander or the button…", "Pick a band:", "Tap an ice crystal…", "Did you know?") | `src/sections/*.ts` |
| HTML instruction text: the "Tap a planet" pill, corner tooltips (`data-tip`), the loader sentence "A small solar system where every planet holds part of my work. Tap one to fly there." | `src/ui/corner.ts`, `src/ui/loader.ts`, `src/style.css` |
| The current flight: a bezier whose control point is recomputed from the moving target every frame, a camera that rides the curve instead of chasing the ship, a ship that jumps from "fly" to "park", and section building (texture loads, text layout) on the arrival frame | `src/space/rig.ts` (flight part), the flight/park glue in `src/space/app.ts` |
| Fine-mesh planets (icosahedron detail 24–48 with height maps), which read as noisy "pixel blocks" instead of the preview's big facets | `facetedSphere` use in `src/space/system.ts` |

### Keep
- Solar-system layout, Kepler orbits, tilts, speeds, the Moon, belt, rings, sky, shooting stars (`bodies.ts`, `system.ts`, `sky.ts`).
- Baked textures and `scripts/textures.ts` (colours stay; they get sampled onto big facets).
- The spaceship model, engine glow and trail (`ship.ts`).
- Input plumbing (`input.ts`: tap detection, pinch, drag), prefs, quality tiers, FPS watchdog, audio wrapper.
- Troika SDF text (`makeText`, `fontSafe`, theme palette): it becomes world-text on signposts, billboards and screens.
- Corner icon cluster, keyboard mirror (offscreen), the 2D recruiter page + prerender, résumé, TODO check.
- Original poster/label art (`posters.ts`) for Saturn billboards and Neptune cabinets.

## 2. Look: back to "Mix"
Exactly the preview's recipe: icosahedron detail 4–5 (6 for the Sun and gas giants), flat shading, true-colour equirect textures, atmosphere rims, sun glow sprites, orbit lines, instanced belt, stars. Rocky planets get chunky low-poly relief (a few big craters and ridges displaced at the facet level), never per-pixel noise. Props are flat-shaded with a 4–6 colour palette per planet. Real/Hologram themes stay; world-text and glows follow the theme.

## 3. Flight and camera (rebuild)
- **Arrival point** lives in the target's local frame (e.g. 2.4 r out, 0.5 r up, on the sunlit side). Its world position is recomputed every frame, and the spline's end is blended toward it with a damped follow, so the curve never "swims".
- **Path:** a Catmull-Rom/cubic spline from the ship's current position, lifted off the ecliptic, with tangents that leave along the ship's current heading and arrive along the parking orbit's tangent. Ship speed along the curve uses an arc-length table with smootherstep easing.
- **Time:** 3–6 s, scaled by distance. Global orbit speed eases to 15% during the flight and back up afterwards.
- **Chase cam:** behind and above the ship, critically damped springs on position and look-at (`1 - exp(-k·dt)`, frame-rate independent). No OrbitControls during flight; on arrival the user orbit state is re-synced from the camera so nothing snaps.
- **Planet frame:** after arrival the camera rig is parented to the planet's moving holder, so the planet stays still on screen while it orbits. Each phase defines a shot (offset, target, FOV) in that frame, blended with the same springs; portrait gets its own shot.
- **Preload:** a planet's scene starts building when the flight starts (not on arrival), so arrival never hitches.
- **Skip / reduced motion:** a tap during flight jumps to arrival; reduced motion uses a short fade cut.
- **`?debug`:** fps, frame time, flight progress, spline length, spring error (position/look), orbit speed. A scripted Playwright test flies to every body at every orbit speed and logs max camera jerk.

## 4. Navigation
- **Explore** (default): tap a planet → fly → Phase 1. Last phase → back to the system.
- **Story mode** (icon button): Sun → Mercury → Venus → Earth → Moon → Mars → belt → Jupiter → Saturn → Uranus → Neptune → Pluto → wormhole finale → Mercury.
- **Stepping inside a planet:** a tap on the right ⅔ = next, the left ⅓ = previous; arrows/Space too; Esc exits. A tap = pointer up with < 7 px movement; drags orbit the camera within a small cone around the phase's shot. Tapping an interactive object triggers it instead of stepping.
- **Progress:** tiny dots at the bottom (one per phase of the current planet, plus a thin planet track in story mode). No words.
- **Corner cluster:** back, theme, sound, orbit speed, story mode, recruiter mode. Icons + aria-labels only, no tooltips.
- **First visit:** a pulsing ring around the Sun and an animated tap glyph; both vanish after the first tap.
- **Screen readers:** the offscreen mirror always holds the current phase's words (`aria-live`), plus the planet list for keyboard users.

### Close-ups per phase (requested at the Phase 3 checkpoint)
Each tap moves the camera to the actual object of that phase on the planet's
surface (the dome, the billboard, the stall), a close, low shot over the little
world, instead of re-framing the whole planet. A phase's shot gets a surface
anchor (lat/lon on the planet, height, distance); the planet's spin eases to a
stop while you are there so the objects hold still. Planets are deliberately
chunky low-poly (icosahedron detail 3-4, one flat colour per facet) so the
objects on them read clearly and feel touchable.

## 5. Planet phases (all words from `portfolio.ts`)
| Body | Phases |
|---|---|
| **Sun** (Home) | P1 ship arrives, my name forms from solar flares as glowing 3D letters · P2 my role circles the Sun as a ring of light text · P3 ship turns and launches toward Mercury (story) / back to the system (explore) |
| **Mercury** (Contact, story end) | P1 signal station with radio dish; its screen shows six big world-text buttons: Email, Phone, GitHub, LinkedIn, Instagram, Résumé. Tap → opens it and the dish fires a beam. (Finale variant: little-me waves next to the screen.) |
| **Venus** (About) | P1 clouds part like a curtain, little-me types at a laptop on a rock · P2 stone signposts pop up: place, role, years of experience · P3 loves float past as tiny models |
| **Earth** (Experience) | Night side faces you, India glowing. One phase per job: a light beam from Ahmedabad, the industry model(s) rise, a billboard shows company, role and dates, its ticker scrolls the highlights. The orbiting space station carries the current role. (See question 7 for eSparkBiz's four industries.) |
| **Moon** (Education + résumé) | P1 lander touches down · P2 little-me plants the flag; the flag shows degree + university · tap the lander anytime → PDF downloads |
| **Mars** (Projects) | One phase per featured project (8): a dome lights up, a rover drives out, the dome screen shows name, tagline and screenshot (client work: a stylised industry icon, no names). Tap the antenna beacon → Live / GitHub. |
| **Belt** (More projects) | P1 mining drones fly between asteroids, each non-featured project (12) is an asteroid with its engraved name · tap one → it drifts close, tagline + links appear on its face |
| **Jupiter** (Skills) | P1 the Great Red Spot = core stack · one phase per skill group (9): a storm band glows and its skills rise as balloons/blimps with names |
| **Saturn** (F1 + films) | An open-wheel car laps the rings nonstop with light trails · P1 trackside board: drivers' names + numbers, plain text · P2–P5 the car passes ring billboards with the films (2 per phase) |
| **Uranus** (Sports) | Snooker and pool balls orbit as moons, a snooker table floats and spins · P1 snooker · P2 pool (break shot) · P3 bowling (the ship bowls a strike) |
| **Neptune** (Games) | Arcade cabinets drift in deep blue; screens show original pixel-art nods; little pixel ships fly between them · one phase per game (4), title on the marquee |
| **Pluto** (Food + facts) | A Gujarati street stall with the thali, samosa asteroids orbit · P1 stall + food · P2+ one fact per phase on the chalkboard (see question 9) |
| **Finale** (story only) | A shimmering original wormhole sphere appears beside Saturn; the ship dives in, the screen bends (lens shader), the ship pops out at Mercury, little-me waves by the contact screen |

**Ambient hints from afar:** Saturn's car trail, Mars base lights, Uranus's snooker moons, Earth's Ahmedabad light, Neptune cabinet glows, Pluto stall lantern.

## 6. New `portfolio.ts` fields (proposed, NOT added yet)
```ts
// Venus signposts: all three values already exist in portfolio.ts
export const signposts = [
  { label: 'Based in', value: 'Ahmedabad, India' },   // profile.location
  { label: 'Role', value: 'Full Stack Developer' },    // profile.role
  { label: 'Experience', value: '3 years' },           // profile.summary
];

// Venus "loves" models, mapped from favourites.loves (+ chai only if you confirm)
export const loveModels = [
  { love: 'F1', model: 'car' },
  { love: 'Space and astronomy', model: 'planet' },
  { love: 'Mountains', model: 'mountain' },
  { love: 'Islands with mountains and beaches', model: 'island' },
  { love: 'Nature', model: 'tree' },
  // { love: 'Chai', model: 'chai' },  ← needs your OK
];

// Jupiter's Great Red Spot, proposed from profile.summary
export const coreStack = ['React', 'TypeScript', 'Node.js', 'NestJS', 'AWS'];

// Saturn trackside board
sports.f1.drivers = [
  { name: 'Max Verstappen', number: ? },   // ← 1 or 3? (question 4)
  { name: 'Lewis Hamilton', number: 44 },
  { name: 'Kimi Antonelli', number: 12 },
];

// Earth: an industry model per experience group (labels added to the freelance groups)
groups[].industry: 'healthcare' | 'mobility' | 'restaurant' | 'real-estate' | 'fintech' | 'education' | 'ai' | 'ecommerce'
```

## 7. Extra ideas (say yes/no to each)
1. **Shareable deep links:** `#mars/3` opens Mars at its 3rd project. A recruiter can send someone straight to one project.
2. **Auto-play story mode:** a long-press on the story button plays the tour hands-free (about 6 s per phase, pauses on any tap).
3. **Live Ahmedabad clock:** Mercury's screen shows the current local time in Ahmedabad, so visitors know when you're awake.
4. **"Send signal" reaches Earth:** the dish's beam arcs across the system and lands on the Ahmedabad light.
5. **Footprints:** on the Moon, little-me's footprints spell "VA" around the flag.
6. **Real day/night on Earth:** in explore mode, Earth's rotation matches real UTC time, so India is genuinely lit or dark (the Experience phases still turn India to face you).
7. **Shooting-star easter egg:** tap a shooting star and the ship does a barrel roll.
8. **Samosa rain:** typing "samosa" anywhere makes samosa asteroids rain through the system.

## 8. Build order (from the brief)
2 flight + camera + debug overlay, remove cards, restore Mix look → checkpoint · 3 explore/story navigation, tap stepping, dots, first-visit hint → checkpoint · 4 Sun, Earth, Mars, Saturn → checkpoint → Venus, Moon, Jupiter, Uranus, Neptune, Pluto, belt, Mercury, wormhole finale, little-me · 5 phase sound cues, mobile perf, a11y, recruiter mode, deploy → checklist.
