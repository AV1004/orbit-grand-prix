# Checklist: things only you can do or confirm

- [ ] **Rename the GitHub repo** to `heliosphere` (*Settings → General → Repository name*), then update the repo link of the Heliosphere project in `portfolio.ts`. GitHub redirects the old address.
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
