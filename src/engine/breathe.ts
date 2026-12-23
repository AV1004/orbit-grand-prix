/**
 * Building a world is seconds of work on a phone. `breathe` hands the main
 * thread back between pieces of it, so the flight and the waiting animation
 * keep moving: at most `BUDGET` ms of work per drawn frame.
 */
const BUDGET = 7;
let last = 0;

export async function breathe(force = false): Promise<void> {
  if (!force && performance.now() - last < BUDGET) return;
  await new Promise<void>((res) => {
    // frames stop in a hidden tab; carry on slowly there
    const t = setTimeout(done, 120), r = requestAnimationFrame(() => setTimeout(done));
    function done() { clearTimeout(t); cancelAnimationFrame(r); res(); }
  });
  last = performance.now();
}
