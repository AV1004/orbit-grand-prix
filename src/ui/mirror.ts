/**
 * Offscreen DOM mirror of the 3D world, for screen readers and keyboards:
 * a nav of every world (Tab / arrows move, Enter flies there, Esc goes back)
 * and a live region with the current phase's words and real links.
 */
import type { WorldEntry } from '../worlds/index.ts';
import { esc } from './sections.ts';

export interface MirrorLink { label: string; href?: string; act?: () => void }
export interface MirrorHandlers { onOpen(i: number): void; onBack(): void }

export class Mirror {
  private readonly root: HTMLElement;
  private readonly nav: HTMLElement;
  private readonly region: HTMLElement;
  private readonly links: HTMLElement;

  constructor(parent: HTMLElement, worlds: WorldEntry[], h: MirrorHandlers) {
    this.root = document.createElement('div');
    this.root.className = 'mirror';
    this.root.innerHTML = `
      <nav aria-label="Star system: each world tells part of my portfolio">
        <ul>${worlds.map((w, i) => `<li><button type="button" data-i="${i}">${esc(w.name)}: ${esc(w.about)}</button></li>`).join('')}</ul>
      </nav>
      <section class="mirror-content" aria-label="Current scene" tabindex="-1"><div aria-live="polite" class="mirror-live"></div><div class="mirror-links"></div></section>`;
    parent.appendChild(this.root);
    this.nav = this.root.querySelector('nav')!;
    this.region = this.root.querySelector('.mirror-live')!;
    this.links = this.root.querySelector('.mirror-links')!;
    const buttons = [...this.nav.querySelectorAll('button')];
    this.nav.addEventListener('click', (e) => {
      const i = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')?.dataset.i;
      if (i != null) { h.onOpen(Number(i)); this.root.querySelector<HTMLElement>('.mirror-content')!.focus(); }
    });
    this.nav.addEventListener('keydown', (e) => {
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (i < 0 || !step) return;
      e.preventDefault();
      e.stopPropagation();
      buttons[(i + step + buttons.length) % buttons.length]!.focus();
    });
    this.root.addEventListener('keydown', (e) => { if (e.key === 'Escape') h.onBack(); });
  }

  /** The current phase's words. */
  say(text: string): void { if (this.region.textContent !== text) this.region.textContent = text; }

  /** Everything tappable in the current world, as links and buttons. */
  setLinks(ls: MirrorLink[]): void {
    this.links.replaceChildren(...ls.filter((l, i) => ls.findIndex((m) => m.label === l.label) === i).map((l) => {
      if (l.href) {
        const a = document.createElement('a');
        a.href = l.href; a.textContent = l.label; a.target = '_blank'; a.rel = 'noopener noreferrer';
        return a;
      }
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = l.label; b.onclick = () => l.act?.();
      return b;
    }));
  }

  contains(el: Element): boolean { return this.root.contains(el); }
  dispose(): void { this.root.remove(); }
}
