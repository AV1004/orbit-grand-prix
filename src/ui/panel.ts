/**
 * The overlay panel that shows a portfolio section in the 3D world.
 *
 * Accessibility: role="dialog" + aria-modal, labelled by its heading. Focus
 * moves into the panel on open, Tab/Shift+Tab stay inside (focus trap), Esc
 * or the close button closes it, and focus returns to whatever opened it.
 */
import { SECTIONS, type SectionId, sectionHTML } from './sections.ts';

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

const SAMOSA_LINES = [
  'Crispy, hot, gone in two bites.',
  'One more? Always one more.',
  'Best with green chutney and a cup of chai.',
  'Samosa count today: too many to report.',
];

export class Panel {
  readonly root: HTMLElement;
  private readonly body: HTMLElement;
  private readonly title: HTMLElement;
  private readonly place: HTMLElement;
  private returnFocus: HTMLElement | null = null;
  private samosaCount = 0;
  current: SectionId | null = null;
  /** Called after the panel closes (the app returns the camera, resumes driving). */
  onClose: (() => void) | null = null;
  /** Contact → Launch. */
  onLaunch: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'panel-wrap';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="panel-scrim" data-close></div>
      <section class="panel" role="dialog" aria-modal="true" aria-labelledby="panel-title" tabindex="-1">
        <header class="panel-head">
          <div>
            <p class="panel-place" data-el="place"></p>
            <h2 id="panel-title" data-el="title"></h2>
          </div>
          <button type="button" class="panel-close" data-close aria-label="Close panel">✕</button>
        </header>
        <div class="panel-body" data-el="body"></div>
      </section>`;
    this.body = this.root.querySelector('[data-el="body"]')!;
    this.title = this.root.querySelector('[data-el="title"]')!;
    this.place = this.root.querySelector('[data-el="place"]')!;
    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('keydown', this.onKey);
    parent.appendChild(this.root);
  }

  get isOpen(): boolean {
    return this.current !== null;
  }

  open(id: SectionId, opts: { scrollTo?: string } = {}): void {
    const meta = SECTIONS.find((s) => s.id === id)!;
    if (this.current === null) this.returnFocus = document.activeElement as HTMLElement | null;
    this.current = id;
    this.root.dataset.section = id;
    this.title.textContent = meta.label;
    this.place.textContent = meta.place;
    this.body.innerHTML = sectionHTML(id);
    this.body.scrollTop = 0;
    this.root.hidden = false;
    // Next frame: allow the CSS transition to run, then move focus in.
    requestAnimationFrame(() => {
      this.root.classList.add('open');
      const target = opts.scrollTo ? this.body.querySelector<HTMLElement>(`#${CSS.escape(opts.scrollTo)}`) : null;
      if (target) {
        target.scrollIntoView({ block: 'start' });
        target.classList.add('highlight');
        target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      } else {
        this.root.querySelector<HTMLElement>('.panel')!.focus();
      }
    });
  }

  close(): void {
    if (this.current === null) return;
    this.current = null;
    this.root.classList.remove('open');
    this.root.hidden = true;
    this.body.innerHTML = '';
    this.onClose?.(); // first: the app un-hides the HUD, so focus can return to it
    this.returnFocus?.focus?.();
    this.returnFocus = null;
  }

  private readonly onClick = (e: MouseEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-close]')) return this.close();
    const action = t.closest<HTMLElement>('[data-action]')?.dataset.action;
    if (action === 'launch') {
      this.close();
      this.onLaunch?.();
    } else if (action === 'samosa') {
      const msg = this.body.querySelector('.samosa-msg');
      if (msg) msg.textContent = SAMOSA_LINES[this.samosaCount++ % SAMOSA_LINES.length]!;
    }
  };

  private readonly onKey = (e: KeyboardEvent) => {
    e.stopPropagation(); // typing / tabbing in the panel never drives the car
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = [...this.root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0]!, last = items[items.length - 1]!;
    if (e.shiftKey && (document.activeElement === first || document.activeElement === this.root.querySelector('.panel'))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
}
