import { defineConfig } from 'vite';
import { prerender } from './vite/prerender.ts';

// boot.ts lazy-imports the 3D world, so three.js lands in its own chunk that
// the 2D recruiter page never downloads.
export default defineConfig({
  plugins: [prerender()],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 }, // 3D chunk ~240 KB gzipped (three + postprocessing + gsap)
});
