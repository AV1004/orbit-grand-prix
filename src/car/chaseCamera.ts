/**
 * Third-person chase camera for a car on a sphere.
 *
 * The usual "camera.up = (0,1,0)" assumption is wrong here: "up" is wherever
 * the car is standing. So the camera keeps its own smoothed up vector that
 * chases the car's ground normal. Smoothing it (rather than copying it)
 * stops every terrain bump from rolling the horizon.
 *
 * Everything uses exponential damping (1 − e^(−λ·dt)), which is frame-rate
 * independent: 30 fps and 144 fps produce the same motion.
 */
import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp } from '../utils/noise.ts';
import type { Vehicle } from './vehicle.ts';

const DISTANCE = 8.4;
const HEIGHT = 3.3;
const LOOK_AHEAD = 4;
const BASE_FOV = 62;
const MAX_FOV_BOOST = 14;

const _desired = new Vector3();
const _look = new Vector3();
const _heading = new Vector3();

export class ChaseCamera {
  /** Vertical FOV at rest. Raised on portrait screens so the road isn't a keyhole. */
  baseFov = BASE_FOV;
  readonly up = new Vector3(0, 1, 0);
  /** Smoothed heading: the camera swings behind the car, it doesn't snap. */
  private readonly heading = new Vector3(0, 0, -1);
  private readonly pos = new Vector3();
  private initialised = false;

  readonly camera: PerspectiveCamera;

  constructor(camera: PerspectiveCamera) {
    this.camera = camera;
  }

  /** Jump straight to the resting position (spawn, reset). */
  snap(car: Vehicle, carPos: Vector3): void {
    this.initialised = false;
    this.update(0, car, carPos);
  }

  update(dt: number, car: Vehicle, carPos: Vector3): void {
    const first = !this.initialised;
    this.initialised = true;

    this.up.lerp(car.groundNormal, first ? 1 : damp(4, dt)).normalize();

    // Heading follows the velocity when moving (so drifts look sideways),
    // otherwise the nose. Reversing keeps the camera behind the nose.
    const speed = car.speed;
    _heading.copy(car.fwd);
    if (speed > 4 && car.forwardSpeed > 0) _heading.lerp(car.vel.clone().normalize(), 0.35);
    _heading.addScaledVector(this.up, -_heading.dot(this.up)).normalize();
    this.heading.lerp(_heading, first ? 1 : damp(5, dt));
    this.heading.addScaledVector(this.up, -this.heading.dot(this.up)).normalize();

    const pull = 1 + clamp(speed / 40, 0, 0.35); // slightly further back at speed
    _desired.copy(carPos)
      .addScaledVector(this.heading, -DISTANCE * pull)
      .addScaledVector(this.up, HEIGHT);
    if (first) this.pos.copy(_desired);
    else this.pos.lerp(_desired, damp(7, dt));

    // Never dip below the planet surface (the car's sphere) behind crests.
    const minR = carPos.length() + 0.8;
    if (this.pos.length() < minR) this.pos.setLength(minR);

    _look.copy(carPos).addScaledVector(this.up, 1.1).addScaledVector(this.heading, LOOK_AHEAD);
    this.camera.position.copy(this.pos);
    this.camera.up.copy(this.up);
    this.camera.lookAt(_look);

    const targetFov = this.baseFov + MAX_FOV_BOOST * clamp((speed - 15) / 27, 0, 1) + (car.boostTime > 0 ? 4 : 0);
    const fov = first ? targetFov : this.camera.fov + (targetFov - this.camera.fov) * damp(3, dt);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
