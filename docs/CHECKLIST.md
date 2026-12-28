# Checklist: things only you can do or confirm

- [ ] **Rename the GitHub repo** to `heliosphere` (*Settings → General → Repository name*), then update the repo link of the Heliosphere project in `portfolio.ts`. GitHub redirects the old address.
- [ ] **Live links.** EcomSphere, DesignSchema, XYZ Banking (UPI Banking) and React Events have no Live button for now. When an app is online again, put its `live` line back in `portfolio.ts` (the old address is in a comment there), then run `npm run resume`.
- [ ] **Real devices.** Try it on your phone and laptop. Add `?debug` to the address to see the frame rate.
- [ ] **Share preview.** Paste the address into LinkedIn's Post Inspector or WhatsApp.

## Changing things later

| To change | Edit | Then |
|---|---|---|
| Any text, job, project, skill, link | `src/content/portfolio.ts` | push |
| The short lines on the Career Spire boards | `board` in `src/content/portfolio.ts` | push |
| The stops of the one-minute tour | `src/system/tour.ts` | push |
| The résumé PDF | `src/content/portfolio.ts` | `npm run resume`, commit the PDF |
| A world | `src/worlds/<id>/index.ts` | push |
| Colours of day and night | `src/engine/palette.ts` | push |
| Sounds | `scripts/audio.ts`, `src/audio/ambient.ts` | `npm run audio` for the first |
