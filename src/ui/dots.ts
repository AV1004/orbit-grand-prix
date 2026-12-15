/**
 * Progress, without words: one tiny dot per phase of the current planet, and
 * in story mode a thin track of the whole route above it. Purely visual
 * (aria-hidden); the offscreen mirror carries the words.
 */
export class Dots {
  readonly root: HTMLElement;
  private readonly phases: HTMLElement;
  private readonly track: HTMLElement;
  private n = -1;
  private trackN = -1;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'dots';
    this.root.setAttribute('aria-hidden', 'true');
    this.root.innerHTML = '<div class="dots-track"></div><div class="dots-phases"></div>';
    this.track = this.root.querySelector('.dots-track')!;
    this.phases = this.root.querySelector('.dots-phases')!;
    parent.appendChild(this.root);
  }

  /** Phase dots: `n` dots, `i` current (n = 0 hides them). */
  set(n: number, i: number): void {
    if (n !== this.n) { this.phases.innerHTML = '<i></i>'.repeat(n); this.n = n; }
    this.phases.querySelectorAll('i').forEach((d, j) => { d.className = j < i ? 'done' : j === i ? 'on' : ''; });
    this.root.classList.toggle('show', n > 1 || this.trackN > 0);
  }

  /** Story route track: `n` stops, `i` current (n = 0 hides it). */
  setTrack(n: number, i: number): void {
    if (n !== this.trackN) { this.track.innerHTML = '<b></b>'.repeat(n); this.trackN = n; }
    this.track.querySelectorAll('b').forEach((d, j) => { d.className = j <= i ? 'on' : ''; });
    this.root.classList.toggle('story', n > 0);
    this.root.classList.toggle('show', this.n > 1 || n > 0);
  }

  /** Auto-play: the current dot breathes. */
  setAuto(on: boolean): void { this.root.classList.toggle('auto', on); }

  dispose(): void { this.root.remove(); }
}

/**
 * First visit: an animated tap glyph, placed over the Sun every frame
 * (the 3D pulsing ring around the Sun lives in the scene). Gone after the first tap.
 */
export class TapHint {
  readonly el: HTMLElement;
  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'taphint';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = '<svg viewBox="0 0 48 48"><circle class="ripple" cx="20" cy="14" r="9"/><path class="finger" d="M20 14v15.5l-3.2-3.1a2.6 2.6 0 0 0-3.7 3.7l7.4 8.2c1.7 1.9 4 2.9 6.5 2.9h3.6c4.4 0 7.9-3.5 7.9-7.9v-8.5a2.4 2.4 0 0 0-4.8 0v-1.6a2.4 2.4 0 0 0-4.8 0v-1a2.4 2.4 0 0 0-4.8 0V14a2.3 2.3 0 0 0-4.6 0z"/></svg>';
    parent.appendChild(this.el);
  }
  place(x: number, y: number, visible: boolean): void {
    this.el.style.transform = `translate(${x}px, ${y}px)`;
    this.el.classList.toggle('on', visible);
  }
  dispose(): void { this.el.remove(); }
}
