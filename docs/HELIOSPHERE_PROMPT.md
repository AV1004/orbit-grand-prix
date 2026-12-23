# Heliosphere rebuild prompt

Paste everything below the line into Claude Code from the repo root.

---

You are rebuilding my 3D portfolio in this repo (currently "orbit-grand-prix"; new name "heliosphere") into my own small star system. Every world is a tiny hand-drawn, anime-style world in the spirit of the browser game Messenger by Abeto (https://messenger.abeto.co): cozy, lived-in, outlined, two-tone cel shaded. It must be an original work inspired by that style. Do not copy its assets, character or text.

The approved design is in docs/previews/. Open every file before planning:
- 01-star.html … 10-signal.html: one working preview per world. Each has a phase-by-phase "Preview note" describing exactly what happens, plus Night/Morning and White/Cyan toggles.
- engine-reference.js: the preview engine. It covers the ink-line post-process, cel shading, night/morning lighting, the anime character, walkers on spheres and on arbitrary paths, the smart chase camera with collision, and the bake/merge step.
- 11-little-me.html: the APPROVED little-me character walking the pol street, with neighbours. This is exactly how he must look and move.
- docs/models/: Blender-made .glb models and their .blend sources. They set the art baseline.
  - little_me_anime.glb / little_me_anime.blend: THE little-me character (approved, required, see section 3).
  - house_a–d.glb, tapri.glb, build_models.py: pol houses and the chai tapri.
  - tools/anime_edit.py, tools/anime_export.py: the Blender scripts that made the character edits (black hair, black pants) and the web export.
These previews are the source of truth for layout, story beats and feel. Rebuild them properly as production code at much higher quality. Don't paste the preview code in as-is.

Read the existing repo first, then follow the phases at the bottom. Ask me whenever something is unclear. Never invent personal facts: all words come from src/content/portfolio.ts. Keep its no-client-names rule.

## 1. Keep / remove
KEEP: src/content/portfolio.ts, Recruiter mode (?mode=2d) + vite/prerender.ts, the résumé builder, the audio pipeline (sound off by default), quality/WebGL fallback logic, the Vercel config and SEO.
REMOVE: everything from the previous concepts: the car game, real-planet solar system, billboards, cards, panels, text rings and instruction text. Delete dead code and assets.

## 2. Art direction (must match the previews, then go beyond them)
- Cel shading: two-tone toon (lit and shadow) with cool teal-tinted shadows. Muted palette: grey-green concrete, cream, teal, mustard, brick red, soft pink, navy windows. Keep all colours in one colour-atlas module so a mood can change globally.
- Hand-drawn ink lines: a post-process pass that detects depth and normal edges, giving outlines plus interior creases, with slight wobble and varying line weight. Add a light paper grain. Line colour follows time of day.
- Low-poly but detailed models, authored in Blender (bevelled edges, rounded shapes, hand-placed detail) and exported as .glb. Compress with gltf-transform/Draco/KTX2. Any external asset must be CC0, or licensed like the little-me character (see section 3), and listed in CREDITS.md.
- Time of day: NIGHT is the default (glowing windows, street lamps with light pools, string lights, stars, a campfire). A "Morning" toggle switches to a teal day sky like Messenger. The theme toggle stays: White (default UI) and Cyan.
- Inside a world: day/night sky colour and fog. From space: a starfield. Light follows the camera so the visible side is always lit.
- No headings, no floating labels, no cards, no instruction text anywhere. The only words are signs built into the world (shop boards, nameplates, building signs, trackside boards), drawn with crisp SDF text (troika-three-text). Gujarati script must render (Noto Sans Gujarati).

## 3. Characters
LITTLE-ME MUST BE docs/models/little_me_anime.glb. Do not model, generate, swap or restyle a different character. It is the CGTrader "Cute Anime Boy", already edited and approved:
- Black hair (texture Hair_black, cool sheen) and full-length BLACK pants covering the legs down to the shoes. Red zip hoodie with drawstrings, red/orange shoes, big anime eyes. Keep all of this exactly. Only change it if I ask.
- It is a skinned mesh with a Rigify-style skeleton ("metarig"). In three.js the bone names lose their dots: thighL/thighR, shinL/shinR, upper_armL/upper_armR, forearmL/forearmR, Head, spine…
- Rest pose is an A-pose: the arms already point about 45° down. To stand naturally, rotate each upper arm a further ~0.62 rad (≈35°) towards the body, in model space. Going further (e.g. 1.15 rad) hides the hands behind his back. This was a bug I rejected, so check that both hands are visible at his sides from the front.
- Animation: 11-little-me.html drives the bones procedurally (in world/model space: q_local = parentWorld⁻¹ · (M·Δ·M⁻¹) · parentWorld · rest). Leg swing from the thighs, arm swing, small body bob and head turn, all keyed to walk speed. For production, author proper clips in Blender on this same rig (idle, walk, typing, holding a cup, wave, low-gravity bounce, sit) and play them with AnimationMixer. Keep the procedural version as the fallback.
- Scale: he stands about 0.5 world units tall next to houses about 1.5 tall (in the preview the inner model is scaled 0.224 inside a 0.5 group). Keep that proportion.
- Materials: use the model's own textures (Body & Shoes, Clothes, Face, Hair_black) on two-tone toon materials with the shared gradient, sRGB textures, DoubleSide, cast and receive shadows.
- Ink lines on skinned meshes: the normal pass must use a SKINNED normal material per skinned mesh (the preview renders them on layer 2 after the main normal pass; see skinnedInk() in engine-reference.js). A plain overrideMaterial draws him in his rest pose and leaves "ghost" outlines next to him. That was a bug, so don't reintroduce it.
- Collisions: characters are dynamic. The bake step must never turn a group containing a character into a camera collider (bakeW skips any group with a dyn descendant). Thin street props (lamp posts) are marked nocol, or the camera jumps onto the roofs.
- Web size: the glb is ~7.5 MB with 2048² textures. Compress it (gltf-transform: KTX2/Basis textures, meshopt or Draco geometry, prune unused data) to about 2 MB or less, and lazy-load it after the star screen. Keep the .blend as the editable source.
- Licence: CGTrader Royalty Free. Use inside this site is fine, but the model must not be sold or offered as a separate download. Add to CREDITS.md and the site credits: "Character based on 'Cute Anime Boy' from CGTrader, edited." Never link to or expose the .blend from the deployed site; ship only the compressed web glb.
- NPCs: reuse the SAME base model, with variety from hue-shifted hoodie textures (as in the preview: blue, green, mustard, others), slightly different heights, and later extra outfits made in Blender on the same rig. Also kids (scaled ~0.8), elders (slower walk), and animals: a cow, a dog, pigeons. Use SkeletonUtils.clone, shared geometry/textures, and simple animation. Nobody walks through anybody: keep the crowd-avoidance logic (separation, sidestep to the right, slow down, hero has priority).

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
1. Plan: audit the repo, docs/previews (including 11-little-me.html) and docs/models. List what you'll delete and keep, the module plan, which models still need making, and new portfolio.ts fields. Ask which Kimi, plus anything else unclear. → Checkpoint.
2. Engine + little-me: renderer + ink post-process (with the skinned normal pass) + cel shading + night/morning + chase camera with collision + both walker types + crowd avoidance. Then load docs/models/little_me_anime.glb (compressed) and reproduce 11-little-me.html in a small test world: him walking, stopping at the tapri, and the face-to-face shot with both hands visible, plus hue-shifted NPCs. Show front, side, back and walking views. → Checkpoint.
3. Star system: Reactor Core, orbits, ship flights, story mode, tap stepping, corner icons. → Checkpoint.
4. Worlds, one at a time in this order: Origin + Moon, Career Spire, Workshop, Tech Cube, Ring World, Arcade Asteroid, Thali Planet, Escape Island, Signal Asteroid. Stop after EACH world for my review.
5. Polish: NPC variety, ambient sounds per world (off by default), mobile performance pass, accessibility pass, Recruiter mode check. Then rename the repo/Vercel project to "heliosphere" (ask me before renaming) and deploy.

Start with Phase 1 now.
