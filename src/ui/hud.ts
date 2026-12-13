/**
 * In-game HUD (DOM, not WebGL): lap timer with F1-style sector colours,
 * speed, boost meter, controls hint. Updates the DOM only when a value
 * actually changes, so it costs almost nothing per frame.
 *
 * Sector colours follow the usual timing-screen convention:
 *   purple = new best for that sector, yellow = slower than your best.
 */
import { formatLapTime, type LapEvent, type LapTimer } from '../world/lapTimer.ts';
import { SECTIONS, type SectionId } from './sections.ts';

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
      <p class="hud-hint" data-el="hint"><kbd>W A S D</kbd>/<kbd>↑←↓→</kbd> take the wheel · <kbd>Space</kbd> drift, release to boost · <kbd>R</kbd> reset · <kbd>H</kbd> honk · <kbd>N</kbd> night</p>
      <nav class="hud-menu" aria-label="Portfolio sections">
        <button type="button" class="hud-btn hud-menu-toggle" data-el="menuToggle" aria-expanded="false" aria-controls="hud-menu-list">
          <span aria-hidden="true">☰</span> <span class="hud-btn-label">Menu</span>
        </button>
        <ul id="hud-menu-list" data-el="menuList">
          ${SECTIONS.map((s) => html`<li><button type="button" class="hud-menu-item" data-section="${s.id}">${s.label}</button></li>`).join('')}
        </ul>
      </nav>
      <div class="hud-tools">
        <button type="button" class="hud-btn" data-el="recruiter" title="A fast, simple 2D version of this portfolio">
          <span aria-hidden="true">▤</span> <span class="hud-btn-label">Recruiter mode</span>
        </button>
        <button type="button" class="hud-btn" data-el="sound" aria-pressed="false" title="Sound (off by default)">
          <span aria-hidden="true" data-el="soundIcon">🔇</span> <span class="hud-btn-label">Sound</span>
        </button>
        <button type="button" class="hud-btn" data-el="auto" aria-pressed="true" title="The car drives itself until you press a drive key">
          <span aria-hidden="true">⟳</span> <span class="hud-btn-label" data-el="autoLabel">Autopilot on</span>
        </button>
        <button type="button" class="hud-btn" data-el="night" aria-pressed="false" title="Toggle night mode (N)">
          <span aria-hidden="true" data-el="nightIcon">☾</span> <span class="hud-btn-label" data-el="nightLabel">Night</span>
        </button>
      </div>
      <div class="hud-toast" data-el="toast" role="status" aria-live="polite"></div>
      <div class="hud-debug" data-el="debug" hidden></div>
    `;
    this.root.querySelectorAll<HTMLElement>('[data-el]').forEach((n) => (this.el[n.dataset.el!] = n));
    this.el.night!.addEventListener('click', () => this.onNightToggle?.());
    this.el.auto!.addEventListener('click', () => this.onAutopilotToggle?.());
    this.el.recruiter!.addEventListener('click', () => this.onRecruiter?.());
    this.el.sound!.addEventListener('click', () => this.onSoundToggle?.());
    this.el.menuToggle!.addEventListener('click', () => this.setMenuOpen(this.el.menuToggle!.getAttribute('aria-expanded') !== 'true'));
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.root.classList.contains('menu-open')) {
        this.setMenuOpen(false);
        this.el.menuToggle!.focus();
      }
    });
    this.el.menuList!.addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-section]')?.dataset.section as SectionId | undefined;
      if (!id) return;
      this.setMenuOpen(false);
      this.onMenu?.(id);
    });
    parent.appendChild(this.root);
  }

  /** A section was picked from the top menu. */
  onMenu: ((id: SectionId) => void) | null = null;
  /** The visitor asked for the 2D page. */
  onRecruiter: (() => void) | null = null;

  onSoundToggle: (() => void) | null = null;

  setSound(on: boolean): void {
    this.el.sound!.setAttribute('aria-pressed', String(on));
    this.el.soundIcon!.textContent = on ? '🔊' : '🔇';
  }

  setMenuOpen(open: boolean): void {
    this.el.menuToggle!.setAttribute('aria-expanded', String(open));
    this.root.classList.toggle('menu-open', open);
  }

  /** Called when the visitor presses the night-mode button. */
  onNightToggle: (() => void) | null = null;

  /** Reflect the current mode on the toggle (label names the mode you'd switch TO). */
  onAutopilotToggle: (() => void) | null = null;

  setAutopilot(on: boolean): void {
    this.el.auto!.setAttribute('aria-pressed', String(on));
    this.el.autoLabel!.textContent = on ? 'Autopilot on' : 'Autopilot off';
  }

  /** Touch devices get a thumb-friendly hint instead of keyboard keys. */
  setTouchMode(on: boolean): void {
    this.root.classList.toggle('is-touch', on);
    if (on) {
      this.el.hint!.innerHTML = html`<b>Drag</b> on the left to drive · hold <b>DRIFT</b>, release to boost`;
      // The hint fades after a while on small screens; it's still in the DOM for screen readers.
      window.setTimeout(() => this.el.hint!.classList.add('faded'), 9000);
    }
  }

  setNightMode(night: boolean): void {
    this.el.night!.setAttribute('aria-pressed', String(night));
    this.el.nightIcon!.textContent = night ? '☀' : '☾';
    this.el.nightLabel!.textContent = night ? 'Golden hour' : 'Night';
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
