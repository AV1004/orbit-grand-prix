/**
 * Keyboard → DriveInput. Steering is ramped (not instant) so taps feel
 * analogue-ish on a keyboard. Mobile joystick plugs into the same shape in
 * Phase 5.
 */
import { clamp } from '../utils/noise.ts';
import type { DriveInput } from './vehicle.ts';

const STEER_IN = 5; // per second towards full lock
const STEER_OUT = 9; // per second back to centre

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyR', 'KeyH',
]);

const DRIVE_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
]);

export class KeyboardInput {
  readonly state: DriveInput = { throttle: 0, brake: 0, steer: 0, drift: false };
  /** One-shot actions, consumed by the app. */
  resetRequested = false;
  honkRequested = false;
  /** Set by a real keydown of a drive key; the app uses it to take over from autopilot. */
  driveKeyPressed = false;
  enabled = true;

  private readonly down = new Set<string>();
  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!this.enabled || isTyping(e)) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault(); // no page scroll on arrows/space
    if (e.repeat) return;
    this.down.add(e.code);
    if (DRIVE_KEYS.has(e.code)) this.driveKeyPressed = true;
    if (e.code === 'KeyR') this.resetRequested = true;
    if (e.code === 'KeyH') this.honkRequested = true;
  };
  private readonly onKeyUp = (e: KeyboardEvent) => this.down.delete(e.code);
  private readonly onBlur = () => this.down.clear();

  private readonly target: Window;

  constructor(target: Window = window) {
    this.target = target;
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
  }

  update(dt: number): DriveInput {
    if (!Number.isFinite(dt)) dt = 0;
    const k = (...codes: string[]) => codes.some((c) => this.down.has(c));
    this.state.throttle = k('KeyW', 'ArrowUp') ? 1 : 0;
    this.state.brake = k('KeyS', 'ArrowDown') ? 1 : 0;
    this.state.drift = k('Space');
    const target = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
    const s = this.state.steer;
    const rate = target === 0 || Math.sign(target) !== Math.sign(s) ? STEER_OUT : STEER_IN;
    this.state.steer = s + clamp(target - s, -rate * dt, rate * dt);
    return this.state;
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
  }
}

function isTyping(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}
