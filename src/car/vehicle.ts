/**
 * Arcade car on a spherical planet. No physics engine.
 *
 * FRAMES
 * ------
 * The car keeps two unit vectors:
 *   up  : the car's roof direction (smoothed towards the ground normal)
 *   fwd : the nose direction, always kept perpendicular to `up`
 * and derives right = fwd × up. Orientation is never stored as Euler angles,
 * so nothing degenerates anywhere on the sphere (there are no "poles" for
 * the car, only a local tangent plane).
 *
 * GRAVITY
 * -------
 * Gravity points at the planet's centre: g⃗ = −normalize(pos) · G.
 * G is chosen so that at boost speed the car still sticks to the curved
 * surface: the centripetal acceleration needed to follow a sphere of
 * radius R at speed v is v²/R, so we need G > v_max²/R (42²/60 ≈ 29 < 35).
 *
 * GROUND CONTACT
 * --------------
 * The ground is the analytic surface from terrain.ts. Each step we sample it
 * under the 4 wheels:
 *   - The ground normal n is the cross product of the two wheel diagonals.
 *     That averages the slope over the wheelbase, so the car pitches and
 *     rolls smoothly instead of copying every terrain facet.
 *   - Altitude = radial height of the chassis above the mean wheel contact.
 *     Below zero ⇒ push out, and cancel any velocity into the ground
 *     (a perfectly inelastic contact).
 *
 * DRIVING (when grounded)
 * -----------------------
 * Velocity is split in the ground's tangent plane into forward (vf) and
 * lateral (vl) parts. Throttle/brake act on vf; tyre grip exponentially kills
 * vl (less while drifting, which is what makes the car slide). Steering
 * rotates `fwd` around `up` at a yaw rate scaled by speed.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, damp } from '../utils/noise.ts';
import { getLayout } from '../world/layout.ts';
import { isPitLane } from '../world/places.ts';
import {
  centerDir, centerTangent, KERB_WIDTH, lateralOffsetUV, PLANET_RADIUS, TRACK_HALF_WIDTH, TRACK_RADIUS, uvFromDir,
} from '../world/track.ts';
import { radiusAt, SEA_LEVEL } from '../world/terrain.ts';

export interface DriveInput {
  throttle: number; // 0..1
  brake: number; // 0..1 (brake, then reverse)
  steer: number; // −1 (left) .. +1 (right)
  drift: boolean;
}

export const NO_INPUT: DriveInput = { throttle: 0, brake: 0, steer: 0, drift: false };

// ---- tuning -----------------------------------------------------------------
const G = 35;
const RIDE_HEIGHT = 0.5; // chassis centre above the ground at rest
const MAX_SPEED = 30;
const BOOST_SPEED = 42;
const ACCEL = 22;
const BOOST_ACCEL = 45;
const BRAKE = 45;
const REVERSE_ACCEL = 16;
const REVERSE_MAX = 10;
const DRAG = 0.22; // per second, proportional to speed
const OFFTRACK_DRAG = 1.1;
const OFFTRACK_SPEED_FACTOR = 0.55;
const WATER_DRAG = 1.6;
const WATER_SPEED_FACTOR = 0.35;
/** Wading starts when the ground is this far below the water surface. */
const WATER_DEPTH = 0.3;
const COAST_DECEL = 2.5;
const GRIP = 10;
const DRIFT_GRIP = 2.0;
const STEER_YAW = 2.3; // rad/s at full lock
const DRIFT_YAW_BONUS = 1.35;

/** Wheel contact points in the car's local frame: [right, forward]. */
export const WHEELS: ReadonlyArray<readonly [number, number]> = [
  [-0.82, 1.15], // front-left
  [0.82, 1.15], // front-right
  [-0.86, -1.05], // rear-left
  [0.86, -1.05], // rear-right
];

// scratch
const _upG = new Vector3();
const _right = new Vector3();
const _wp = new Vector3();
const _c = [new Vector3(), new Vector3(), new Vector3(), new Vector3()] as const;
const _d1 = new Vector3();
const _d2 = new Vector3();
const _n = new Vector3();
const _fT = new Vector3();
const _rT = new Vector3();
const _m = new Matrix4();
const _back = new Vector3();

export class Vehicle {
  readonly pos = new Vector3();
  readonly vel = new Vector3();
  readonly up = new Vector3(0, 1, 0);
  readonly fwd = new Vector3(0, 0, -1);
  /** Smoothed ground normal (for the camera and visuals). */
  readonly groundNormal = new Vector3(0, 1, 0);

