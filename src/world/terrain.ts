/**
 * The planet's surface as a pure function: radius = R + height(direction).
 *
 * The rendered planet mesh AND the car physics both read this one function,
 * so the ground you see is (to within the mesh resolution) the ground you
 * drive on. No collision mesh, no raycasts.
 *
 * Layout (in track coordinates, see track.ts and places.ts):
 *   - The circuit wraps the "equator" band |v| < ~0.3.
 *   - North (v ≈ +1.15): the snowy mountain, with a flat summit for the observatory.
 *   - South (v ≈ −1.1): a lagoon basin with a tropical island in it. The
 *     island has a flat sand shelf (the beach) before its hill rises.
 *   - The start/finish plaza and the launch pad are flattened so buildings sit level.
 *   - Everywhere else: gentle rolling meadow.
 */
import { Vector3 } from 'three';
import { createNoise3D, fbm, lerp, ridged, smoothstep } from '../utils/noise.ts';
import { LAUNCH_DIR, LAUNCH_RADIUS, PLAZA } from './places.ts';
import { dirFromUV, lateralOffsetUV, PLANET_RADIUS, TRACK_HALF_WIDTH, TRACK_HEIGHT, uvFromDir } from './track.ts';

export const SEA_LEVEL = -0.35;

export const MOUNTAIN_DIR = dirFromUV(0.9, 1.15);
export const MOUNTAIN_RADIUS = 0.62; // angular radius (rad)
const MOUNTAIN_PEAK = 22;
const SUMMIT_RADIUS = 0.07; // flat top for the observatory (rad)

export const ISLAND_DIR = dirFromUV(-2.0, -1.1);
export const BASIN_RADIUS = 0.7;
/** The lagoon floor is flat-ish inside this angle; the bank rises outside it. */
const BANK_START = 0.5;
const SHALLOW_DEPTH = 1.0;
const DEEP_DEPTH = 3.2;
export const ISLAND_RADIUS = 0.3;
/** The island's beach shelf sits at this height (just above the water). */
export const BEACH_HEIGHT = SEA_LEVEL + 0.4;

const noise = createNoise3D(7);
const ridgeNoise = createNoise3D(19);

/** Angle (rad) between two unit vectors. */
export const angleBetween = (a: Vector3, b: Vector3): number => Math.acos(Math.max(-1, Math.min(1, a.dot(b))));

/** Landscape before any flattening. */
function naturalHeight(d: Vector3): number {
  // Rolling meadow base.
  let h = 1.1 + 1.3 * fbm(noise, d.x * 2.2, d.y * 2.2, d.z * 2.2, 4);

  // Mountain: smooth cone, shaped by ridged noise so it reads as rocky ridges.
  const am = angleBetween(d, MOUNTAIN_DIR);
  if (am < MOUNTAIN_RADIUS) {
    const t = 1 - am / MOUNTAIN_RADIUS;
    const cone = Math.pow(smoothstep(0, 1, t), 1.4);
    const r = ridged(ridgeNoise, d.x * 4.5, d.y * 4.5, d.z * 4.5, 3);
    h += MOUNTAIN_PEAK * cone * (0.8 + 0.35 * r);
  }

  // Lagoon: shallows next to the island, a deep ring, then a wide bank that
  // a car can drive in and out of. The island has a flat beach shelf before
  // its hill rises.
  const ai = angleBetween(d, ISLAND_DIR);
  if (ai < BASIN_RADIUS) {
    const depth = lerp(SHALLOW_DEPTH, DEEP_DEPTH, smoothstep(ISLAND_RADIUS, ISLAND_RADIUS + 0.1, ai));
    const floor = SEA_LEVEL - depth + 0.35 * fbm(noise, d.x * 6, d.y * 6, d.z * 6, 2);
    h = lerp(h, floor, smoothstep(BASIN_RADIUS, BANK_START, ai));
    if (ai < ISLAND_RADIUS) {
      const ti = 1 - ai / ISLAND_RADIUS; // 0 at the island's edge, 1 at its centre
      const shelf = lerp(h, BEACH_HEIGHT - 0.15, smoothstep(0, 0.3, ti)) + 0.3 * smoothstep(0.3, 0.45, ti);
      const hill = 6.5 * Math.pow(smoothstep(0.5, 1, ti), 1.3) * (0.8 + 0.4 * fbm(noise, d.x * 9, d.y * 9, d.z * 9, 2));
      h = Math.max(h, shelf + hill);
    }
  }
  return h;
}

const SUMMIT_HEIGHT = naturalHeight(MOUNTAIN_DIR) - 0.6;
const LAUNCH_HEIGHT = naturalHeight(LAUNCH_DIR);

/** Height above PLANET_RADIUS for a unit direction d. */
export function heightAt(d: Vector3): number {
  let h = naturalHeight(d);

  // Flat summit for the observatory.
  const am = angleBetween(d, MOUNTAIN_DIR);
  if (am < SUMMIT_RADIUS * 2) h = lerp(h, SUMMIT_HEIGHT, 1 - smoothstep(SUMMIT_RADIUS, SUMMIT_RADIUS * 2, am));

  // Launch pad clearing.
  const al = angleBetween(d, LAUNCH_DIR);
  if (al < LAUNCH_RADIUS * 2) h = lerp(h, LAUNCH_HEIGHT, 1 - smoothstep(LAUNCH_RADIUS, LAUNCH_RADIUS * 2, al));

  // Flatten everything near the circuit to exactly the track height, with a
  // soft shoulder so the track sits in the landscape instead of on stilts.
  const { u, v } = uvFromDir(d);
  const s = lateralOffsetUV(u, v);
  let w = 1 - smoothstep(TRACK_HALF_WIDTH + 1.2, TRACK_HALF_WIDTH + 7, Math.abs(s));

  // The start/finish plaza (pit lane, garages, grandstands) is flat too.
  const au = Math.abs(u);
  if (au < PLAZA.uHalf + PLAZA.uFade) {
    const wu = 1 - smoothstep(PLAZA.uHalf, PLAZA.uHalf + PLAZA.uFade, au);
    const ws = s < 0
      ? 1 - smoothstep(-PLAZA.sMin, -PLAZA.sMin + PLAZA.sFade, -s)
      : 1 - smoothstep(PLAZA.sMax, PLAZA.sMax + PLAZA.sFade, s);
    w = Math.max(w, wu * ws);
  }
  if (w > 0) h = lerp(h, TRACK_HEIGHT, w);

  return h;
}

export function radiusAt(d: Vector3): number {
  return PLANET_RADIUS + heightAt(d);
}

/** 0..1: how much a point belongs to the mountain (for colouring and scatter). */
export function mountainMask(d: Vector3): number {
  return 1 - smoothstep(MOUNTAIN_RADIUS * 0.55, MOUNTAIN_RADIUS * 1.05, angleBetween(d, MOUNTAIN_DIR));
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
