/**
 * The colour atlas. Every world draws from these swatches, and every cel
 * material goes through `tone()`, so one change to MOOD shifts the whole
 * system (warmer, cooler, more muted) without touching a world.
 */
import * as THREE from 'three';

export const C = {
  concrete: 0xbfb79c,
  concreteLt: 0xd8d3c3,
  cream: 0xe7e1cf,
  paper: 0xe9e4d4,
  teal: 0x4f9c95,
  tealDk: 0x2b8a7e,
  mustard: 0xdcaa3e,
  brick: 0xc4564a,
  pink: 0xd99a92,
  rose: 0xf2b0c6,
  navy: 0x26323a,
  ink: 0x2b3236,
  steel: 0x3d4549,
  wood: 0x7d5a3c,
  woodDk: 0x5a4030,
  grass: 0x7fb069,
  leaf: 0x4f9a55,
  sky: 0x5ec4c0,
  white: 0xf2efe6,
  blue: 0x3f6fb8,
  clay: 0xb0705a,
} as const;

/** Text colours for world signs (CSS strings for troika). */
export const INKS = {
  teal: '#2b8a7e',
  brick: '#c4564a',
  navy: '#1d3a5a',
  sub: '#3b4a4f',
  maroon: '#7d3a2a',
} as const;

/** Global mood: saturation and lightness multipliers applied to every cel colour. */
export const MOOD = { sat: 0.92, light: 1.0, warm: 0.0 };

const hsl = { h: 0, s: 0, l: 0 };
export function tone(hex: number): THREE.Color {
  const c = new THREE.Color(hex);
  c.getHSL(hsl);
  c.setHSL((hsl.h + MOOD.warm * 0.02 + 1) % 1, Math.min(1, hsl.s * MOOD.sat), Math.min(1, hsl.l * MOOD.light));
  return c;
}

/** Hand-picked building colours for town worlds. */
export const BUILDING = [0xc9cdbf, 0xb7bfb3, 0xe7e1cf, 0xd99a92, 0xa9cdb8, 0xdcaa3e, 0x8fb0c4, 0xc4564a, 0xe3cfa5, 0x9fc1a8, 0xd8b4a0];