  grounded = false;
  onTrack = true;
  onKerb = false;
  /** Driving through the lagoon (slow, splashy). */
  inWater = false;
  drifting = false;
  /** Speed of the hardest obstacle hit in the last step (0 = none). */
  impact = 0;
  /** Forward speed (signed, world units/s). */
  forwardSpeed = 0;
  /** Seconds of drift charged towards a boost. */
  driftCharge = 0;
  /** Seconds of boost left. */
  boostTime = 0;
  /** Visual-only: steering angle of the front wheels (rad). */
  steerAngle = 0;
  /** Visual-only: suspension compression per wheel. */
  readonly compression = [0, 0, 0, 0];
  /** Distance travelled (for wheel spin). */
  odometer = 0;

  /** Place the car on the centre line at track longitude u, facing +u. */
  resetToTrack(u: number): void {
    const d = centerDir(u, new Vector3());
    this.pos.copy(d).multiplyScalar(TRACK_RADIUS + RIDE_HEIGHT + 0.05);
    this.up.copy(d);
    this.groundNormal.copy(d);
    centerTangent(u, this.fwd);
    this.vel.set(0, 0, 0);
    this.boostTime = 0;
    this.driftCharge = 0;
    this.forwardSpeed = 0;
  }

  get speed(): number {
    return this.vel.length();
  }

  get right(): Vector3 {
    return _right.crossVectors(this.fwd, this.up);
  }

  /** Orientation as a quaternion (local −Z = forward, +Y = up). */
  getQuaternion(out: Quaternion): Quaternion {
    _right.crossVectors(this.fwd, this.up).normalize();
    _back.copy(this.fwd).negate();
    _m.makeBasis(_right, this.up, _back);
    return out.setFromRotationMatrix(_m);
  }

