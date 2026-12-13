/**
 * In-game HUD (DOM, not WebGL): lap timer with F1-style sector colours,
 * speed, boost meter, controls hint. Updates the DOM only when a value
 * actually changes, so it costs almost nothing per frame.
 *
 * Sector colours follow the usual timing-screen convention:
 *   purple = new best for that sector, yellow = slower than your best.
 */
import { formatLapTime, type LapEvent, type LapTimer } from '../world/lapTimer.ts';

const html = String.raw;

export class Hud {
  readonly root: HTMLElement;
  private readonly el: Record<string, HTMLElement> = {};
  private readonly last: Record<string, string> = {};
  private toastTimer = 0;
  /** Best sectors at the moment the current lap started (for colouring). */
  private bestAtLapStart: (number | null)[] = [null, null, null];

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.innerHTML = html`
      <section class="hud-timing" aria-label="Lap timing">
        <div class="hud-lap"><span data-el="lap">OUT LAP</span><span data-el="invalid" class="hud-invalid" hidden>TRACK LIMITS</span></div>
        <div class="hud-time" data-el="time">--:--.---</div>
        <div class="hud-sectors">
          <span data-el="s0" class="sector">S1</span><span data-el="s1" class="sector">S2</span><span data-el="s2" class="sector">S3</span>
        </div>
        <dl class="hud-rows">
          <dt>Last</dt><dd data-el="last">--:--.---</dd>
          <dt>Best</dt><dd data-el="best">--:--.---</dd>
        </dl>
      </section>
      <section class="hud-speed" aria-hidden="true">
        <div><span data-el="speed">0</span><small>km/h</small></div>
        <div class="hud-boost"><i data-el="boost"></i></div>
      </section>
      <p class="hud-hint"><kbd>W A S D</kbd>/<kbd>↑←↓→</kbd> drive · <kbd>Space</kbd> drift, release to boost · <kbd>R</kbd> reset</p>
      <div class="hud-toast" data-el="toast" role="status" aria-live="polite"></div>
      <div class="hud-debug" data-el="debug" hidden></div>
    `;
    this.root.querySelectorAll<HTMLElement>('[data-el]').forEach((n) => (this.el[n.dataset.el!] = n));
    parent.appendChild(this.root);
  }

  private set(key: string, value: string): void {
    if (this.last[key] === value) return;
    this.last[key] = value;
    this.el[key]!.textContent = value;
  }

  update(dt: number, timer: LapTimer, speed: number, boostLevel: number): void {
    this.set('lap', timer.running ? `LAP ${timer.lapNumber}` : 'OUT LAP');
    this.set('time', timer.running ? formatLapTime(timer.lapTime) : '--:--.---');
    this.set('last', formatLapTime(timer.lastLap));
    this.set('best', formatLapTime(timer.bestLap));
    this.el.invalid!.hidden = !timer.running || timer.valid;
    // Arcade "km/h": world units are toy-scale, so scale for feel, not realism.
    this.set('speed', String(Math.round(speed * 9)));
    const boost = `${Math.round(boostLevel * 100)}%`;
    if (this.last.boost !== boost) {
      this.last.boost = boost;
      this.el.boost!.style.width = boost;
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.toast!.classList.remove('show');
    }
  }

  onLapEvents(events: LapEvent[], timer: LapTimer): void {
    for (const e of events) {
      if (e.type === 'start') {
        this.resetSectors();
        this.bestAtLapStart = [...timer.bestSectors];
      } else if (e.type === 'sector' && e.sector !== undefined && e.time !== undefined) {
        const prevBest = this.bestAtLapStart[e.sector] ?? null;
        const cls = prevBest === null || e.time < prevBest ? (timer.valid ? 'purple' : 'yellow') : 'yellow';
        const s = this.el[`s${e.sector}`]!;
        s.className = `sector ${cls}`;
        s.textContent = e.time.toFixed(3);
      } else if (e.type === 'lap' && e.time !== undefined) {
        this.toast(e.personalBest ? `Personal best! ${formatLapTime(e.time)}` : e.valid ? `Lap ${formatLapTime(e.time)}` : 'Lap deleted: track limits');
        this.bestAtLapStart = [...timer.bestSectors];
        // Keep the finished lap's sectors visible briefly, then clear.
        window.setTimeout(() => this.resetSectors(), 2500);
      }
    }
  }

  toast(message: string, seconds = 2.5): void {
    this.el.toast!.textContent = message;
    this.el.toast!.classList.add('show');
    this.toastTimer = seconds;
  }

  setDebug(text: string | null): void {
    const d = this.el.debug!;
    d.hidden = text === null;
    if (text !== null) d.textContent = text;
  }

  private resetSectors(): void {
    for (let i = 0; i < 3; i++) {
      const s = this.el[`s${i}`]!;
      s.className = 'sector';
      s.textContent = `S${i + 1}`;
    }
  }
}
