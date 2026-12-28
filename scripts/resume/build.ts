/**
 * Builds public/Valay_Andhariya_Resume.pdf from src/content/portfolio.ts,
 * so the resume and the site can never disagree.
 *
 *   node scripts/resume/build.ts            (Node >= 23.6 runs .ts directly)
 *
 * Layout mirrors the original LaTeX resume: centred header, OBJECTIVE,
 * TECHNICAL SKILLS, EXPERIENCE, PROJECTS, EDUCATION.
 *
 * PDF printing uses a local headless Chromium (Playwright's cache) or
 * $CHROME_PATH. Vercel doesn't need this: the PDF is committed to public/.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  contact,
  education,
  experience,
  profile,
  projects,
  site,
  skills,
} from '../../src/content/portfolio.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const outPdf = join(root, 'public', 'Valay_Andhariya_Resume.pdf');

// ---- guard: never ship a resume with TODOs --------------------------------
const content = JSON.stringify({ profile, contact, experience, education, skills, projects });
const todos = content.match(/TODO:[^"]*/g);
if (todos) {
  console.error('Resume has unresolved TODOs:\n  ' + todos.join('\n  '));
  process.exit(1);
}

// ---- HTML -------------------------------------------------------------------
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const link = (href: string, text: string) => `<a href="${esc(href)}">${esc(text)}</a>`;

// Resume shows the skill groups recruiters scan first; the rest are folded in.
const resumeSkills: { label: string; groups: string[] }[] = [
  { label: 'Frontend', groups: ['Frontend'] },
  { label: 'Backend', groups: ['Backend'] },
  { label: 'Databases', groups: ['Data & messaging'] },
  { label: 'Cloud', groups: ['Cloud & DevOps'] },
  { label: 'Integrations', groups: ['Payments & fintech', 'Healthcare', 'Messaging & maps'] },
  { label: 'AI', groups: ['AI'] },
];
const skillRows = resumeSkills
  .map(({ label, groups }) => {
    const items = skills.filter((g) => groups.includes(g.group)).flatMap((g) => g.items);
    return `<tr><th>${esc(label)}</th><td>${esc(items.join(', '))}</td></tr>`;
  })
  .join('');

const expHtml = experience
  .map(
    (e) => `
  <div class="entry">
    <div class="row"><strong>${esc(e.role)}</strong><span>${esc(e.start)} – ${esc(e.end)}</span></div>
    <div class="row"><span>${esc(e.company)}</span><em>${esc(e.location ?? '')}</em></div>
    ${e.groups
      .map(
        (g) => `${g.label ? `<div class="sub">${esc(g.label)}</div>` : ''}
    <ul>${g.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`,
      )
      .join('')}
  </div>`,
  )
  .join('');

// One page: the site itself is the "Portfolio" link in the header, so it isn't listed again.
const notListed = ['cherry-fields', 'heliosphere'];
const resumeProjects = projects.filter((p) => p.kind === 'personal' && p.featured && !notListed.includes(p.id));
const projHtml = resumeProjects
  .map(
    (p) => `
  <div class="entry">
    <div class="row"><span><strong>${esc(p.title)}</strong>
      ${p.live ? link(p.live, '(Live)') : ''} ${p.github ? link(p.github, '(Code)') : ''}</span></div>
    <ul><li>${esc(p.description)} <em>Tech:</em> ${esc(p.tech.join(', '))}.</li></ul>
  </div>`,
  )
  .join('');

const contactBits = [
  esc(contact.phone),
  esc(profile.location.replace(', India', '')),
].join(' ⋄ ');
const linkBits = [
  link(`mailto:${contact.email}`, contact.email),
  link(contact.linkedin, 'LinkedIn'),
  link(contact.github, 'GitHub'),
  ...(site.url ? [link(site.url, 'Portfolio')] : []),
].join(' ⋄ ');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(profile.name)}: Resume</title>
<style>
  @page { size: A4; margin: 7mm 10mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Latin Modern Roman', 'CMU Serif', 'Liberation Serif', 'Times New Roman', serif;
         font-size: 8.5pt; line-height: 1.14; color: #111; margin: 0; }
  a { color: #1a3fd6; text-decoration: none; }
  h1 { text-align: center; font-size: 18pt; letter-spacing: .06em; margin: 0 0 2pt; }
  .contact { text-align: center; margin: 0 0 1pt; }
  h2 { font-size: 10.4pt; letter-spacing: .04em; margin: 5pt 0 2pt; padding-bottom: 1pt;
       border-bottom: .7pt solid #111; }
  p { margin: 0; text-align: justify; }
  table { border-collapse: collapse; }
  th { text-align: left; vertical-align: top; padding: 0 8pt 1pt 0; white-space: nowrap; }
  td { padding: 0 0 1pt; }
  .entry { margin-bottom: 3pt; break-inside: avoid; }
  .row { display: flex; justify-content: space-between; gap: 12pt; }
  .sub { font-style: italic; font-weight: 600; margin: 2pt 0 0; }
  ul { margin: 1pt 0 0; padding-left: 14pt; }
  li { margin: 0 0 .3pt; }
</style></head><body>
  <h1>${esc(profile.name.toUpperCase())}</h1>
  <div class="contact">${contactBits}</div>
  <div class="contact">${linkBits}</div>

  <h2>OBJECTIVE</h2>
  <p>${esc(profile.summary)}</p>

  <h2>TECHNICAL SKILLS</h2>
  <table>${skillRows}</table>

  <h2>EXPERIENCE</h2>
  ${expHtml}

  <h2>PROJECTS</h2>
  ${projHtml}

  <h2>EDUCATION</h2>
  ${education
    .map((ed) => `<div class="row"><strong>${esc(ed.degree)}</strong><span>${esc(ed.institution)}, ${esc(ed.year)}</span></div>`)
    .join('')}
</body></html>`;

// ---- print ------------------------------------------------------------------
function findChrome(): string {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(cache)) {
    const shells = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
    for (const d of shells) {
      const bin = join(cache, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
      if (existsSync(bin)) return bin;
    }
  }
  throw new Error('No headless Chromium found. Set CHROME_PATH or run `npx playwright install chromium-headless-shell`.');
}

const htmlPath = join(tmpdir(), `resume-${process.pid}.html`);
writeFileSync(htmlPath, html);
mkdirSync(dirname(outPdf), { recursive: true });
execFileSync(findChrome(), [
  '--headless',
  '--no-sandbox',
  '--disable-gpu',
  '--no-pdf-header-footer',
  `--print-to-pdf=${outPdf}`,
  `file://${htmlPath}`,
], { stdio: 'ignore' });
console.log(`Resume written: ${outPdf}`);
