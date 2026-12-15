/**
 * Every portfolio section as an HTML string, rendered from portfolio.ts.
 * Used twice:
 *   - at build time by vite/prerender.ts, for the 2D "Recruiter mode" page
 *     that is baked into index.html (SEO, no-JS, no-WebGL visitors),
 *   - at runtime by the 3D world's overlay panels.
 * Pure functions, no DOM, so it runs in Node too.
 */
import {
  contact,
  education,
  experience,
  favourites,
  type Project,
  profile,
  projects,
  skills,
  sports,
} from '../content/portfolio.ts';
import { posterSVG } from './posters.ts';

export type SectionId = 'about' | 'experience' | 'projects' | 'skills' | 'shelf' | 'contact';

export const SECTIONS: { id: SectionId; label: string; place: string }[] = [
  { id: 'about', label: 'About', place: 'Venus' },
  { id: 'experience', label: 'Experience', place: 'Earth' },
  { id: 'projects', label: 'Projects', place: 'Mars and the asteroid belt' },
  { id: 'skills', label: 'Skills', place: 'Jupiter' },
  { id: 'shelf', label: 'Favourites', place: 'Saturn, Uranus, Neptune and Pluto' },
  { id: 'contact', label: 'Contact', place: 'Mercury' },
];

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ESC[c]!);
const chips = (items: string[], cls = 'chip'): string =>
  `<ul class="chips">${items.map((t) => `<li class="${cls}">${esc(t)}</li>`).join('')}</ul>`;
const ext = (href: string, label: string, cls = 'btn'): string =>
  `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}<span class="sr-only"> (opens in a new tab)</span></a>`;

