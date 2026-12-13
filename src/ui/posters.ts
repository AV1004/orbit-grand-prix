/**
 * ORIGINAL illustrated posters for the "My Shelf" section. Each is a small,
 * abstract SVG composition drawn from the `motif` and `palette` written in
 * portfolio.ts: no official art, logos, characters or costumes. Titles are
 * shown as plain text next to the poster, never drawn in a franchise style.
 *
 * Pure string output (no DOM), so the 2D prerender can use it in Node.
 */
import type { Favourite } from '../content/portfolio.ts';

type Pal = [string, string, string];
type Draw = (p: Pal, seed: number) => string;

/** Tiny deterministic random, so posters look the same on every visit. */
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

const stars = (seed: number, n: number, color: string, maxY = 300): string => {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    out += `<circle cx="${(r() * 200).toFixed(1)}" cy="${(r() * maxY).toFixed(1)}" r="${(0.4 + r() * 0.9).toFixed(2)}" fill="${color}" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`;
  }
  return out;
};

const skyline = (seed: number, base: number, color: string): string => {
  const r = rng(seed);
  let x = 0, d = `M0 300 L0 ${base}`;
  while (x < 200) {
    const w = 12 + r() * 22, h = base - 20 - r() * 70;
    d += ` L${x.toFixed(1)} ${h.toFixed(1)} L${(x + w).toFixed(1)} ${h.toFixed(1)}`;
    x += w;
    d += ` L${x.toFixed(1)} ${base}`;
  }
  return `<path d="${d} L200 300 Z" fill="${color}"/>`;
};

