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
import { recruiterHTML, setAssetBase } from '../src/ui/sections.ts';

const MODE_SCRIPT = `<script>(function(){var m='3d';try{var q=new URLSearchParams(location.search).get('mode');var s=localStorage.getItem('ogp.mode');m=q==='2d'||q==='3d'?q:s==='2d'?'2d':'3d';}catch(e){}document.documentElement.setAttribute('data-mode',m);})();</script>`;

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
        .replace('<!--mode-->', MODE_SCRIPT)
        .replace('<!--recruiter-->', `<div id="recruiter" class="recruiter">${recruiterHTML()}</div>`);
    },
  };
}
