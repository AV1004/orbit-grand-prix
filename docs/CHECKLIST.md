# Checklist: things only you can do or confirm

- [ ] **Character licence and this public repo.** `docs/models/little_me_anime.blend` and the full-size `.glb` are source files of a bought CGTrader model, and this repository is public. Royalty Free licences normally don't allow sharing the source. Make the repo private, or remove those files (and their history).
- [ ] **Merge `heliosphere` into `main`** when you are happy. Vercel deploys `main` to production.
- [ ] **Rename** the GitHub repo and Vercel project to `heliosphere`, if you still want to. After that, update `site.url` and the Heliosphere project links in `portfolio.ts`.
- [ ] **Drivers.** The pit board says Kimi Antonelli, number 12. Tell me if you meant Räikkönen.
- [ ] **New content in `portfolio.ts`:** the Heliosphere project entry, `favourites.foodDistricts`, `favourites.favouriteFood`, and "star system" in the bio.
- [ ] **Real devices.** Try it on your phone and laptop. Add `?debug` to the address to see the frame rate.
- [ ] **Share preview.** Paste the address into LinkedIn's Post Inspector or WhatsApp.

## Changing things later

| To change | Edit | Then |
|---|---|---|
| Any text, job, project, skill, link | `src/content/portfolio.ts` | push |
| The résumé PDF | `src/content/portfolio.ts` | `npm run resume`, commit the PDF |
| A world | `src/worlds/<id>/index.ts` | push |
| Colours of day and night | `src/engine/palette.ts` | push |
| Sounds | `scripts/audio.ts`, `src/audio/ambient.ts` | `npm run audio` for the first |
