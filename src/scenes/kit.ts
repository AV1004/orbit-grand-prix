/**
 * Building blocks for the planet scenes: the scene contract the app talks
 * to, flat-shaded low-poly props, world text (troika SDF, built into
 * objects), glow sprites and frames that sit on a planet's surface.
 */
import * as THREE from 'three';
import type { Body, System } from '../space/system.ts';
import type { Ship } from '../space/ship.ts';
import { makeText, palette, syncText, type Pickable } from '../ui/card3d.ts';
import type { Text } from 'troika-three-text';

// ---- the contract ---------------------------------------------------------------------
/** Where the camera goes for a phase: it looks at `obj` from its +Z side, above its XZ plane. */
export interface Anchor {
  obj: THREE.Object3D;
  /** World size to keep in frame (portrait phones pull back to fit the width). */
  w: number;
  h: number;
  /** Degrees above the anchor's local XZ plane (default 20). */
  el?: number;
  /** Turn (rad) around the anchor's up axis. */
  yaw?: number;
}

export interface SceneCtx {
  body: Body | null;
  system: System;
  ship: Ship & { group: THREE.Group };
  camera: THREE.PerspectiveCamera;
  base: string;
  reducedMotion: boolean;
  pick: { add(p: Pickable): void; remove(o: THREE.Object3D): void };
  openUrl(url: string, download?: boolean): void;
  click(): void;
}

export interface PlanetScene {
  /** Camera anchor for phase i, or null for the default whole-body shot. */
  anchor(i: number): Anchor | null;
  /** Phase i begins (play its moment). */
  enter(i: number): void;
  /** The camera left this body. */
  leave(): void;
  /** Every frame, always (scenes also show small ambient hints from afar). `near` is 0..1. */
  update(dt: number, t: number, near: number): void;
  /** Stop the planet's spin while visiting (props on the surface hold still). */
  holdSpin: boolean;
  dispose(): void;
}

export type SceneFactory = (ctx: SceneCtx) => PlanetScene | Promise<PlanetScene>;

// ---- props --------------------------------------------------------------------------------
export const flat = (color: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.7, metalness: 0.05, ...o });

export const glowMat = (color: THREE.ColorRepresentation, intensity = 1.6): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false });

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

export interface WorldTextOpts { weight?: 400 | 500 | 600; color?: THREE.ColorRepresentation; anchorX?: string; anchorY?: string; maxWidth?: number; align?: 'left' | 'center' | 'right'; lineHeight?: number; letterSpacing?: number; glow?: boolean }
/** Text built into an object: depth tested, unlit (it reads like a lit screen or paint). */
export function worldText(str: string, size: number, o: WorldTextOpts = {}): Text {
  const t = makeText(str, { size, weight: o.weight ?? 500, anchorX: o.anchorX ?? 'center', anchorY: o.anchorY ?? 'middle', maxWidth: o.maxWidth, align: o.align ?? 'center', lineHeight: o.lineHeight, letterSpacing: o.letterSpacing });
  (t.material as THREE.MeshBasicMaterial).depthTest = true;
  if (o.color !== undefined) t.color = new THREE.Color(o.color).multiplyScalar(o.glow ? 1.6 : 1);
  t.renderOrder = 1;
  void syncText(t);
  return t;
}

/** Resolves once troika has laid the text out (safe to call any number of times). */
export function whenSynced(t: Text): Promise<void> {
  return new Promise((res) => {
    const check = (): void => { if (t.textRenderInfo) res(); else window.setTimeout(check, 30); };
    check();
  });
}

let glowTex: THREE.CanvasTexture | null = null;
/** A soft additive glow sprite. */
export function glowSprite(size: number, color: THREE.ColorRepresentation = palette().accent): THREE.Sprite {
  if (!glowTex) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d')!;
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    glowTex = new THREE.CanvasTexture(cv);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  s.scale.setScalar(size);
  return s;
}

/** Object-space point on a body for a latitude/longitude (matches the texture lookup). */
export function latLon(lat: number, lon: number, r: number, out = new THREE.Vector3()): THREE.Vector3 {
  const a = ((lon + 180) * Math.PI) / 180, p = (lat * Math.PI) / 180;
  return out.set(-Math.cos(a) * Math.cos(p), Math.sin(p), Math.sin(a) * Math.cos(p)).multiplyScalar(r);
}

/**
 * A frame standing on a sphere: origin on the surface, +Y out of the ground,
 * +Z toward `heading` degrees from north (0 = north, 90 = east). Props built
 * with y up sit on the ground; an Anchor on it looks from its +Z side.
 */
export function surfaceFrame(lat: number, lon: number, r: number, heading = 0): THREE.Group {
  const g = new THREE.Group();
  const up = latLon(lat, lon, 1);
  const north = new THREE.Vector3(0, 1, 0).addScaledVector(up, -up.y);
  if (north.lengthSq() < 1e-6) north.set(1, 0, 0);
  north.normalize();
  const east = new THREE.Vector3().crossVectors(north, up).normalize();
  const h = (heading * Math.PI) / 180;
  const z = north.clone().multiplyScalar(Math.cos(h)).addScaledVector(east, Math.sin(h));
  const x = new THREE.Vector3().crossVectors(up, z).normalize();
  g.matrix.makeBasis(x, up, z).setPosition(up.clone().multiplyScalar(r));
  g.matrix.decompose(g.position, g.quaternion, g.scale);
  return g;
}

/** A transparent tap target around a prop: big, invisible, easy to hit on a phone. */
export function tapTarget(size: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  return m;
}

/** Turn `o` (inside any parent) to face the camera like a billboard. */
export function faceCamera(o: THREE.Object3D, camera: THREE.Camera, tmp: THREE.Quaternion): void {
  o.parent?.getWorldQuaternion(tmp);
  tmp.invert().multiply(camera.quaternion);
  o.quaternion.copy(tmp);
}

/** Ease helpers. */
export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const easeOut = (x: number): number => 1 - (1 - clamp01(x)) ** 3;
export const easeInOut = (x: number): number => { const t = clamp01(x); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach: move `cur` toward `to` at rate `k` per second. */
export const approach = (cur: number, to: number, k: number, dt: number): number => cur + (to - cur) * (1 - Math.exp(-k * dt));

/** Dispose every geometry and material under a root (text included). */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh & { dispose?: () => void };
    if ((o as unknown as { isTroikaText?: boolean }).isTroikaText) { m.dispose?.(); return; }
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
  });
  root.removeFromParent();
}
