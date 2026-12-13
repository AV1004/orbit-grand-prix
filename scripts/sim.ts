/**
 * Headless physics check: `npm run sim`.
 * Drives the car with the autopilot and with abusive inputs, and asserts the
 * physics stays sane (laps complete, car stays on the surface, no NaNs).
 */
import { Vector3 } from 'three';
import { autopilot } from '../src/car/autopilot.ts';
import { NO_INPUT, Vehicle, type DriveInput } from '../src/car/vehicle.ts';
import { LapTimer, formatLapTime } from '../src/world/lapTimer.ts';
import { radiusAt } from '../src/world/terrain.ts';
import { lateralOffset, TRACK_LENGTH, uvFromDir } from '../src/world/track.ts';

const DT = 1 / 120;
const d = new Vector3();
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

// 4. Cross-country: point straight at the north (mountain side) and floor it.
const e = run('Off-road climb, 40 s', 40, () => ({ throttle: 1, brake: 0, steer: 0, drift: false }), (car) => {
  car.fwd.set(0, 1, 0).addScaledVector(car.up, -car.up.y).normalize();
});
check(!e.nan, 'no NaNs off-road');
check(e.minGap > -0.3 && e.maxGap < 3, 'follows the terrain over the mountain');

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
