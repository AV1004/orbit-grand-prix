/** ?debug overlay: fps, frame time, mode, flight progress, camera springs, orbit speed. */
export class DebugOverlay {
  readonly el: HTMLPreElement;
  private frames = 0;
  private acc = 0;
  private worst = 0;
  private fps = 0;
  private ms = 0;
  private shown = 0;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('pre');
    this.el.className = 'debug';
    this.el.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.el);
  }

  frame(dt: number, info: Record<string, string | number>): void {
    this.frames++; this.acc += dt; this.worst = Math.max(this.worst, dt);
    if (this.acc >= 0.5) {
      this.fps = this.frames / this.acc; this.ms = this.worst * 1000;
      this.frames = 0; this.acc = 0; this.worst = 0;
    }
    const now = performance.now();
    if (now - this.shown < 150) return;
    this.shown = now;
    const lines = [`fps ${this.fps.toFixed(0)}  worst ${this.ms.toFixed(1)} ms`];
    for (const [k, v] of Object.entries(info)) lines.push(`${k.padEnd(9)} ${typeof v === 'number' ? v.toFixed(3) : v}`);
    this.el.textContent = lines.join('\n');
  }

  dispose(): void { this.el.remove(); }
}
