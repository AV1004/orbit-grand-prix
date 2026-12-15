/**
 * The only flat UI on screen: a corner cluster of icon buttons (back, theme,
 * sound, orbit speed, story mode, recruiter mode) with aria-labels and no visible text,
 * and a black fade used for skips and reduced-motion cuts.
 */
import type { Speed, Theme } from '../utils/prefs.ts';

const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
export const ICON = {
  back: svg('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'),
  real: svg('<circle cx="12" cy="12" r="5" fill="currentColor"/><g stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></g>'),
  holo: svg('<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><ellipse cx="12" cy="12" rx="8.5" ry="3.4" fill="none" stroke="currentColor" stroke-width="1.2"/><ellipse cx="12" cy="12" rx="3.4" ry="8.5" fill="none" stroke="currentColor" stroke-width="1.2"/>'),
  soundOn: svg('<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
  soundOff: svg('<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
  pause: svg('<rect x="6.5" y="5" width="3.6" height="14" rx="1" fill="currentColor"/><rect x="13.9" y="5" width="3.6" height="14" rx="1" fill="currentColor"/>'),
  slow: svg('<path d="M7 5l9 7-9 7z" fill="currentColor"/>'),
  normal: svg('<path d="M3.5 5l8 7-8 7zM12 5l8 7-8 7z" fill="currentColor"/>'),
  fast: svg('<path d="M2 6l6 6-6 6zM8.5 6l6 6-6 6zM15 6l6 6-6 6z" fill="currentColor"/>'),
  recruiter: svg('<rect x="5" y="3" width="14" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
  story: svg('<circle cx="5" cy="17" r="2.2" fill="currentColor"/><circle cx="12" cy="7" r="2.2" fill="currentColor"/><circle cx="19" cy="15" r="2.2" fill="currentColor"/><path d="M6.4 15.3l4.3-6.4M13.4 8.6l4.3 4.9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="1.5 2.2"/>'),
  play: svg('<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>'),
};
const SPEED_LABEL: Record<Speed, string> = { pause: 'Orbits paused', slow: 'Orbit speed: slow', normal: 'Orbit speed: normal', fast: 'Orbit speed: fast' };

export interface CornerHandlers {
  onBack(): void;
  onTheme(): void;
  onSound(): void;
  onSpeed(): void;
  onRecruiter(): void;
  onStory(): void;
}

export class Corner {
  readonly root: HTMLElement;
  private readonly back: HTMLButtonElement;
  private readonly theme: HTMLButtonElement;
  private readonly sound: HTMLButtonElement;
  private readonly speed: HTMLButtonElement;
  private readonly fade: HTMLElement;
  private readonly story: HTMLButtonElement;

  constructor(parent: HTMLElement, h: CornerHandlers) {
    this.root = document.createElement('div');
    this.root.className = 'corner';
    this.root.innerHTML = `
      <button type="button" class="ic ic-back" hidden></button>
      <button type="button" class="ic ic-theme"></button>
      <button type="button" class="ic ic-sound"></button>
      <button type="button" class="ic ic-speed"></button>
      <button type="button" class="ic ic-story" aria-pressed="false" aria-label="Story mode: visit every planet in order">${ICON.story}</button>
      <button type="button" class="ic ic-recruiter" aria-label="Recruiter mode: the whole portfolio as a simple page">${ICON.recruiter}</button>`;
    parent.appendChild(this.root);
    this.back = this.root.querySelector('.ic-back')!;
    this.theme = this.root.querySelector('.ic-theme')!;
    this.sound = this.root.querySelector('.ic-sound')!;
    this.speed = this.root.querySelector('.ic-speed')!;
    this.back.innerHTML = ICON.back;
    this.back.setAttribute('aria-label', 'Back to the whole solar system (Esc)');
    this.back.addEventListener('click', h.onBack);
    this.theme.addEventListener('click', h.onTheme);
    this.sound.addEventListener('click', h.onSound);
    this.speed.addEventListener('click', h.onSpeed);
    this.root.querySelector('.ic-recruiter')!.addEventListener('click', h.onRecruiter);
    this.story = this.root.querySelector('.ic-story')!;
    this.story.addEventListener('click', h.onStory);

    this.fade = document.createElement('div');
    this.fade.className = 'fadecut';
    this.fade.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.fade);
  }

  setStory(on: boolean): void {
    this.story.setAttribute('aria-pressed', String(on));
    this.story.setAttribute('aria-label', on ? 'Story mode on. Stop' : 'Story mode: visit every planet in order');
    this.story.classList.toggle('active', on);
  }
  setBack(visible: boolean): void { this.back.hidden = !visible; }
  setTheme(t: Theme): void {
    const next = t === 'real' ? 'Hologram' : 'Real';
    this.theme.innerHTML = t === 'real' ? ICON.holo : ICON.real;
    this.theme.setAttribute('aria-label', `Theme: ${t === 'real' ? 'Real' : 'Hologram'}. Switch to ${next}`);
  }
  setSound(on: boolean): void {
    this.sound.innerHTML = on ? ICON.soundOn : ICON.soundOff;
    this.sound.setAttribute('aria-label', on ? 'Sound on. Turn off' : 'Sound off. Turn on');
    this.sound.setAttribute('aria-pressed', String(on));
  }
  setSpeed(s: Speed): void {
    this.speed.innerHTML = ICON[s];
    this.speed.setAttribute('aria-label', `${SPEED_LABEL[s]}. Change`);
  }
  /** Black dip for reduced-motion "cuts": fades out, runs `mid`, fades back in. */
  cut(mid: () => void): void {
    this.fade.classList.add('on');
    window.setTimeout(() => { mid(); this.fade.classList.remove('on'); }, 260);
  }
  dispose(): void { this.root.remove(); this.fade.remove(); }
}
