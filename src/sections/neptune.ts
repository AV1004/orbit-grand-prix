/** Neptune → Games. Cartridges with original label art orbit the ice giant. */
import { favourites } from '../content/portfolio.ts';
import { makeReel } from './reel.ts';
import type { SectionFactory } from './types.ts';

const neptune: SectionFactory = (ctx) => makeReel(ctx, { key: 'neptune', items: favourites.games, kind: 'cartridge', eyebrow: 'Favourite games', radius: 1.75, tilt: 0.3, offset: 0 });
export default neptune;
