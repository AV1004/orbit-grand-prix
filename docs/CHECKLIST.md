# Checklist: things only you can replace or confirm

Everything else is done. These need your input, files or a quick look.

## Do

- [ ] **Rename the GitHub repo** (this build environment isn't allowed to change repo settings). On GitHub: *Settings → General → Repository name* → `valay-orbit` → Rename. GitHub redirects the old URL, and Vercel stays connected (it tracks the repo by ID). Then, in your local clone: `git remote set-url origin https://github.com/AV1004/valay-orbit.git`.
- [ ] **Merge `heliosphere` into `main`** when you're happy with it. Vercel deploys `main` to production on `valay-orbit.vercel.app` (already added to the renamed Vercel project `valay-orbit`; `orbit-grand-prix.vercel.app` keeps working too).

## Replace

- [ ] **DesignSchema screenshot.** It is the only personal project without one (this build environment can't reach designschema.vercel.app), so its Mars satellite carries a plain panel. Save a 16:9 screenshot as `public/projects/designschema.webp` (960×540) and set `images: ['/projects/designschema.webp']` for `designschema` in `src/content/portfolio.ts`.
- [ ] **Old project screenshots** (optional). They came from your previous portfolio; replace any that no longer match the live sites.

## Confirm

- [ ] **Card wording I wrote.** Short lines that aren't from your résumé: the Sun's hello ("Every planet here holds a part of my story…"), Mercury's "Let's build something." / "Roles, freelance work or a good idea…", the sports lines in `sports` and the facts in `favourites.facts` (all in `portfolio.ts` or `src/sections/`). Edit anything that doesn't sound like you.
- [ ] **Vercel protection.** Production (`valay-orbit.vercel.app`) must be public. Open it in a private window once.
- [ ] **Real-device check.** On your phone and laptop: tap every planet, drag Jupiter's chips and Saturn's reel, switch theme, sound and speed, and try Tab / arrows / Enter / Esc on the laptop.
- [ ] **Share preview.** Paste the URL into LinkedIn's Post Inspector or WhatsApp to check the card (`public/og-image.jpg`).

## How to change things later

| To change | Edit | Then |
|---|---|---|
| Any text, job, project, skill, link | `src/content/portfolio.ts` | push (3D cards, 2D page and SEO tags all update) |
| The résumé PDF | `src/content/portfolio.ts` | `npm run resume`, commit the PDF |
| What a planet shows | `src/sections/<planet>.ts` | push |
| Planet looks | `scripts/textures.ts` | `npm run textures`, commit `public/textures/` |
| Sounds | `scripts/audio.ts` | `npm run audio` |

`npm run build` fails if any value in `portfolio.ts` still contains `TODO:`.
