/**
 * Bakes the 2D "Recruiter mode" portfolio into index.html at build (and dev)
 * time, from src/content/portfolio.ts. Crawlers, no-JS and no-WebGL visitors
 * get real, accessible HTML; the 3D world is an upgrade loaded by boot.ts.
 *
 * Also adds a tiny inline script that picks the mode before first paint, so
 * 3D visitors never see the 2D page flash (and 2D visitors never see a blank
 * canvas).
 */
import type { Plugin } from 'vite';
import { contact, profile, site } from '../src/content/portfolio.ts';
import { esc, recruiterHTML, setAssetBase } from '../src/ui/sections.ts';

/** SEO + social tags, from portfolio.ts. Absolute URLs once site.url is set. */
function headTags(base: string): string {
  const abs = (p: string) => (site.url ? new URL(p.replace(/^\//, ''), site.url.endsWith('/') ? site.url : site.url + '/').href : base + p.replace(/^\//, ''));
  const title = `${profile.name} · ${profile.role}`;
  const desc = profile.tagline.replace(/\.$/, '') + `. Based in ${profile.location}.`;
  const person = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profile.name,
    jobTitle: profile.role,
    address: { '@type': 'PostalAddress', addressLocality: 'Ahmedabad', addressRegion: 'Gujarat', addressCountry: 'IN' },
    email: `mailto:${contact.email}`,
    sameAs: [contact.github, contact.linkedin, contact.instagram],
    ...(site.url ? { url: site.url } : {}),
  };
  return [
    `<meta name="description" content="${esc(desc)}" />`,
    site.url ? `<link rel="canonical" href="${esc(site.url)}" />` : '',
    `<link rel="icon" href="${base}favicon.svg" type="image/svg+xml" />`,
    `<link rel="apple-touch-icon" href="${base}apple-touch-icon.png" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(desc)}" />`,
    `<meta property="og:image" content="${esc(abs('og-image.jpg'))}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="A stylised solar system: the Sun, banded Jupiter and ringed Saturn on black space, with the name Valay Andhariya." />`,
    site.url ? `<meta property="og:url" content="${esc(site.url)}" />` : '',
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(desc)}" />`,
    `<meta name="twitter:image" content="${esc(abs('og-image.jpg'))}" />`,
    `<script type="application/ld+json">${JSON.stringify(person).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean).join('\n    ');
}

const MODE_SCRIPT = `<script>(function(){var m='3d';try{var q=new URLSearchParams(location.search).get('mode');var s=localStorage.getItem('vo.mode');m=q==='2d'||q==='3d'?q:s==='2d'?'2d':'3d';}catch(e){}document.documentElement.setAttribute('data-mode',m);var t='real';try{t=localStorage.getItem('vo.theme')==='holo'?'holo':'real';}catch(e){}document.documentElement.setAttribute('data-theme',t);})();</script>`;

export function prerender(): Plugin {
  let base = '/';
  return {
    name: 'ogp-prerender',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml(html) {
      setAssetBase(base);
      return html
        .replace('<!--mode-->', `${headTags(base)}\n    ${MODE_SCRIPT}`)
        .replace('<!--recruiter-->', `<div id="recruiter" class="recruiter">${recruiterHTML()}</div>`);
    },
  };
}
