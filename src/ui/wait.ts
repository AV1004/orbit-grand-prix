/**
 * The waiting glyph: a tiny star system. Two planets circle a star while a
 * ring fills with the real progress of the world being prepared. It moves
 * with CSS transforms only, so it keeps turning even when the main thread is
 * busy. Purely visual (aria-hidden); the offscreen mirror carries the words.
 */
const R = 30, C = 2 * Math.PI * R;

export class Wait {
  readonly root: HTMLElement;
  private readonly arc: SVGCircleElement;
  private shown = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'wait';
    this.root.setAttribute('aria-hidden', 'true');
    this.root.innerHTML = `
      <svg viewBox="0 0 64 64"><circle class="wt" cx="32" cy="32" r="${R}"/><circle class="wa" cx="32" cy="32" r="${R}" stroke-dasharray="${C}" stroke-dashoffset="${C}"/><circle class="wo" cx="32" cy="32" r="20"/><circle class="wo" cx="32" cy="32" r="12"/></svg>
      <i class="ws"></i><b class="wp a"><i></i></b><b class="wp b"><i></i></b>`;
    this.arc = this.root.querySelector('.wa')!;
    parent.appendChild(this.root);
  }

  /** Show with progress 0..1 (never runs backwards), or null to hide. */
  set(f: number | null): void {
    this.root.classList.toggle('on', f !== null);
    if (f === null) { this.shown = 0; return; }
    if (this.shown === 0) this.arc.setAttribute('stroke-dashoffset', String(C));
    this.shown = Math.max(this.shown, Math.min(1, f), 0.04);
    this.arc.setAttribute('stroke-dashoffset', String(C * (1 - this.shown)));
  }

  dispose(): void { this.root.remove(); }
}
