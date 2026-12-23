// Seas and lakes: the Atlantic off Namibia, liquid methane on Titan and a lava lake on Io.
// One wide disc of ever larger rings follows the eye. The shader looks up the ground beneath to find how deep the liquid is.
import * as THREE from 'three';
import { SKY_GLSL, SHADE_GLSL } from './daylight.js';
import { HEIGHT_GLSL } from './terrain.js';
import { stream } from '../worlds/terrain/noise.js';

/** A tile of small waves that repeats without a seam: rg = slope, b = height. */
function waves(n = 256, seed = 4) {
  const r = stream(seed),
    list = [],
    h = new Float32Array(n * n),
    d = new Uint8Array(n * n * 4);
  let sum = 0;
  for (let i = 0; i < 46; i++) {
    const a = (r() - 0.5) * 2.6,
      k = 2 + r() * r() * 30,
      x = Math.round(Math.cos(a) * k),
      y = Math.round(Math.sin(a) * k),
      l = Math.hypot(x, y) || 1,
      amp = Math.pow(l, -1.25);
    list.push([x, y, r() * 6.283, amp]);
    sum += amp * amp;
  }
  const s = 0.42 / Math.sqrt(sum / 2);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (const [x, y, p, a] of list) v += a * Math.sin(((x * i + y * j) / n) * 6.28318 + p);
      h[j * n + i] = v * s;
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const dx = (h[j * n + ((i + 1) % n)] - h[j * n + ((i + n - 1) % n)]) * 3.2,
        dy = (h[((j + 1) % n) * n + i] - h[((j + n - 1) % n) * n + i]) * 3.2,
        k = (j * n + i) * 4;
      d[k] = Math.max(0, Math.min(255, dx * 127 + 127.5));
      d[k + 1] = Math.max(0, Math.min(255, dy * 127 + 127.5));
      d[k + 2] = Math.max(0, Math.min(255, h[j * n + i] * 90 + 127.5));
      d[k + 3] = 255;
    }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const VERT = /* glsl */ `
uniform vec4 uBend; uniform float uLevel; varying vec3 vP, vW;
void main() { vec2 p = uBend.xy + position.xz, b = position.xz; vP = vec3(p.x, uLevel, p.y); vW = vec3(p.x, uLevel - dot(b, b) * uBend.z, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`;

const HEAD = /* glsl */ `
precision highp float; precision highp int; ${SKY_GLSL}${SHADE_GLSL}${HEIGHT_GLSL}
uniform sampler2D tWave; uniform float uTime, uLevel, uClear; uniform vec4 uWave, uSurf; uniform vec3 uDeep, uShallow, uFoam; varying vec3 vP, vW;
float depthAt(vec2 p) {                                                         // without the finest relief, which would speckle the shoreline
  float r = max(abs(p.x), abs(p.y)), w0 = 1.0 - smoothstep(uT0.z, uT0.w, r), w1 = 1.0 - smoothstep(uT1.z, uT1.w, r), h = 0.0;
  if (w0 < 1.0) { if (w1 < 1.0) { vec2 e = vec2(uT2.x * uT2.y), q = e * (0.5 - abs(mod(p / e + 0.5, 2.0) - 1.0)); h = tap(tH2, uT2, q); } if (w1 > 0.0) h = mix(h, tap(tH1, uT1, p), w1); }
  if (w0 > 0.0) h = mix(h, tap(tH0, uT0, p), w0); return uLevel - h;
}
vec3 wave(vec2 p) { return texture2D(tWave, p).xyz * 2.0 - 1.0; }`;

