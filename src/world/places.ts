/**
 * Where things are on the planet. Pure data + maths (no rendering), so the
 * terrain, the physics colliders, the meshes and (Phase 4) the zones all
 * agree on one layout.
 *
 * Positions around the circuit use track coordinates: u = track longitude
 * (start line at 0, increasing in the direction of travel) and s = signed
 * lateral offset in world units (+ = left of travel = the mountain side,
 * − = right = the lagoon side).
 */
import { dirFromUV, TRACK_HALF_WIDTH } from './track.ts';

const W = TRACK_HALF_WIDTH;

/** The start/finish "plaza": terrain is flat here so buildings sit level. */
export const PLAZA = {
  uHalf: 0.34, // flat for |u| < uHalf …
  uFade: 0.1, // … blending back to the landscape over this much u
  sMin: -26, // pit side (right)
  sMax: 20, // grandstand side (left)
  sFade: 6,
} as const;

/** Pit lane: right of the main straight, behind the pit wall. */
export const PIT = {
  uHalf: 0.22, // straight part of the lane
  uJoin: 0.33, // where the entry/exit tapers meet the track edge
  sInner: -(W + 2.4), // lane edge next to the pit wall
  sOuter: -(W + 7.6), // lane edge next to the garages
  wallS: -(W + 1.7),
  wallUHalf: 0.2,
  /** Garage front (doors) and depth. */
  garageS: -(W + 8.4),
  garageDepth: 7,
  garageU0: -0.13,
  garageBays: 5,
  garageBayWidth: 3.6,
} as const;

/** Grandstands: left of the main straight, facing the pit wall. */
export const GRANDSTANDS = [
  { u: -0.2, s: W + 5, bays: 4 },
  { u: 0.1, s: W + 5, bays: 4 },
] as const;
export const GRANDSTAND_BAY = 3.4; // width along the track
export const GRANDSTAND_DEPTH = 7;

/** Is (u, s) on the pit lane surface (entry/exit tapers included)? */
export function isPitLane(u: number, s: number): boolean {
  const au = Math.abs(u);
  if (au > PIT.uJoin) return false;
  if (au <= PIT.uHalf) return s <= PIT.sInner + 0.2 && s >= PIT.sOuter - 0.2;
  // Taper: the lane slides diagonally from the track edge to its slot.
  const t = (PIT.uJoin - au) / (PIT.uJoin - PIT.uHalf); // 0 at the join, 1 at the straight
  const inner = -W + (PIT.sInner + W) * t;
  const outer = -W - 2.2 + (PIT.sOuter + W + 2.2) * t;
  return s <= inner + 0.2 && s >= outer - 0.2;
}

/** Rocket launch pad (Contact, Phase 4): a meadow clearing north-west of the start. */
export const LAUNCH_DIR = dirFromUV(-0.75, 0.72);
export const LAUNCH_RADIUS = 0.075; // angular radius of the flattened pad (rad)

/** Lamp posts: every this many world units around the lap, alternating sides. */
export const LAMP_SPACING = 22;
export const LAMP_S = W + 2.6;
