/**
 * Build guard: fails if any content value still starts with "TODO:".
 * portfolio.ts marks missing info that way; nothing may ship with one.
 *
 *   node scripts/check-todos.ts      (runs first in `npm run build`)
 */
import * as content from '../src/content/portfolio.ts';

const found: string[] = [];
const walk = (v: unknown, path: string): void => {
  if (typeof v === 'string') {
    if (v.includes('TODO:')) found.push(`${path}: ${v}`);
  } else if (Array.isArray(v)) {
    v.forEach((x, i) => walk(x, `${path}[${i}]`));
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
  }
};
for (const [name, value] of Object.entries(content)) walk(value, name);

if (found.length) {
  console.error(`✗ ${found.length} unresolved TODO(s) in src/content/portfolio.ts:\n  ${found.join('\n  ')}`);
  process.exit(1);
}
console.log('✓ no TODOs in content');
