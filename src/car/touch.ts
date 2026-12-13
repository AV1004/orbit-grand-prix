/**
 * Touch controls → DriveInput (same shape as the keyboard).
 *
 *   left half of the screen: a floating joystick. Put a thumb down anywhere,
 *     drag: sideways steers, up accelerates, down brakes / reverses.
 *   right side: DRIFT button. Hold to drift, release to boost.
 *
 * Built with Pointer Events, so a mouse can test it too (`?touch`). Each
 * control tracks its own pointerId, so steering and drifting work together.
 */
import { clamp } from '../utils/noise.ts';
import type { DriveInput } from './vehicle.ts';

const RADIUS = 56; // px: full deflection
const DEAD = 0.12;

export class TouchControls {
  readonly state: DriveInput = { throttle: 0, brake: 0, steer: 0, drift: false };
  /** Set when a thumb lands on a drive control; the app uses it to take over from autopilot. */
  engaged = false;
  readonly root: HTMLElement;

  private stickId: number | null = null;
  private driftId: number | null = null;
  private ox = 0;
  private oy = 0;
  private readonly zone: HTMLElement;
  private readonly base: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly drift: HTMLElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'touch';
    this.root.innerHTML = `
      <div class="touch-zone" data-el="zone" aria-hidden="true">
        <div class="touch-stick" data-el="base"><i data-el="knob"></i></div>
      </div>
      <button type="button" class="touch-drift" data-el="drift" aria-label="Drift: hold, release to boost">DRIFT</button>`;
    const q = (k: string) => this.root.querySelector<HTMLElement>(`[data-el="${k}"]`)!;
    this.zone = q('zone');
    this.base = q('base');
    this.knob = q('knob');
    this.drift = q('drift');

    this.zone.addEventListener('pointerdown', this.onStickDown);
    this.zone.addEventListener('pointermove', this.onStickMove);
    this.zone.addEventListener('pointerup', this.onStickUp);
    this.zone.addEventListener('pointercancel', this.onStickUp);
    this.drift.addEventListener('pointerdown', this.onDriftDown);
    this.drift.addEventListener('pointerup', this.onDriftUp);
    this.drift.addEventListener('pointercancel', this.onDriftUp);
    this.drift.addEventListener('contextmenu', (e) => e.preventDefault());
    parent.appendChild(this.root);
  }

  private readonly onStickDown = (e: PointerEvent) => {
    if (this.stickId !== null) return;
    e.preventDefault();
    this.stickId = e.pointerId;
    this.zone.setPointerCapture(e.pointerId);
    const r = this.zone.getBoundingClientRect();
    this.ox = e.clientX;
    this.oy = e.clientY;
    this.base.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px)`;
    this.base.classList.add('on');
    this.knob.style.transform = '';
    this.engaged = true;
  };

  private readonly onStickMove = (e: PointerEvent) => {
    if (e.pointerId !== this.stickId) return;
    let dx = (e.clientX - this.ox) / RADIUS;
    let dy = (e.clientY - this.oy) / RADIUS;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    this.knob.style.transform = `translate(${dx * RADIUS}px, ${dy * RADIUS}px)`;
    const shape = (v: number) => (Math.abs(v) < DEAD ? 0 : Math.sign(v) * (Math.abs(v) - DEAD) / (1 - DEAD));
    this.state.steer = clamp(shape(dx), -1, 1);
    const y = shape(-dy);
    this.state.throttle = y > 0 ? Math.min(1, y * 1.4) : 0;
    this.state.brake = y < 0 ? Math.min(1, -y * 1.4) : 0;
  };

  private readonly onStickUp = (e: PointerEvent) => {
    if (e.pointerId !== this.stickId) return;
    this.stickId = null;
    this.base.classList.remove('on');
    this.state.steer = this.state.throttle = this.state.brake = 0;
  };

  private readonly onDriftDown = (e: PointerEvent) => {
    e.preventDefault();
    this.driftId = e.pointerId;
    this.drift.setPointerCapture(e.pointerId);
    this.drift.classList.add('on');
    this.state.drift = true;
    this.engaged = true;
  };

  private readonly onDriftUp = (e: PointerEvent) => {
    if (e.pointerId !== this.driftId) return;
    this.driftId = null;
    this.drift.classList.remove('on');
    this.state.drift = false;
  };

  /** True while a thumb is on any control. */
  get active(): boolean {
    return this.stickId !== null || this.driftId !== null;
  }

  dispose(): void {
    this.root.remove();
  }
}
