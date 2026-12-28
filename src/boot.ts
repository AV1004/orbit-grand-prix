/**
 * Tiny entry point. index.html already contains the full 2D "Recruiter mode"
 * page (prerendered from portfolio.ts) and an inline script that picked a
 * mode before first paint. Here we confirm that choice:
 *
 *   ?mode=2d / ?mode=3d          explicit, shareable
 *   localStorage 'vo.mode'      the visitor's last choice
 *   otherwise                    3D, unless the device looks too weak
 *
 * The 3D world is lazy-loaded, so three.js is never downloaded in 2D mode.
 */
import './style.css';
import { followed, visit } from './utils/stats.ts';

type Mode = '2d' | '3d';
interface WorldHandle { dispose(): void }

const KEY = 'vo.mode';
const root = document.documentElement;
const app = document.getElementById('app')!;
const recruiter = document.getElementById('recruiter');
const params = new URLSearchParams(location.search);

function stored(): Mode | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === '2d' || v === '3d' ? v : null;
  } catch {
    return null;
  }
}

function hasWebGL2(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

/** Why this device should get the 2D page by default (null = it can try 3D). */
function weakReason(): string | null {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return 'Data Saver is on';
  if ((nav.deviceMemory ?? 8) < 4 || (nav.hardwareConcurrency ?? 8) < 4) return 'this device may struggle with 3D';
  return null;
}

const webgl = hasWebGL2();
const asked = params.get('mode');
const explicit3d = asked === '3d' || (asked !== '2d' && stored() === '3d');
let world: WorldHandle | null = null;
let starting = false;

function setMode(mode: Mode, remember: boolean): void {
  root.setAttribute('data-mode', mode);
  if (remember) {
    try { localStorage.setItem(KEY, mode); } catch { /* storage blocked */ }
  }
  // Keep a ?mode= link truthful after switching.
  if (params.has('mode') && params.get('mode') !== mode) {
    params.set('mode', mode);
    history.replaceState(null, '', `${location.pathname}?${params}${location.hash}`);
  }
}

function notice(text: string): void {
  if (!recruiter) return;
  let el = recruiter.querySelector<HTMLElement>('.r-notice');
  if (!el) {
    el = document.createElement('p');
    el.className = 'r-notice';
    el.setAttribute('role', 'status');
    recruiter.prepend(el);
  }
  el.textContent = text;
}

function to2D(remember: boolean, why?: string): void {
  world?.dispose();
  world = null;
  app.replaceChildren();
  setMode('2d', remember);
  visit('/simple');
  window.scrollTo(0, 0);
  if (why) notice(`Showing the simple version because ${why}.${webgl ? ' You can still try the 3D world with the button above.' : ''}`);
}

async function to3D(remember: boolean): Promise<void> {
  if (starting || world) return;
  starting = true;
  setMode('3d', remember);
  try {
    const { startWorld } = await import('./system/app.ts');
    world = await startWorld(app, {
      onRecruiterMode: () => to2D(true),
      onSlow: () => {
        if (!explicit3d) to2D(false, 'the 3D world was running slowly on this device');
      },
    });
  } catch (err) {
    console.error(err);
    to2D(false, 'the 3D world failed to load');
  } finally {
    starting = false;
  }
}

// ---- 2D page interactions -----------------------------------------------------------

const SAMOSA_LINES = ['Crispy, hot, gone in two bites.', 'One more? Always one more.', 'Best with green chutney and a cup of chai.'];
let samosas = 0;
recruiter?.addEventListener('click', (e) => {
  const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
  if (link && !link.hash) followed(link.protocol === 'mailto:' ? 'email' : link.protocol === 'tel:' ? 'phone' : link.pathname.endsWith('.pdf') ? 'resume' : link.hostname.replace(/^www\.|\.vercel\.app$/g, '') + (link.hostname === 'github.com' ? link.pathname.replace(/^\/[^/]*/, '') : ''));
  const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'mode-3d') void to3D(true);
  else if (action === 'samosa') {
    const msg = recruiter.querySelector('.samosa-msg');
    if (msg) msg.textContent = SAMOSA_LINES[samosas++ % SAMOSA_LINES.length]!;
  } else if (action === 'launch') {
    btn.classList.remove('launching');
    void btn.offsetWidth; // restart the CSS animation
    btn.classList.add('launching');
  }
});
if (webgl) recruiter?.querySelectorAll<HTMLElement>('[data-action="mode-3d"]').forEach((b) => (b.hidden = false));

// ---- decide ---------------------------------------------------------------------

if (!webgl) to2D(false, "your browser can't show WebGL 2");
else if (asked === '2d' || (asked !== '3d' && stored() === '2d')) to2D(false);
else {
  const weak = explicit3d ? null : weakReason();
  if (weak) to2D(false, weak);
  else void to3D(false);
}
