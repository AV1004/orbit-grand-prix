/**
 * Earth → Experience. Ahmedabad glows with a beam of light. Around it, one
 * billboard per experience group stands on the globe: company, role and
 * dates, the group's headline, and a ticker scrolling its highlights. Each
 * billboard has its industry's model beside it, which rises when its phase
 * begins. A space station circles the planet with the current role.
 * Earth itself turns with the real clock (src/space/system.ts).
 */
import * as THREE from 'three';
import type { Text } from 'troika-three-text';
import { experience } from '../content/portfolio.ts';
import { bodyDef } from '../space/bodies.ts';
import { approach, disposeTree, faceCamera, flat, glowSprite, mesh, surfaceFrame, worldText, type Anchor, type SceneFactory } from './kit.ts';
import { billboard, industryModel, industryOf } from './models.ts';

const AHMEDABAD = { lat: 23.03, lon: 72.58 };
const D2R = Math.PI / 180;

/** The point `dist` degrees from (lat, lon) along `bearing` (great circle), and the bearing back. */
function destination(lat: number, lon: number, bearing: number, dist: number): { lat: number; lon: number; back: number } {
  const p1 = lat * D2R, l1 = lon * D2R, b = bearing * D2R, d = dist * D2R;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  const dl = l1 - l2;
  const back = Math.atan2(Math.sin(dl) * Math.cos(p1), Math.cos(p2) * Math.sin(p1) - Math.sin(p2) * Math.cos(p1) * Math.cos(dl));
  return { lat: p2 / D2R, lon: l2 / D2R, back: back / D2R };
}

/** Models glow a little on their own, so they read on the night side too. */
function selfLit(g: THREE.Object3D, k = 0.3): void {
  g.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && 'emissive' in m && m.emissive.getHex() === 0) m.emissive = m.color.clone().multiplyScalar(k);
  });
}

const BW = 0.36, BH = 0.19, LEGS = 0.045;
const short = (c: string): string => c.replace(/\s+Pvt\.?\s*Ltd\.?$/i, '');