/** Public asset path that respects Vite's base URL at runtime (and "/" in the prerender). */
let assetBase = '/';
export function setAssetBase(base: string): void {
  assetBase = base.endsWith('/') ? base : base + '/';
}
const asset = (p: string): string => assetBase + p.replace(/^\//, '');

// ---- About ----------------------------------------------------------------------

export function aboutHTML(): string {
  return `
    <div class="about">
      <img class="about-photo" src="${asset(profile.photo)}" alt="${esc(profile.name)}" width="160" height="160" loading="lazy" decoding="async">
      <div>
        <p class="eyebrow">${esc(profile.role)} · ${esc(profile.location)}</p>
        ${profile.bio.map((p) => `<p>${esc(p)}</p>`).join('')}
        <p class="about-edu"><b>Education:</b> ${education.map((e) => `${esc(e.degree)}, ${esc(e.institution)}`).join('; ')}</p>
        <p class="row-links">${ext(asset(contact.resume), 'Download resume (PDF)', 'btn btn-primary')} ${ext(contact.github, 'GitHub')} ${ext(contact.linkedin, 'LinkedIn')}</p>
      </div>
    </div>`;
}

// ---- Experience: an F1 timing board -----------------------------------------------

export function experienceHTML(): string {
  return `
    <ol class="board">
      ${experience.map((job, i) => `
        <li class="board-row">
          <div class="board-head">
            <span class="board-pos" aria-hidden="true">P${i + 1}</span>
            <div class="board-driver">
              <h3>${esc(job.company)}</h3>
              <p>${esc(job.role)}${job.location ? ` · ${esc(job.location)}` : ''}</p>
            </div>
            <p class="board-time"><time>${esc(job.start)}</time> – <time>${esc(job.end)}</time></p>
          </div>
          ${job.groups.map((g, gi) => `
            <div class="board-sector">
              ${g.label ? `<h4><span class="sector-tag s${(gi % 3) + 1}" aria-hidden="true">S${gi + 1}</span> ${esc(g.label)}</h4>` : ''}
              <ul>${g.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
            </div>`).join('')}
          ${chips(job.stack)}
        </li>`).join('')}
    </ol>`;
}

// ---- Projects -----------------------------------------------------------------------

export const featuredProjects = (): Project[] => projects.filter((p) => p.featured);
export const moreProjects = (): Project[] => projects.filter((p) => !p.featured);

export function projectCardHTML(p: Project, headingLevel = 3): string {
  const h = `h${headingLevel}`;
  const art = p.images[0]
    ? `<img class="card-img" src="${asset(p.images[0])}" alt="Screenshot of ${esc(p.title)}" width="960" height="540" loading="lazy" decoding="async">`
    : `<div class="card-img card-art" data-industry="${esc(p.industry ?? 'Personal')}" aria-hidden="true"><span>${esc(p.industry ?? p.title)}</span></div>`;
  return `
    <article class="card" id="project-${esc(p.id)}">
      ${art}
      <div class="card-body">
        <p class="eyebrow">${p.kind === 'work' ? `Client work · ${esc(p.industry ?? '')}` : 'Personal project'}</p>
        <${h}>${esc(p.title)}</${h}>
        <p class="card-tag">${esc(p.tagline)}</p>
        <p>${esc(p.description)}</p>
        ${p.myRole ? `<p><b>My role:</b> ${esc(p.myRole)}</p>` : ''}
        ${chips(p.tech)}
        ${p.integrations?.length ? `<p class="card-sub">Integrations</p>${chips(p.integrations, 'chip chip-alt')}` : ''}
        ${p.live || p.github ? `<p class="row-links">${p.live ? ext(p.live, 'Live site', 'btn btn-primary') : ''} ${p.github ? ext(p.github, 'Code on GitHub') : ''}</p>` : ''}
      </div>
    </article>`;
}

export function moreProjectsHTML(): string {
  return `
    <ul class="more">
      ${moreProjects().map((p) => `
        <li>
          ${p.images[0] ? `<img src="${asset(p.images[0])}" alt="" width="960" height="540" loading="lazy" decoding="async">` : ''}
          <div>
            <h4>${esc(p.title)}</h4>
            <p>${esc(p.description)}</p>
            <p class="more-tech">${p.tech.map(esc).join(' · ')}</p>
            <p class="row-links">${p.live ? ext(p.live, 'Live', 'link') : ''} ${p.github ? ext(p.github, 'GitHub', 'link') : ''}</p>
          </div>
        </li>`).join('')}
    </ul>`;
}

export function projectsHTML(): string {
  return `
    <div class="cards">${featuredProjects().map((p) => projectCardHTML(p)).join('')}</div>
    <h3 class="sub-heading">More projects</h3>
    ${moreProjectsHTML()}`;
}

// ---- Skills: constellations ---------------------------------------------------------

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lay the items out as stars with a minimum spacing, then join them nearest-neighbour. */
export function constellationSVG(items: string[], seed: number): string {
  const r = rng(seed);
  const W = 320, H = 200;
  const pts: [number, number][] = [];
  for (const _ of items) {
    let best: [number, number] = [W / 2, H / 2], bestD = -1;
    for (let k = 0; k < 30; k++) {
      const c: [number, number] = [30 + r() * (W - 110), 18 + r() * (H - 40)];
      const d = Math.min(...pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])), 999);
      if (d > bestD) { bestD = d; best = c; }
    }
    pts.push(best);
  }
  const order = [0];
  const left = new Set(pts.map((_, i) => i).slice(1));
  while (left.size) {
    const last = pts[order[order.length - 1]!]!;
    let pick = -1, pd = Infinity;
    for (const i of left) {
      const d = Math.hypot(pts[i]![0] - last[0], pts[i]![1] - last[1]);
      if (d < pd) { pd = d; pick = i; }
    }
    order.push(pick);
    left.delete(pick);
  }
  const line = order.map((i, k) => `${k ? 'L' : 'M'}${pts[i]![0].toFixed(1)} ${pts[i]![1].toFixed(1)}`).join(' ');
  return `
    <svg class="constellation" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">
      <path d="${line}" class="c-line"/>
      ${items.map((t, i) => `
        <g class="c-star" style="--d:${(i * 0.08).toFixed(2)}s">
          <circle cx="${pts[i]![0].toFixed(1)}" cy="${pts[i]![1].toFixed(1)}" r="${(2.2 + r() * 1.6).toFixed(2)}"/>
          <text x="${(pts[i]![0] + 6).toFixed(1)}" y="${(pts[i]![1] + 3.5).toFixed(1)}">${esc(t)}</text>
        </g>`).join('')}
    </svg>`;
}

