/**
 * Quality tiers. Picked once at start-up from a URL override (?quality=low),
 * a remembered choice, or a cheap device heuristic. The FPS watchdog in
 * src/space/app.ts can step down at runtime (bloom off, pixel ratio 1).
 *
 *            pixel ratio  bloom  MSAA  planet detail  belt rocks  stars
 *   high     ≤ 2          yes    4     100%           2200        7000
 *   medium   ≤ 1.5        yes    0      80%           1500        7000
 *   low      1            no     0      60%            900        3500
 */
export type Tier = 'high' | 'medium' | 'low';

export interface Quality {
  tier: Tier;
  maxPixelRatio: number;
  post: boolean;
  msaa: number;
}

const PRESETS: Record<Tier, Omit<Quality, 'tier'>> = {
  high: { maxPixelRatio: 2, post: true, msaa: 4 },
  medium: { maxPixelRatio: 1.5, post: true, msaa: 0 },
  low: { maxPixelRatio: 1, post: false, msaa: 0 },
};

const KEY = 'vo.quality';
const isTier = (v: string | null): v is Tier => v === 'high' || v === 'medium' || v === 'low';

export function detectTier(): Tier {
  const param = new URLSearchParams(location.search).get('quality');
  if (isTier(param)) return param;
  try {
    const saved = localStorage.getItem(KEY);
    if (isTier(saved)) return saved;
  } catch { /* storage blocked */ }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 4;
  const memory = nav.deviceMemory ?? 8;
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (memory < 4 || cores < 4) return 'low';
  if (coarse || memory < 8 || cores < 8) return 'medium';
  return 'high';
}

export function qualityFor(tier: Tier): Quality {
  return { tier, ...PRESETS[tier] };
}

export function rememberTier(tier: Tier): void {
  try { localStorage.setItem(KEY, tier); } catch { /* storage blocked */ }
}
