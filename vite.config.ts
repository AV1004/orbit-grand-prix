import { defineConfig } from 'vite';

// boot.ts lazy-imports the 3D world, so three.js already lands in its own
// chunk that the 2D page (Phase 4) never downloads.
export default defineConfig({
  build: { target: 'es2022', chunkSizeWarningLimit: 800 }, // app chunk is ~205 KB gzipped (three + postprocessing + gsap)
});