export function skillsHTML(): string {
  return `
    <div class="skills">
      ${skills.map((g, i) => `
        <section class="skill-group" aria-labelledby="skill-${i}">
          <h3 id="skill-${i}">${esc(g.group)}</h3>
          ${constellationSVG(g.items, 31 + i * 17)}
          ${chips(g.items)}
        </section>`).join('')}
    </div>`;
}

// ---- My Shelf ----------------------------------------------------------------------

const THALI_SVG = `
  <svg class="thali" viewBox="0 0 220 220" aria-hidden="true" focusable="false">
    <circle cx="110" cy="110" r="104" fill="#c9c3b8"/><circle cx="110" cy="110" r="94" fill="#ded9d0"/>
    <circle cx="62" cy="70" r="24" fill="#b9b3a8"/><circle cx="62" cy="70" r="20" fill="#f2b632"/>
    <circle cx="110" cy="52" r="24" fill="#b9b3a8"/><circle cx="110" cy="52" r="20" fill="#e8743b"/>
    <circle cx="158" cy="70" r="24" fill="#b9b3a8"/><circle cx="158" cy="70" r="20" fill="#7fae4f"/>
    <circle cx="170" cy="122" r="20" fill="#b9b3a8"/><circle cx="170" cy="122" r="16" fill="#fff6e0"/>
    <ellipse cx="80" cy="140" rx="34" ry="24" fill="#fbf3dc"/><ellipse cx="80" cy="140" rx="22" ry="14" fill="#f4e2b0"/>
    <circle cx="132" cy="168" r="18" fill="#e9c27a"/><circle cx="126" cy="164" r="2" fill="#b98a3c"/><circle cx="137" cy="170" r="2" fill="#b98a3c"/>
    <path d="M118 104 L146 126 L114 134 Z" fill="#d89a3e" stroke="#b9772a" stroke-width="2" stroke-linejoin="round"/>
  </svg>`;

const SAMOSA_SVG = `
  <svg viewBox="0 0 80 70" aria-hidden="true" focusable="false">
    <path d="M40 6 L74 62 L6 62 Z" fill="#e0a548" stroke="#b9772a" stroke-width="4" stroke-linejoin="round"/>
    <path d="M24 50 L40 22 L56 50" fill="none" stroke="#c58a35" stroke-width="2"/>
    <circle cx="33" cy="48" r="2" fill="#a86a20"/><circle cx="47" cy="44" r="2" fill="#a86a20"/>
  </svg>`;

