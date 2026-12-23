/**
 * A quiet soundscape per world, synthesised live with Web Audio (nothing to
 * download, nothing to license). Each recipe is a bed of filtered noise that
 * swells slowly, plus small sounds now and then: birds, waves, a radio blip.
 * Only ever runs while sound is switched on.
 */
interface Recipe {
  /** noise bed: filter frequency (Hz), level, swell period (s) and depth 0..1 */
  bed: [freq: number, level: number, period: number, depth: number];
  /** steady hum: frequency and level */
  hum?: [freq: number, level: number];
  /** small sounds: seconds between them, and what to play */
  every: number;
  play: (s: Synth) => void;
}

/** One-shot voices used by the recipes. */
class Synth {
  private readonly ctx: AudioContext;
  private readonly out: AudioNode;
  constructor(ctx: AudioContext, out: AudioNode) { this.ctx = ctx; this.out = out; }

  /** A tone gliding f0 → f1. */
  tone(f0: number, f1: number, dur: number, level: number, delay = 0, type: OscillatorType = 'sine'): void {
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}
const r = (a: number, b: number) => a + Math.random() * (b - a);
const chirp = (s: Synth) => { const f = r(2200, 3400); for (let i = 0, n = 2 + Math.floor(r(0, 3)); i < n; i++) s.tone(f, f * r(1.1, 1.35), 0.09, 0.05, i * 0.13); };
const blips = (s: Synth) => { const f = r(600, 1100); for (let i = 0; i < 3; i++) s.tone(f, f, 0.07, 0.03, i * 0.16, 'square'); };

const WORLDS: Record<string, Recipe> = {
  origin: { bed: [500, 0.05, 9, 0.4], every: 3.5, play: (s) => (Math.random() < 0.7 ? chirp(s) : s.tone(1900, 1880, 0.5, 0.03)) },
  career: { bed: [700, 0.05, 7, 0.6], every: 5, play: (s) => (Math.random() < 0.5 ? chirp(s) : s.tone(180, 120, 0.18, 0.08)) },
  workshop: { bed: [900, 0.05, 6, 0.7], every: 3, play: (s) => { const f = r(300, 520); s.tone(f, f * 0.8, 0.12, 0.06, 0, 'triangle'); s.tone(f, f * 0.8, 0.12, 0.05, 0.22, 'triangle'); } },
  tech: { bed: [220, 0.05, 5, 0.3], hum: [98, 0.03], every: 1.8, play: blips },
  race: { bed: [380, 0.05, 7.85, 0.9], hum: [70, 0.025], every: 7.85, play: (s) => s.tone(420, 130, 1.6, 0.04, 0, 'sawtooth') },
  cinema: { bed: [260, 0.04, 6, 0.3], hum: [60, 0.02], every: 2.2, play: (s) => { const f = [392, 494, 587, 784][Math.floor(r(0, 4))]!; s.tone(f, f, 0.1, 0.025, 0, 'square'); s.tone(f * 1.5, f * 1.5, 0.12, 0.025, 0.11, 'square'); } },
  food: { bed: [3200, 0.018, 3, 0.5], every: 3, play: (s) => { const f = r(1500, 2300); s.tone(f, f * 0.995, 0.6, 0.03); s.tone(f * 2.7, f * 2.68, 0.35, 0.012); } },
  escape: { bed: [620, 0.11, 6, 0.95], every: 6, play: (s) => { s.tone(1500, 1050, 0.3, 0.03); s.tone(1400, 1000, 0.35, 0.03, 0.4); } },
  signal: { bed: [160, 0.05, 11, 0.6], hum: [55, 0.03], every: 2.6, play: (s) => { s.tone(880, 880, 0.12, 0.03); s.tone(880, 880, 0.3, 0.012, 0.35); } },
};

export class Ambient {
  private readonly ctx: AudioContext;
  private stopNow: (() => void) | null = null;
  constructor(ctx: AudioContext) { this.ctx = ctx; }

  /** Cross-fade to a world's soundscape; null (or an unknown id) = silence. */
  set(id: string | null): void {
    this.stopNow?.();
    this.stopNow = null;
    const w = id ? WORLDS[id] : undefined;
    if (!w) return;
    const { ctx } = this, now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, now);
    out.gain.linearRampToValueAtTime(1, now + 1.5);
    out.connect(ctx.destination);
    const n = ctx.sampleRate * 3, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), bed = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    const [freq, level, period, dep] = w.bed;
    src.buffer = buf; src.loop = true;
    lp.type = 'lowpass'; lp.frequency.value = freq;
    bed.gain.value = level * (1 - dep / 2);
    lfo.frequency.value = 1 / period;
    depth.gain.value = (level * dep) / 2;
    lfo.connect(depth).connect(bed.gain);
    src.connect(lp).connect(bed).connect(out);
    const running: AudioScheduledSourceNode[] = [src, lfo];
    if (w.hum) {
      const h = ctx.createOscillator(), hg = ctx.createGain();
      h.frequency.value = w.hum[0]; hg.gain.value = w.hum[1];
      h.connect(hg).connect(out);
      running.push(h);
    }
    for (const s of running) s.start();
    const synth = new Synth(ctx, out);
    let timer = 0;
    const again = () => { timer = window.setTimeout(() => { if (ctx.state === 'running' && !document.hidden) w.play(synth); again(); }, w.every * 1000 * r(0.6, 1.4)); };
    again();
    this.stopNow = () => {
      clearTimeout(timer);
      const t = ctx.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.linearRampToValueAtTime(0, t + 0.8);
      for (const s of running) s.stop(t + 0.9);
      setTimeout(() => out.disconnect(), 1200);
    };
  }
}
