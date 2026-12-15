# Heliosphere rebuild prompt

Paste everything below the line into Claude Code from the repo root.

---

You are rebuilding my 3D portfolio in this repo (currently "orbit-grand-prix"; new name "heliosphere") into my own small star system. Every world is a tiny hand-drawn, anime-style world in the spirit of the browser game Messenger by Abeto (https://messenger.abeto.co): cozy, lived-in, outlined, two-tone cel shaded. It must be an original work inspired by that style. Do not copy its assets, character or text.

The approved design is in docs/previews/. Open every file before planning:
- 01-star.html … 10-signal.html: one working preview per world. Each has a phase-by-phase "Preview note" describing exactly what happens, plus Night/Morning and White/Cyan toggles.
- engine-reference.js: the preview engine. It covers the ink-line post-process, cel shading, night/morning lighting, the anime character, walkers on spheres and on arbitrary paths, the smart chase camera with collision, and the bake/merge step.
- docs/models/ (if present): Blender-made .glb models and their .blend sources. Use them as the art baseline.
These previews are the source of truth for layout, story beats and feel. Rebuild them properly as production code at much higher quality. Don't paste the preview code in as-is.

Read the existing repo first, then follow the phases at the bottom. Ask me whenever something is unclear. Never invent personal facts: all words come from src/content/portfolio.ts. Keep its no-client-names rule.

## 1. Keep / remove
KEEP: src/content/portfolio.ts, Recruiter mode (?mode=2d) + vite/prerender.ts, the résumé builder, the audio pipeline (sound off by default), quality/WebGL fallback logic, the Vercel config and SEO.
REMOVE: everything from the previous concepts: the car game, real-planet solar system, billboards, cards, panels, text rings and instruction text. Delete dead code and assets.

## 2. Art direction (must match the previews, then go beyond them)
- Cel shading: two-tone toon (lit and shadow) with cool teal-tinted shadows. Muted palette: grey-green concrete, cream, teal, mustard, brick red, soft pink, navy windows. Keep all colours in one colour-atlas module so a mood can change globally.
- Hand-drawn ink lines: a post-process pass that detects depth and normal edges, giving outlines plus interior creases, with slight wobble and varying line weight. Add a light paper grain. Line colour follows time of day.
- Low-poly but detailed models, authored in Blender (bevelled edges, rounded shapes, hand-placed detail) and exported as .glb. Compress with gltf-transform/Draco/KTX2. Any external asset must be CC0 and listed in CREDITS.md.
- Time of day: NIGHT is the default (glowing windows, street lamps with light pools, string lights, stars, a campfire). A "Morning" toggle switches to a teal day sky like Messenger. The theme toggle stays: White (default UI) and Cyan.
- Inside a world: day/night sky colour and fog. From space: a starfield. Light follows the camera so the visible side is always lit.
- No headings, no floating labels, no cards, no instruction text anywhere. The only words are signs built into the world (shop boards, nameplates, building signs, trackside boards), drawn with crisp SDF text (troika-three-text). Gujarati script must render (Noto Sans Gujarati).

## 3. Characters
- Little-me: an original anime-style character modelled on the preview. Big head, spiky black hair, blue jacket with white trim and collar, dark pants, brown bag, chunky sneakers. Rig with idle, walk, typing, holding a cup, waving and a low-gravity bounce. A Blender .glb with a skeleton is preferred.
- NPCs: varied people (clothes, hair, kids, elders, dresses) walking loops or standing (chai drinkers, kids running in the plaza). Plus animals: a cow, a dog, pigeons. Keep them cheap: instanced/shared materials, simple animation.

## 4. Movement, camera, interaction
- Walkers must work on any surface: spheres (Origin, Moon, Escape, Signal) and arbitrary paths with their own up-vector (terraces, bridges, cube faces, ring hub, thali plate, lift rides). The engine reference has both.
- Smart chase camera (like Messenger): over-the-shoulder at street level, slightly to the side, critically damped springs. If a building blocks the view it rises over the rooftops, otherwise it clamps. Never clip into walls. The camera can also ride behind a non-person, e.g. the hover-racer.
- Explore mode: the star system orbits slowly. Tap a world and a small original spaceship flies there along a smooth spline, with the camera riding behind it. Then the world's phases begin.
- Story mode: the ship visits every world in order. Phase stepping is the same on phone and PC: tap or click the RIGHT 2/3 of the screen for next, the LEFT 1/3 for back. Arrow keys and Space also work, Esc exits, and a drag looks around. Tapping an interactive object (contact panels, résumé locker) triggers it instead.
- Minimal corner icons only: back, story mode, night/morning, theme, sound, orbit speed, recruiter mode. Add tiny progress dots. On first visit, show one tap-hint glyph and no sentences.
- Accessibility: an offscreen DOM mirror of the current phase's words, full keyboard control, and prefers-reduced-motion support (cuts instead of flights). Recruiter mode stays one tap away.

## 5. The system (order of story mode)
1. STAR: the Reactor Core (01-star.html). Armour plates open to reveal a "VA" monogram, then beams light up each world's orbit one by one, then the ship launches.
2. ORIGIN + ACADEMY MOON (02-origin.html): a dense old-Ahmedabad pol on a small sphere. Winding lanes, varied buildings (overhangs, balconies, shutters, awnings, AC units, antennas, water tanks), wires, laundry, plants, scooters, a pol gate and Gujarati shop signs (ચા, પાન, દૂધ, ફરસાણ).
   Phases: little-me's blue house with a "વલય · Valay" nameplate → walking past the about-me shop boards (Full Stack Developer / Ahmedabad / 3 years in production) → chai at the tapri with a clay cup → the chabutro plaza → the Sabarmati riverfront with a bridge and kites.
   The ACADEMY MOON is a grey cratered moon with my university as a moon base (domes, glass tubes, solar panels, landing pad, "GTU · Moon Campus · B.E. Computer Engineering"). Little-me bounces out in a graduation cap past a tappable résumé locker and plants a flag.
3. CAREER SPIRE (03-career.html): a floating three-terrace tower joined by spiral ramps. Freelance & Internship (Full Stack Developer, Jan–Aug 2024, with props for the tutoring marketplace, AI image app, e-commerce and AWS) → Meru Technosoft (Full Stack Developer, Sep 2024 – Sep 2025, with the accounting SaaS and microservices) → eSparkBiz (Full Stack Developer, Sep 2025 – Present: a glowing tower with a beacon, a healthcare-billing clinic and circling ride-hailing taxis). Little-me ends typing at his desk. Use exact titles and dates from portfolio.ts.
4. WORKSHOP ARCHIPELAGO (04-workshop.html): floating islands joined by rope bridges, one per project. Heliosphere (an observatory with a mini star system on its roof), EcomSphere, DesignSchema, Cherry Fields Explorer, and a market island for the smaller projects. Each project gets a tappable sign with Live/GitHub links.
5. TECH CUBE (05-tech.html): a neon circuit-board cube city. Little-me walks over the edges as gravity turns. Faces: Frontend, Backend power plant, Data vault, Cloud & DevOps, Messaging & payments, and the AI spire on the bottom. Every skill in portfolio.ts is a building with its name. Real tech logos are allowed as nominative use (e.g. from Simple Icons). Data trains run along the edges.
6. RING WORLD (06-race.html): a giant racing ring. A futuristic hover-racer (original design, no real teams or liveries) laps the inside nonstop with a neon trail, and one phase rides behind it. The hub has pit boards with my favourite drivers as plain text only (Max Verstappen, Lewis Hamilton, Kimi: ASK ME whether that is Räikkönen or Antonelli), plus a snooker lounge, pool table and bowling lane. No photos, likenesses or logos of real people or teams.
7. ARCADE ASTEROID (07-cinema.html): an asteroid shaped like a giant arcade cabinet. The screen is a drive-in showing ORIGINAL poster art for my favourite films (titles as text only, no official art). Cars park on the control panel beside a giant joystick and buttons, then a glass lift goes up to an arcade hall with pixel-art cabinets for my favourite games (titles only, original pixel art).
8. THALI PLANET (08-food.html): a giant steel thali where each katori is a food district: Gujarati thali, farsan, samosa, pizza, pasta & noodles, paneer tikka, ice cream, cakes. Rotis and rice sit on the rim, a spoon orbits like a moon, and the giant waffle in the middle holds the Waffles house (my favourite, with a spinning heart).
9. ESCAPE ISLAND (09-escape.html): a small ocean world. Beach, lagoon, hut, kayak, then a spiral trail up a snowy peak to a summit campfire with fireflies under the stars.
10. SIGNAL ASTEROID (10-signal.html): a cratered asteroid with a comet tail at the edge of the system. A dish fires a beam, the control hut's contact wall has tappable panels (email, GitHub, LinkedIn, Instagram, résumé), and little-me waves goodbye. A quiet "back to the star" button appears here.

## 6. Engineering
- Vite + TypeScript + Three.js (current repo version), GSAP for paths, troika-three-text for signs. No React.
- Structure:
  - src/engine/: renderer, ink post-process, cel materials and colour atlas, time of day, camera, walkers, input.
  - src/system/: star, orbits, ship, story mode.
  - src/worlds/<id>/: one folder per world, lazy-loaded and disposed when you leave.
  - src/characters/, src/content/, src/ui/, src/audio/.
- Performance: merge static geometry per material (as in the preview's bake step), use instancing, keep 6 or fewer point lights near the camera, capped pixel ratio, and half-resolution normal/depth targets on phones. Hit 60fps on a mid laptop and 30fps or more on a mid Android phone. Initial download under 5 MB, with each world streamed on demand.
- Build stays green: typecheck, TODO check, prerender. Add a ?debug overlay (fps, draw calls, camera state) and a ?world=<id>&phase=<n> deep link for testing.

## Phases (stop at each checkpoint, show me screenshots or a short recording on a 390px portrait phone viewport and on desktop, then wait for my OK)
1. Plan: audit the repo, docs/previews and docs/models. List what you'll delete and keep, the module plan, which models still need making, and new portfolio.ts fields. Ask which Kimi, plus anything else unclear. → Checkpoint.
2. Engine: renderer + ink post-process + cel shading + night/morning + chase camera with collision + both walker types + the anime character, shown in a small test world. → Checkpoint.
3. Star system: Reactor Core, orbits, ship flights, story mode, tap stepping, corner icons. → Checkpoint.
4. Worlds, one at a time in this order: Origin + Moon, Career Spire, Workshop, Tech Cube, Ring World, Arcade Asteroid, Thali Planet, Escape Island, Signal Asteroid. Stop after EACH world for my review.
5. Polish: NPC variety, ambient sounds per world (off by default), mobile performance pass, accessibility pass, Recruiter mode check. Then rename the repo/Vercel project to "heliosphere" (ask me before renaming) and deploy.

Start with Phase 1 now.
