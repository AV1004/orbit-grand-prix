/**
 * An original low-poly spaceship: a faceted hull, swept wings, a glass
 * canopy and two engines with glow and a fading trail. It flies the camera's
 * path to each planet and then parks in orbit. No steering.
 */
import * as THREE from 'three';
import { glowTexture } from './materials.ts';

export interface Ship {
  group: THREE.Group;
  /** Place the ship on a flight path, nose along `forward`; thrust 0..1 sizes the flames. */
  fly(pos: THREE.Vector3, forward: THREE.Vector3, thrust: number): void;
  /** Circle `center` at `radius`; called every frame while parked. */
  park(center: THREE.Vector3, radius: number, dt: number, speed: number): void;
  update(dt: number, t: number): void;
  setTheme(holo: boolean): void;
  dispose(): void;
}

export function buildShip(): Ship {
  const group = new THREE.Group();
  const body = new THREE.Group(); // model space: nose toward −z
  group.add(body);
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xd9dde3, roughness: 0.45, metalness: 0.35, flatShading: true });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.6, metalness: 0.4, flatShading: true });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xff7a3d, roughness: 0.5, metalness: 0.2, flatShading: true, emissive: 0x401000 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1b3d5c, roughness: 0.1, metalness: 0.6, emissive: 0x0a2a44, flatShading: true });

  // hull: an elongated octahedron-ish shape
  const hull = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 6, 1), hullMat);
  hull.rotation.x = -Math.PI / 2;
  hull.scale.set(1, 1, 0.7);
  body.add(hull);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.3, 6), darkMat);
  tail.rotation.x = Math.PI / 2; tail.position.z = 0.58; tail.scale.set(1, 1, 0.7);
  body.add(tail);
  const canopy = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), glassMat);
  canopy.scale.set(0.8, 0.6, 1.8); canopy.position.set(0, 0.08, -0.05);
  body.add(canopy);
  // swept wings (flat triangles with a little thickness)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -0.1); wingShape.lineTo(0.55, 0.32); wingShape.lineTo(0.5, 0.42); wingShape.lineTo(0, 0.3); wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.025, bevelEnabled: false });
  for (const s of [1, -1]) {
    const w = new THREE.Mesh(wingGeo, hullMat);
    w.rotation.x = Math.PI / 2;
    w.scale.set(s, 1, 1);
    w.position.set(0, 0, 0.05);
    body.add(w);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.22), accentMat);
    tip.position.set(s * 0.52, 0, 0.42);
    body.add(tip);
  }
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.25), accentMat);
  fin.position.set(0, 0.12, 0.55);
  fin.rotation.x = -0.4;
  body.add(fin);

  // engines + glow
  const flameTex = glowTexture([[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,200,120,.9)'], [0.5, 'rgba(255,110,40,.35)'], [1, 'rgba(0,0,0,0)']]);
  const flames: THREE.Sprite[] = [];
  for (const s of [1, -1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.26, 6), darkMat);
    pod.rotation.x = Math.PI / 2; pod.position.set(s * 0.16, -0.02, 0.55);
    body.add(pod);
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, color: new THREE.Color(2, 1.6, 1.2) }));
    f.position.set(s * 0.16, -0.02, 0.72);
    body.add(f); flames.push(f);
  }
  body.scale.setScalar(0.55);

  // trail: last N positions, fading
  const N = 48;
  const trailPos = new Float32Array(N * 3), trailCol = new Float32Array(N * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  const trailMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const trail = new THREE.Line(trailGeo, trailMat);
  trail.frustumCulled = false;
  const history: THREE.Vector3[] = [];
  let trailColor = new THREE.Color(1, 0.6, 0.3);

  let thrust = 0.3, parkAngle = 0;
  const tmp = new THREE.Vector3(), look = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();

  function orient(forward: THREE.Vector3, lerp: number): void {
    look.lookAt(new THREE.Vector3(), forward, up);
    q.setFromRotationMatrix(look);
    group.quaternion.slerp(q, lerp);
  }

  return {
    group,
    fly(pos, forward, th) {
      group.position.copy(pos);
      group.scale.setScalar(THREE.MathUtils.lerp(group.scale.x, 1, 0.08));
      if (forward.lengthSq() > 1e-8) orient(forward.clone().normalize(), 0.25);
      thrust = th;
    },
    park(center, radius, dt, speed) {
      parkAngle += dt * (0.25 + 0.15 * speed);
      tmp.set(Math.cos(parkAngle) * radius, radius * 0.25 * Math.sin(parkAngle * 0.7), Math.sin(parkAngle) * radius).add(center);
      const fwd = tmp.clone().sub(group.position);
      group.position.lerp(tmp, Math.min(1, dt * 3));
      // small bodies get a small ship, so it never dwarfs the Moon or Pluto
      group.scale.setScalar(THREE.MathUtils.lerp(group.scale.x, THREE.MathUtils.clamp(radius * 0.32, 0.3, 1.1), Math.min(1, dt * 2)));
      if (fwd.lengthSq() > 1e-8) orient(fwd.normalize(), Math.min(1, dt * 4));
      thrust = 0.25;
    },
    update(dt, t) {
      const fl = 0.18 + thrust * 0.5 + Math.sin(t * 40) * 0.03;
      for (const f of flames) f.scale.set(fl, fl, 1);
      // a skipped flight teleports the ship: start a fresh trail instead of drawing a long line
      if (history[0] && history[0].distanceToSquared(group.position) > 4) history.length = 0;
      history.unshift(group.position.clone());
      if (history.length > N) history.pop();
      for (let i = 0; i < N; i++) {
        const p = history[Math.min(i, history.length - 1)] ?? group.position;
        trailPos.set([p.x, p.y, p.z], i * 3);
        const a = (1 - i / N) ** 2 * (0.25 + thrust * 0.75);
        trailCol.set([trailColor.r * a, trailColor.g * a, trailColor.b * a], i * 3);
      }
      trailGeo.attributes.position!.needsUpdate = true;
      trailGeo.attributes.color!.needsUpdate = true;
      void dt;
    },
    setTheme(holo) {
      trailColor = holo ? new THREE.Color(0.31, 0.89, 1) : new THREE.Color(1, 0.6, 0.3);
      for (const f of flames) (f.material as THREE.SpriteMaterial).color.set(holo ? new THREE.Color(1, 1.8, 2.2) : new THREE.Color(2, 1.6, 1.2));
    },
    dispose() {
      group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
      for (const m of [hullMat, darkMat, accentMat, glassMat, trailMat]) m.dispose();
      flameTex.dispose(); trailGeo.dispose(); wingGeo.dispose();
    },
    // the trail lives in world space, next to (not inside) the ship
    ...{ trail },
  } as Ship & { trail: THREE.Line };
}
