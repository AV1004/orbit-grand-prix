/**
 * The nine worlds, in story order. Each one is its own lazy chunk, built when
 * the ship sets off for it and disposed when you leave.
 */
import type { WorldBuild } from '../engine/runner.ts';
import type { WorldInfo } from '../system/star.ts';

export interface WorldEntry extends WorldInfo {
  /** what this world is about (offscreen nav) */
  about: string;
  load: () => Promise<{ default: WorldBuild }>;
}

export const WORLDS: WorldEntry[] = [
  { id: 'origin', name: 'Origin', about: 'home and about me', r: 1.5, col: [0xbfb79c, 0x7fb069, 0xd99a92], feature: 'moon', open: [6, -15, 3.1], load: () => import('./origin/index.ts') },
  { id: 'career', name: 'Career Spire', about: 'work experience', r: 1.6, col: [0x8a7f74, 0x4f9c95, 0xffc66e], feature: 'tower', open: [1, 0, 3.1], load: () => import('./career/index.ts') },
  { id: 'workshop', name: 'Workshop Archipelago', about: 'projects', r: 1.5, col: [0x7fb069, 0xdcaa3e, 0x8a7f74], open: [6, 20, 3], load: () => import('./workshop/index.ts') },
  { id: 'tech', name: 'Tech Cube', about: 'skills', r: 1.4, col: [0x24405a, 0x4fe3ff, 0xdcaa3e], feature: 'cube', open: [6, 35, 3], load: () => import('./tech/index.ts') },
  { id: 'race', name: 'Ring World', about: 'racing and other sports', r: 2, col: [0x4a5257, 0xc4564a, 0xe7e1cf], open: [-4, -60, 2.6], load: () => import('./race/index.ts') },
  { id: 'cinema', name: 'Arcade Asteroid', about: 'favourite films and games', r: 2, col: [0x6a4a8a, 0x5ec4c0, 0xdcaa3e], open: [-9, -58, 2.8], load: () => import('./cinema/index.ts') },
  { id: 'food', name: 'Thali Planet', about: 'favourite food', r: 2, col: [0xb9bec7, 0xdcaa3e, 0xc4564a], open: [20, 20, 2.6], load: () => import('./food/index.ts') },
  { id: 'escape', name: 'Escape Island', about: 'sea, mountains and stars', r: 1.7, col: [0x3f8f9a, 0x7fb069, 0xe3cfa5], open: [-6, 14, 3], load: () => import('./escape/index.ts') },
  { id: 'signal', name: 'Signal Asteroid', about: 'contact', r: 1.6, col: [0x8d8f99, 0xa8aab4, 0x6f727c], open: [-8, -10, 3.2], load: () => import('./signal/index.ts') },
];
/** Not part of the story: the character reference street (?world=street). */
export const STREET: WorldEntry = { id: 'street', name: 'Test street', about: 'character reference', r: 1, col: [0, 0, 0], open: [1, -30, 3.2], load: () => import('./street/index.ts') };
