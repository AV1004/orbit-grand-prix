/**
 * Lap timing with three sectors.
 *
 * Progress is measured as the car's *unwrapped* track longitude u, so it
 * goes up while you drive forwards and down if you reverse. The start/finish
 * line is at u = 0. Sectors end at 1/3, 2/3 and 3/3 of a full 2π.
 *
 * Track limits: if the car strays far from the circuit, the lap in progress
 * is invalidated (shown as such, and not eligible for best lap), the same way
 * a real timing system would.
 */
import { wrapAngle } from './track.ts';

const TAU = Math.PI * 2;
const SECTORS = 3;
const INVALID_DISTANCE = 18; // world units from the centre line

export interface LapEvent {
  type: 'sector' | 'lap' | 'start';
  sector?: number;
  time?: number;
  valid?: boolean;
  personalBest?: boolean;
}

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const KEY = 'ogp.bestLap.v1';

export class LapTimer {
  /** Has the car crossed the line yet (out-lap before that)? */
  running = false;
  lapTime = 0;
  lapNumber = 0;
  valid = true;
  lastLap: number | null = null;
  bestLap: number | null = null;
  /** Current-lap sector times (null = not reached yet). */
  sectors: (number | null)[] = [null, null, null];
  bestSectors: (number | null)[] = [null, null, null];

  private progress = 0;
  private prevU: number | null = null;
  private sectorStart = 0;
  private readonly storage: StorageLike | null;

  constructor(storage: StorageLike | null) {
    this.storage = storage;
    try {
      const saved = storage?.getItem(KEY);
      if (saved) {
        const data = JSON.parse(saved) as { best: number; sectors: (number | null)[] };
        if (typeof data.best === 'number') this.bestLap = data.best;
        if (Array.isArray(data.sectors) && data.sectors.length === SECTORS) this.bestSectors = data.sectors;
      }
    } catch {
      /* corrupt or blocked storage: start fresh */
    }
  }

  /** Call every physics step with the car's track longitude u and lateral offset. */
  update(dt: number, u: number, lateral: number): LapEvent[] {
    const events: LapEvent[] = [];
    if (this.prevU === null) {
      this.prevU = u;
      return events;
    }
    const du = wrapAngle(u - this.prevU);
    const crossedLine = this.prevU < 0 && u >= 0 && du > 0 && du < 0.5;
    this.prevU = u;

    if (!this.running) {
      if (crossedLine) {
        this.startLap();
        events.push({ type: 'start' });
      }
      return events;
    }

    this.lapTime += dt;
    this.progress += du;
    if (Math.abs(lateral) > INVALID_DISTANCE) this.valid = false;

    const sectorIdx = this.sectors.findIndex((s) => s === null);
    if (sectorIdx >= 0 && this.progress >= ((sectorIdx + 1) / SECTORS) * TAU) {
      const t = this.lapTime - this.sectorStart;
      this.sectors[sectorIdx] = t;
      this.sectorStart = this.lapTime;
      events.push({ type: 'sector', sector: sectorIdx, time: t });

      if (sectorIdx === SECTORS - 1) {
        const time = this.lapTime;
        const pb = this.valid && (this.bestLap === null || time < this.bestLap);
        this.lastLap = time;
        if (this.valid) {
          this.sectors.forEach((s, i) => {
            const best = this.bestSectors[i];
            if (s !== null && (best === null || best === undefined || s < best)) this.bestSectors[i] = s;
          });
        }
        if (pb) this.bestLap = time;
        this.save();
        events.push({ type: 'lap', time, valid: this.valid, personalBest: pb });
        this.startLap(this.progress - TAU);
      }
    }
    return events;
  }

  /** Teleports (reset, menu fly-to) void the current lap. */
  invalidate(): void {
    this.running = false;
    this.prevU = null;
  }

  private startLap(carry = 0): void {
    this.running = true;
    this.lapNumber++;
    this.lapTime = 0;
    this.sectorStart = 0;
    this.progress = carry;
    this.valid = true;
    this.sectors = [null, null, null];
  }

  private save(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify({ best: this.bestLap, sectors: this.bestSectors }));
    } catch {
      /* private mode etc. */
    }
  }
}

export function formatLapTime(t: number | null): string {
  if (t === null) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
