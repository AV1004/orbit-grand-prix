/**
 * The camera director. The camera lives in a moving FRAME: the Sun (system
 * view), the ship (chase cam during a flight) or the visited planet (its
 * orbit carries the camera along, so the planet stays still on screen).
 *
 * Position and look-at are critically damped springs in that frame's local
 * (translation-only) space. Switching frames converts the springs' values
 * and velocities, so nothing snaps.
 */
import * as THREE from 'three';
import { Spring3, damp } from './springs.ts';

export class CameraDirector {
  readonly camera: THREE.PerspectiveCamera;
  /** Frame origin (world), as of the last update. */
  readonly origin = new THREE.Vector3();
  readonly originVel = new THREE.Vector3();
  readonly pos = new Spring3();
  readonly look = new Spring3();
  /** What the springs chase, in frame-local space. */
  readonly wantPos = new THREE.Vector3(0, 40, 120);
  readonly wantLook = new THREE.Vector3();
  /** Camera "up": world up, or the ground's up in a close-up on a planet's surface. Eased. */
  readonly up = new THREE.Vector3(0, 1, 0);
  readonly wantUp = new THREE.Vector3(0, 1, 0);
  smooth = 0.4;
  lookSmooth = 0.3;
  fov = 40;
  private readonly fovVel = { v: 0 };
  private readonly tmp = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera) { this.camera = camera; }

  /** Move the frame to `o` without moving the camera. `vel` is the new frame's velocity (default: unchanged). */
  rebase(o: THREE.Vector3, vel?: THREE.Vector3): void {
    this.tmp.subVectors(this.origin, o);
    this.pos.value.add(this.tmp);
    this.look.value.add(this.tmp);
    if (vel) {
      this.tmp.subVectors(this.originVel, vel);
      this.pos.vel.add(this.tmp);
      this.look.vel.add(this.tmp);
      this.originVel.copy(vel);
    }
    this.origin.copy(o);
  }

  /** Jump straight to the wanted pose (cuts, first frame). */
  snap(): void {
    this.up.copy(this.wantUp);
    this.pos.snap(this.wantPos);
    this.look.snap(this.wantLook);
    this.place();
  }

  /** The frame moved to `o`; step the springs and place the camera. */
  update(dt: number, o: THREE.Vector3): void {
    if (dt > 0) this.originVel.subVectors(o, this.origin).divideScalar(dt);
    this.origin.copy(o);
    this.pos.step(this.wantPos, this.smooth, dt);
    this.look.step(this.wantLook, this.lookSmooth, dt);
    this.up.lerp(this.wantUp, 1 - Math.exp(-2.5 * dt)).normalize();
    const f = damp(this.camera.fov, this.fov, this.fovVel, 0.6, dt);
    if (Math.abs(f - this.camera.fov) > 1e-4) { this.camera.fov = f; this.camera.updateProjectionMatrix(); }
    this.place();
  }

  private place(): void {
    this.camera.position.copy(this.origin).add(this.pos.value);
    this.camera.up.copy(this.up);
    this.camera.lookAt(this.tmp.copy(this.origin).add(this.look.value));
    this.camera.updateMatrixWorld();
  }

  /** How far the springs still are from their targets (debug). */
  error(): { pos: number; look: number; speed: number } {
    return { pos: this.pos.value.distanceTo(this.wantPos), look: this.look.value.distanceTo(this.wantLook), speed: this.pos.vel.length() };
  }
}
