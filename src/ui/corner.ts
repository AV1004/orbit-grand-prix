/**
 * The only flat UI on screen: a corner cluster of icon buttons (back, story
 * mode, the one-minute tour, night/morning, theme, sound, orbit speed, recruiter mode) with
 * aria-labels and no visible text.
 */
import type { Speed, Theme } from '../utils/prefs.ts';
import type { Tod } from '../engine/core.ts';

const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
export const ICON = {
  back: svg('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'),
  morning: svg('<circle cx="12" cy="12" r="4.4" fill="currentColor"/><g stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></g>'),
  night: svg('<path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z" fill="currentColor"/>'),
  theme: svg('<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>'),
  soundOn: svg('<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
  soundOff: svg('<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
  pause: svg('<rect x="6.5" y="5" width="3.6" height="14" rx="1" fill="currentColor"/><rect x="13.9" y="5" width="3.6" height="14" rx="1" fill="currentColor"/>'),
  slow: svg('<path d="M7 5l9 7-9 7z" fill="currentColor"/>'),
  normal: svg('<path d="M3.5 5l8 7-8 7zM12 5l8 7-8 7z" fill="currentColor"/>'),
  fast: svg('<path d="M2 6l6 6-6 6zM8.5 6l6 6-6 6zM15 6l6 6-6 6z" fill="currentColor"/>'),
  recruiter: svg('<rect x="5" y="3" width="14" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
  story: svg('<circle cx="5" cy="17" r="2.2" fill="currentColor"/><circle cx="12" cy="7" r="2.2" fill="currentColor"/><circle cx="19" cy="15" r="2.2" fill="currentColor"/><path d="M6.4 15.3l4.3-6.4M13.4 8.6l4.3 4.9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="1.5 2.2"/>'),
  tour: svg('<circle cx="12" cy="13.5" r="7.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9.8 2.8h4.4M12 3v3M18.2 6.6l1.3 1.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/><path d="M10.3 10.4v6.2l4.9-3.1z" fill="currentColor"/>'),
  play: svg('<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>'),
};
const SPEED_LABEL: Record<Speed, string> = { pause: 'Orbits paused', slow: 'Orbit speed: slow', normal: 'Orbit speed: normal', fast: 'Orbit speed: fast' };

export interface CornerHandlers {
  onBack(): void;
  onStory(): void;
  onTour(): void;
  onTod(): void;
  onTheme(): void;
  onSound(): void;
  onSpeed(): void;
  onRecruiter(): void;
}

export class Corner {
  readonly root: HTMLElement;
  private readonly b: Record<'back' | 'story' | 'tour' | 'tod' | 'theme' | 'sound' | 'speed' | 'recruiter', HTMLButtonElement>;

  constructor(parent: HTMLElement, h: CornerHandlers) {
    this.root = document.createElement('div');
    this.root.className = 'corner';
    const mk = (name: string, icon: string, label: string, on: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ic ic-${name}`;
      b.innerHTML = icon;
      b.setAttribute('aria-label', label);
      b.addEventListener('click', on);
      this.root.appendChild(b);
      return b;
    };
    this.b = {
      back: mk('back', ICON.back, 'Back to the star system (Esc)', h.onBack),
      story: mk('story', ICON.story, '', h.onStory),
      tour: mk('tour', ICON.tour, '', h.onTour),
      tod: mk('tod', '', '', h.onTod),
      theme: mk('theme', ICON.theme, '', h.onTheme),
      sound: mk('sound', '', '', h.onSound),
      speed: mk('speed', '', '', h.onSpeed),
      recruiter: mk('recruiter', ICON.recruiter, 'Recruiter mode: the whole portfolio as a simple page', h.onRecruiter),
    };
    this.b.back.hidden = true;
    this.setStory(false);
    this.setTour(false);
    parent.appendChild(this.root);
  }

  setBack(visible: boolean): void { this.b.back.hidden = !visible; this.b.speed.hidden = visible; }
  setStory(on: boolean): void {
    this.b.story.setAttribute('aria-pressed', String(on));
    this.b.story.setAttribute('aria-label', on ? 'Story mode on. Stop' : 'Story mode: visit every world in order');
    this.b.story.classList.toggle('active', on);
  }
  setTour(on: boolean): void {
    this.b.tour.setAttribute('aria-pressed', String(on));
    this.b.tour.setAttribute('aria-label', on ? 'One-minute tour playing. Stop' : 'One-minute tour: the highlights, playing by themselves');
    this.b.tour.classList.toggle('active', on);
  }
  setTod(t: Tod): void {
    this.b.tod.innerHTML = t === 'night' ? ICON.morning : ICON.night;
    this.b.tod.setAttribute('aria-label', t === 'night' ? 'Night. Switch to morning' : 'Morning. Switch to night');
  }
  setTheme(t: Theme): void {
    this.b.theme.setAttribute('aria-label', `Theme: ${t}. Switch to ${t === 'white' ? 'cyan' : 'white'}`);
  }
  setSound(on: boolean): void {
    this.b.sound.innerHTML = on ? ICON.soundOn : ICON.soundOff;
    this.b.sound.setAttribute('aria-label', on ? 'Sound on. Turn off' : 'Sound off. Turn on');
    this.b.sound.setAttribute('aria-pressed', String(on));
  }
  setSpeed(s: Speed): void {
    this.b.speed.innerHTML = ICON[s];
    this.b.speed.setAttribute('aria-label', `${SPEED_LABEL[s]}. Change`);
  }

  dispose(): void { this.root.remove(); }
}
