/**
 * One shadow-casting "sun" + a hemisphere fill.
 *
 * THE TINY-PLANET LIGHTING TRICK
 * ------------------------------
 * A real fixed sun would put half the planet in night. Instead the sun is
 * placed *relative to wherever the car is*: always low over the local
 * horizon (golden hour), always from the same compass direction. We take a
 * fixed world vector W, project it onto the car's tangent plane to get a
 * stable "west", then tilt it up by the sun's elevation:
 *
 *     west = normalize(W − up·(W·up))
 *     sun  = normalize(west·cos(elev) + up·sin(elev))
 *
 * It is smoothed over time so driving over a hill doesn't swing the shadows.
 * Near the two points where W ∥ up the projection vanishes; we fall back to
 * a second vector there.
 *
 * The shadow camera is a small box that follows the car, so the shadow map's
 * resolution is spent where you're looking.
 */
import { Color, DirectionalLight, HemisphereLight, Object3D, PCFShadowMap, Scene, Vector3, type WebGLRenderer } from 'three';
import { damp, lerp } from '../utils/noise.ts';

const W = new Vector3(0.35, 0.25, 1).normalize();
const W_FALLBACK = new Vector3(1, 0, 0);
const SUN_ELEVATION = 0.42; // rad (~24°): long, warm golden-hour shadows
const MOON_ELEVATION = 0.75;

/** Golden hour → night presets (the night "sun" is cool moonlight). */
const DAY = { sun: new Color('#ffcf94'), sunI: 3.2, sky: new Color('#ffe2bd'), ground: new Color('#4a3b5c'), hemiI: 1.1 };
const NIGHT = { sun: new Color('#9fb4ff'), sunI: 0.85, sky: new Color('#5a6db0'), ground: new Color('#1d1a33'), hemiI: 0.75 };
const SHADOW_EXTENT = 32;

const _west = new Vector3();
const _target = new Vector3();

export class Lighting {
  readonly sun: DirectionalLight;
  readonly hemi: HemisphereLight;
  /** Current sun direction (unit, pointing *towards* the sun). */
  readonly sunDir = new Vector3(0, 1, 0);
  private readonly target = new Object3D();
  private initialised = false;
  private elevation = SUN_ELEVATION;

  constructor(scene: Scene, shadowMapSize = 2048) {
    this.hemi = new HemisphereLight('#ffe2bd', '#4a3b5c', 1.1);
    scene.add(this.hemi);

    this.sun = new DirectionalLight('#ffcf94', 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    const cam = this.sun.shadow.camera;
    cam.left = -SHADOW_EXTENT;
    cam.right = SHADOW_EXTENT;
    cam.top = SHADOW_EXTENT;
    cam.bottom = -SHADOW_EXTENT;
    cam.near = 1;
    cam.far = 160;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.sun.target = this.target;
    scene.add(this.sun, this.target);
  }

  update(dt: number, focus: Vector3, up: Vector3): void {
    _west.copy(W).addScaledVector(up, -W.dot(up));
    if (_west.lengthSq() < 0.05) _west.copy(W_FALLBACK).addScaledVector(up, -W_FALLBACK.dot(up));
    _west.normalize();
    _target.copy(_west).multiplyScalar(Math.cos(this.elevation)).addScaledVector(up, Math.sin(this.elevation)).normalize();

    this.sunDir.lerp(_target, this.initialised ? damp(1.5, dt) : 1).normalize();
    this.initialised = true;

    // Hemisphere light's "sky" is local up, not world +Y.
    this.hemi.position.copy(up);

    this.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 80);
    this.target.updateMatrixWorld();
  }

  /** 0 = golden hour, 1 = night. */
  setNight(n: number): void {
    this.sun.color.copy(DAY.sun).lerp(NIGHT.sun, n);
    this.sun.intensity = lerp(DAY.sunI, NIGHT.sunI, n);
    this.hemi.color.copy(DAY.sky).lerp(NIGHT.sky, n);
    this.hemi.groundColor.copy(DAY.ground).lerp(NIGHT.ground, n);
    this.hemi.intensity = lerp(DAY.hemiI, NIGHT.hemiI, n);
    this.elevation = lerp(SUN_ELEVATION, MOON_ELEVATION, n);
  }

  /** Soft (PCF soft) or hard shadows, per quality tier. */
  static configure(renderer: WebGLRenderer, soft: boolean): void {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap; // three r18x: PCF is the soft option (PCFSoft was removed)
    void soft;
  }
}
