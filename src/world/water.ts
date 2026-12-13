/**
 * The lagoon. A spherical cap of triangles around the island, kept only
 * where the ground is near or below the waterline (no overdraw under the
 * meadow).
 *
 * Each vertex stores the water DEPTH there (sea level − terrain height),
 * computed once from the same terrain function the physics uses. The
 * shader turns depth into colour: turquoise shallows → deep blue, plus a
 * foam band where the depth reaches zero (the shoreline), which wobbles
 * with time. Gentle waves move the vertices;
 * procedural ripples perturb a smooth normal, so the sun glitters on it.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  IcosahedronGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { angleBetween, BASIN_RADIUS, heightAt, ISLAND_DIR, SEA_LEVEL } from './terrain.ts';
import { PLANET_RADIUS } from './track.ts';

const vertexShader = /* glsl */ `
  attribute float depth;
  uniform float uTime;
  varying float vDepth;
  varying vec3 vWorld;
  void main() {
    vec3 dir = normalize(position);
    vec3 p = dir * ${PLANET_RADIUS.toFixed(1)};
    // Two crossing swells; smaller in the shallows so the shoreline stays put.
    float swell = sin(dot(p, vec3(0.55, 0.2, 0.4)) + uTime * 1.1) * 0.5
                + sin(dot(p, vec3(-0.3, 0.6, 0.25)) * 1.3 - uTime * 1.4) * 0.35;
    float amp = 0.09 * smoothstep(0.0, 1.2, depth);
    vec3 world = dir * (${(PLANET_RADIUS + SEA_LEVEL).toFixed(3)} + swell * amp);
    vDepth = depth;
    vWorld = world;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uAmbient;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform vec3 uFoam;
  uniform vec3 uSky;
  varying float vDepth;
  varying vec3 vWorld;
  void main() {
    // Smooth surface with small moving ripples (a cheap procedural normal map).
    vec3 up = normalize(vWorld);
    vec3 w = vWorld * 1.7;
    vec3 ripple = vec3(
      sin(w.y * 1.3 + uTime * 1.7) + sin(w.z * 2.1 - uTime * 1.2),
      sin(w.z * 1.5 + uTime * 1.4) + sin(w.x * 1.9 + uTime * 1.1),
      sin(w.x * 1.2 - uTime * 1.5) + sin(w.y * 2.3 + uTime * 0.9)
    );
    // Fade the ripples out with distance so they don't alias into stripes from afar.
    float camDist = length(cameraPosition - vWorld);
    float near = 1.0 - smoothstep(25.0, 90.0, camDist);
    vec3 n = normalize(up + (ripple - up * dot(ripple, up)) * 0.06 * near);
    vec3 view = normalize(cameraPosition - vWorld);

    float t = smoothstep(0.05, 2.8, vDepth);
    vec3 base = mix(uShallow, uDeep, t);

    // Lighting: wrapped diffuse + a sharp sun glint + sky reflection at grazing angles.
    float diff = clamp(dot(n, uSunDir) * 0.6 + 0.4, 0.0, 1.0);
    vec3 h = normalize(uSunDir + view);
    float spec = pow(max(dot(n, h), 0.0), mix(40.0, 160.0, near)) * mix(0.5, 2.2, near);
    float fres = pow(1.0 - max(dot(view, n), 0.0), 4.0);
    vec3 col = base * (uAmbient + uSunColor * diff * 0.7) + uSunColor * spec;
    col = mix(col, uSky, fres * 0.45);

    // Shoreline foam: a band where the water is very shallow, gently breathing.
    float wob = sin(uTime * 1.6 + vWorld.x * 0.9 + vWorld.z * 0.7) * 0.06 + sin(uTime * 0.9 + vWorld.y * 1.3) * 0.04;
    float foam = 1.0 - smoothstep(0.08 + wob, 0.32 + wob, vDepth);
    // A second, thinner line a little further out that rolls in and out.
    float ring = fract(vDepth * 1.6 - uTime * 0.25);
    foam = max(foam, smoothstep(0.9, 1.0, ring) * (1.0 - smoothstep(0.3, 0.9, vDepth)) * 0.6);
    col = mix(col, uFoam * (uAmbient + uSunColor * 0.8), foam);

    float alpha = mix(0.72, 0.94, t);
    alpha = max(alpha, foam);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface Water {
  mesh: Mesh;
  material: ShaderMaterial;
}

export function createWater(detail = 70): Water {
  // Take a fine icosphere and keep only the faces over the lagoon that are wet.
  const ico = new IcosahedronGeometry(1, detail);
  const src = ico.getAttribute('position') as BufferAttribute;
  const pos: number[] = [];
  const depth: number[] = [];
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), m = new Vector3();
  const depthCache = new Map<string, number>();
  const depthAt = (v: Vector3): number => {
    const k = `${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)}`;
    let d = depthCache.get(k);
    if (d === undefined) depthCache.set(k, (d = SEA_LEVEL - heightAt(v)));
    return d;
  };
  for (let i = 0; i < src.count; i += 3) {
    a.fromBufferAttribute(src, i).normalize();
    b.fromBufferAttribute(src, i + 1).normalize();
    c.fromBufferAttribute(src, i + 2).normalize();
    m.copy(a).add(b).add(c).normalize();
    if (angleBetween(m, ISLAND_DIR) > BASIN_RADIUS * 1.02) continue;
    const da = depthAt(a), db = depthAt(b), dc = depthAt(c);
    if (Math.max(da, db, dc) < -0.4) continue; // entirely on dry land
    for (const [v, d] of [[a, da], [b, db], [c, dc]] as const) {
      pos.push(v.x, v.y, v.z);
      depth.push(Math.max(-1, Math.min(5, d)));
    }
  }
  ico.dispose();

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('depth', new BufferAttribute(new Float32Array(depth), 1));
  // The shader moves vertices from the unit sphere to sea level: give three a bounding sphere at that scale.
  geo.computeBoundingSphere();
  geo.boundingSphere!.center.multiplyScalar(PLANET_RADIUS + SEA_LEVEL);
  geo.boundingSphere!.radius *= PLANET_RADIUS + SEA_LEVEL;

  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new Vector3(0, 1, 0) },
      uSunColor: { value: new Color('#ffd2a0') },
      uAmbient: { value: new Color('#5a5a78') },
      uShallow: { value: new Color('#4fe0cf') },
      uDeep: { value: new Color('#1d6aa8') },
      uFoam: { value: new Color('#ffffff') },
      uSky: { value: new Color('#ffc59a') },
    },
  });
  const mesh = new Mesh(geo, material);
  mesh.name = 'lagoon';
  mesh.renderOrder = 1;
  return { mesh, material };
}