  step(dt: number, input: DriveInput): void {
    _upG.copy(this.pos).normalize();
    _right.crossVectors(this.fwd, this.up).normalize();

    // ---- sample the ground under each wheel ----------------------------------
    let groundSum = 0;
    for (let i = 0; i < 4; i++) {
      const [wx, wz] = WHEELS[i]!;
      _wp.copy(this.pos)
        .addScaledVector(_right, wx)
        .addScaledVector(this.fwd, wz)
        .addScaledVector(this.up, -RIDE_HEIGHT);
      const wheelR = _wp.length();
      const dir = _wp.divideScalar(wheelR);
      const groundR = radiusAt(dir);
      _c[i]!.copy(dir).multiplyScalar(groundR);
      this.compression[i] = clamp(groundR - wheelR + 0.15, 0, 0.35);
      groundSum += groundR;
    }
    // Normal from the wheel diagonals: (FL − RR) × (FR − RL).
    _d1.subVectors(_c[0], _c[3]);
    _d2.subVectors(_c[1], _c[2]);
    _n.crossVectors(_d1, _d2).normalize();
    if (_n.dot(_upG) < 0) _n.negate();

    const altitude = this.pos.length() - RIDE_HEIGHT - groundSum / 4;
    // Stay "glued" over small gaps: the surface curves away under a moving car
    // every step, and without this tolerance the car would flicker airborne
    // and lose drive. Only a real launch (fast radial velocity off a crest)
    // or a big drop counts as airborne.
    const radialVel = this.vel.dot(_upG);
    this.grounded = altitude < 0.05 || (altitude < 0.35 && radialVel < 3);

    const { u, v } = uvFromDir(_upG);
    const sSigned = lateralOffsetUV(u, v);
    const s = Math.abs(sSigned);
    this.onKerb = s > TRACK_HALF_WIDTH && s < TRACK_HALF_WIDTH + KERB_WIDTH;
    this.onTrack = s < TRACK_HALF_WIDTH + KERB_WIDTH || isPitLane(u, sSigned);
    this.inWater = groundSum / 4 < PLANET_RADIUS + SEA_LEVEL - WATER_DEPTH;

    // ---- gravity --------------------------------------------------------------
    this.vel.addScaledVector(_upG, -G * dt);

    if (this.grounded) {
      // Resolve penetration along the radial direction, then kill velocity into the ground.
      if (altitude < 0) this.pos.addScaledVector(_upG, -altitude);
      else this.pos.addScaledVector(_upG, -altitude * damp(30, dt)); // ground snap
      const vn = this.vel.dot(_n);
      if (vn < 0) this.vel.addScaledVector(_n, -vn);

      // Tangent-plane frame of the ground.
      _fT.copy(this.fwd).addScaledVector(_n, -this.fwd.dot(_n)).normalize();
      _rT.crossVectors(_fT, _n);
      let vf = this.vel.dot(_fT);
      let vl = this.vel.dot(_rT);
      const vN = this.vel.dot(_n);

      // ---- drift & boost ------------------------------------------------------
      const wantsDrift = input.drift && vf > 10;
      if (wantsDrift && Math.abs(input.steer) > 0.3) this.driftCharge = Math.min(this.driftCharge + dt, 2.5);
      if (!wantsDrift && this.drifting && this.driftCharge > 0.5) {
        this.boostTime = Math.min(1.8, 0.4 + this.driftCharge * 0.6); // release = mini-turbo
      }
      if (!wantsDrift) this.driftCharge = 0;
      this.drifting = wantsDrift;
      const boosting = this.boostTime > 0;

      // ---- longitudinal ---------------------------------------------------------
      const surfaceFactor = this.onTrack ? 1 : this.inWater ? WATER_SPEED_FACTOR : OFFTRACK_SPEED_FACTOR;
      const maxSpeed = (boosting ? BOOST_SPEED : MAX_SPEED) * surfaceFactor;
      if (input.throttle > 0 && vf < maxSpeed) {
        vf = Math.min(maxSpeed, vf + (boosting ? BOOST_ACCEL : ACCEL) * input.throttle * dt);
      }
      if (input.brake > 0) {
        if (vf > 0.5) vf = Math.max(0, vf - BRAKE * input.brake * dt);
        else vf = Math.max(-REVERSE_MAX, vf - REVERSE_ACCEL * input.brake * dt);
      }
      vf -= vf * (DRAG + (this.onTrack ? 0 : OFFTRACK_DRAG) + (this.inWater ? WATER_DRAG : 0)) * dt;
      if (input.throttle === 0 && input.brake === 0) {
        vf = Math.sign(vf) * Math.max(0, Math.abs(vf) - COAST_DECEL * dt);
      }
      // Over the limit (boost ended, or ran wide onto the grass): bleed off smoothly.
      if (vf > maxSpeed) vf -= (vf - maxSpeed) * 2.5 * dt;

      // ---- lateral grip ---------------------------------------------------------
      vl *= Math.exp(-(this.drifting ? DRIFT_GRIP : GRIP) * dt);
      this.vel.copy(_fT).multiplyScalar(vf).addScaledVector(_rT, vl).addScaledVector(_n, vN);
      this.forwardSpeed = vf;

      // ---- steering ---------------------------------------------------------------
      // Full authority from ~5 u/s, then less lock at high speed (stability).
      const lowSpeed = Math.min(1, Math.abs(vf) / 5);
      const highSpeed = 1 - 0.45 * Math.min(1, Math.abs(vf) / MAX_SPEED);
      const yaw = -input.steer * STEER_YAW * lowSpeed * highSpeed * Math.sign(vf || 1) *
        (this.drifting ? DRIFT_YAW_BONUS : 1);
      this.fwd.applyAxisAngle(this.up, yaw * dt);
    } else {
      this.drifting = false;
      // A little air steering for feel.
      this.fwd.applyAxisAngle(this.up, -input.steer * 0.6 * dt);
    }

    if (this.boostTime > 0) this.boostTime = Math.max(0, this.boostTime - dt);
    this.steerAngle += (input.steer * 0.45 - this.steerAngle) * damp(14, dt);

    // ---- integrate ------------------------------------------------------------------
    this.pos.addScaledVector(this.vel, dt);
    this.odometer += this.forwardSpeed * dt;

    // ---- obstacles (trees, buildings, lamp posts) ------------------------------------
    this.impact = getLayout().colliders.resolve(this.pos, this.vel);

    // ---- orientation ------------------------------------------------------------------
    // Grounded: roof follows the ground normal (fast). Airborne: level out to
    // "radially up" (slower), so jumps land wheels-first.
    _upG.copy(this.pos).normalize();
    const target = this.grounded ? _n : _upG;
    this.groundNormal.lerp(this.grounded ? _n : _upG, damp(10, dt)).normalize();
    this.up.lerp(target, damp(this.grounded ? 14 : 4, dt)).normalize();
    // Re-orthonormalise: project fwd onto the plane ⟂ up. This is also what
    // carries `fwd` around the sphere as the car moves (parallel transport
    // for small steps).
    this.fwd.addScaledVector(this.up, -this.fwd.dot(this.up)).normalize();
  }
}