const SEA = /* glsl */ `${HEAD}
void main() {
  vec3 V = uEye - vW; float dist = length(V); V /= dist; vec2 p = vP.xz; float dep = depthAt(p), t = uTime * uWave.z; vec2 w = vec2(uWave.w, sqrt(1.0 - uWave.w * uWave.w));
  // Ripples, chop and swell, drifting at their own speeds. Far away they blur into a rougher mirror.
  vec3 a = wave(p / 5.3 + w * t * 0.10), b = wave(p.yx / 17.0 + vec2(0.31, 0.7) + w.yx * t * 0.055), c = wave(p / 71.0 - w * t * 0.022 + 0.4), d = wave(p.yx / 310.0 + w * t * 0.008);
  float near = exp(-dist / 60.0), mid = exp(-dist / 420.0), calm = smoothstep(0.0, 1.6, dep); vec2 s = (a.xy * 0.55 * near + b.xy * 0.75 * mid + c.xy * 0.55 * exp(-dist / 2600.0) + d.xy * 0.35 * exp(-dist / 14000.0)) * uWave.x * (0.35 + 0.65 * calm);
  float foam = 0.0;
  if (uSurf.x > 0.0) {                                                         // breakers rolling in: their distance from the beach follows the depth
    float run = dep / uSurf.y + (wave(p.yx / 260.0).z + wave(p / 97.0 + 0.3).z * 0.5) * 9.0, ph = run / uSurf.z + t * 0.085, k = fract(ph), band = smoothstep(uSurf.w, uSurf.w * 0.25, dep) * smoothstep(-0.10, 0.12, dep), up = smoothstep(0.55, 0.985, k) * smoothstep(1.0, 0.985, k);
    float lace = wave(p / 3.1 + w * t * 0.05).z * 0.5 + wave(p.yx / 1.3).z * 0.35 + wave(p / 11.0).z * 0.4, trail = smoothstep(0.0, 0.06, k) * exp(-k * 3.4);
    foam = band * clamp((trail * 1.5 + up * 0.35) * (0.55 + lace * 1.1) * (0.5 + 0.5 * wave(p.yx / 43.0 + floor(ph) * 0.37).z + 0.35), 0.0, 1.0); foam = max(foam, smoothstep(0.16, 0.0, dep + lace * 0.10 - 0.03 * sin(t * 0.7 + p.y * 0.02)) * 0.85);
    s.x -= up * 0.35 * band;
  }
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y)); float nv = clamp(dot(n, V), 0.02, 1.0), rough = clamp(uWave.y + 0.30 * (1.0 - exp(-dist / 900.0)), 0.04, 0.6), F = uWave.x > 0.0 ? 0.02 + 0.98 * pow(1.0 - nv, 5.0) * (1.0 - rough * 0.85) : 0.0;
  vec3 r = reflect(-V, n); r.y = abs(r.y) + rough * 0.12; vec3 sky = skyColor(normalize(r)), h = normalize(V + uSunDir); float spec = min(ggx(max(dot(n, h), 0.0), rough * rough + 0.004), 260.0) * (0.02 + 0.98 * pow(1.0 - clamp(dot(V, h), 0.0, 1.0), 5.0)) * 0.25;
  float thick = max(dep, 0.0) / max(nv, 0.25), see = 1.0 - exp(-thick * uClear);
  vec3 body = mix(uShallow, uDeep, smoothstep(0.3, 9.0, dep)) * (uSunCol * max(uSunDir.y, 0.0) * 0.31831 + uAmb), col = mix(body, sky, F) + uSunCol * spec * smoothstep(0.0, 0.08, uSunDir.y);
  vec3 white = uFoam * (uSunCol * (0.25 + 0.75 * max(uSunDir.y, 0.0)) * 0.31831 + uAmb); col = mix(col, white, foam); float al = clamp(mix(see, 1.0, max(F, foam)), 0.0, 1.0) * smoothstep(-0.02, 0.05, dep + foam * 0.05);
  gl_FragColor = vec4(throughAir(col, vW), al);
}`;

