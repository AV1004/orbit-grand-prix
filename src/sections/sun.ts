/** Sun → Home. The name and role sit in the corona at the overview; up close, a short hello. */
import { profile, contact } from '../content/portfolio.ts';
import { makeSection } from './common.ts';
import { body, eyebrow, title } from './card-bits.ts';
import type { SectionFactory } from './types.ts';

const sun: SectionFactory = (ctx) => makeSection(ctx, {
  card(host) {
    return host.show((p) => {
      eyebrow(p, `${profile.role} · ${profile.location}`);
      title(p, profile.name, 30);
      p.text(profile.tagline, { size: 16, lineHeight: 1.45, gap: 12 });
      body(p, 'Every planet here holds a part of my story. Fly to one to open it; Esc or the back button returns you to the whole system.', 14);
      p.buttons([
        { label: 'Say hello', href: `mailto:${contact.email}`, primary: true },
        { label: 'Résumé (PDF)', href: ctx.base + contact.resume.replace(/^\//, ''), download: true },
      ], 18);
    });
  },
});
export default sun;
