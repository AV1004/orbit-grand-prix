/**
 * The camera. Three behaviours:
 *
 *   home    orbit around the Sun (drag to orbit, pinch/scroll to zoom)
 *   focus   follow the open body as it orbits; the body sits left of centre
 *           (landscape) or near the top (portrait) to leave room for cards
 *   flight  a curved path from wherever we are to a body's focus pose,
 *           recomputed every frame because the target keeps moving
 *
 * Poses are described by a pivot, spherical angles, a distance and a
 * screen-space shift (so the pivot can sit off-centre).
 */
import * as THREE from 'three';

export interface Pose { pos: THREE.Vector3; look: THREE.Vector3 }

const UP = new THREE.Vector3(0, 1, 0);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class Rig {
  readonly camera: THREE.PerspectiveCamera;
  theta = 0.6;
  phi = 1.12;
  dist = 130;
  minDist = 40;
  maxDist = 300;
  /** Desired values (input writes these; the rig eases toward them). */
  tTheta = 0.6;
  tPhi = 1.12;
  tDist = 130;
  /** Screen shift in pixels (x right, y up) and px-per-unit at the pivot. */
  shift = new THREE.Vector2();
  flight: {
    from: Pose; t: number; T: number;
    to: () => Pose;
    onShip: (pos: THREE.Vector3, fwd: THREE.Vector3, s: number) => void;
    done: () => void;
  } | null = null;

  private readonly tmp = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera) { this.camera = camera; }

  /** px per world unit at distance `d` for the current viewport. */
  ppu(d: number, viewportH: number): number {
    return viewportH / (2 * d * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  /** Where the camera would be for a pivot and the rig's current angles/shift. */
  pose(pivot: THREE.Vector3, viewportH: number, theta = this.theta, phi = this.phi, dist = this.dist, out?: Pose): Pose {
    const o = out ?? { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    this.tmp.setFromSphericalCoords(dist, phi, theta);
    const fwd = this.tmp.clone().negate().normalize();
    this.right.crossVectors(fwd, UP).normalize();
    this.up.crossVectors(this.right, fwd).normalize();
    const k = 1 / this.ppu(dist, viewportH);
    const shift = this.right.clone().multiplyScalar(-this.shift.x * k).addScaledVector(this.up, -this.shift.y * k);
    o.look.copy(pivot).add(shift);
    o.pos.copy(pivot).add(this.tmp).add(shift);
    return o;
  }

  /** Adopt the angles that look at `pivot` from the camera's current position (no jump). */
  anglesFrom(pivot: THREE.Vector3, phiClamp: [number, number]): void {
    const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(pivot));
    this.theta = this.tTheta = s.theta;
    this.phi = this.tPhi = THREE.MathUtils.clamp(s.phi, phiClamp[0], phiClamp[1]);
  }

  orbit(dx: number, dy: number): void {
    this.tTheta -= dx * 0.005;
    this.tPhi = THREE.MathUtils.clamp(this.tPhi - dy * 0.004, 0.18, Math.PI - 0.18);
  }
  zoom(factor: number): void {
    this.tDist = THREE.MathUtils.clamp(this.tDist * factor, this.minDist, this.maxDist);
  }

  /** Ease the angles/distance toward the input targets, then place the camera. */
  follow(pivot: THREE.Vector3, viewportH: number, dt: number): void {
    const k = 1 - Math.exp(-dt * 7);
    this.theta += (this.tTheta - this.theta) * k;
    this.phi += (this.tPhi - this.phi) * k;
    this.dist += (this.tDist - this.dist) * k;
    const p = this.pose(pivot, viewportH);
    this.camera.position.copy(p.pos);
    this.camera.lookAt(p.look);
  }

  /** Start a flight; `to` is re-evaluated each frame. */
  fly(to: () => Pose, T: number, onShip: (pos: THREE.Vector3, fwd: THREE.Vector3, s: number) => void, done: () => void): void {
    const look = new THREE.Vector3();
    this.camera.getWorldDirection(look);
    look.multiplyScalar(20).add(this.camera.position);
    this.flight = { from: { pos: this.camera.position.clone(), look }, t: 0, T, to, onShip, done };
  }

  skip(): void { if (this.flight) this.flight.t = this.flight.T; }

  /** Returns true while a flight is running. */
  stepFlight(dt: number): boolean {
    const f = this.flight;
    if (!f) return false;
    f.t = Math.min(f.T, f.t + dt);
    const s = easeInOut(f.t / f.T);
    const to = f.to();
    const P0 = f.from.pos, P1 = to.pos;
    const span = P0.distanceTo(P1);
    // control point: halfway, lifted above the ecliptic and pushed sideways
    const mid = P0.clone().lerp(P1, 0.5);
    const side = new THREE.Vector3().subVectors(P1, P0).cross(UP).normalize();
    const C = mid.addScaledVector(UP, span * 0.18).addScaledVector(side, span * 0.12);
    const bez = (u: number, out: THREE.Vector3) => out.copy(P0).multiplyScalar((1 - u) ** 2).addScaledVector(C, 2 * (1 - u) * u).addScaledVector(P1, u * u);
    bez(s, this.camera.position);
    const look = f.from.look.clone().lerp(to.look, easeInOut(Math.min(1, s * 1.15)));
    this.camera.lookAt(look);
    // the ship flies a little ahead of the camera on the same curve, slightly below
    const sa = Math.min(1, s + 0.05 + 0.08 * Math.sin(Math.PI * s));
    const sp = bez(sa, new THREE.Vector3());
    const sp2 = bez(Math.min(1, sa + 0.01), new THREE.Vector3());
    sp.addScaledVector(this.camera.up, -span * 0.004 * Math.sin(Math.PI * s));
    f.onShip(sp, sp2.sub(sp), s);
    if (f.t >= f.T) {
      this.flight = null;
      f.done();
    }
    return true;
  }
}
