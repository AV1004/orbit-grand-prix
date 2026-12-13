/**
 * The circuit, defined analytically on the sphere.
 *
 * TRACK COORDINATES
 * -----------------
 * We use a "track frame" of three orthonormal world axes A, B, N (here simply
 * +X, −Z, +Y). Any unit direction d on the planet gets two angles:
 *
 *     u = atan2(d·B, d·A)   ∈ (−π, π]   "longitude" around the circuit
 *     v = asin(d·N)          ∈ [−π/2, π/2] "latitude" away from it
 *
 * The centre line is a closed wiggle around the equator of that frame:
 *
 *     v_c(u) = Σ aᵢ · sin(kᵢ·u + φᵢ)     (integer kᵢ ⇒ closed loop)
 *
 * Because the track is a *function* of u (it never doubles back in u), the
 * nearest point on the track to any direction is found in O(1): take the same
 * u and compare v with v_c(u). The perpendicular distance is that latitude
 * gap scaled by the local slope of the centre line (see `lateralOffset`).
 * Terrain flattening, "am I on track?", kerb sparks and the lap timer all
 * use this one cheap query, with no mesh raycasts.
 */
import { Vector3 } from 'three';

export const PLANET_RADIUS = 60;
/** Track surface sits this far above the base radius. */
export const TRACK_HEIGHT = 0.6;
export const TRACK_RADIUS = PLANET_RADIUS + TRACK_HEIGHT;
export const TRACK_HALF_WIDTH = 4.2;
export const KERB_WIDTH = 0.9;

// Track frame axes.
const A = new Vector3(1, 0, 0);
const B = new Vector3(0, 0, -1);
const N = new Vector3(0, 1, 0);

// Centre-line harmonics: [amplitude (rad), frequency k, phase φ].
// Tuned so the tightest corner has a radius of ~22 units: drift-able, not twitchy.
// Phases are set so the circuit's straightest stretch (radius > 130) is
// centred on the start line, where the pit lane and garages need it.
const HARMONICS: ReadonlyArray<readonly [number, number, number]> = [
  [0.17, 2, 2.895],
  [0.075, 3, 1.901],
  [0.04, 5, 5.296],
];

export function centerV(u: number): number {
  let v = 0;
  for (const [a, k, phi] of HARMONICS) v += a * Math.sin(k * u + phi);
  return v;
}

export function centerVPrime(u: number): number {
  let dv = 0;
  for (const [a, k, phi] of HARMONICS) dv += a * k * Math.cos(k * u + phi);
  return dv;
}

/** Unit direction for track coordinates (u, v). */
export function dirFromUV(u: number, v: number, out = new Vector3()): Vector3 {
  const cv = Math.cos(v);
  return out
    .copy(A).multiplyScalar(cv * Math.cos(u))
    .addScaledVector(B, cv * Math.sin(u))
    .addScaledVector(N, Math.sin(v));
}

export function uvFromDir(d: Vector3): { u: number; v: number } {
  return {
    u: Math.atan2(d.dot(B), d.dot(A)),
    v: Math.asin(Math.max(-1, Math.min(1, d.dot(N)))),
  };
}

/**
 * Signed perpendicular distance (world units, measured on the track sphere)
 * from direction d to the centre line. Positive = towards +N.
 *
 * Derivation: in a small patch, moving Δu along the circuit covers
 * cos(v)·Δu of arc, and the centre line climbs v_c'(u)·Δu. So the line's
 * slope in the local (along, across) plane is m = v_c'/cos(v). For a point
 * Δv above the line, the perpendicular distance to a line of slope m is
 * Δv / √(1 + m²). Multiply by the sphere radius to get world units.
 */
export function lateralOffset(d: Vector3): number {
  const { u, v } = uvFromDir(d);
  return lateralOffsetUV(u, v);
}

/** lateralOffset() for callers that already have (u, v). */
export function lateralOffsetUV(u: number, v: number): number {
  const m = centerVPrime(u) / Math.max(0.2, Math.cos(v));
  return ((v - centerV(u)) * TRACK_RADIUS) / Math.sqrt(1 + m * m);
}

/** Unit direction of the centre line at u. */
export function centerDir(u: number, out = new Vector3()): Vector3 {
  return dirFromUV(u, centerV(u), out);
}

/**
 * Unit tangent of the centre line at u (direction of travel, increasing u).
 * d/du [dir(u, v_c(u))] = ∂dir/∂u + ∂dir/∂v · v_c'(u).
 */
export function centerTangent(u: number, out = new Vector3()): Vector3 {
  const v = centerV(u);
  const dv = centerVPrime(u);
  const cu = Math.cos(u), su = Math.sin(u), cv = Math.cos(v), sv = Math.sin(v);
  // ∂dir/∂u = cos v · (−sin u·A + cos u·B)
  // ∂dir/∂v = −sin v · (cos u·A + sin u·B) + cos v·N
  return out
    .copy(A).multiplyScalar(-cv * su - sv * cu * dv)
    .addScaledVector(B, cv * cu - sv * su * dv)
    .addScaledVector(N, cv * dv)
    .normalize();
}

const _pc = new Vector3();
const _pt = new Vector3();
const _pl = new Vector3();

/**
 * World point on the track sphere at longitude u, signed lateral offset s
 * (world units, + = left of travel = towards +N), lifted `lift` above it.
 * Lateral steps follow the great circle through the centre point,
 * perpendicular to the direction of travel: dir = normalize(c + L·tan(s/R)).
 */
export function trackPoint(u: number, s: number, lift: number, out = new Vector3()): Vector3 {
  centerDir(u, _pc);
  centerTangent(u, _pt);
  _pl.crossVectors(_pc, _pt).normalize(); // left of travel
  return out.copy(_pc).addScaledVector(_pl, Math.tan(s / TRACK_RADIUS)).normalize().multiplyScalar(TRACK_RADIUS + lift);
}

/** Lap length in world units (numerical arc length of the centre line). */
export const TRACK_LENGTH = (() => {
  const steps = 2000;
  const a = new Vector3(), b = new Vector3();
  let len = 0;
  centerDir(-Math.PI, a);
  for (let i = 1; i <= steps; i++) {
    centerDir(-Math.PI + (i / steps) * Math.PI * 2, b);
    len += a.distanceTo(b);
    a.copy(b);
  }
  return len * TRACK_RADIUS;
})();

/** Wrap an angle difference into (−π, π]. */
export function wrapAngle(a: number): number {
  return a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2));
}