const earth: SceneFactory = (ctx) => {
  const r = bodyDef('earth').r;
  const body = ctx.body!;
  const root = new THREE.Group();
  body.spin.add(root);

  // ---- Ahmedabad: a beacon and a beam of light --------------------------------------
  const home = surfaceFrame(AHMEDABAD.lat, AHMEDABAD.lon, r);
  root.add(home);
  const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.75, 0.4).multiplyScalar(1.6), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const beamGeo = new THREE.CylinderGeometry(0.004, 0.016, 0.7, 8, 1, true);
  beamGeo.translate(0, 0.35, 0);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  home.add(beam);
  const beacon = glowSprite(0.14, new THREE.Color(1, 0.75, 0.4));
  beacon.position.y = 0.01;
  home.add(beacon);

  // ---- one billboard + model per experience group -------------------------------------
  const groups = experience.flatMap((job) => job.groups.map((g) => ({ job, g })));
  const n = groups.length;
  interface Board { frame: THREE.Group; anchor: THREE.Object3D; model: THREE.Group; rise: number; ticker: Text; tickerW: number; scroll: number }
  const boards: Board[] = [];
  groups.forEach(({ job, g }, i) => {
    const bearing = -100 + (i * 360) / n;
    const at = destination(AHMEDABAD.lat, AHMEDABAD.lon, bearing, 19);
    const frame = surfaceFrame(at.lat, at.lon, r, at.back + 180);
    root.add(frame);
    const bb = billboard(BW, BH, LEGS);
    frame.add(bb.group);
    const f = bb.face;
    const L = -BW / 2 + 0.014;
    const company = worldText(short(job.company), 0.028, { weight: 600, anchorX: 'left', align: 'left', color: 0xffffff, maxWidth: BW - 0.03 });
    company.position.set(L, 0.058, 0);
    const role = worldText(`${job.role}  ·  ${job.start} – ${job.end}`, 0.0135, { anchorX: 'left', align: 'left', color: 0xaab0bb, maxWidth: BW - 0.03 });
    role.position.set(L, 0.028, 0);
    f.add(company, role);
    if (g.label) {
      const head = worldText(g.label, 0.0165, { weight: 500, anchorX: 'left', anchorY: 'top', align: 'left', color: 0xffc46b, maxWidth: BW - 0.03, lineHeight: 1.2 });
      head.position.set(L, 0.012, 0);
      f.add(head);
    }
    // ticker strip
    const strip = mesh(new THREE.PlaneGeometry(BW, 0.03), new THREE.MeshBasicMaterial({ color: 0x1b2230, toneMapped: false }), 0, -BH / 2 + 0.017, 0.0005);
    f.add(strip);
    const ticker = worldText(g.highlights.join('      •      '), 0.0145, { anchorX: 'left', align: 'left', color: 0xe8f6ff });
    (ticker as unknown as { whiteSpace: string }).whiteSpace = 'nowrap';
    ticker.position.set(-BW / 2 + 0.012, -BH / 2 + 0.017, 0.001);
    ticker.clipRect = [0, -0.02, BW - 0.024, 0.02];
    f.add(ticker);
    // industry model, beside the board, rising on its phase
    const model = industryModel(industryOf(g.label));
    selfLit(model);
    model.position.set(-BW / 2 - 0.02, 0, 0.09);
    model.rotation.y = 0.5;
    model.scale.setScalar(0.0001);
    frame.add(model);
    // camera target: the middle of board + model
    const anchor = new THREE.Object3D();
    anchor.position.set(-0.03, LEGS + BH * 0.45, 0);
    frame.add(anchor);
    boards.push({ frame, anchor, model, rise: 0, ticker, tickerW: 0, scroll: 0 });
  });

  // ---- the space station with the current role ---------------------------------------------
  const current = experience.find((e) => e.end === 'Present') ?? experience[0]!;
  const orbit = new THREE.Group();
  orbit.rotation.set(0.35, 0, 0.2);
  body.tilt.add(orbit);
  const station = new THREE.Group();
  {
    const white = flat(0xe9ebef, { metalness: 0.3, emissive: 0x202226 });
    const panel = flat(0x2b3d66, { metalness: 0.6, roughness: 0.3, emissive: 0x0b1530 });
    station.add(mesh(new THREE.BoxGeometry(0.32, 0.012, 0.012), white));
    for (const x of [-0.14, -0.09, 0.09, 0.14]) station.add(mesh(new THREE.BoxGeometry(0.04, 0.004, 0.12), panel, x, 0, 0));
    const core = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8), white);
    core.rotation.x = Math.PI / 2;
    station.add(core);
    const blink = glowSprite(0.06, 0xff6b6b);
    blink.position.set(0, 0.02, 0.06);
    station.add(blink);
    const banner = worldText(`${current.role}  ·  ${current.company}`, 0.022, { weight: 500, color: 0x9fe8ff, glow: true });
    banner.position.set(0, 0.05, 0);
    station.add(banner);
    station.userData.banner = banner;
  }
  orbit.add(station);
  let stationA = 0;

  let active = -1;
  const tmpQ = new THREE.Quaternion();

  return {
    holdSpin: false, // Earth keeps real time
    anchor(i: number): Anchor | null {
      const b = boards[i];
      return b ? { obj: b.anchor, w: BW + 0.12, h: BH + 0.1, el: 12 } : null;
    },
    enter(i) {
      active = i;
      const b = boards[i];
      if (b) { b.rise = Math.min(b.rise, 0.001); b.scroll = 0; }
      beamMat.opacity = 0.9;
    },
    leave() { active = -1; },
    update(dt, t, near) {
      // beam: pulses, brighter while visiting
      beamMat.opacity = approach(beamMat.opacity, active >= 0 ? 0.45 + 0.15 * Math.sin(t * 3) : 0.12 + near * 0.15, 3, dt);
      beacon.material.opacity = 0.6 + 0.3 * Math.sin(t * 2.2);
      // models rise with a little overshoot (each stays up once raised)
      boards.forEach((b, i) => {
        const goal = i === active || b.rise > 0.001 ? 1 : 0;
        if (goal) b.rise = Math.min(1.25, b.rise + dt * 1.4);
        const x = Math.min(1, b.rise);
        const s = 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2; // ease-out-back
        b.model.scale.setScalar(Math.max(0.0001, s) * 0.12);
        const spin = b.model.getObjectByName('spin');
        if (spin) spin.rotation.y += dt;
        // ticker scrolls only when you can read it
        if (i === active) {
          if (!b.tickerW && b.ticker.textRenderInfo) { const bb = b.ticker.textRenderInfo.blockBounds; b.tickerW = bb[2] - bb[0]; }
          if (b.tickerW) {
            b.scroll = (b.scroll + dt * 0.045) % (b.tickerW + BW);
            const x0 = BW / 2 - b.scroll;
            b.ticker.position.x = x0;
            b.ticker.clipRect = [-BW / 2 - x0 + 0.004, -0.02, BW / 2 - x0 - 0.004, 0.02];
          }
        } else {
          b.ticker.position.x = -BW / 2 + 0.012;
          b.ticker.clipRect = [0, -0.02, BW - 0.024, 0.02];
        }
      });
      // the station circles Earth; its banner always faces you
      stationA += dt * 0.12;
      station.position.set(Math.cos(stationA) * r * 1.55, 0, Math.sin(stationA) * r * 1.55);
      station.rotation.y = -stationA;
      const banner = station.userData.banner as Text;
      faceCamera(banner, ctx.camera, tmpQ);
      banner.visible = near > 0.3;
    },
    dispose() {
      disposeTree(root); disposeTree(orbit);
      beamGeo.dispose();
    },
  };
};

export default earth;
