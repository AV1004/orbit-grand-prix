/**
 * Everything placed on the planet, computed once and deterministically:
 * vegetation and rocks (seeded scatter), landmark positions (pier, beach
 * shack, observatory, launch pad, lamp posts) and the physics colliders
 * that go with them.
 *
 * This module is pure maths (no WebGL), so the headless sim builds exactly
 * the same obstacles that the meshes in props.ts / structures.ts draw.
 */
import { Matrix4, Vector3 } from 'three';
import { createNoise3D, mulberry32 } from '../utils/noise.ts';
import { ColliderSet } from './colliders.ts';
import {
  GRANDSTAND_BAY,
  GRANDSTANDS,
  isPitLane,
  LAMP_S,
  LAMP_SPACING,
  LAUNCH_DIR,
  LAUNCH_RADIUS,
  PIT,
  PLAZA,
} from './places.ts';
import {
  angleBetween,
  BASIN_RADIUS,
  BEACH_HEIGHT,
  heightAt,
  ISLAND_DIR,
  ISLAND_RADIUS,
  MOUNTAIN_DIR,
  MOUNTAIN_RADIUS,
  mountainMask,
  normalAt,
  radiusAt,
  SEA_LEVEL,
} from './terrain.ts';
import {
  centerDir,
  centerTangent,
  KERB_WIDTH,
  lateralOffsetUV,
  PLANET_RADIUS,
  TRACK_HALF_WIDTH,
  TRACK_LENGTH,
  trackPoint,
  uvFromDir,
} from './track.ts';

const W = TRACK_HALF_WIDTH;

export interface Placement {
  /** Base point on the ground (world). */
  pos: Vector3;
  /** Unit "up" for the object (radial, or tilted towards the ground normal). */
  up: Vector3;
  yaw: number;
  scale: number;
  /** Free per-kind variant value in [0, 1) (tint, snow, flower colour…). */
  variant: number;
}

export interface Lamp {
  pos: Vector3;
  up: Vector3;
  /** Unit vector pointing from the pole towards the track centre. */
  toTrack: Vector3;
}

export interface Layout {
  pines: Placement[];
  palms: Placement[];
  rocks: Placement[];
  tufts: Placement[];
  lamps: Lamp[];
  /** Pier: from the beach (start) out over the lagoon (end), on the deck surface. */
  pier: { start: Vector3; end: Vector3 };
  shack: { pos: Vector3; up: Vector3; facing: Vector3 };
  arcade: { pos: Vector3; up: Vector3; facing: Vector3 };
  observatory: { pos: Vector3; up: Vector3 };
  launchPad: { pos: Vector3; up: Vector3 };
  colliders: ColliderSet;
}

export const PIER_DECK = SEA_LEVEL + 0.65;

// ---- frames ---------------------------------------------------------------------

/**
 * Local frame at a point on the planet: +Y = `up`, +X = `forward` (made
 * tangent), +Z = X × Y. Returned as a Matrix4 with that basis and the
 * translation `pos`.
 */
export function frameAt(pos: Vector3, up: Vector3, forward: Vector3, out = new Matrix4()): Matrix4 {
  const y = up.clone().normalize();
  const x = forward.clone().addScaledVector(y, -forward.dot(y)).normalize();
  const z = new Vector3().crossVectors(x, y);
  return out.makeBasis(x, y, z).setPosition(pos);
}

/**
 * Frame on the circuit: +X along the direction of travel, +Y radially up,
 * +Z towards the RIGHT of travel (negative s, the pit side). `lift` is above
 * the track surface.
 */
export function trackFrame(u: number, s: number, lift = 0, out = new Matrix4()): Matrix4 {
  const p = trackPoint(u, s, lift);
  return frameAt(p, p.clone().normalize(), centerTangent(u, new Vector3()), out);
}

/** Track longitude step for a distance along the circuit (approximate, fine for placement). */
export const duFor = (dist: number): number => (dist / TRACK_LENGTH) * Math.PI * 2;

/** Ground point (world) in direction d, sunk slightly so bases never float. */
const groundPoint = (d: Vector3, sink = 0.15): Vector3 => d.clone().multiplyScalar(radiusAt(d) - sink);

// ---- sampling helpers -------------------------------------------------------------

