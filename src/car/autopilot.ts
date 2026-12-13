/**
 * Follows the circuit centre line. Used by:
 *   - the headless sim (scripts/sim.ts) to prove the car can lap,
 *   - the top menu's "drive me there" (Phase 4) with a target u.
 *
 * Pure pursuit: aim at a point a fixed distance ahead on the centre line,
 * measure the signed angle to it in the car's tangent plane, steer to null it.
 */
import { Vector3 } from 'three';
import { clamp } from '../utils/noise.ts';
import { centerDir, TRACK_RADIUS, uvFromDir, wrapAngle } from '../world/track.ts';
import type { DriveInput, Vehicle } from './vehicle.ts';

const _dir = new Vector3();
const _target = new Vector3();
const _to = new Vector3();
const _cross = new Vector3();

export interface AutopilotOptions {
  /** Stop near this track longitude (rad). Omit to lap forever. */
  targetU?: number;
  cruise?: number; // target speed (u/s)
}

export function autopilot(car: Vehicle, opts: AutopilotOptions = {}): DriveInput & { arrived: boolean } {
  const speed = Math.max(0, car.forwardSpeed);
  _dir.copy(car.pos).normalize();
  const { u } = uvFromDir(_dir);

  // Look further ahead when faster: smoother lines, fewer oscillations.
  const lookahead = 7 + speed * 0.45;
  const aheadU = u + lookahead / TRACK_RADIUS;
  centerDir(aheadU, _target).multiplyScalar(TRACK_RADIUS);

  // Signed angle between fwd and the target in the plane ⟂ up.
  _to.subVectors(_target, car.pos);
  _to.addScaledVector(car.up, -_to.dot(car.up)).normalize();
  const cos = clamp(car.fwd.dot(_to), -1, 1);
  const sin = _cross.crossVectors(car.fwd, _to).dot(car.up);
  const angle = Math.atan2(sin, cos); // + = target is to the left

  let cruise = opts.cruise ?? 26;
  let arrived = false;
  if (opts.targetU !== undefined) {
    const remaining = wrapAngle(opts.targetU - u) * TRACK_RADIUS;
    if (remaining >= 0 && remaining < 60) cruise = Math.max(0, Math.min(cruise, remaining * 0.6));
    arrived = Math.abs(remaining) < 2.5 && speed < 2;
  }

  const steer = clamp(-angle * 2.6, -1, 1);
  const slowFor = Math.abs(angle) > 0.5 ? 0.6 : 1;
  const wanted = cruise * slowFor;
  return {
    throttle: speed < wanted ? 1 : 0,
    brake: speed > wanted + 3 ? 1 : 0,
    steer,
    drift: false,
    arrived,
  };
}