export function shelfHTML(): string {
  const poster = (f: { title: string; note?: string }, svg: string) => `
    <li class="poster">
      ${svg}
      <p class="poster-title">${esc(f.title)}${f.note ? ` <small>(${esc(f.note)})</small>` : ''}</p>
    </li>`;
  return `
    <p class="shelf-intro">Things I love: ${favourites.loves.map(esc).join(', ')}.</p>
    <h3 class="sub-heading">Films</h3>
    <ul class="posters">${favourites.films.map((f, i) => poster(f, posterSVG(f, i))).join('')}</ul>
    <h3 class="sub-heading">Games</h3>
    <ul class="posters">${favourites.games.map((f, i) => poster(f, posterSVG(f, 50 + i))).join('')}</ul>
    <p class="poster-note">Posters are original illustrations made for this site, not official artwork.</p>
    <h3 class="sub-heading">Sports</h3>
    <ul class="sports">
      <li><strong>Formula 1</strong>: ${esc(sports.f1.line)} Drivers I follow: ${sports.f1.drivers.map((d) => esc(`${d.name} (#${d.number})`)).join(', ')}.</li>
      ${sports.others.map((s) => `<li><strong>${esc(s.name)}</strong>: ${esc(s.line)}</li>`).join('')}
    </ul>
    <div class="food">
      ${THALI_SVG}
      <div>
        <h3 class="sub-heading">Food</h3>
        <ul>${favourites.food.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
        <button type="button" class="samosa" data-action="samosa" aria-describedby="samosa-msg">${SAMOSA_SVG}<span>Have a samosa</span></button>
        <p id="samosa-msg" class="samosa-msg" role="status" aria-live="polite"></p>
      </div>
    </div>
    <div class="facts">
      <h3 class="sub-heading">Fun facts: space and F1</h3>
      <ul class="fact-list">${favourites.facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    </div>`;
}

// ---- Contact ---------------------------------------------------------------------

export function contactHTML(): string {
  return `
    <div class="contact">
      <p>Hiring, or have a project in mind? I'd love to hear from you.</p>
      <ul class="contact-list">
        <li><span>Email</span><a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a></li>
        <li><span>Phone</span><a href="${esc(contact.phoneHref)}">${esc(contact.phone)}</a></li>
        <li><span>GitHub</span>${ext(contact.github, 'github.com/AV1004', 'link')}</li>
        <li><span>LinkedIn</span>${ext(contact.linkedin, 'LinkedIn profile', 'link')}</li>
        <li><span>Instagram</span>${ext(contact.instagram, '@valay_andhariya', 'link')}</li>
      </ul>
      <p class="row-links">
        <a class="btn btn-primary" href="mailto:${esc(contact.email)}">Say hello</a>
        ${ext(asset(contact.resume), 'Download resume (PDF)')}
        <button type="button" class="btn btn-launch" data-action="launch"><span aria-hidden="true">🚀</span> Launch</button>
      </p>
    </div>`;
}

export function sectionHTML(id: SectionId): string {
  switch (id) {
    case 'about': return aboutHTML();
    case 'experience': return experienceHTML();
    case 'projects': return projectsHTML();
    case 'skills': return skillsHTML();
    case 'shelf': return shelfHTML();
    case 'contact': return contactHTML();
  }
}

// ---- The whole 2D page ---------------------------------------------------------------

export function recruiterHTML(): string {
  return `
    <header class="r-header">
      <div class="r-wrap r-top">
        <a class="r-brand" href="#top">${esc(profile.name)}</a>
        <nav aria-label="Sections"><ul>${SECTIONS.map((s) => `<li><a href="#${s.id}">${esc(s.label)}</a></li>`).join('')}</ul></nav>
        <button type="button" class="btn btn-primary r-3d" data-action="mode-3d" hidden>Explore the 3D solar system</button>
      </div>
    </header>
    <main class="r-main" id="top">
      <section class="r-hero r-wrap">
        <p class="eyebrow">${esc(profile.location)}</p>
        <h1>${esc(profile.name)}</h1>
        <p class="r-role">${esc(profile.role)}</p>
        <p class="r-tagline">${esc(profile.tagline)}</p>
        <p class="row-links">
          <a class="btn btn-primary" href="mailto:${esc(contact.email)}">Email me</a>
          ${ext(asset(contact.resume), 'Resume (PDF)')} ${ext(contact.github, 'GitHub')} ${ext(contact.linkedin, 'LinkedIn')}
        </p>
      </section>
      ${SECTIONS.map((s) => `
        <section class="r-section r-wrap" id="${s.id}" aria-labelledby="${s.id}-h">
          <h2 id="${s.id}-h">${esc(s.label)}</h2>
          ${sectionHTML(s.id)}
        </section>`).join('')}
    </main>
    <footer class="r-footer r-wrap">
      <p>© ${esc(profile.name)}. Built with Three.js and TypeScript. All art on this site is original.</p>
    </footer>`;
}