/** Random direction within `maxAngle` of `center` (uniform over the spherical cap). */
function sampleCap(center: Vector3, maxAngle: number, rand: () => number): Vector3 {
  const cosMax = Math.cos(maxAngle);
  const cosA = 1 - rand() * (1 - cosMax);
  const sinA = Math.sqrt(1 - cosA * cosA);
  const phi = rand() * Math.PI * 2;
  const t1 = new Vector3(0, 1, 0);
  if (Math.abs(center.y) > 0.9) t1.set(1, 0, 0);
  t1.cross(center).normalize();
  const t2 = new Vector3().crossVectors(center, t1);
  return center.clone().multiplyScalar(cosA)
    .addScaledVector(t1, sinA * Math.cos(phi))
    .addScaledVector(t2, sinA * Math.sin(phi))
    .normalize();
}

function sampleSphere(rand: () => number): Vector3 {
  const z = rand() * 2 - 1;
  const a = rand() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return new Vector3(Math.cos(a) * r, z, Math.sin(a) * r);
}

/** Point at angle `a` from `from`, heading towards tangent `t` (great circle). */
const along = (from: Vector3, t: Vector3, a: number): Vector3 =>
  from.clone().multiplyScalar(Math.cos(a)).addScaledVector(t, Math.sin(a)).normalize();

// ---- build ------------------------------------------------------------------------------

let cached: Layout | null = null;

export function getLayout(): Layout {
  return (cached ??= buildLayout());
}