const LAVA = /* glsl */ `${HEAD}
vec2 hash2(vec2 p) { return vec2(skyHash(p), skyHash(p + 37.7)); }
/** Distance to the nearest gap between rafts of crust, and a number for each raft. */
vec3 rafts(vec2 p) {
  vec2 i = floor(p), f = fract(p), mr = vec2(0.0), mg = vec2(0.0); float md = 8.0, me = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + 0.5 + 0.42 * sin(uTime * 0.012 + 6.283 * hash2(i + g)) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = mg + vec2(x, y), r = g + 0.5 + 0.42 * sin(uTime * 0.012 + 6.283 * hash2(i + g)) - f; if (dot(mr - r, mr - r) > 1e-4) me = min(me, dot(0.5 * (mr + r), normalize(r - mr))); }
  return vec3(me, hash2(i + mg));
}
vec3 glow(float t) { return vec3(1.0, 0.20, 0.018) * smoothstep(0.0, 0.5, t) * 3.2 + vec3(1.0, 0.42, 0.05) * smoothstep(0.42, 0.85, t) * 16.0 + vec3(1.0, 0.72, 0.30) * smoothstep(0.82, 1.0, t) * 40.0; }
void main() {
  vec3 V = uEye - vW; float dist = length(V); V /= dist; vec2 p = vP.xz + vec2(uTime * 0.035, uTime * 0.018); float dep = depthAt(vP.xz);
  vec2 q = p + (wave(p / 90.0).xy * 11.0 + wave(p.yx / 23.0).yx * 2.6); vec3 A = rafts(q / 92.0), B = rafts(q / 21.0 + 4.3); float px = dist * dist / 60000.0 + dist / 1200.0;
  // Hot rock shows where rafts pull apart, and brightest along the shore, where the crust grinds and breaks. Far lines keep their total light.
  float shore = exp(-max(dep, 0.0) * 1.1), rip = wave(p / 41.0 + 0.2).z * 0.5 + 0.5, wa = (0.55 + 1.5 * rip * rip) / 92.0, wb = 0.42 / 21.0, ea = wa + px / 92.0, eb = wb + px / 21.0;
  float g1 = (1.0 - smoothstep(0.0, ea, A.x)) * wa / ea, g2 = (1.0 - smoothstep(0.0, eb, B.x)) * wb / eb * smoothstep(0.62, 0.95, A.y + shore * 0.7);
  float heat = clamp(g1 * (0.55 + 0.55 * rip) + g2 * 0.55 + shore * 0.45 * smoothstep(0.25, 0.8, wave(q / 5.0).z * 0.5 + 0.5 + shore * 0.2), 0.0, 1.0), pulse = 0.85 + 0.15 * sin(uTime * 0.7 + A.z * 20.0);
  vec2 s = (wave(q / 2.1).xy * 0.55 + wave(q.yx / 7.0).xy * 0.6) * exp(-dist / 260.0); vec3 n = normalize(vec3(-s.x, 1.0, -s.y)); vec3 alb = mix(uDeep, uShallow, clamp(A.z * 0.6 + wave(q / 3.3).z * 0.35 + 0.2, 0.0, 1.0));
  vec3 col = shadeGround(alb, n, vW, 1.0, 1.0, 0.5, 0.35) * (1.0 - heat * 0.8) + glow(heat * pulse); gl_FragColor = vec4(throughAir(col, vW), smoothstep(-0.05, 0.10, dep));
}`;

export class Liquid {
  /** look: { fluid: 'sea' | 'lava', deep, shallow, foam, murk, height, rough, speed, angle, surf: [on, beach slope, metres between waves, depth where they break] } */
  constructor(terrain, day, level, look) {
    const lava = look.fluid === 'lava',
      rings = [0],
      n = 96;
    for (let r = 0.6; r < 90000; r *= 1.16) rings.push(r);
    const p = [],
      ix = [];
    for (const r of rings)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.28319;
        p.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      }
    for (let j = 0; j < rings.length - 1; j++)
      for (let i = 0; i < n; i++) {
        const a = j * n + i,
          b = j * n + ((i + 1) % n),
          c = a + n,
          d = b + n;
        ix.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    const v = (a) => new THREE.Vector3(...(a || [0, 0, 0])),
      t = terrain.u;
    this.u = {
      ...day.u,
      tH0: t.tH0,
      tH1: t.tH1,
      tH2: t.tH2,
      tHm: t.tHm,
      uT0: t.uT0,
      uT1: t.uT1,
      uT2: t.uT2,
      uMi: t.uMi,
      tWave: { value: waves() },
      uTime: { value: 0 },
      uLevel: { value: level },
      uClear: { value: look.murk ?? 0.9 },
      uWave: {
        value: new THREE.Vector4(look.height ?? 0.5, look.rough ?? 0.1, look.speed ?? 1, Math.cos((look.angle ?? 60) / 57.2958))
      },
      uSurf: { value: new THREE.Vector4(...(look.surf || [0, 1, 1, 1])) },
      uDeep: { value: v(look.deep) },
      uShallow: { value: v(look.shallow) },
      uFoam: { value: v(look.foam || [0.8, 0.8, 0.8]) }
    };
    this.object = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: VERT,
        fragmentShader: lava ? LAVA : SEA,
        transparent: true,
        depthWrite: true,
        side: THREE.DoubleSide
      })
    );
    this.object.frustumCulled = false;
    this.object.renderOrder = -5;
  }

  update(t) {
    this.u.uTime.value = t;
  }

  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.u.tWave.value.dispose();
    this.object.removeFromParent();
  }
}
