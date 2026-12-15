/**
 * Offscreen DOM mirror of the 3D world, for screen readers and keyboards.
 *
 *   - a nav of every body (Tab / arrow keys move, Enter opens, Esc goes back);
 *     focusing one highlights that planet in 3D
 *   - a live region with the open section as real HTML (links work)
 *
 * It is fully offscreen; the focused planet glows in 3D instead. Once a
 * planet is open, focus moves to the live region and the arrow keys step
 * through its phases.
 */
import { BODIES, type BodyKey } from '../space/bodies.ts';
import { PHASES } from '../space/phases.ts';
import { contact, education, favourites, profile, projects, skills, sports } from '../content/portfolio.ts';
import { aboutHTML, contactHTML, esc, experienceHTML, moreProjectsHTML, projectCardHTML } from './sections.ts';

const ext = (href: string, label: string) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}<span class="sr-only"> (opens in a new tab)</span></a>`;
const list = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;

export function mirrorHTML(key: BodyKey, base: string): string {
  const asset = (p: string) => base + p.replace(/^\//, '');
  switch (key) {
    case 'sun': return `<h2>${esc(profile.name)}</h2><p>${esc(profile.role)}, ${esc(profile.location)}.</p><p>${esc(profile.tagline)}</p><p>${esc(profile.summary)}</p>`;
    case 'mercury': return `<h2>Contact</h2>${contactHTML()}`;
    case 'venus': return `<h2>About</h2>${aboutHTML()}`;
    case 'earth': return `<h2>Experience</h2>${experienceHTML()}`;
    case 'moon': return `<h2>Education and resume</h2>${list(education.map((e) => `${e.degree}, ${e.institution}`))}<p>${ext(asset(contact.resume), 'Download resume (PDF)')}</p>`;
    case 'mars': return `<h2>Projects</h2>${projects.filter((p) => p.featured).map((p) => projectCardHTML(p)).join('')}`;
    case 'belt': return `<h2>More projects</h2>${moreProjectsHTML()}`;
    case 'jupiter': return `<h2>Skills</h2>${skills.map((g) => `<h3>${esc(g.group)}</h3>${list(g.items)}`).join('')}`;
    case 'saturn': return `<h2>Favourite films</h2>${list(favourites.films.map((f) => f.title))}<p>Posters are original illustrations, not official artwork.</p>`;
    case 'uranus': return `<h2>Sports</h2><h3>F1</h3><p>${esc(sports.f1.line)}</p><p>Favourite drivers: ${esc(sports.f1.drivers.map((d) => `${d.name} #${d.number}`).join(', '))}.</p>${list(sports.others.map((s) => `${s.name}: ${s.line}`))}`;
    case 'neptune': return `<h2>Favourite games</h2>${list(favourites.games.map((g) => g.title + (g.note ? ` (${g.note})` : '')))}`;
    case 'pluto': return `<h2>Food and fun facts</h2>${list(favourites.food)}<h3>Facts</h3>${list(favourites.facts)}`;
  }
}

export interface MirrorHandlers {
  onFocusBody(key: BodyKey | null): void;
  onOpen(key: BodyKey): void;
  onBack(): void;
}

export class Mirror {
  readonly root: HTMLElement;
  private readonly nav: HTMLElement;
  private readonly region: HTMLElement;
  private readonly buttons: HTMLButtonElement[];
  private readonly base: string;

  constructor(parent: HTMLElement, base: string, h: MirrorHandlers) {
    this.base = base;
    this.root = document.createElement('div');
    this.root.className = 'mirror';
    this.root.innerHTML = `
      <nav aria-label="Solar system: each planet opens part of my portfolio">
        <ul>${BODIES.map((b) => `<li><button type="button" data-body="${b.key}">${esc(b.name)}: ${esc(b.section)}</button></li>`).join('')}</ul>
      </nav>
      <section class="mirror-content" aria-live="polite" tabindex="-1"></section>`;
    parent.appendChild(this.root);
    this.nav = this.root.querySelector('nav')!;
    this.region = this.root.querySelector('.mirror-content')!;
    this.buttons = [...this.nav.querySelectorAll('button')];
    this.nav.addEventListener('focusin', (e) => {
      const k = (e.target as HTMLElement).dataset.body as BodyKey | undefined;
      if (k) h.onFocusBody(k);
    });
    this.nav.addEventListener('focusout', () => h.onFocusBody(null));
    this.nav.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-body]')?.dataset.body as BodyKey | undefined;
      if (k) { h.onOpen(k); this.region.focus(); }
    });
    this.nav.addEventListener('keydown', (e) => {
      const i = this.buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (i < 0) return;
      const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (step) { e.preventDefault(); this.buttons[(i + step + this.buttons.length) % this.buttons.length]!.focus(); }
    });
    this.region.addEventListener('keydown', (e) => { if (e.key === 'Escape') h.onBack(); });
  }

  /** Arrow keys pressed outside the mirror: step through planets. */
  step(from: BodyKey | null, dir: 1 | -1): void {
    const i = from ? this.buttons.findIndex((b) => b.dataset.body === from) : -1;
    this.buttons[(i + dir + this.buttons.length) % this.buttons.length]!.focus();
  }

  /** The current phase's words (aria-live). */
  show(key: BodyKey | null, phase = 0): void {
    const ph = key ? PHASES[key][phase] : null;
    const html = ph ? ph.sr(this.base) : '';
    if (this.region.innerHTML !== html) this.region.innerHTML = html;
  }

  inNav(el: Element): boolean { return this.nav.contains(el); }

  focusBody(key: BodyKey): void { this.buttons.find((b) => b.dataset.body === key)?.focus(); }

  dispose(): void { this.root.remove(); }
}
