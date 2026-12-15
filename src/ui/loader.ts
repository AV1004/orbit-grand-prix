/**
 * Loading screen: real progress (textures, height maps, fonts), then a
 * Launch button. Launch is a user gesture, so it is also where sound may begin.
 * A link offers the 2D recruiter page for anyone in a hurry.
 */
import { profile } from '../content/portfolio.ts';
import { esc } from './sections.ts';

export class Loader {
  readonly root: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly status: HTMLElement;
  private readonly start: HTMLButtonElement;
  private readonly sound: HTMLInputElement;
  onStart: ((sound: boolean) => void) | null = null;
  onRecruiter: (() => void) | null = null;

  constructor(parent: HTMLElement, soundOn: boolean) {
    this.root = document.createElement('div');
    this.root.className = 'loader';
    this.root.innerHTML = `
      <div class="loader-card">
        <p class="eyebrow">${esc(profile.name)} · ${esc(profile.role)}</p>
        <h1 class="loader-title">valay.orbit</h1>
        <p class="loader-sub">A small solar system where every planet holds part of my work. Tap one to fly there.</p>
        <div class="loader-bar" role="progressbar" aria-label="Loading" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
        <p class="loader-status" role="status">Calibrating orbits… 0%</p>
        <div class="loader-actions">
          <button type="button" class="btn btn-primary loader-start" disabled>Launch</button>
          <label class="loader-sound"><input type="checkbox" ${soundOn ? 'checked' : ''}> Sound</label>
        </div>
        <button type="button" class="loader-2d">In a hurry? Open the simple recruiter page</button>
      </div>`;
    this.bar = this.root.querySelector('.loader-bar')!;
    this.status = this.root.querySelector('.loader-status')!;
    this.start = this.root.querySelector('.loader-start')!;
    this.sound = this.root.querySelector('.loader-sound input')!;
    this.start.addEventListener('click', () => this.onStart?.(this.sound.checked));
    this.root.querySelector('.loader-2d')!.addEventListener('click', () => this.onRecruiter?.());
    parent.appendChild(this.root);
  }

  progress(p: number, label = 'Calibrating orbits…'): void {
    const pct = Math.round(Math.min(1, p) * 100);
    this.bar.setAttribute('aria-valuenow', String(pct));
    (this.bar.firstElementChild as HTMLElement).style.width = `${pct}%`;
    this.status.textContent = `${label} ${pct}%`;
  }

  ready(): void {
    this.progress(1, 'Ready.');
    this.status.textContent = 'Orbits calibrated. Ready for launch.';
    this.start.disabled = false;
    this.start.focus();
  }

  hide(reducedMotion: boolean): void {
    this.root.classList.add('out');
    window.setTimeout(() => this.root.remove(), reducedMotion ? 0 : 700);
  }
}
