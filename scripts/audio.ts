/**
 * Synthesises the site's sound effects as small WAV files in public/audio/.
 * Everything is generated from maths (oscillators + filtered noise), so the
 * sounds are 100% original and need no licence.
 *
 *   node scripts/audio.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
const out = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'public', 'audio');
mkdirSync(out, { recursive: true });

function wav(name: string, samples: Float32Array): void {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const gain = peak > 0 ? 0.89 / peak : 1;
  samples.forEach((s, i) => buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s * gain)) * 32767), 44 + i * 2));
  writeFileSync(join(out, `${name}.wav`), buf);
  console.log(`  ${name}.wav  ${(buf.length / 1024).toFixed(0)} KB`);
}

/** Deterministic noise. */
function noise(seed = 1): () => number {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 2 ** 31 - 1;
  };
}

/** One-pole low-pass, in place. */
function lowpass(x: Float32Array, cutoff: number): Float32Array {
  const k = 1 - Math.exp((-2 * Math.PI * cutoff) / RATE);
  let y = 0;
  for (let i = 0; i < x.length; i++) x[i] = y += k * (x[i]! - y);
  return x;
}

/** Make a loop seamless by cross-fading its last `fade` seconds into its start. */
function loopify(x: Float32Array, fade: number): Float32Array {
  const n = Math.floor(fade * RATE);
  const y = x.slice(0, x.length - n);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    y[i] = y[i]! * t + x[x.length - n + i]! * (1 - t);
  }
  return y;
}

// Ambience: a deep space drone, a slow chord of low sines over soft filtered noise.
// Whole-cycle frequencies over 8 s, so the loop is seamless.
{
  const sec = 8;
  const len = RATE * sec;
  const x = new Float32Array(len);
  const r = noise(3);
  const air = lowpass(lowpass(Float32Array.from({ length: len }, () => r()), 220), 300);
  for (let i = 0; i < len; i++) {
    const t = i / RATE;
    const swell = 0.6 + 0.4 * Math.sin((2 * Math.PI * t) / sec);
    const chord = Math.sin(2 * Math.PI * 55 * t) * 0.5 + Math.sin(2 * Math.PI * 82.5 * t) * 0.3 * swell
      + Math.sin(2 * Math.PI * 110.125 * t) * 0.12 * (1 - swell * 0.5);
    x[i] = chord * 0.6 + air[i]! * 2.2;
  }
  wav('ambience', loopify(x, 0.5));
}

// UI click: a short soft tick.
{
  const len = Math.floor(RATE * 0.06);
  const x = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / RATE;
    x[i] = Math.sin(2 * Math.PI * 1300 * t) * Math.exp(-t * 90);
  }
  wav('click', x);
}

// Hover: a faint high blip with a little upward glide.
{
  const len = Math.floor(RATE * 0.12);
  const x = new Float32Array(len);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const t = i / RATE;
    ph += (2 * Math.PI * (1800 + t * 3000)) / RATE;
    x[i] = Math.sin(ph) * Math.min(1, t / 0.005) * Math.exp(-t * 40);
  }
  wav('hover', x);
}

// Whoosh: a flight. Noise through a sweeping low-pass, swelling then fading.
{
  const sec = 2.4;
  const len = Math.floor(RATE * sec);
  const x = new Float32Array(len);
  const r = noise(11);
  let y1 = 0, y2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sec / RATE;
    const env = Math.sin(Math.PI * Math.min(1, t * 1.1)) ** 1.6;
    const cutoff = 150 + 1400 * Math.sin(Math.PI * t) ** 2;
    const k = 1 - Math.exp((-2 * Math.PI * cutoff) / RATE);
    y1 += k * (r() - y1);
    y2 += k * (y1 - y2);
    x[i] = y2 * env + Math.sin(2 * Math.PI * (48 + 20 * t) * (i / RATE)) * 0.25 * env;
  }
  wav('whoosh', x);
}
