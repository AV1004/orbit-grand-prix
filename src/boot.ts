/**
 * Tiny entry point. Decides whether this device gets the 3D world, then
 * lazy-loads it, so three.js is never downloaded by devices that can't use it.
 * (Phase 4 adds the prerendered 2D recruiter page as the fallback and the
 * "weak device" heuristics.)
 */
import './style.css';

function hasWebGL2(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

const app = document.getElementById('app')!;

if (!hasWebGL2()) {
  app.innerHTML = '<p class="fallback">Your browser can\'t show the 3D world. Recruiter mode arrives in Phase 4.</p>';
} else {
  import('./world/app.ts')
    .then(({ startWorld }) => startWorld(app))
    .catch((err: unknown) => {
      console.error(err);
      app.innerHTML = '<p class="fallback">Something went wrong loading the 3D world.</p>';
    });
}
