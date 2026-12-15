/**
 * The solar system's layout. Real order, axial tilts and orbital inclinations;
 * sizes and distances compressed so everything fits on one screen; orbital
 * speeds follow Kepler's third law (ω ∝ d^-1.5).
 *
 * Each body opens one portfolio section (see src/sections/).
 */
export type BodyKey =
  | 'sun' | 'mercury' | 'venus' | 'earth' | 'moon' | 'mars' | 'belt'
  | 'jupiter' | 'saturn' | 'uranus' | 'neptune' | 'pluto';

export interface BodyDef {
  key: BodyKey;
  /** Name for screen readers / tooltips only. Never drawn in space. */
  name: string;
  section: string;
  r: number;        // radius
  d: number;        // orbit radius (0 for the Sun; around Earth for the Moon)
  tilt: number;     // axial tilt, degrees
  inc: number;      // orbital inclination, degrees
  node: number;     // where the tilted orbit crosses the ecliptic, degrees
  start: number;    // starting angle along the orbit, degrees
  spin: number;     // self-rotation, rad/s at normal speed (negative = retrograde)
  detail: number;   // icosahedron subdivisions: 4 or 5, the low-poly "Mix" look
  relief?: number;  // height-map displacement, fraction of radius
  atmosphere?: number; // rim-glow colour
  ring?: { inner: number; outer: number; kind: 'saturn' | 'uranus' | 'neptune' };
}

/** Earth year ≈ 2 minutes at "normal" speed; everything else follows Kepler. */
const K = (2 * Math.PI / 120) * 22.5 ** 1.5;
export const angularSpeed = (d: number): number => (d > 0 ? K / d ** 1.5 : 0);
export const BELT = { inner: 30.5, outer: 35.5 };
export const MOON_ORBIT = { d: 2.7, period: 22, inc: 5.1 };

export const BODIES: BodyDef[] = [
  { key: 'sun', name: 'Sun', section: 'Home', r: 6, d: 0, tilt: 7.25, inc: 0, node: 0, start: 0, spin: 0.03, detail: 5 },
  { key: 'mercury', name: 'Mercury', section: 'Contact', r: 0.7, d: 13, tilt: 0.03, inc: 7, node: 48, start: 200, spin: 0.05, detail: 4, relief: 0.035 },
  { key: 'venus', name: 'Venus', section: 'About', r: 1.2, d: 17.5, tilt: 177, inc: 3.4, node: 76, start: 125, spin: -0.04, detail: 4, atmosphere: 0xffd9a0 },
  { key: 'earth', name: 'Earth', section: 'Experience', r: 1.3, d: 22.5, tilt: 23.4, inc: 0, node: 0, start: 62, spin: 0.12, detail: 4, relief: 0.012, atmosphere: 0x6fb6ff },
  { key: 'moon', name: 'Moon', section: 'Education and resume', r: 0.36, d: MOON_ORBIT.d, tilt: 6.7, inc: MOON_ORBIT.inc, node: 0, start: 40, spin: 0, detail: 4, relief: 0.04 },
  { key: 'mars', name: 'Mars', section: 'Projects', r: 0.9, d: 28, tilt: 25, inc: 1.85, node: 49, start: 15, spin: 0.11, detail: 4, relief: 0.04 },
  { key: 'belt', name: 'Asteroid belt', section: 'More projects', r: 1.4, d: (BELT.inner + BELT.outer) / 2, tilt: 0, inc: 0, node: 0, start: 300, spin: 0, detail: 0 },
  { key: 'jupiter', name: 'Jupiter', section: 'Skills', r: 3.6, d: 45, tilt: 3, inc: 1.3, node: 100, start: 300, spin: 0.2, detail: 5 },
  { key: 'saturn', name: 'Saturn', section: 'Movies', r: 3.0, d: 58, tilt: 26.7, inc: 2.5, node: 113, start: 225, spin: 0.18, detail: 5, ring: { inner: 1.25, outer: 2.3, kind: 'saturn' } },
  { key: 'uranus', name: 'Uranus', section: 'Sports', r: 2.0, d: 70, tilt: 97.8, inc: 0.8, node: 74, start: 340, spin: -0.14, detail: 4, atmosphere: 0x9fe8f0, ring: { inner: 1.6, outer: 2.05, kind: 'uranus' } },
  { key: 'neptune', name: 'Neptune', section: 'Games', r: 1.95, d: 80, tilt: 28.3, inc: 1.8, node: 131, start: 18, spin: 0.15, detail: 4, atmosphere: 0x5c8dff, ring: { inner: 1.7, outer: 2.5, kind: 'neptune' } },
  { key: 'pluto', name: 'Pluto', section: 'Food and fun facts', r: 0.45, d: 89, tilt: 120, inc: 17, node: 110, start: 95, spin: -0.03, detail: 4, relief: 0.05 },
];

export const ORDER: BodyKey[] = BODIES.map((b) => b.key);
export const bodyDef = (k: BodyKey): BodyDef => BODIES.find((b) => b.key === k)!;
