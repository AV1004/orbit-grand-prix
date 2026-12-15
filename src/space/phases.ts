/**
 * The story, as phases. Each body is a short sequence of phases; each phase
 * has its own camera shot (relative to the body's default shot) and the
 * words the offscreen mirror reads for screen readers. Phase counts follow
 * the content in portfolio.ts, so adding a job or a project adds a phase.
 *
 * Phase 4 builds the 3D scene for each phase; this file only says how many
 * there are, where the camera looks and what a screen reader hears.
 */
import type { BodyKey } from './bodies.ts';
import { contact, education, experience, favourites, profile, projects, signposts, skills, sports, coreStack, loveModels } from '../content/portfolio.ts';
import { contactHTML, esc, projectCardHTML } from '../ui/sections.ts';

export interface Shot {
  /** Turn around the body (rad) from the default sunward view. */
  yaw: number;
  /** Camera elevation (deg). */
  el: number;
  /** Distance multiplier (1 = the body fills a comfortable share of the screen). */
  zoom: number;
}
export interface Phase { shot: Shot; sr: (base: string) => string }

/** Story route; the finale (wormhole) slots in before the end in Phase 4. */
export const ROUTE: BodyKey[] = ['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'belt', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'mercury'];

const list = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
const ext = (href: string, label: string) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}<span class="sr-only"> (opens in a new tab)</span></a>`;

/** A gentle variety of shots so each step feels like a new camera setup. */
const SHOTS: Shot[] = [
  { yaw: 0, el: 18, zoom: 1 },
  { yaw: 0.32, el: 26, zoom: 0.9 },
  { yaw: -0.3, el: 12, zoom: 0.95 },
  { yaw: 0.15, el: 34, zoom: 1.05 },
];
const shotAt = (i: number): Shot => SHOTS[i % SHOTS.length]!;
const make = (srs: ((base: string) => string)[]): Phase[] => srs.map((sr, i) => ({ shot: shotAt(i), sr }));

const jobPhases = experience.flatMap((job) => job.groups.map((g) => (): string =>
  `<h2>${esc(job.company)}</h2><p>${esc(job.role)}${job.location ? `, ${esc(job.location)}` : ''}. <time>${esc(job.start)}</time> to <time>${esc(job.end)}</time>.</p>${g.label ? `<h3>${esc(g.label)}</h3>` : ''}${list(g.highlights)}`));

const featured = projects.filter((p) => p.featured);
const films = favourites.films;

export const PHASES: Record<BodyKey, Phase[]> = {
  sun: make([
    () => `<h2>${esc(profile.name)}</h2><p>${esc(profile.tagline)}</p>`,
    () => `<p>${esc(profile.role)}, ${esc(profile.location)}.</p><p>${esc(profile.summary)}</p>`,
    () => '<p>The ship turns and launches.</p>',
  ]),
  mercury: make([() => `<h2>Contact</h2>${contactHTML()}`]),
  venus: make([
    () => `<h2>About</h2>${profile.bio.map((p) => `<p>${esc(p)}</p>`).join('')}`,
    () => list(signposts.map((s) => `${s.label}: ${s.value}`)),
    () => `<h3>Loves</h3>${list(loveModels.map((l) => l.love))}`,
  ]),
  earth: make(jobPhases),
  moon: make([
    () => '<h2>Education</h2><p>A lander touches down on the Moon.</p>',
    (base) => `${list(education.map((e) => `${e.degree}, ${e.institution}`))}<p>${ext(base + contact.resume.replace(/^\//, ''), 'Download resume (PDF)')}</p>`,
  ]),
  mars: make(featured.map((p) => () => projectCardHTML(p, 2))),
  belt: make([() => `<h2>More projects</h2>${list(projects.filter((p) => !p.featured).map((p) => `${p.title}: ${p.tagline}`))}`]),
  jupiter: make([
    () => `<h2>Skills</h2><h3>Core stack</h3>${list(coreStack)}`,
    ...skills.map((g) => () => `<h3>${esc(g.group)}</h3>${list(g.items)}`),
  ]),
  saturn: make([
    () => `<h2>F1</h2><p>${esc(sports.f1.line)}</p>${list(sports.f1.drivers.map((d) => `${d.name} #${d.number}`))}`,
    ...Array.from({ length: Math.ceil(films.length / 2) }, (_, i) => () => `<h3>Favourite films</h3>${list(films.slice(i * 2, i * 2 + 2).map((f) => f.title))}`),
  ]),
  uranus: make(sports.others.map((s) => () => `<h2>${esc(s.name)}</h2><p>${esc(s.line)}</p>`)),
  neptune: make(favourites.games.map((g) => () => `<h2>${esc(g.title)}</h2>${g.note ? `<p>${esc(g.note)}</p>` : ''}`)),
  pluto: make([
    () => `<h2>Food</h2>${list(favourites.food)}`,
    ...favourites.facts.slice(0, 3).map((f) => () => `<h3>Did you know?</h3><p>${esc(f)}</p>`),
  ]),
};

export const phaseCount = (k: BodyKey): number => PHASES[k].length;
