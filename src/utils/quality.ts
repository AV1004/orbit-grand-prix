/**
 * Quality tiers. Picked once at start-up from a URL override (?quality=low),
 * a remembered choice, or a cheap device heuristic. The FPS watchdog in
 * src/system/app.ts can step down at runtime.
 *
 *            pixel ratio  MSAA  ink normals/depth  shadow map
 *   high     <= 2         4     full size          2048
 *   medium   <= 1.5       0     half size          1024
 *   low      1            0     half size          off
 */
export type Tier = 'high' | 'medium' | 'low';

export interface Quality {
  tier: Tier;
  maxPixelRatio: number;
  msaa: number;
  halfNormals: boolean;
  shadow: number;
}

const PRESETS: Record<Tier, Omit<Quality, 'tier'>> = {
  high: { maxPixelRatio: 2, msaa: 4, halfNormals: false, shadow: 2048 },
  medium: { maxPixelRatio: 1.5, msaa: 0, halfNormals: true, shadow: 1024 },
  low: { maxPixelRatio: 1, msaa: 0, halfNormals: true, shadow: 0 },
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
