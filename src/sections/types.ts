/**
 * The contract between the app and each planet's section (one file per body).
 *
 * Coordinates:
 *   ctx.stage  world units, centred on the open body, facing the camera
 *              (3D props: satellites, posters, chips…; lit, can glow)
 *   ctx.hud    "pixels" at the body's depth, (0,0) = screen centre, y up,
 *              facing the camera (glass cards with text; never occluded)
 */
import type * as THREE from 'three';
import type { BodyKey } from '../space/bodies.ts';
import type { Body, System } from '../space/system.ts';
import type { UIEnv } from '../ui/card3d.ts';
import type { Audio } from '../audio/audio.ts';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Layout {
  w: number; h: number;
  landscape: boolean;
  /** CSS pixels per world unit at the body's depth. */
  ppu: number;
  /** Where the body sits on screen, HUD pixels from the centre. */
  planet: { x: number; y: number; r: number };
  /** Area for cards: top-left corner (HUD pixels, y up) and size. */
  card: Rect;
}

export interface SectionCtx extends UIEnv {
  key: BodyKey;
  body: Body | null;
  system: System;
  stage: THREE.Group;
  hud: THREE.Group;
  camera: THREE.PerspectiveCamera;
  base: string;
  reducedMotion: boolean;
  audio: Audio;
  layout(): Layout;
}

export interface Section {
  /** Build (first time) and show. */
  open(L: Layout): Promise<void>;
  /** Hide; the section stays cached for the next visit. */
  close(): void;
  update(dt: number, t: number): void;
  relayout?(L: Layout): void;
  /** Drag on the open content (or two-finger drag on touch). Return false to orbit the camera instead. */
  rotate?(dx: number, dy: number): boolean;
  dispose(): void;
}

export type SectionFactory = (ctx: SectionCtx) => Section;
