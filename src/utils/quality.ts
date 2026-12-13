/**
 * Quality tiers. Picked once at start-up from a URL override, a remembered
 * choice, or a cheap device heuristic. The FPS watchdog in app.ts can step
 * down at runtime (post-processing off, then a lower pixel ratio).
 *
 *            pixel ratio  planet  shadows        post  grass  small rocks
 *   high     ≤ 2          56      2048, soft     yes   100%   100%
 *   medium   ≤ 1.5        48      1024           yes    60%    70%
 *   low      1            36      1024, hard     no      0%    40%
 *
 * Trees and big rocks are the same on every tier, because they are also
 * physics obstacles: an invisible tree you crash into would be a bug.
 */
export type Tier = 'high' | 'medium' | 'low';

export interface Quality {
  tier: Tier;
  maxPixelRatio: number;
  planetDetail: number;
  shadowMapSize: number;
  softShadows: boolean;
  post: boolean;
  msaa: number;
  grassDensity: number;
  pebbleDensity: number;
}

const PRESETS: Record<Tier, Omit<Quality, 'tier'>> = {
  high: { maxPixelRatio: 2, planetDetail: 56, shadowMapSize: 2048, softShadows: true, post: true, msaa: 4, grassDensity: 1, pebbleDensity: 1 },
  medium: { maxPixelRatio: 1.5, planetDetail: 48, shadowMapSize: 1024, softShadows: false, post: true, msaa: 0, grassDensity: 0.6, pebbleDensity: 0.7 },
  low: { maxPixelRatio: 1, planetDetail: 36, shadowMapSize: 1024, softShadows: false, post: false, msaa: 0, grassDensity: 0, pebbleDensity: 0.4 },
};

const KEY = 'ogp.quality';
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
