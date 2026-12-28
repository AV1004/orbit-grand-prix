/**
 * Visitor numbers (Vercel Web Analytics): which worlds are opened, how far
 * people get, and which links they follow. Each of those counts as one page
 * view with a short made-up path such as /career. No cookies, no names, no
 * addresses. Nothing is sent from a local copy of the site.
 */
import { inject, pageview } from '@vercel/analytics';

const live = !/^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname);
let on = false, last = '';

function send(path: string): void {
  if (!live) return;
  if (!on) { on = true; inject({ mode: 'production', disableAutoTrack: true }); }
  pageview({ route: path, path });
}

export function visit(path: string): void {
  if (path === last) return;
  last = path;
  send(path);
}

/** A followed link, by its label only (whatever comes after a colon, such as an address, is left out). */
export function followed(label: string): void {
  send(`/link/${label.split(':')[0]!.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`);
}
