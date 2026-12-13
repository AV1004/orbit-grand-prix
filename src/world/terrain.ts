/**
 * The planet's surface as a pure function: radius = R + height(direction).
 *
 * The rendered planet mesh AND the car physics both read this one function,
 * so the ground you see is (to within the mesh resolution) the ground you
 * drive on. No collision mesh, no raycasts.
 *
 * Layout (in track coordinates, see track.ts):
 *   - The circuit wraps the "equator" band |v| < ~0.3.
 *   - North (v ≈ +1.15): the snowy mountain.
 *   - South (v ≈ −1.1): a lagoon basin with a tropical island in it.
 *   - Everywhere else: gentle rolling meadow.
 */
import { Vector3 } from 'three';
import { createNoise3D, fbm, lerp, ridged, smoothstep } from '../utils/noise.ts';
import { dirFromUV, lateralOffset, PLANET_RADIUS, TRACK_HALF_WIDTH, TRACK_HEIGHT } from './track.ts';

export const SEA_LEVEL = -0.35;

export const MOUNTAIN_DIR = dirFromUV(0.9, 1.15);
const MOUNTAIN_RADIUS = 0.62; // angular radius (rad)
const MOUNTAIN_PEAK = 22;

export const ISLAND_DIR = dirFromUV(-2.0, -1.1);
const BASIN_RADIUS = 0.6;
const BASIN_DEPTH = 5;
const ISLAND_RADIUS = 0.27;
const ISLAND_HEIGHT = 7.5;

const noise = createNoise3D(7);
const ridgeNoise = createNoise3D(19);

/** Angle (rad) between two unit vectors. */
const angleBetween = (a: Vector3, b: Vector3): number => Math.acos(Math.max(-1, Math.min(1, a.dot(b))));

/** Height above PLANET_RADIUS for a unit direction d. */
export function heightAt(d: Vector3): number {
  // Rolling meadow base.
  let h = 1.1 + 1.3 * fbm(noise, d.x * 2.2, d.y * 2.2, d.z * 2.2, 4);

  // Mountain: smooth cone shaped by ridged noise so it reads as rocky ridges.
  const am = angleBetween(d, MOUNTAIN_DIR);
  if (am < MOUNTAIN_RADIUS) {
    const t = 1 - am / MOUNTAIN_RADIUS;
    const cone = Math.pow(smoothstep(0, 1, t), 1.4);
    const r = ridged(ridgeNoise, d.x * 5, d.y * 5, d.z * 5, 4);
    h += MOUNTAIN_PEAK * cone * (0.75 + 0.45 * r);
  }

  // Lagoon basin with an island in the middle.
  const ai = angleBetween(d, ISLAND_DIR);
  if (ai < BASIN_RADIUS) {
    const t = 1 - ai / BASIN_RADIUS;
    h -= BASIN_DEPTH * smoothstep(0, 0.5, t);
    if (ai < ISLAND_RADIUS) {
      const ti = 1 - ai / ISLAND_RADIUS;
      h += ISLAND_HEIGHT * Math.pow(smoothstep(0, 1, ti), 1.2) * (0.85 + 0.3 * fbm(noise, d.x * 9, d.y * 9, d.z * 9, 2));
    }
  }

  // Flatten everything near the circuit to exactly the track height, with a
  // soft shoulder so the track sits in the landscape instead of on stilts.
  const s = Math.abs(lateralOffset(d));
  const w = 1 - smoothstep(TRACK_HALF_WIDTH + 1.2, TRACK_HALF_WIDTH + 7, s);
  if (w > 0) h = lerp(h, TRACK_HEIGHT, w);

  return h;
}

export function radiusAt(d: Vector3): number {
  return PLANET_RADIUS + heightAt(d);
}

// Scratch vectors (no allocations in the physics loop).
const _t1 = new Vector3();
const _t2 = new Vector3();
const _p0 = new Vector3();
const _p1 = new Vector3();
const _p2 = new Vector3();
const _d = new Vector3();

/**
 * Surface normal at direction d, by finite differences on the surface
 * p(d) = d · radius(d). Two tangent nudges give two edge vectors; their
 * cross product is the normal.
 */
export function normalAt(d: Vector3, out = new Vector3(), eps = 0.35): Vector3 {
  // Any tangent basis works; pick one that isn't parallel to d.
  _t1.set(0, 1, 0);
  if (Math.abs(d.y) > 0.9) _t1.set(1, 0, 0);
  _t1.cross(d).normalize();
  _t2.crossVectors(d, _t1);
  const a = eps / PLANET_RADIUS;

  _p0.copy(d).multiplyScalar(radiusAt(d));
  _d.copy(d).addScaledVector(_t1, a).normalize();
  _p1.copy(_d).multiplyScalar(radiusAt(_d)).sub(_p0);
  _d.copy(d).addScaledVector(_t2, a).normalize();
  _p2.copy(_d).multiplyScalar(radiusAt(_d)).sub(_p0);

  out.crossVectors(_p1, _p2).normalize();
  if (out.dot(d) < 0) out.negate();
  return out;
}
