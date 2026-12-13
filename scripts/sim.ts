/**
 * Headless physics check: `npm run sim`.
 * Drives the car with the autopilot and with abusive inputs, and asserts the
 * physics stays sane (laps complete, car stays on the surface, no NaNs).
 */
import { Vector3 } from 'three';
import { autopilot } from '../src/car/autopilot.ts';
import { NO_INPUT, Vehicle, type DriveInput } from '../src/car/vehicle.ts';
import { LapTimer, formatLapTime } from '../src/world/lapTimer.ts';
import { CAR_RADIUS } from '../src/world/colliders.ts';
import { getLayout } from '../src/world/layout.ts';
import { isPitLane, PIT } from '../src/world/places.ts';
import { ISLAND_DIR, MOUNTAIN_DIR, radiusAt } from '../src/world/terrain.ts';
import { centerDir, lateralOffset, TRACK_LENGTH, uvFromDir } from '../src/world/track.ts';
import { zoneDefs } from '../src/world/zones.ts';

const DT = 1 / 120;
const d = new Vector3();
const tmp = new Vector3();
let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${msg}`);
  if (!ok) failures++;
};

function surfaceGap(car: Vehicle): number {
  d.copy(car.pos).normalize();
  return car.pos.length() - radiusAt(d);
}

function run(name: string, seconds: number, drive: (car: Vehicle, t: number) => DriveInput, setup?: (car: Vehicle) => void) {
  const car = new Vehicle();
  car.resetToTrack(-0.1);
  setup?.(car);
  const timer = new LapTimer(null);
  const laps: { time: number; valid: boolean }[] = [];
  let maxLat = 0, minGap = Infinity, maxGap = -Infinity, airborne = 0, onTrack = 0, maxSpeed = 0, nan = false;
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    car.step(DT, drive(car, i * DT));
    if (!Number.isFinite(car.pos.x + car.vel.x + car.fwd.x + car.up.x)) { nan = true; break; }
    d.copy(car.pos).normalize();
    const lat = lateralOffset(d);
    for (const e of timer.update(DT, uvFromDir(d).u, lat)) if (e.type === 'lap') laps.push({ time: e.time!, valid: e.valid! });
    maxLat = Math.max(maxLat, Math.abs(lat));
    const gap = surfaceGap(car);
    minGap = Math.min(minGap, gap);
    maxGap = Math.max(maxGap, gap);
    if (!car.grounded) airborne++;
    if (car.onTrack) onTrack++;
    maxSpeed = Math.max(maxSpeed, car.speed);
  }
  console.log(`\n${name}`);
  console.log(`  laps: ${laps.map((l) => formatLapTime(l.time) + (l.valid ? '' : ' (invalid)')).join(', ') || 'none'}`);
  console.log(`  max |lateral| ${maxLat.toFixed(2)}  gap to surface [${minGap.toFixed(2)}, ${maxGap.toFixed(2)}]  airborne ${(100 * airborne / steps).toFixed(1)}%  on track ${(100 * onTrack / steps).toFixed(1)}%  top speed ${maxSpeed.toFixed(1)}`);
  return { laps, maxLat, minGap, maxGap, airborne: airborne / steps, onTrack: onTrack / steps, maxSpeed, nan };
}

console.log(`Track length: ${TRACK_LENGTH.toFixed(1)} units`);

// 1. Autopilot laps.
const a = run('Autopilot, 90 s', 90, (car) => autopilot(car));
check(!a.nan, 'no NaNs');
check(a.laps.length >= 3, `completes ≥3 laps (got ${a.laps.length})`);
check(a.laps.every((l) => l.valid), 'all laps valid');
check(a.onTrack > 0.97, 'stays on track > 97% of the time');
check(a.minGap > -0.2 && a.maxGap < 1.5, 'stays on the surface (no sinking, no flying)');

// 2. Drift + boost: autopilot steering but with drift held in bursts.
const b = run('Drift bursts, 40 s', 40, (car, t) => ({ ...autopilot(car, { cruise: 30 }), drift: t % 3 < 1.2 }));
check(!b.nan, 'no NaNs while drifting');
check(b.maxSpeed > 31, `drift release boosts above normal top speed (got ${b.maxSpeed.toFixed(1)})`);
check(b.maxGap < 2.5, 'boost does not launch the car off the planet');

// 3. Abuse: full throttle, full lock, then reverse.
const c = run('Donuts + reverse, 30 s', 30, (_car, t) =>
  t < 15 ? { throttle: 1, brake: 0, steer: 1, drift: t % 2 < 1 } : { ...NO_INPUT, brake: 1, steer: -0.5 });
check(!c.nan, 'no NaNs under abuse');
check(c.minGap > -0.3 && c.maxGap < 2.5, 'stays on the surface under abuse');

// 4. Cross-country: from past the plaza, point at the mountain and floor it.
const e = run('Off-road climb, 40 s', 40, () => ({ throttle: 1, brake: 0, steer: 0, drift: false }), (car) => {
  car.resetToTrack(0.75);
  car.fwd.copy(MOUNTAIN_DIR).addScaledVector(car.up, -MOUNTAIN_DIR.dot(car.up)).normalize();
});
check(!e.nan, 'no NaNs off-road');
check(e.minGap > -0.3 && e.maxGap < 3, 'follows the terrain over the mountain');

// 5. Obstacles: drive flat out into the grandstands (left of the start straight).
const colliders = getLayout().colliders.all;
let deepest = 0;
let maxImpact = 0;
const w = run('Into the grandstand, 8 s', 8, (car) => {
  maxImpact = Math.max(maxImpact, car.impact);
  for (const o of colliders) {
    tmp.set(car.pos.x - o.x, car.pos.y - o.y, car.pos.z - o.z);
    d.copy(car.pos).normalize();
    tmp.addScaledVector(d, -tmp.dot(d));
    deepest = Math.max(deepest, o.r + CAR_RADIUS - tmp.length());
  }
  return { throttle: 1, brake: 0, steer: 0, drift: false };
}, (car) => {
  car.resetToTrack(-0.1);
  const left = tmp.crossVectors(car.up, car.fwd).normalize();
  car.fwd.copy(left);
});
check(!w.nan, 'no NaNs against obstacles');
check(maxImpact > 5, `hits the grandstand (impact ${maxImpact.toFixed(1)} u/s)`);
check(deepest < 0.35, `never passes through an obstacle (deepest overlap ${deepest.toFixed(2)})`);

// 6. Water: drive from the track across the lagoon to the island; wading is slow.
let wet = 0;
let reachedIsland = false;
run('Across the lagoon, 25 s', 25, (car) => {
  if (car.inWater) wet++;
  d.copy(car.pos).normalize();
  if (d.angleTo(ISLAND_DIR) < 0.1) reachedIsland = true;
  return { throttle: 1, brake: 0, steer: 0, drift: false };
}, (car) => {
  car.resetToTrack(-2.0);
  car.fwd.copy(ISLAND_DIR).addScaledVector(car.up, -ISLAND_DIR.dot(car.up)).normalize();
});
check(wet > 30, `wades through the water (${(wet / 120).toFixed(1)} s)`);
check(reachedIsland, 'climbs out onto the island');

let wadeMax = 0;
run('Wading along the lagoon, 6 s', 6, (car, t) => {
  if (t > 2 && car.inWater) wadeMax = Math.max(wadeMax, car.speed);
  return { throttle: 1, brake: 0, steer: 0, drift: false };
}, (car) => {
  // In the deep ring, heading around it (tangent to the island).
  const start = ISLAND_DIR.clone().lerp(centerDir(-2.0, tmp), 0.42).normalize();
  car.pos.copy(start).multiplyScalar(radiusAt(start) + 0.55);
  car.up.copy(start);
  car.fwd.crossVectors(start, ISLAND_DIR).normalize();
});
check(wadeMax > 0 && wadeMax < 12, `wading is slow (max ${wadeMax.toFixed(1)} u/s)`);

// 6b. …and you can always drive back out of the lagoon to the circuit.
let escaped = Infinity;
run('Out of the lagoon, 25 s', 25, (car, t) => {
  d.copy(car.pos).normalize();
  if (!car.inWater && Math.abs(lateralOffset(d)) < 12 && escaped === Infinity) escaped = t;
  return { throttle: 1, brake: 0, steer: 0, drift: false };
}, (car) => {
  // Start in the water between the island and the shore, facing the track.
  const start = ISLAND_DIR.clone().lerp(centerDir(-2.0, tmp), 0.45).normalize();
  car.pos.copy(start).multiplyScalar(radiusAt(start) + 0.55);
  car.up.copy(start);
  car.fwd.copy(centerDir(-2.0, tmp)).addScaledVector(start, -tmp.dot(start)).normalize();
});
check(escaped < 20, `drives out of the lagoon back to the track (${escaped.toFixed(1)} s)`);

// 7. The pit lane counts as track (no off-track drag), the grass beside it doesn't.
check(isPitLane(0, (PIT.sInner + PIT.sOuter) / 2) && !isPitLane(0, PIT.sOuter - 3) && !isPitLane(1, -8), 'pit lane surface is recognised');

// ---- zones: every ring's trigger area must have a spot the car can actually reach ----
console.log('\n▶ zones are reachable');
for (const z of zoneDefs()) {
  const t1 = new Vector3(1, 0, 0).addScaledVector(z.up, -z.up.x).normalize();
  const t2 = new Vector3().crossVectors(z.up, t1);
  let free = 0;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const d = z.center.clone().addScaledVector(t1, Math.cos(a) * (z.trigger - 0.4)).addScaledVector(t2, Math.sin(a) * (z.trigger - 0.4)).normalize();
    const p = d.clone().multiplyScalar(radiusAt(d) + 0.5);
    const before = p.clone();
    getLayout().colliders.resolve(p, new Vector3());
    if (p.distanceTo(before) < 0.05) free++;
  }
  check(free >= 4, `${z.id}: ${free}/24 trigger spots are free of obstacles`);
}

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