function buildLayout(): Layout {
  const colliders = new ColliderSet();
  const keepOut: { dir: Vector3; angle: number }[] = [];
  const n = new Vector3();

  // ---- landmarks -------------------------------------------------------------------
  // Observatory on the flat summit.
  const obsUp = MOUNTAIN_DIR.clone();
  const observatory = { pos: groundPoint(obsUp, 0.3), up: obsUp };
  colliders.add(observatory.pos, 3.6);
  keepOut.push({ dir: obsUp, angle: 0.12 });

  // Launch pad in its clearing.
  const launchPad = { pos: groundPoint(LAUNCH_DIR, 0.05), up: LAUNCH_DIR.clone() };
  colliders.add(launchPad.pos, 3);
  keepOut.push({ dir: LAUNCH_DIR, angle: LAUNCH_RADIUS * 1.7 });

  // Pier: from the island's beach towards the circuit (so it's visible from the track).
  const north = new Vector3(0, 1, 0).addScaledVector(ISLAND_DIR, -ISLAND_DIR.y).normalize();
  let shoreA = ISLAND_RADIUS * 0.5;
  for (let a = ISLAND_RADIUS * 0.4; a < ISLAND_RADIUS * 1.2; a += 0.002) {
    if (heightAt(along(ISLAND_DIR, north, a)) < SEA_LEVEL) { shoreA = a; break; }
  }
  const pierStartDir = along(ISLAND_DIR, north, shoreA - 2.6 / PLANET_RADIUS);
  const pierEndDir = along(ISLAND_DIR, north, shoreA + 9 / PLANET_RADIUS);
  const pier = {
    start: pierStartDir.clone().multiplyScalar(PLANET_RADIUS + PIER_DECK),
    end: pierEndDir.clone().multiplyScalar(PLANET_RADIUS + PIER_DECK),
  };
  for (let k = 0; k <= 6; k++) keepOut.push({ dir: along(ISLAND_DIR, north, shoreA - 3 / 60 + (k * 12) / 6 / 60), angle: 0.05 });

  // Beach shack: on the beach a little to the side of the pier, facing the water.
  const side = new Vector3().crossVectors(ISLAND_DIR, north).normalize();
  const shackBearing = north.clone().multiplyScalar(Math.cos(0.55)).addScaledVector(side, Math.sin(0.55)).normalize();
  let shackA = shoreA;
  for (let a = ISLAND_RADIUS * 0.4; a < ISLAND_RADIUS * 1.2; a += 0.002) {
    if (heightAt(along(ISLAND_DIR, shackBearing, a)) < BEACH_HEIGHT + 0.1) { shackA = a; break; }
  }
  const shackDir = along(ISLAND_DIR, shackBearing, shackA + 0.6 / PLANET_RADIUS);
  const shack = {
    pos: groundPoint(shackDir, 0.1),
    up: shackDir.clone(),
    facing: shackBearing.clone().addScaledVector(shackDir, -shackBearing.dot(shackDir)).normalize(),
  };
  colliders.add(shack.pos, 2.4);
  keepOut.push({ dir: shackDir, angle: 0.08 });

  // Retro arcade cabinet: beside the shack (outside the shelf ring), facing the same way.
  const shackSide = new Vector3().crossVectors(shack.facing, shackDir).normalize();
  const arcadeDir = shack.pos.clone().addScaledVector(shackSide, 6.6).addScaledVector(shack.facing, 1.2).normalize();
  const arcade = { pos: groundPoint(arcadeDir, 0.05), up: arcadeDir.clone(), facing: shack.facing.clone() };
  colliders.add(arcade.pos, 0.8);
  keepOut.push({ dir: arcadeDir, angle: 0.035 });

  // ---- circuit structures (colliders; meshes live in structures.ts) -----------------
  const p = new Vector3();
  const addChain = (u0: number, u1: number, s: number, r: number, spacing: number) => {
    const steps = Math.max(1, Math.ceil(Math.abs(duToDist(u1 - u0)) / spacing));
    for (let i = 0; i <= steps; i++) colliders.add(trackPoint(u0 + ((u1 - u0) * i) / steps, s, 0.5, p), r);
  };
  // Pit wall.
  addChain(-PIT.wallUHalf, PIT.wallUHalf, PIT.wallS, 0.35, 0.7);
  // Garages: front and back walls.
  const garageU1 = PIT.garageU0 + duFor(PIT.garageBays * PIT.garageBayWidth);
  addChain(PIT.garageU0, garageU1, PIT.garageS - 1.2, 1.2, 1.6);
  addChain(PIT.garageU0, garageU1, PIT.garageS - PIT.garageDepth + 1.2, 1.2, 1.6);
  // Grandstands.
  for (const g of GRANDSTANDS) {
    const u1 = g.u + duFor(g.bays * GRANDSTAND_BAY);
    addChain(g.u, u1, g.s + 1.3, 1.3, 1.6);
    addChain(g.u, u1, g.s + 5.2, 1.6, 2);
  }
  // Gantry legs.
  const gantryS = W + KERB_WIDTH + 1.2;
  colliders.add(trackPoint(0.004, gantryS, 0.5, p), 0.5);
  colliders.add(trackPoint(0.004, -gantryS, 0.5, p), 0.5);

  // Lamp posts around the lap (not on the plaza: it has its own floodlights).
  const lamps: Lamp[] = [];
  const count = Math.round(TRACK_LENGTH / LAMP_SPACING);
  for (let k = 0; k < count; k++) {
    const u = -Math.PI + ((k + 0.5) / count) * Math.PI * 2;
    if (Math.abs(u) < PLAZA.uHalf + 0.12) continue;
    const s = k % 2 ? LAMP_S : -LAMP_S;
    const base = trackPoint(u, s, 0);
    const up = base.clone().normalize();
    base.copy(up).multiplyScalar(radiusAt(up) - 0.1);
    const toTrack = trackPoint(u, 0, 0).sub(base);
    toTrack.addScaledVector(up, -toTrack.dot(up)).normalize();
    lamps.push({ pos: base, up, toTrack });
    colliders.add(base, 0.3);
  }

  // ---- scatter -------------------------------------------------------------------------
  const rand = mulberry32(2024);
  const clump = createNoise3D(31);

  /** Shared rules: off the track, off the plaza and landmarks. */
  const clear = (d: Vector3, margin: number): boolean => {
    const { u, v } = uvFromDir(d);
    const s = lateralOffsetUV(u, v);
    if (Math.abs(s) < W + KERB_WIDTH + margin) return false;
    if (isPitLane(u, s)) return false;
    if (Math.abs(u) < PLAZA.uHalf + PLAZA.uFade && s > PLAZA.sMin - 3 && s < PLAZA.sMax + 3) return false;
    for (const k of keepOut) if (angleBetween(d, k.dir) < k.angle) return false;
    return true;
  };

  const place = (d: Vector3, tilt: number, scale: number, variant = rand(), sink = 0.15): Placement => {
    normalAt(d, n);
    const up = d.clone().lerp(n, tilt).normalize();
    return { pos: groundPoint(d, sink), up, yaw: rand() * Math.PI * 2, scale, variant };
  };

  // Pines: mountain slopes below the snow line, in clumps, plus the mountain's foot.
  const pines: Placement[] = [];
  for (let i = 0; i < 6000 && pines.length < 300; i++) {
    const d = sampleCap(MOUNTAIN_DIR, MOUNTAIN_RADIUS * 1.25, rand);
    const h = heightAt(d);
    if (h < 1.2 || h > 14.5) continue;
    if (normalAt(d, n).dot(d) < 0.8) continue; // too steep
    if (clump(d.x * 7, d.y * 7, d.z * 7) < -0.15) continue;
    if (!clear(d, 5)) continue;
    const pl = place(d, 0, 0.75 + rand() * 0.6, h > 9.5 ? 1 : 0); // variant 1 = snowy
    colliders.add(pl.pos, 0.45 * pl.scale);
    pines.push(pl);
  }

  // Palms: on the island (above the waterline) and along the lagoon's shore.
  const palms: Placement[] = [];
  for (let i = 0; i < 4000 && palms.length < 34; i++) {
    const onIsland = palms.length < 24;
    const d = onIsland ? sampleCap(ISLAND_DIR, ISLAND_RADIUS * 0.9, rand) : sampleCap(ISLAND_DIR, BASIN_RADIUS * 1.12, rand);
    const h = heightAt(d);
    if (h < BEACH_HEIGHT - 0.05 || h > (onIsland ? 4 : 1.8)) continue;
    if (!onIsland && angleBetween(d, ISLAND_DIR) < BASIN_RADIUS * 0.7) continue;
    if (!clear(d, 4)) continue;
    if (palms.some((q) => q.pos.distanceToSquared(d.clone().multiplyScalar(PLANET_RADIUS + h)) < 9)) continue;
    const pl = place(d, 0.25, 0.85 + rand() * 0.4);
    colliders.add(pl.pos, 0.4);
    palms.push(pl);
  }

  // Rocks: boulders on the mountain, a few in the meadow, pebbles on the beaches.
  const rocks: Placement[] = [];
  for (let i = 0; i < 6000 && rocks.length < 170; i++) {
    const kind = rocks.length < 80 ? 0 : rocks.length < 130 ? 1 : 2;
    const d = kind === 0 ? sampleCap(MOUNTAIN_DIR, MOUNTAIN_RADIUS * 1.05, rand)
      : kind === 1 ? sampleSphere(rand)
      : sampleCap(ISLAND_DIR, BASIN_RADIUS * 1.05, rand);
    const h = heightAt(d);
    if (h < SEA_LEVEL - 1) continue;
    if (kind === 0 && h < 3) continue;
    if (kind === 1 && (mountainMask(d) > 0.5 || angleBetween(d, ISLAND_DIR) < BASIN_RADIUS * 1.1 || h < 0.5)) continue;
    if (kind === 2 && (h > BEACH_HEIGHT + 0.6 || h < SEA_LEVEL - 0.6)) continue;
    if (!clear(d, 2.5)) continue;
    const scale = kind === 0 ? 0.7 + rand() * 1.3 : kind === 1 ? 0.5 + rand() * 0.8 : 0.3 + rand() * 0.4;
    const pl = place(d, 0.6, scale, rand(), 0.25 * scale);
    if (scale > 0.75) colliders.add(pl.pos, 0.7 * scale);
    rocks.push(pl);
  }

  // Grass tufts and flowers: meadow only (not mountain, lagoon or plaza).
  const tufts: Placement[] = [];
  for (let i = 0; i < 12000 && tufts.length < 1500; i++) {
    const d = sampleSphere(rand);
    if (mountainMask(d) > 0.35 || angleBetween(d, ISLAND_DIR) < BASIN_RADIUS * 0.92) continue;
    const h = heightAt(d);
    if (h < 0.3) continue;
    if (!clear(d, 1.6)) continue;
    tufts.push(place(d, 0.7, 0.7 + rand() * 0.6, rand(), 0.05));
  }

  return { pines, palms, rocks, tufts, lamps, pier, shack, arcade, observatory, launchPad, colliders };
}

/** Inverse of duFor. */
function duToDist(du: number): number {
  return (du / (Math.PI * 2)) * TRACK_LENGTH;
}

/** Centre of the plaza (for the camera, debug and Phase 4 zones). */
export const PLAZA_CENTER = centerDir(0, new Vector3());
