# Final checklist: things only you can replace or confirm

Everything else is done. These items need your input, files or a quick look.

## Replace

- [ ] **Your photo.** `public/images/valay-placeholder.svg` is a "VA" placeholder. Add a square photo (about 480×480, WebP, under 60 KB) to `public/images/`, then set `profile.photo` in `src/content/portfolio.ts`.
- [ ] **DesignSchema screenshot.** It is the only personal project without one (this build environment couldn't reach designschema.vercel.app). Save a 16:9 screenshot as `public/projects/designschema.webp` (960×540) and set `images: ['/projects/designschema.webp']` for `designschema` in `portfolio.ts`.
- [ ] **Old project screenshots** (optional). They came from your previous portfolio. Some are a few years old; replace any that no longer match the live site.
- [ ] **Custom domain** (optional). If you add one in Vercel, set `site.url` in `portfolio.ts` to it, run `npm run resume` (needs a local Chromium; see the README) and push. The OG tags, canonical URL and resume link all follow `site.url`.

## Confirm

- [ ] **Shelf facts.** `favourites.facts` in `portfolio.ts` holds 8 general F1 and space facts written for the chalkboard. Edit or remove any you don't want.
- [ ] **Bio line in 2D mode.** The last bio sentence says "like the little planet you're driving around right now", which also shows on the 2D recruiter page. Reword it if you'd prefer something mode-neutral.
- [ ] **Vercel protection.** The project has Vercel Authentication on ("Standard Protection"). The production domain `orbit-grand-prix.vercel.app` should be public; preview and per-deployment URLs need a Vercel login. Open the production URL in a private window to make sure.
- [ ] **Real-device check.** Test once on your phone and laptop: drive with the joystick, open each section, toggle night mode and sound.
- [ ] **Share preview.** Paste the URL into LinkedIn's Post Inspector or WhatsApp to check the OG card (`public/og-image.jpg`).

## How to change things later

| To change | Edit | Then |
|---|---|---|
| Any text, job, project, skill, link | `src/content/portfolio.ts` | push (the 3D panels, 2D page and SEO tags update) |
| The resume PDF | `src/content/portfolio.ts` | `npm run resume`, commit the PDF |
| A 3D model | `tools/blender/build_assets.py` | rebuild with Blender's Python (README) |
| Sounds | `scripts/audio.ts` | `npm run audio` |

`npm run build` fails if any value in `portfolio.ts` still contains `TODO:`.
