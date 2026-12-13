/**
 * Synthesises the game's sound effects as small WAV files in public/audio/.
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

// Engine: a small four-cylinder buzz. Loops cleanly; the game changes its playback rate with speed.
{
  const len = RATE * 1;
  const x = new Float32Array(len);
  const r = noise(7);
  for (let i = 0; i < len; i++) {
    const t = i / RATE;
    const f = 60; // whole cycles per second → seamless loop
    const saw = ((t * f) % 1) * 2 - 1;
    const pulse = 0.6 + 0.4 * Math.sin(2 * Math.PI * 30 * t);
    x[i] = (saw * 0.6 + Math.sin(2 * Math.PI * f * 2 * t) * 0.3 + Math.sin(2 * Math.PI * f * 3 * t) * 0.15) * pulse + r() * 0.05;
  }
  wav('engine', lowpass(x, 900));
}

// Ambience: soft waves + breeze (filtered noise with slow swells).
{
  const len = RATE * 7;
  const x = new Float32Array(len);
  const r = noise(3);
  for (let i = 0; i < len; i++) {
    const t = i / RATE;
    const swell = 0.35 + 0.65 * Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 3), 2);
    x[i] = r() * swell;
  }
  wav('ambience', loopify(lowpass(lowpass(x, 500), 700), 1));
}

// Honk: a cheerful two-tone toy horn.
{
  const len = Math.floor(RATE * 0.5);
  const x = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / RATE;
    const env = Math.min(1, t / 0.015) * Math.min(1, (0.5 - t) / 0.06);
    const sq = (f: number) => Math.tanh(Math.sin(2 * Math.PI * f * t) * 3);
    x[i] = (sq(392) * 0.5 + sq(494) * 0.5) * env;
  }
  wav('honk', lowpass(x, 3000));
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

// Rocket: a deep rumble for the launch.
{
  const len = RATE * 3;
  const x = new Float32Array(len);
  const r = noise(11);
  for (let i = 0; i < len; i++) x[i] = r();
  wav('rocket', loopify(lowpass(lowpass(x, 180), 260), 0.5));
}
