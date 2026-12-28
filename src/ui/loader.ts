/**
 * Loading screen, in the same quiet language as the rest: the wordmark, a
 * progress ring with the percent, and icons only. When loading finishes the
 * ring becomes a play button (a user gesture, so sound may begin there).
 * Small icon buttons toggle sound and open the recruiter page.
 */
import { ICON } from './corner.ts';

const R = 46, C = 2 * Math.PI * R;

export class Loader {
  readonly root: HTMLElement;
  private readonly go: HTMLButtonElement;
  private readonly arc: SVGCircleElement;
  private readonly pct: HTMLElement;
  private readonly sound: HTMLButtonElement;
  private readonly tour: HTMLButtonElement;
  private soundOn: boolean;
  private isReady = false;
  onStart: ((sound: boolean) => void) | null = null;
  onRecruiter: (() => void) | null = null;
  onTour: ((sound: boolean) => void) | null = null;

  constructor(parent: HTMLElement, soundOn: boolean) {
    this.soundOn = soundOn;
    this.root = document.createElement('div');
    this.root.className = 'loader';
    this.root.innerHTML = `
      <div class="loader-in">
        <h1 class="loader-title">helio<b>sphere</b></h1>
        <button type="button" class="loader-go" aria-label="Loading" aria-disabled="true">
          <svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="track" cx="50" cy="50" r="${R}"/><circle class="arc" cx="50" cy="50" r="${R}" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
          <span class="pct" aria-hidden="true">0%</span>
          <span class="play">${ICON.play}</span>
        </button>
        <div class="loader-row">
          <button type="button" class="ic loader-sound"></button>
          <button type="button" class="ic loader-tour" aria-disabled="true" aria-label="One-minute tour: the highlights, playing by themselves">${ICON.tour}</button>
          <button type="button" class="ic loader-2d" aria-label="Recruiter mode: the whole portfolio as a simple page">${ICON.recruiter}</button>
        </div>
      </div>`;
    this.go = this.root.querySelector('.loader-go')!;
    this.arc = this.root.querySelector('.arc')!;
    this.pct = this.root.querySelector('.pct')!;
    this.sound = this.root.querySelector('.loader-sound')!;
    this.setSound(soundOn);
    this.go.addEventListener('click', () => { if (this.isReady) this.onStart?.(this.soundOn); });
    this.sound.addEventListener('click', () => this.setSound(!this.soundOn));
    this.tour = this.root.querySelector('.loader-tour')!;
    this.tour.addEventListener('click', () => { if (this.isReady) this.onTour?.(this.soundOn); });
    this.root.querySelector('.loader-2d')!.addEventListener('click', () => this.onRecruiter?.());
    parent.appendChild(this.root);
  }

  private setSound(on: boolean): void {
    this.soundOn = on;
    this.sound.innerHTML = on ? ICON.soundOn : ICON.soundOff;
    this.sound.setAttribute('aria-label', on ? 'Sound on. Turn off' : 'Sound off. Turn on');
    this.sound.setAttribute('aria-pressed', String(on));
  }

  progress(p: number): void {
    const f = Math.min(1, Math.max(0, p));
    this.arc.setAttribute('stroke-dashoffset', String(C * (1 - f)));
    this.pct.textContent = `${Math.round(f * 100)}%`;
    this.go.setAttribute('aria-label', `Loading ${Math.round(f * 100)}%`);
  }

  ready(): void {
    this.progress(1);
    this.isReady = true;
    this.go.classList.add('ready');
    this.go.removeAttribute('aria-disabled');
    this.tour.removeAttribute('aria-disabled');
    this.go.setAttribute('aria-label', 'Launch');
    this.go.focus();
  }

  hide(reducedMotion: boolean): void {
    this.root.classList.add('out');
    window.setTimeout(() => this.root.remove(), reducedMotion ? 0 : 700);
  }
}
