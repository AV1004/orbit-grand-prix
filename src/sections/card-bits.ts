/**
 * Card content shared by several sections (projects on Mars and in the belt).
 */
import type { Panel } from '../ui/card3d.ts';
import { loadTexture } from '../ui/card3d.ts';
import type { Project } from '../content/portfolio.ts';
import type * as THREE from 'three';

export const eyebrow = (p: Panel, s: string, gap?: number): Panel => p.text(s.toUpperCase(), { size: 11.5, weight: 500, tone: 'accent', letterSpacing: 0.14, gap });
export const title = (p: Panel, s: string, size = 24): Panel => p.text(s, { size, weight: 600, lineHeight: 1.2, gap: 6 });
export const body = (p: Panel, s: string, gap?: number): Panel => p.text(s, { size: 14.5, tone: 'mute', lineHeight: 1.5, gap });
export const bullet = (p: Panel, s: string): Panel => p.text(`•  ${s}`, { size: 14, lineHeight: 1.5, gap: 8 });

const shots = new Map<string, Promise<THREE.Texture>>();
export function shot(base: string, path: string): Promise<THREE.Texture> {
  const url = base + path.replace(/^\//, '');
  let t = shots.get(url);
  if (!t) { t = loadTexture(url); shots.set(url, t); }
  return t;
}

/** Fill a card for one project. `tex` is its screenshot, already loaded. */
export function projectCard(p: Panel, pr: Project, tex: THREE.Texture | null, extra: { label: string; onTap: () => void }[] = []): void {
  eyebrow(p, pr.kind === 'work' ? `Client work · ${pr.industry ?? ''}` : 'Personal project');
  title(p, pr.title, 22);
  if (tex) p.image(tex, 16 / 9, { gap: 14 });
  p.text(pr.tagline, { size: 15, weight: 500, lineHeight: 1.4, gap: 12 });
  body(p, pr.description);
  if (pr.myRole) body(p, `My part: ${pr.myRole}`);
  p.chips(pr.tech, 14);
  if (pr.integrations?.length) { eyebrow(p, 'Integrations', 16); p.chips(pr.integrations, 8); }
  const links = [
    ...(pr.live ? [{ label: 'Live site', href: pr.live, primary: true }] : []),
    ...(pr.github ? [{ label: 'GitHub', href: pr.github }] : []),
  ];
  if (links.length || extra.length) p.buttons([...links, ...extra], 18);
}
