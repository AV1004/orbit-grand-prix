/**
 * Sound, via Howler. OFF by default; the choice is remembered. Sounds are
 * synthesised by scripts/audio.ts (original, no licences).
 *
 *   ambience  deep space drone (loop)
 *   click     taps on planets and buttons
 *   hover     soft blip when a planet lights up
 *   whoosh    a flight between planets
 *
 * Howler (and the files) are only fetched when sound is first switched on.
 */
import type { Howl as HowlType } from 'howler';

const KEY = 'vo.sound';

export class Audio {
  enabled = false;
  private loaded: Promise<void> | null = null;
  private ambience: HowlType | null = null;
  private clickS: HowlType | null = null;
  private hoverS: HowlType | null = null;
  private whooshS: HowlType | null = null;
  private readonly base: string;
  private lastHover = 0;

  constructor(base: string) {
    this.base = base;
    try { this.enabled = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }
  }

  private load(): Promise<void> {
    this.loaded ??= import('howler').then(({ Howl }) => {
      const src = (n: string) => [`${this.base}audio/${n}.wav`];
      this.ambience = new Howl({ src: src('ambience'), loop: true, volume: 0 });
      this.clickS = new Howl({ src: src('click'), volume: 0.3 });
      this.hoverS = new Howl({ src: src('hover'), volume: 0.12 });
      this.whooshS = new Howl({ src: src('whoosh'), volume: 0.35 });
    });
    return this.loaded;
  }

  /** Call from a user gesture (Launch / sound toggle) so browsers allow playback. */
  async setEnabled(on: boolean): Promise<void> {
    this.enabled = on;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage blocked */ }
    if (on) {
      await this.load();
      if (!this.enabled) return;
      if (!this.ambience!.playing()) { this.ambience!.play(); this.ambience!.fade(0, 0.3, 1500); }
    } else {
      this.ambience?.pause();
    }
  }

  click(): void { if (this.enabled) this.clickS?.play(); }

  hover(on: boolean): void {
    if (!on || !this.enabled) return;
    const now = performance.now();
    if (now - this.lastHover < 120) return;
    this.lastHover = now;
    this.hoverS?.play();
  }

  whoosh(): void { if (this.enabled) this.whooshS?.play(); }

  dispose(): void {
    for (const h of [this.ambience, this.clickS, this.hoverS, this.whooshS]) h?.unload();
  }
}