/** Motif keyword → drawing. Matched against the motif text in portfolio.ts. */
const DRAWINGS: [RegExp, Draw][] = [
  [/ring around a black disc/, ([bg, gold, pale], s) => `
    <rect width="200" height="300" fill="${bg}"/>${stars(s, 60, pale)}
    <ellipse cx="100" cy="130" rx="78" ry="16" fill="none" stroke="${gold}" stroke-width="5" opacity=".9"/>
    <circle cx="100" cy="130" r="44" fill="#000"/>
    <path d="M22 130 A78 16 0 0 0 178 130" fill="none" stroke="${gold}" stroke-width="5"/>
    <circle cx="100" cy="130" r="47" fill="none" stroke="${gold}" stroke-width="2" opacity=".6"/>
    <g transform="translate(150 232) rotate(25)"><rect x="-10" y="-2" width="20" height="4" fill="${pale}"/><rect x="-2" y="-10" width="4" height="20" fill="${pale}"/></g>`],
  [/amber star/, ([bg, amber, teal], s) => `
    <rect width="200" height="300" fill="${bg}"/>${stars(s, 40, '#fff')}
    <circle cx="120" cy="110" r="54" fill="${amber}" opacity=".25"/><circle cx="120" cy="110" r="32" fill="${amber}"/>
    <path d="M0 250 Q100 220 200 250 L200 300 L0 300 Z" fill="#2b2420"/>
    <rect x="58" y="212" width="8" height="22" rx="4" fill="#d9d2c7"/><circle cx="62" cy="207" r="6" fill="#d9d2c7"/>
    <path d="M92 236 l8 -12 l8 12 l-4 0 l0 6 l-8 0 l0 -6 Z" fill="${teal}"/>`],
  [/web lines between city rooftops/, ([bg, red, pale], s) => `
    <rect width="200" height="300" fill="${bg}"/><rect width="200" height="150" fill="${red}" opacity=".25"/>
    ${skyline(s, 240, '#0b0f20')}
    ${[0, 1, 2, 3, 4].map((i) => `<path d="M100 60 L${-20 + i * 60} 300" stroke="${pale}" stroke-width=".8" opacity=".55"/>`).join('')}
    ${[1, 2, 3].map((i) => `<path d="M${100 - i * 22} ${60 + i * 50} Q100 ${70 + i * 52} ${100 + i * 22} ${60 + i * 50}" stroke="${pale}" stroke-width=".8" fill="none" opacity=".55"/>`).join('')}
    <circle cx="100" cy="60" r="4" fill="${red}"/>`],
  [/glowing circular core/, ([bg, red, gold]) => `
    <rect width="200" height="300" fill="${bg}"/>
    ${[0, 1, 2, 3].map((i) => `<rect x="${10 + (i % 2) * 92}" y="${40 + Math.floor(i / 2) * 120}" width="88" height="112" rx="6" fill="${i % 3 ? gold : red}" opacity=".85"/>`).join('')}
    ${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${22 + i * 31}" cy="152" r="2.5" fill="${bg}"/>`).join('')}
    <circle cx="100" cy="150" r="36" fill="#7fe8ff" opacity=".25"/><circle cx="100" cy="150" r="22" fill="#bff6ff"/><circle cx="100" cy="150" r="10" fill="#fff"/>`],
  [/six lights in a circle/, ([bg, blue, gold], s) => `
    <rect width="200" height="300" fill="${bg}"/>${stars(s, 50, '#fff')}
    <path d="M96 40 L104 40 L112 150 L100 260 L88 150 Z" fill="${blue}" opacity=".7"/>
    ${[0, 1, 2, 3, 4, 5].map((i) => {
      const a = (i / 6) * Math.PI * 2;
      return `<circle cx="${(100 + Math.cos(a) * 62).toFixed(1)}" cy="${(150 + Math.sin(a) * 62).toFixed(1)}" r="9" fill="${i % 2 ? gold : '#fff'}"/>`;
    }).join('')}`],
  [/floating city chunk/, ([bg, steel, red], s) => `
    <rect width="200" height="300" fill="${bg}"/>${stars(s, 30, steel)}
    <path d="M30 150 L170 150 L130 220 L70 220 Z" fill="#3a3f47"/>
    ${skyline(s, 150, steel).replace('M0 300', 'M30 150').replace(/L200 300 Z/, 'L170 150 Z')}
    ${[0, 1, 2].map((i) => `<path d="M${40 + i * 50} 70 l12 -20 l12 20 l-6 0 l0 16 l-12 0 l0 -16 Z" fill="none" stroke="${red}" stroke-width="1.5" opacity=".8"/>`).join('')}
    <path d="M80 220 L100 280 L120 220" fill="${steel}" opacity=".3"/>`],
  [/split poster/, ([blue, red, pale]) => `
    <path d="M0 0 L120 0 L80 300 L0 300 Z" fill="${blue}"/><path d="M120 0 L200 0 L200 300 L80 300 Z" fill="${red}"/>
    <path d="M120 0 L108 80 L118 120 L95 200 L104 240 L80 300" stroke="${pale}" stroke-width="4" fill="none"/>
    <circle cx="50" cy="150" r="22" fill="none" stroke="${pale}" stroke-width="5"/><rect x="134" y="130" width="40" height="40" fill="none" stroke="${pale}" stroke-width="5"/>`],
  [/stylised X of light/, ([bg, gold, blue]) => `
    <rect width="200" height="300" fill="${bg}"/>
    <path d="M40 50 L160 210 M160 50 L40 210" stroke="${gold}" stroke-width="14" stroke-linecap="round"/>
    <path d="M40 50 L160 210 M160 50 L40 210" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>
    <path d="M20 300 L20 255 L60 255 L60 240 L100 222 L140 240 L140 255 L180 255 L180 300 Z" fill="${blue}"/>
    ${[0, 1, 2, 3].map((i) => `<rect x="${32 + i * 40}" y="266" width="12" height="16" fill="${gold}" opacity=".8"/>`).join('')}`],
  [/snowy ridge/, ([bg, snow, green]) => `
    <rect width="200" height="300" fill="${snow}" opacity=".35"/><rect width="200" height="300" fill="${bg}" opacity=".55"/>
    <path d="M0 230 L60 90 L95 150 L130 60 L200 200 L200 300 L0 300 Z" fill="${snow}"/>
    <path d="M60 90 L75 125 L95 150 M130 60 L150 105" stroke="${bg}" stroke-width="3" fill="none" opacity=".6"/>
    <path d="M0 270 L200 250 L200 300 L0 300 Z" fill="${green}"/>
    <path d="M118 120 l6 -18 l4 0 l-4 18 Z" fill="${bg}"/>`],
  [/sepia field/, ([bg, sepia, pale], s) => `
    <rect width="200" height="300" fill="${sepia}"/><rect y="190" width="200" height="110" fill="${bg}" opacity=".7"/>
    <rect x="40" y="170" width="6" height="70" fill="${bg}"/><rect x="20" y="190" width="150" height="4" fill="${bg}"/><rect x="140" y="175" width="6" height="65" fill="${bg}"/>
    <path d="M30 170 Q43 150 56 170 Z" fill="#4a4a3a"/>
    ${[0, 1].map((i) => { const r = rng(s + i); return `<path d="M${40 + i * 80 + r() * 10} ${60 + i * 25} l20 0 m-10 -6 l0 12" stroke="${bg}" stroke-width="3"/>`; }).join('')}
    <rect width="200" height="300" fill="${pale}" opacity=".12"/>`],
  [/tail-light streaks/, ([bg, amber, blue], s) => `
    <rect width="200" height="300" fill="${bg}"/>${skyline(s, 150, '#1a1d24')}
    <path d="M0 300 L80 150 L120 150 L200 300 Z" fill="#16181d"/>
    ${[0, 1, 2, 3, 4].map((i) => `<path d="M${84 + i * 2} 155 L${10 + i * 18} 300" stroke="${amber}" stroke-width="${1 + i * 0.4}" opacity=".7"/>`).join('')}
    ${[0, 1, 2].map((i) => `<path d="M${112 - i * 2} 155 L${190 - i * 20} 300" stroke="#ff3b3b" stroke-width="1.6" opacity=".6"/>`).join('')}
    <circle cx="40" cy="120" r="40" fill="${blue}" opacity=".25"/><circle cx="160" cy="110" r="40" fill="#ff3b3b" opacity=".18"/>`],
  [/sunflower/, ([green, yellow, lawn]) => `
    <rect width="200" height="300" fill="#ffb867"/><rect y="170" width="200" height="130" fill="${green}"/>
    ${[0, 1, 2, 3, 4].flatMap((r) => [0, 1, 2, 3, 4].map((c) => `<rect x="${c * 40 + 2}" y="${176 + r * 25}" width="36" height="21" rx="3" fill="${(r + c) % 2 ? lawn : green}" opacity=".9"/>`)).join('')}
    <rect x="97" y="110" width="6" height="80" fill="#3f7a2a"/>
    ${[...Array(12)].map((_, i) => { const a = (i / 12) * Math.PI * 2; return `<ellipse cx="${(100 + Math.cos(a) * 22).toFixed(1)}" cy="${(90 + Math.sin(a) * 22).toFixed(1)}" rx="11" ry="6" transform="rotate(${(a * 180) / Math.PI} ${(100 + Math.cos(a) * 22).toFixed(1)} ${(90 + Math.sin(a) * 22).toFixed(1)})" fill="${yellow}"/>`; }).join('')}
    <circle cx="100" cy="90" r="15" fill="#6b4a1f"/><circle cx="95" cy="87" r="2" fill="#000"/><circle cx="105" cy="87" r="2" fill="#000"/><path d="M94 94 Q100 99 106 94" stroke="#000" stroke-width="1.5" fill="none"/>`],
];

const fallback: Draw = ([a, b, c], s) => `
  <rect width="200" height="300" fill="${a}"/>${stars(s, 30, c)}
  <circle cx="100" cy="130" r="50" fill="${b}"/>`;

export function posterSVG(fav: Favourite, index: number): string {
  const draw = DRAWINGS.find(([re]) => re.test(fav.motif))?.[1] ?? fallback;
  return `<svg class="poster-art" viewBox="0 0 200 300" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">${draw(fav.palette, 1000 + index * 77)}</svg>`;
}
