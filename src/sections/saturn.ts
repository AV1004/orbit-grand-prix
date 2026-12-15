/** Saturn → Films. Original poster cards ride around the rings like a reel. */
import { favourites } from '../content/portfolio.ts';
import { makeReel } from './reel.ts';
import type { SectionFactory } from './types.ts';

const saturn: SectionFactory = (ctx) => makeReel(ctx, { key: 'saturn', items: favourites.films, kind: 'poster', eyebrow: 'Favourite films', radius: 1.85, tilt: 0.22, offset: 0 });
export default saturn;
