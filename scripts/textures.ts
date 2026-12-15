/**
 * Bakes every planet texture into public/textures/*.webp.
 *
 *   node scripts/textures.ts        (npm run textures)
 *
 * Style: the soft "Mix" look of docs/solar-preview.html, with more detail:
 * craters and mountains on rocky worlds (plus a height map that the app uses
 * to displace the faceted geometry), Jupiter's Great Red Spot and white ovals,
 * storms at both of Saturn's poles (the northern hexagon), Neptune's dark spot.
 *
 * Earth is the only body traced from real data, so its coastlines are accurate
 * and India sits where it should: the land/ocean/ice mask is read from a
 * Solar System Scope day map (CC BY 4.0) and repainted in the preview palette;
 * city lights come from NASA's night-lights map (public domain). See CREDITS.md.
 *
 * Everything is seamless on the sphere: noise is sampled in 3D at each pixel's
 * direction, and directions match the app's shader lookup
 * (u = atan(z, -x) / 2π, v = ½ + asin(y) / π).
 */
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { createNoise3D, fbm, ridged, mulberry32, clamp, smoothstep } from '../src/utils/noise.ts';

const OUT = new URL('../public/textures/', import.meta.url).pathname;
const SRC = new URL('../tools/textures/src/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function ramp(stops: [number, RGB][], t: number): RGB {
  t = clamp(t, 0, 1);
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i]![0]) {
      const [t0, c0] = stops[i - 1]!, [t1, c1] = stops[i]!;
      return mix(c0, c1, (t - t0) / (t1 - t0 || 1));
    }
  }
  return stops[stops.length - 1]![1];
}
const D2R = Math.PI / 180;
const dot = (a: number[], b: number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
/** Unit vector for a latitude/longitude (degrees, lon −180…180 ↔ u 0…1). */
export function dirLatLon(lat: number, lon: number): [number, number, number] {
  const la = lat * D2R, ph = ((lon + 180) / 360) * Math.PI * 2, c = Math.cos(la);
  return [-Math.cos(ph) * c, Math.sin(la), Math.sin(ph) * c];
}

interface Px { x: number; y: number; z: number; lat: number; lon: number }
/** Calls fn for every pixel of a W×H equirect map with its sphere direction. */
function each(W: number, H: number, fn: (p: Px, k: number) => void): void {
  for (let j = 0; j < H; j++) {
    const lat = (0.5 - (j + 0.5) / H) * Math.PI, c = Math.cos(lat), y = Math.sin(lat);
    for (let i = 0; i < W; i++) {
      const ph = ((i + 0.5) / W) * Math.PI * 2;
      fn({ x: -Math.cos(ph) * c, y, z: Math.sin(ph) * c, lat: lat / D2R, lon: ph / D2R - 180 }, j * W + i);
    }
  }
}

class Img {
  readonly d: Float32Array;
  readonly W: number;
  readonly H: number;
  readonly ch: number;
  constructor(W: number, H: number, ch = 3) { this.W = W; this.H = H; this.ch = ch; this.d = new Float32Array(W * H * ch); }
  set(k: number, c: number[]): void { for (let i = 0; i < this.ch; i++) this.d[k * this.ch + i] = c[i]!; }
  async save(name: string, opts: { quality?: number; lossless?: boolean } = {}): Promise<void> {
    const u8 = new Uint8Array(this.d.length);
    for (let i = 0; i < u8.length; i++) u8[i] = clamp(Math.round(this.d[i]! * 255), 0, 255);
    const img = sharp(Buffer.from(u8), { raw: { width: this.W, height: this.H, channels: this.ch as 1 | 3 | 4 } });
    const info = await img.webp({ quality: opts.quality ?? 86, lossless: opts.lossless ?? false, effort: 6 }).toFile(OUT + name + '.webp');
    console.log(`  ${name}.webp  ${this.W}×${this.H}  ${(info.size / 1024).toFixed(0)} KB`);
  }
}

// ---- craters ------------------------------------------------------------------------
interface Crater { c: [number, number, number]; r: number; cos: number }
function makeCraters(n: number, rMin: number, rMax: number, seed: number): Crater[] {
  const rnd = mulberry32(seed), out: Crater[] = [];
  for (let i = 0; i < n; i++) {
    const z = rnd() * 2 - 1, t = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    const r = rMin * Math.pow(rMax / rMin, Math.pow(rnd(), 2.4)); // many small, few big
    out.push({ c: [s * Math.cos(t), z, s * Math.sin(t)], r, cos: Math.cos(r * 1.7) });
  }
  return out;
}
/** Height contribution of all craters at a direction: bowl, raised rim, central peak on big ones. */
function craterHeight(list: Crater[], d: number[]): number {
  let h = 0;
  for (const k of list) {
    const cd = dot(d, k.c);
    if (cd < k.cos) continue;
    const x = Math.acos(Math.min(1, cd)) / k.r;
    if (x < 1) h += (-(1 - x * x) * 0.8 + 0.22 * x ** 6 + (k.r > 0.07 ? 0.35 * Math.exp(-((x / 0.16) ** 2)) : 0)) * k.r;
    else h += Math.exp(-(((x - 1) / 0.25) ** 2)) * 0.3 * k.r;
  }
  return h * 3;
}

// ---- rocky worlds -------------------------------------------------------------------
interface RockyOpts {
  seed: number; c: [string, string]; craters: number; rMax: number; mountains?: number;
  maria?: string; extra?: (d: Px) => number; paint?: (c: RGB, d: Px, h: number) => RGB;
}
async function rocky(name: string, o: RockyOpts, W = 1024, H = 512): Promise<void> {
  const n = createNoise3D(o.seed), list = makeCraters(o.craters, 0.006, o.rMax, o.seed + 1);
  const color = new Img(W, H), height = new Img(W / 2, H / 2, 1);
  const a = hex(o.c[0]), b = hex(o.c[1]);
  const hAt = (p: Px): number => {
    const v = [p.x, p.y, p.z];
    let h = fbm(n, p.x * 2.2, p.y * 2.2, p.z * 2.2, 6) * 0.35;
    if (o.mountains) h += (ridged(n, p.x * 3 + 5, p.y * 3, p.z * 3, 5) - 0.5) * o.mountains;
    h += craterHeight(list, v);
    if (o.extra) h += o.extra(p);
    return h;
  };
  each(W, H, (p, k) => {
    const h = hAt(p);
    const tone = fbm(n, p.x * 1.4 + 9, p.y * 1.4, p.z * 1.4, 4);
    let c = mix(b, a, clamp(0.55 + tone * 0.9 + h * 1.2, 0, 1));
    if (o.maria) c = mix(c, hex(o.maria), smoothstep(0.05, 0.25, fbm(n, p.x * 1.1 + 3, p.y * 1.1, p.z * 1.1, 4)) * 0.7);
    c = mix(c, [0, 0, 0], clamp(-h * 0.9, 0, 0.22)); // crater floors in shade
    c = mix(c, [1, 1, 1], clamp(h * 0.8, 0, 0.18)); // rims catch light
    if (o.paint) c = o.paint(c, p, h);
    color.set(k, c);
  });
  each(W / 2, H / 2, (p, k) => height.set(k, [clamp(0.5 + hAt(p) * 2.2, 0, 1)]));
  await color.save(name);
  await height.save(name + '-h', { quality: 90 });
}

// ---- gas & ice giants ----------------------------------------------------------------
interface Storm { lat: number; lon: number; w: number; h: number; col: string; core?: number; spin?: number }
interface GasOpts {
  seed: number; bands: [number, string][]; freq: number; turb: number; streak: number;
  storms?: Storm[]; paint?: (c: RGB, p: Px, n: (x: number, y: number, z: number) => number) => RGB;
}
async function gas(name: string, o: GasOpts, W = 1024, H = 512): Promise<void> {
  const n = createNoise3D(o.seed), img = new Img(W, H);
  const bands = o.bands.map(([t, c]) => [t, hex(c)] as [number, RGB]);
  each(W, H, (p, k) => {
    // Turbulence is stretched along longitude, so it reads as flowing bands.
    const w1 = fbm(n, p.x * 2.5, p.y * 9, p.z * 2.5, 5);
    const w2 = fbm(n, p.x * 2.5 + 4, p.y * 24 + w1 * 3, p.z * 2.5, 4);
    let lat = p.lat + (w1 * o.turb + w2 * o.turb * 0.35) * 40;
    let tint: RGB | null = null, ta = 0;
    for (const s of o.storms ?? []) {
      let dl = p.lon - s.lon; dl = ((dl + 540) % 360) - 180;
      const u = dl / s.w, v = (p.lat - s.lat) / s.h, r = Math.hypot(u, v);
      if (r > 2.2) continue;
      // swirl: bend the band lookup around the storm, strongest near its edge
      const ang = Math.atan2(v, u) + (s.spin ?? 2.5) * Math.exp(-r * r);
      lat += Math.sin(ang) * s.h * 0.5 * Math.exp(-((r - 0.9) ** 2) * 3);
      const ripple = fbm(n, p.x * 30, p.y * 30, p.z * 30, 3) * 0.25;
      const core = smoothstep(1.05, 0.55, r + ripple + Math.sin(ang * 3 + r * 6) * 0.05) * (s.core ?? 0.95);
      const edge = Math.exp(-(((r - 1.0) / 0.12) ** 2)) * 0.35;
      const a = Math.max(core, edge);
      if (a > ta) { ta = a; tint = core >= edge ? hex(s.col) : mix(hex(s.col), [1, 1, 1], 0.5); }
    }
    const t = 0.5 + lat / 180;
    let c = ramp(bands, t);
    const fine = Math.sin(lat * o.freq * D2R * 10 + w2 * 3) * 0.5 + 0.5;
    c = mix(c, mix(c, [0, 0, 0], 0.25), fine * 0.35);
    const st = fbm(n, p.x * 3, p.y * 55 + w1 * 6, p.z * 3, 4);
    c = mix(c, [1, 0.98, 0.94], clamp(st * o.streak, 0, 0.5));
    if (tint) c = mix(c, tint, ta);
    if (o.paint) c = o.paint(c, p, n);
    img.set(k, c);
  });
  await img.save(name);
}

/** Saturn's polar storms: the northern hexagon with its eye, a southern vortex. */
function saturnPoles(c: RGB, p: Px): RGB {
  if (p.lat > 66) {
    const co = 90 - p.lat; // degrees from the pole
    const ang = (p.lon * D2R + 0.4) % (Math.PI / 3);
    const sect = ((ang + Math.PI / 3) % (Math.PI / 3)) - Math.PI / 6;
    const hexR = 17 / Math.cos(sect) * Math.cos(Math.PI / 6); // flat-sided hexagon ~17° out
    c = mix(c, hex('#8a9a8c'), smoothstep(hexR + 1, hexR - 2, co) * 0.55);
    c = mix(c, hex('#f1e6c6'), Math.exp(-(((co - hexR) / 0.9) ** 2)) * 0.7);
    c = mix(c, hex('#5d7684'), smoothstep(9, 3, co) * 0.7);
    c = mix(c, hex('#2f4150'), smoothstep(3.5, 0.5, co) * 0.9);
    const spiral = Math.sin(co * 1.6 - p.lon * D2R * 2) * 0.5 + 0.5;
    c = mix(c, hex('#d9cfae'), spiral * smoothstep(9, 4, co) * 0.25);
  }
  if (p.lat < -72) {
    const co = 90 + p.lat;
    const spiral = Math.sin(co * 1.3 + p.lon * D2R * 2) * 0.5 + 0.5;
    c = mix(c, hex('#a08d68'), smoothstep(18, 6, co) * 0.4);
    c = mix(c, hex('#f0e2bd'), spiral * smoothstep(16, 5, co) * 0.3);
    c = mix(c, hex('#4b4136'), smoothstep(4, 0.5, co) * 0.85);
  }
  return c;
}

// ---- Earth (traced from a real day map) ------------------------------------------
async function earth(): Promise<void> {
  const W = 2048, H = 1024;
  const day = await sharp(SRC + 'earth-day-sss.jpg').resize(W, H).removeAlpha().raw().toBuffer();
  const n = createNoise3D(13);
  // 1. classify each pixel: ocean / land / ice
  const land = new Float32Array(W * H), ice = new Float32Array(W * H), dry = new Float32Array(W * H);
  for (let k = 0; k < W * H; k++) {
    const r = day[k * 3]! / 255, g = day[k * 3 + 1]! / 255, b = day[k * 3 + 2]! / 255;
    const isOcean = b > r * 1.12 && b > g * 0.92 && r < 0.45;
    const bright = (r + g + b) / 3, sat = Math.max(r, g, b) - Math.min(r, g, b);
    land[k] = isOcean ? 0 : 1;
    ice[k] = !isOcean && bright > 0.72 && sat < 0.12 ? 1 : 0;
    dry[k] = clamp((r - g) * 5 + 0.3, 0, 1); // deserts are redder than forests
  }
  // 2. soften the masks a little so the coastline is crisp but not pixel-noisy,
  //    and build a wide blur of land for shallow seas.
  const blur = (src: Float32Array, rad: number, passes: number): Float32Array => {
    let a = src.slice(), b = new Float32Array(W * H);
    for (let p = 0; p < passes; p++) {
      for (let j = 0; j < H; j++) { // horizontal, wraps
        let s = 0; for (let i = -rad; i <= rad; i++) s += a[j * W + ((i + W) % W)]!;
        for (let i = 0; i < W; i++) { b[j * W + i] = s / (2 * rad + 1); s += a[j * W + ((i + rad + 1) % W)]! - a[j * W + ((i - rad + W) % W)]!; }
      }
      for (let i = 0; i < W; i++) { // vertical, clamps
        let s = 0; for (let j = -rad; j <= rad; j++) s += b[clamp(j, 0, H - 1) * W + i]!;
        for (let j = 0; j < H; j++) { a[j * W + i] = s / (2 * rad + 1); s += b[clamp(j + rad + 1, 0, H - 1) * W + i]! - b[clamp(j - rad, 0, H - 1) * W + i]!; }
      }
    }
    return a;
  };
  const landS = blur(land, 1, 1), shelf = blur(land, 10, 2), iceS = blur(ice, 2, 1), dryS = blur(dry, 3, 2);
  const img = new Img(W, H), height = new Img(512, 256, 1);
  const deep = hex('#1a4f94'), ocean = hex('#1f5fa6'), shallow = hex('#3a8fd0');
  const forest = hex('#3c6e2c'), green = hex('#4f8f3a'), steppe = hex('#8a8a52'), desert = hex('#b89a62'), snow = hex('#eef3f7');
  each(W, H, (p, k) => {
    const l = smoothstep(0.35, 0.65, landS[k]!);
    const tone = fbm(n, p.x * 5, p.y * 5, p.z * 5, 4);
    let sea = mix(deep, ocean, clamp(0.5 + tone * 0.6, 0, 1));
    sea = mix(sea, shallow, smoothstep(0.08, 0.6, shelf[k]!) * 0.65);
    const d = dryS[k]!;
    let ground = d < 0.45 ? mix(forest, green, d / 0.45) : d < 0.7 ? mix(green, steppe, (d - 0.45) / 0.25) : mix(steppe, desert, clamp((d - 0.7) / 0.3, 0, 1));
    ground = mix(ground, mix(ground, [0, 0, 0], 0.3), clamp(ridged(n, p.x * 9, p.y * 9, p.z * 9, 4) - 0.55, 0, 1));
    let c = mix(sea, ground, l);
    c = mix(c, snow, smoothstep(0.3, 0.7, iceS[k]!));
    img.set(k, c);
  });
  each(512, 256, (p, k) => {
    const i = Math.floor((k % 512) * 4), j = Math.floor(Math.floor(k / 512) * 4), kk = j * W + i;
    const h = smoothstep(0.35, 0.65, landS[kk]!) * (0.55 + ridged(n, p.x * 7, p.y * 7, p.z * 7, 4) * 0.35) + iceS[kk]! * 0.1;
    height.set(k, [clamp(0.35 + h * 0.5, 0, 1)]);
  });
  await img.save('earth', { quality: 88 });
  await height.save('earth-h', { quality: 90 });

  // city lights: NASA night map, warmed up and kept only on land
  const night = await sharp(SRC + 'earth-night-nasa.png').resize(W, H).removeAlpha().raw().toBuffer();
  const lights = new Img(W, H);
  for (let k = 0; k < W * H; k++) {
    const v = clamp(((night[k * 3]! + night[k * 3 + 1]! + night[k * 3 + 2]!) / 765 - 0.04) * 1.3, 0, 1) * (0.25 + 0.75 * landS[k]!);
    lights.set(k, [v, v * 0.78, v * 0.45]);
  }
  await lights.save('earth-night', { quality: 80 });

  // clouds: procedural, soft, alpha in a single channel
  const clouds = new Img(W / 2, H / 2, 1), nc = createNoise3D(21);
  each(W / 2, H / 2, (p, k) => {
    const w = fbm(nc, p.x * 2, p.y * 5, p.z * 2, 3);
    const band = 0.55 + 0.45 * Math.cos(p.lat * D2R * 3.2); // fewer clouds in the subtropics
    const v = smoothstep(0.1, 0.55, fbm(nc, p.x * 3 + w * 2, p.y * 7, p.z * 3 + w, 6) * band + 0.12);
    clouds.set(k, [v * 0.85]);
  });
  await clouds.save('earth-clouds', { quality: 80 });
}

// ---- run ------------------------------------------------------------------------------
console.log('Baking textures →', OUT);
const t0 = Date.now();

await earth();
await rocky('mercury', { seed: 3, c: ['#9a938d', '#5e5752'], craters: 1300, rMax: 0.13 });
await rocky('moon', { seed: 5, c: ['#c9c6c1', '#7d7a76'], craters: 900, rMax: 0.12, maria: '#64625e' });
await rocky('pluto', {
  seed: 11, c: ['#e3d2bd', '#a58b78'], craters: 70, rMax: 0.08, mountains: 0.2,
  paint: (c, p) => { // the bright heart-shaped plain
    const d = [p.x, p.y, p.z];
    const lobe = Math.max(smoothstep(0.93, 0.975, dot(d, dirLatLon(18, 175))), smoothstep(0.94, 0.98, dot(d, dirLatLon(22, 152))), smoothstep(0.955, 0.985, dot(d, dirLatLon(-2, 164))));
    return mix(mix(c, hex('#5a3d30'), smoothstep(-0.25, -0.5, p.lat / 90) * 0.5), hex('#f6efe4'), lobe * 0.9);
  },
});
await rocky('mars', {
  seed: 7, c: ['#d8703f', '#9a4226'], craters: 260, rMax: 0.12, mountains: 0.3, maria: '#7a3a24',
  extra: (p) => { // Olympus Mons + Tharsis volcanoes, Valles Marineris
    const d = [p.x, p.y, p.z];
    let h = 0;
    for (const [la, lo, r, ht] of [[18, -134, 0.1, 0.5], [1, -113, 0.05, 0.25], [-9, -121, 0.05, 0.25], [12, -104, 0.05, 0.25]] as const) {
      const x = Math.acos(Math.min(1, dot(d, dirLatLon(la, lo)))) / r;
      h += ht * Math.exp(-x * x * 1.5) - (x < 0.2 ? ht * 0.5 * (1 - x / 0.2) : 0);
    }
    if (p.lon > -100 && p.lon < -35) {
      const cl = -8 + Math.sin((p.lon + 60) * 0.12) * 2;
      h -= 0.28 * Math.exp(-(((p.lat - cl) / 1.6) ** 2)) * smoothstep(-100, -88, p.lon) * smoothstep(-35, -48, p.lon);
    }
    return h;
  },
  paint: (c, p) => mix(c, hex('#f1e6dc'), smoothstep(76, 79, Math.abs(p.lat) + Math.sin(p.lon * D2R * 5) * 0.8)),
});
await rocky('venus-surface', { seed: 17, c: ['#a8643a', '#5a2d18'], craters: 60, rMax: 0.06, mountains: 0.5 }, 512, 256);
await gas('venus', {
  seed: 2, freq: 3, turb: 0.5, streak: 0.4,
  bands: [[0, '#d8b276'], [0.3, '#e8c48a'], [0.5, '#f0d6a2'], [0.7, '#e8c48a'], [1, '#d8b276']],
  paint: (c, p, n) => mix(c, hex('#c99a5a'), clamp(fbm(n, p.x * 3 + Math.abs(p.y) * 5, p.y * 3, p.z * 3, 5) * 1.2, 0, 0.6)), // the dark "Y" swirls
});
await gas('jupiter', {
  seed: 4, freq: 2.2, turb: 0.06, streak: 0.9,
  bands: [[0, '#9a8a78'], [0.14, '#b8a184'], [0.3, '#d9b48a'], [0.38, '#a86a3e'], [0.45, '#efe1c4'], [0.52, '#e7d2ae'], [0.57, '#a35f36'], [0.64, '#ecdcbc'], [0.72, '#b48458'], [0.84, '#cdb291'], [1, '#948676']],
  storms: [
    { lat: -22, lon: 40, w: 20, h: 8.5, col: '#b5442c', spin: 4 }, // Great Red Spot
    { lat: -33, lon: 95, w: 4, h: 2.4, col: '#f7f1e6' }, { lat: -33, lon: 125, w: 4, h: 2.4, col: '#f7f1e6' },
    { lat: -40, lon: -30, w: 3.4, h: 2, col: '#f4ece0' }, { lat: 18, lon: -70, w: 6, h: 1.8, col: '#7d4426', core: 0.8, spin: 1 },
    { lat: 33, lon: 160, w: 3, h: 1.8, col: '#f2e9d8' }, { lat: -12, lon: -120, w: 7, h: 2, col: '#f1e2c4', core: 0.6 },
  ],
});
await gas('saturn', {
  seed: 6, freq: 2.6, turb: 0.035, streak: 0.35,
  bands: [[0, '#a89a7c'], [0.12, '#b89a62'], [0.3, '#d6bd88'], [0.45, '#ead6a6'], [0.52, '#e6d2a0'], [0.66, '#d4bb88'], [0.82, '#c3a877'], [0.92, '#b4a07c'], [1, '#8f9284']],
  storms: [{ lat: 42, lon: 30, w: 9, h: 3.5, col: '#f8f0dc', core: 0.8 }, { lat: -45, lon: -70, w: 4, h: 2, col: '#f1e4c4', core: 0.7 }],
  paint: (c, p) => saturnPoles(c, p),
});
await gas('uranus', {
  seed: 8, freq: 1.2, turb: 0.02, streak: 0.06,
  bands: [[0, '#94d3da'], [0.25, '#a9e3e6'], [0.5, '#b6eaec'], [0.8, '#a4dde3'], [0.92, '#c9f1f1'], [1, '#dcf7f5']],
  storms: [{ lat: 30, lon: 60, w: 3, h: 1.6, col: '#f0fcff', core: 0.7 }],
});
await gas('neptune', {
  seed: 9, freq: 1.8, turb: 0.05, streak: 0.3,
  bands: [[0, '#2a49a8'], [0.3, '#3a66d6'], [0.5, '#3d6fe0'], [0.7, '#3561d0'], [1, '#2a49a8']],
  storms: [{ lat: -22, lon: 20, w: 14, h: 7, col: '#1a2c78', spin: 3 }, { lat: -14, lon: 34, w: 6, h: 1.6, col: '#eef4ff', core: 0.85 }, { lat: -55, lon: -40, w: 4, h: 2, col: '#23378a' }],
  paint: (c, p, n) => mix(c, [0.93, 0.96, 1], smoothstep(0.45, 0.65, fbm(n, p.x * 2, p.y * 16, p.z * 2, 4) + 0.1) * 0.75),
});
{ // Sun: granulation + a few darker spots
  const n = createNoise3D(1), img = new Img(1024, 512);
  each(1024, 512, (p, k) => {
    const g = fbm(n, p.x * 20, p.y * 20, p.z * 20, 3), s = fbm(n, p.x * 3, p.y * 3, p.z * 3, 4);
    img.set(k, ramp([[0, hex('#e0611c')], [0.45, hex('#ff9a2e')], [0.75, hex('#ffd77a')], [1, hex('#fff0a8')]], 0.6 + g * 0.9 + s * 0.5));
  });
  await img.save('sun', { quality: 70 });
}
{ // Saturn's rings: radial strip, inner (C ring) → outer (A ring), Cassini division and Encke gap
  const W = 1024, img = new Img(W, 1, 4), rnd = mulberry32(42);
  let wob = 0;
  for (let i = 0; i < W; i++) {
    const t = i / W; wob = wob * 0.8 + (rnd() - 0.5) * 0.4;
    let a = t < 0.2 ? 0.25 : t < 0.56 ? 0.85 : t < 0.61 ? 0.05 : t < 0.9 ? 0.7 : t < 0.905 ? 0.1 : t < 0.97 ? 0.6 : 0.25;
    a = clamp(a + wob * 0.35 + Math.sin(i * 0.7) * 0.05, 0, 1);
    const b = t < 0.2 ? 0.62 : 0.85 + wob * 0.2;
    img.set(i, [0.9 * b, 0.82 * b, 0.66 * b, a]);
  }
  await img.save('saturn-ring', { lossless: true });
}
console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
