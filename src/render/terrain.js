// The ground. Rings of ever larger squares follow the camera, so the same mesh shows a footprint-sized dimple
// at your feet and a mountain range on the horizon. Heights, slopes and shadows come from the terrain workers.
import * as THREE from 'three';
import { loadTexture, loadHeights } from '../app/assets.js';
import TerrainWorker from '../workers/terrain.worker.js?worker&inline'; // part of the bundle, so it is never fetched
import { SKY_GLSL, SHADE_GLSL } from './daylight.js';
import { SHADOW_GLSL } from './shadow.js';

const MICRO = 64; // metres covered by the repeating fine-relief tile

export const HEIGHT_GLSL = /* glsl */ `
uniform highp sampler2D tH0, tH1, tH2, tHm; uniform vec4 uT0, uT1, uT2; uniform vec2 uMi;
float lerp4(vec4 h, vec2 f) { return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
float tap(highp sampler2D t, vec4 k, vec2 p) {
  vec2 u = clamp(p / k.x + k.y * 0.5 - 0.5, vec2(0.0), vec2(k.y - 1.001)), i = floor(u); ivec2 q = ivec2(i);
  return lerp4(vec4(texelFetch(t, q, 0).r, texelFetch(t, q + ivec2(1, 0), 0).r, texelFetch(t, q + ivec2(0, 1), 0).r, texelFetch(t, q + ivec2(1, 1), 0).r), u - i);
}
float tapMicro(vec2 p) {
  vec2 u = p / ${MICRO}.0 * 512.0 - 0.5, i = floor(u); ivec2 q = ivec2(i);
  return lerp4(vec4(texelFetch(tHm, q & 511, 0).r, texelFetch(tHm, (q + ivec2(1, 0)) & 511, 0).r, texelFetch(tHm, (q + ivec2(0, 1)) & 511, 0).r, texelFetch(tHm, (q + ivec2(1, 1)) & 511, 0).r), u - i);
}
/** Height at p for a mesh whose squares are c metres wide: detail too small for the mesh is left out. */
float groundHeight(vec2 p, float c) {
  float r = max(abs(p.x), abs(p.y)), w0 = (1.0 - smoothstep(uT0.z, uT0.w, r)) * (1.0 - smoothstep(uT0.x * 4.0, uT0.x * 10.0, c)), w1 = (1.0 - smoothstep(uT1.z, uT1.w, r)) * (1.0 - smoothstep(uT1.x * 4.0, uT1.x * 10.0, c)), h = 0.0;
  if (w0 < 1.0) { if (w1 < 1.0) { vec2 e = vec2(uT2.x * uT2.y), q = e * (0.5 - abs(mod(p / e + 0.5, 2.0) - 1.0)); h = tap(tH2, uT2, q); } if (w1 > 0.0) h = mix(h, tap(tH1, uT1, p), w1); }
  if (w0 > 0.0) h = mix(h, tap(tH0, uT0, p), w0);
  float wm = 1.0 - smoothstep(0.35, 1.3, c); if (wm > 0.0) h += tapMicro(p) * uMi.x * wm; return h;
}`;

const VERT = /* glsl */ `
precision highp float; precision highp int;
${HEIGHT_GLSL}
uniform vec4 uBend; uniform vec3 uGrid; attribute vec3 aPatch; varying vec3 vP, vW;
void main() {
  float lvl = aPatch.z, c = uGrid.x * exp2(lvl); vec2 o = floor(uBend.xy / (2.0 * c) + 0.5) * 2.0 * c, g = position.xz + aPatch.xy, p = o + g * c, d = abs(p - uBend.xy);
  float k = lvl > uGrid.z - 1.5 ? 0.0 : clamp((max(d.x, d.y) / (c * uGrid.y * 0.5) - 0.62) / 0.30, 0.0, 1.0);
  p -= (g - 2.0 * floor(g * 0.5)) * c * k;                  // odd corners slide onto their neighbours before the next ring begins
  float h = groundHeight(p, c * (1.0 + k)); vP = vec3(p.x, h, p.y); vec2 b = p - uBend.xy; vW = vec3(p.x, h - dot(b, b) * uBend.z, p.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const FRAG = /* glsl */ `
precision highp float; precision highp int;
${SKY_GLSL}${SHADOW_GLSL}${SHADE_GLSL}
uniform sampler2D tN0, tN1, tN2, tM0, tM1, tM2, tMi, tA, tB, tC; uniform vec4 uT0, uT1, uT2, uSc, uPad; uniform vec2 uMi, uFar;
uniform vec3 uA1, uA2, uB1, uB2, uC1, uC2, uRough, uGloss, uEmit, uDn, uScanCol; uniform vec4 uScan; varying vec3 vP, vW;
vec2 dec(vec2 e) { vec2 v = e * 2.0 - 1.0; return v * abs(v) * 3.0; }
/** A close pattern plus a larger, turned copy that hides the repeat. xy: normal, z: height. */
vec3 pair(sampler2D t, vec2 p, vec2 dx, vec2 dy, float s) {
  const mat2 R = mat2(0.788, -0.616, 0.616, 0.788); vec3 a = textureGrad(t, p / s, dx / s, dy / s).rgb; float q = s * 6.7; vec3 b = textureGrad(t, R * p / q, R * dx / q, R * dy / q).rgb;
  return vec3((a.xy * 2.0 - 1.0) + ((b.xy * 2.0 - 1.0) * R) * 0.75, mix(a.z, b.z, 0.42));
}
void main() {
  vec2 p = vP.xz, dx = dFdx(p), dy = dFdy(p); float r = max(abs(p.x), abs(p.y)), dist = distance(vW, uEye);
  float w0 = 1.0 - smoothstep(uT0.z, uT0.w, r), w1 = 1.0 - smoothstep(uT1.z, uT1.w, r); vec4 n = vec4(0.5, 0.5, 1.0, 1.0), m = vec4(0.0); vec2 s = vec2(0.0); float k;
  if (w0 < 1.0) {
    if (w1 < 1.0) { k = 1.0 / (uT2.x * uT2.y); vec2 u = p * k + 0.5; n = textureGrad(tN2, u, dx * k, dy * k); m = textureGrad(tM2, u, dx * k, dy * k); s = dec(n.xy) * (1.0 - 2.0 * mod(floor(u), 2.0)); }
    if (w1 > 0.0) { k = 1.0 / (uT1.x * uT1.y); vec4 a = textureGrad(tN1, p * k + 0.5, dx * k, dy * k); s = mix(s, dec(a.xy), w1); n = mix(n, a, w1); m = mix(m, textureGrad(tM1, p * k + 0.5, dx * k, dy * k), w1); }
  }
  if (w0 > 0.0) { k = 1.0 / (uT0.x * uT0.y); vec4 a = textureGrad(tN0, p * k + 0.5, dx * k, dy * k); s = mix(s, dec(a.xy), w0); n = mix(n, a, w0); m = mix(m, textureGrad(tM0, p * k + 0.5, dx * k, dy * k), w0); }
  float ao = n.z, sun = n.w, steep = dot(s, s);
  // The widest tile is coarse. Fine relief looks alike at any size, so an enlarged copy (and a turned one) fills in what it leaves out.
  float ff = (1.0 - w0) * (1.0 - w1) * uFar.y; if (ff > 0.0) {
    const mat2 R = mat2(0.788, -0.616, 0.616, 0.788); float q = 1.0 / uFar.x, q2 = q / 2.63; vec4 f1 = textureGrad(tMi, p * q, dx * q, dy * q), f2 = textureGrad(tMi, R * p * q2, R * dx * q2, R * dy * q2);
    s += (dec(f1.xy) + dec(f2.xy) * R * 0.9) * ff; sun *= mix(1.0, f1.w, ff * (1.0 - smoothstep(0.5, 1.6, steep))); ao *= 1.0 - (1.0 - smoothstep(0.0, 0.55, f1.z)) * 0.3 * ff; m.g = clamp(m.g + (f2.z - 0.5) * 0.35 * ff, 0.0, 1.0);
  }
  // Fine relief underfoot, fading before its repeat could show.
  float fm = uMi.y * (1.0 - smoothstep(130.0, 460.0, dist)); if (fm > 0.0) { vec4 mi = textureGrad(tMi, p / ${MICRO}.0, dx / ${MICRO}.0, dy / ${MICRO}.0); s += dec(mi.xy) * fm; ao *= 1.0 - (1.0 - smoothstep(0.0, 0.55, mi.z)) * 0.35 * fm; sun *= mix(1.0, mi.w, fm * (1.0 - smoothstep(0.5, 1.6, steep))); }
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y));

  // Loose ground.
  vec3 a = pair(tA, p, dx, dy, uSc.x), bump = vec3(a.x, 0.0, -a.y) * uDn.x; float tone = clamp(m.g + (a.z - 0.5) * 0.30, 0.0, 1.0);
  vec3 alb = mix(uA1, uA2, tone) * (0.70 + 0.60 * a.z); float rough = uRough.x, gloss = uGloss.x, mix1 = (a.z - 0.5) * 0.5;
  // Bare rock or clean ice, wrapped around cliffs.
  float wb = smoothstep(0.30, 0.68, m.r - mix1), e = 0.0; vec3 lit = vec3(0.0);
  if (wb > 0.004) {
    vec3 t = pair(tB, p, dx, dy, uSc.y), q = vec3(t.x, 0.0, -t.y); float hb = t.z;
    if (steep > 0.35) {
      vec3 an = abs(N); float side = smoothstep(0.35, 1.1, sqrt(steep)), xs = an.x / (an.x + an.z), yx = dFdx(vP.y), yy = dFdy(vP.y); vec3 u = vec3(0.0), v = u;
      if (xs > 0.1) u = pair(tB, vP.zy, vec2(dx.y, yx), vec2(dy.y, yy), uSc.y); if (xs < 0.9) v = pair(tB, vP.xy, vec2(dx.x, yx), vec2(dy.x, yy), uSc.y); float kx = smoothstep(0.1, 0.9, xs);
      q = mix(q, vec3(0.0, u.y, u.x) * kx + vec3(v.x, v.y, 0.0) * (1.0 - kx), side); hb = mix(hb, mix(v.z, u.z, kx), side);
    }
    bump = mix(bump, q * uDn.y, wb); alb = mix(alb, mix(uB1, uB2, clamp(hb * 0.7 + tone * 0.5 - 0.1, 0.0, 1.0)) * (0.55 + 0.90 * hb), wb); rough = mix(rough, uRough.y, wb); gloss = mix(gloss, uGloss.y, wb); ao *= mix(1.0, 0.55 + 0.45 * smoothstep(0.05, 0.45, hb), wb);
    float gap = smoothstep(0.34, 0.0, hb); lit = uEmit * wb * smoothstep(0.35, 0.9, m.g) * gap * gap;
  }
  // Frost, salt, dark sand or whatever has settled on top.
  float wc = smoothstep(0.16, 0.84, m.b + mix1 * 1.3 + (skyNoise(p * 0.9) - 0.5) * 0.22);
  if (wc > 0.004) { vec3 c = pair(tC, p, dx, dy, uSc.z); bump = mix(bump, vec3(c.x, 0.0, -c.y) * uDn.z, wc); alb = mix(alb, mix(uC1, uC2, clamp(c.z * 0.8 + tone * 0.3 - 0.05, 0.0, 1.0)) * (0.75 + 0.50 * c.z), wc); rough = mix(rough, uRough.z, wc); gloss = mix(gloss, uGloss.z, wc); }
  // Soil swept by the engine.
  if (uPad.z > 0.0) { vec2 v = p - uPad.xy; float l = length(v), an = atan(v.y, v.x), z = exp(-l / uPad.z) * (0.55 + 0.75 * skyNoise(vec2(an * 13.0, l * 0.07))) * uPad.w; alb = mix(alb, mix(uA1, uA2, 0.5) * 1.35, clamp(z, 0.0, 0.75) * (1.0 - wb)); bump *= 1.0 - 0.5 * clamp(z, 0.0, 1.0); }

  vec3 nn = normalize(N + bump); sun *= smoothstep(-0.03, 0.06, dot(N, uSunDir)); if (sun > 0.0) sun *= objectShadow(vP, N);
  vec3 col = shadeGround(alb, nn, vW, sun, ao, rough, gloss) + lit;
  // Survey pulse sweeping outwards.
  if (uScan.w > 0.0) { float q = length(p - uScan.xy) - uScan.z, w = fwidth(q); col += uScanCol * uScan.w * (smoothstep(0.10 + w, 0.0, abs(q)) + 0.10 * exp(min(q, 0.0) * 0.22) * step(q, 0.0) * (0.35 + 0.65 * step(0.5, fract(length(p - uScan.xy))))); }
  gl_FragColor = vec4(throughAir(col, vW), 1.0);
}`;

/** Runs the workers for one site and resolves with its tiles. step(n) reports finished parts out of 7. */
export async function shapeGround(site, sun, step = () => {}) {
  const tiles = [
      { n: 1024, cell: 2 },
      { n: 1024, cell: 6 },
      { n: 1024, cell: site.far || 32 }
    ],
    seed = site.seed || 1;
  const dem = await Promise.all(
    (site.dem || []).map(async (d) => {
      const { data, width } = await loadHeights(d.file),
        h = new Float32Array(data.length),
        k = d.step * 65535;
      for (let i = 0; i < h.length; i++) h[i] = data[i] * k + d.base;
      return { n: width, cell: d.cell, h };
    })
  );
  step(1);
  const make = () => new TerrainWorker();
  const run = (w, msg, move = []) =>
    new Promise((ok, no) => {
      w.onmessage = ({ data }) => {
        if (data.step) step(1);
        else if (data.error) no(new Error(data.error));
        else ok(data.done);
      };
      w.onerror = (e) => no(new Error(e.message || 'terrain worker failed'));
      w.postMessage(msg, move);
    });
  const crew = tiles.map(make);
  try {
    const fields = await Promise.all(
      tiles.map(async (_, level) => {
        const f = await run(crew[level], { job: 'shape', recipe: site.recipe, level, tiles, seed, dem });
        step(1);
        return f;
      })
    );
    const out = await run(
      crew[0],
      { job: 'light', recipe: site.recipe, tiles, fields, sun, seed },
      fields.flatMap((f) => [f.h.buffer, f.rock.buffer, f.tone.buffer, f.third.buffer])
    );
    return out;
  } finally {
    crew.forEach((w) => w.terminate());
  }
}

/** One square patch of the rings, overlapping its neighbours by a cell so that no gap can open between them. */
function patch(n) {
  const p = [],
    ix = [],
    w = n + 3;
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) p.push(i - 1, 0, j - 1);
  for (let j = 0; j < w - 1; j++)
    for (let i = 0; i < w - 1; i++) {
      const a = j * w + i,
        b = a + w,
        c = a + 1,
        d = b + 1;
      if ((i + j) & 1) ix.push(a, b, c, b, d, c);
      else ix.push(a, b, d, a, d, c);
    }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  return g;
}

export class Terrain {
  /** data: result of shapeGround. look: site.ground. */
  constructor(data, look, day, tier) {
    this.data = data;
    this.day = day;
    const [t0, t1, t2] = data.tiles,
      mi = data.micro;
    this.micro = look.micro ?? 1;
    const height = (t) => {
      const x = new THREE.DataTexture(t.h, t.n, t.n, THREE.RedFormat, THREE.FloatType);
      x.minFilter = x.magFilter = THREE.NearestFilter;
      x.needsUpdate = true;
      return x;
    };
    const slopes = (t, wrap) => {
      const x = new THREE.DataTexture(t.mips[0].data, t.mips[0].width, t.mips[0].height);
      x.mipmaps = t.mips;
      x.generateMipmaps = false;
      x.magFilter = THREE.LinearFilter;
      x.minFilter = THREE.LinearMipmapLinearFilter;
      x.wrapS = x.wrapT = wrap;
      x.anisotropy = tier.aniso;
      x.needsUpdate = true;
      return x;
    };
    const masks = (t, wrap) => {
      const x = new THREE.DataTexture(t.M, t.n, t.n);
      x.generateMipmaps = true;
      x.magFilter = THREE.LinearFilter;
      x.minFilter = THREE.LinearMipmapLinearFilter;
      x.wrapS = x.wrapT = wrap;
      x.needsUpdate = true;
      return x;
    };
    const C = THREE.ClampToEdgeWrapping,
      X = THREE.MirroredRepeatWrapping,
      R = THREE.RepeatWrapping,
      tile = (t) => {
        const h = (t.n * t.cell) / 2;
        return new THREE.Vector4(t.cell, t.n, h * 0.82, h * 0.97);
      };
    this.tiles = [t0, t1, t2].map((t) => ({ ...t, a: ((t.n * t.cell) / 2) * 0.82, b: ((t.n * t.cell) / 2) * 0.97 }));
    const c3 = (a) => new THREE.Vector3(...a),
      A = look.a,
      B = look.b,
      K = look.c || look.b,
      N = tier.grid,
      base = 0.25,
      reach = t2.n * t2.cell * 0.75,
      L = Math.ceil(Math.log2(reach / ((base * N) / 2))) + 1;
    this.u = {
      ...day.u,
      tH0: { value: height(t0) },
      tH1: { value: height(t1) },
      tH2: { value: height(t2) },
      tHm: { value: height(mi) },
      uT0: { value: tile(t0) },
      uT1: { value: tile(t1) },
      uT2: { value: tile(t2) },
      uMi: { value: new THREE.Vector2(this.micro, look.microShade ?? this.micro) },
      tN0: { value: slopes(t0, C) },
      tN1: { value: slopes(t1, C) },
      tN2: { value: slopes(t2, X) },
      tM0: { value: masks(t0, C) },
      tM1: { value: masks(t1, C) },
      tM2: { value: masks(t2, X) },
      tMi: { value: slopes(mi, R) },
      tA: { value: null },
      tB: { value: null },
      tC: { value: null },
      uGrid: { value: new THREE.Vector3(base, N, L) },
      uFar: { value: new THREE.Vector2(t2.cell * 15, look.farDetail ?? 0.75) },
      uFirst: { value: 0 },
      uSc: { value: new THREE.Vector4(A.scale || 2, B.scale || 3, K.scale || 2, 0) },
      uPad: { value: new THREE.Vector4(0, 0, look.pad ?? 0, 0) },
      uA1: { value: c3(A.dark) },
      uA2: { value: c3(A.light) },
      uB1: { value: c3(B.dark) },
      uB2: { value: c3(B.light) },
      uC1: { value: c3(K.dark) },
      uC2: { value: c3(K.light) },
      uRough: { value: new THREE.Vector3(A.rough ?? 1, B.rough ?? 1, K.rough ?? 1) },
      uGloss: { value: new THREE.Vector3(A.gloss || 0, B.gloss || 0, K.gloss || 0) },
      uDn: { value: new THREE.Vector3(A.bump ?? 0.9, B.bump ?? 1, K.bump ?? 0.9) },
      uEmit: { value: c3(look.emit || [0, 0, 0]) },
      uScan: { value: new THREE.Vector4(0, 0, 0, 0) },
      uScanCol: { value: new THREE.Vector3(1, 1, 1) }
    };
    const geo = patch(N / 4),
      max = 16 + 12 * (L - 1);
    this.slots = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.slots.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aPatch', this.slots);
    geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u }));
    this.mesh.frustumCulled = false;
    this.object = new THREE.Group();
    this.object.add(this.mesh);
    this.N = N;
    this.L = L;
    this.base = base;
    this._box = new THREE.Box3();
    this._fr = new THREE.Frustum();
    this._pm = new THREE.Matrix4();
    this.look = look;
    this.aniso = tier.aniso;
    this.range = this.tiles.map((t) => {
      let lo = 1e9,
        hi = -1e9;
      for (const h of t.h) {
        if (h < lo) lo = h;
        if (h > hi) hi = h;
      }
      return [lo - 1, hi + 1];
    });
  }

  /** Choose the patches this camera can see. Without a camera every patch is drawn, for views in all directions. */
  aim(cam, x = cam.position.x, z = cam.position.z) {
    const { N, L, base } = this,
      q = N / 4,
      a = this.slots.array,
      bend = this.u.uBend.value.z;
    let n = 0;
    if (cam) this._fr.setFromProjectionMatrix(this._pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (let l = 0; l < L; l++) {
      const c = base * 2 ** l,
        ox = Math.floor(x / (2 * c) + 0.5) * 2 * c,
        oz = Math.floor(z / (2 * c) + 0.5) * 2 * c,
        far = Math.max(Math.abs(x), Math.abs(z)) + N * c * 0.5,
        r = this.range[far < this.tiles[0].a ? 0 : far < this.tiles[1].a ? 1 : 2],
        sag = 2 * (N * c * 0.5) ** 2 * bend;
      for (let j = -2; j < 2; j++)
        for (let i = -2; i < 2; i++) {
          if (l && i >= -1 && i < 1 && j >= -1 && j < 1) continue; // the finer ring covers the middle
          if (cam) {
            this._box.min.set(ox + (i * q - 2) * c, r[0] - sag, oz + (j * q - 2) * c);
            this._box.max.set(ox + ((i + 1) * q + 2) * c, r[1], oz + ((j + 1) * q + 2) * c);
            if (!this._fr.intersectsBox(this._box)) continue;
          }
          a[n * 3] = i * q;
          a[n * 3 + 1] = j * q;
          a[n * 3 + 2] = l;
          n++;
        }
    }
    this.mesh.geometry.instanceCount = n;
    this.slots.needsUpdate = true;
  }

  async load() {
    const k = this.look,
      get = (n) => loadTexture(`textures/ground/${n}.webp`, { srgb: false, repeat: true, aniso: this.aniso });
    const [a, b, c] = await Promise.all([get(k.a.tex), get(k.b.tex), get((k.c || k.b).tex)]);
    this.u.tA.value = a;
    this.u.tB.value = b;
    this.u.tC.value = c;
    return this;
  }

  /** Ground height in metres, the same surface the graphics card draws. */
  height(x, z) {
    const r = Math.max(Math.abs(x), Math.abs(z)),
      [a, b, c] = this.tiles,
      w = (t) => {
        const e = Math.min(1, Math.max(0, (r - t.a) / (t.b - t.a)));
        return 1 - e * e * (3 - 2 * e);
      },
      w0 = w(a),
      w1 = w(b);
    let h = 0;
    if (w0 < 1) {
      if (w1 < 1) {
        const e = c.n * c.cell,
          m = (v) => {
            let q = (v / e + 0.5) % 2;
            if (q < 0) q += 2;
            return (0.5 - Math.abs(q - 1)) * e;
          };
        h = look(c, m(x), m(z));
      }
      if (w1 > 0) h += (look(b, x, z) - h) * w1;
    }
    if (w0 > 0) h += (look(a, x, z) - h) * w0;
    const mi = this.data.micro,
      n = mi.n,
      u = x / mi.cell - 0.5,
      v = z / mi.cell - 0.5,
      i = Math.floor(u),
      j = Math.floor(v),
      f = u - i,
      g = v - j,
      i0 = i & (n - 1),
      j0 = (j & (n - 1)) * n,
      i1 = (i + 1) & (n - 1),
      j1 = ((j + 1) & (n - 1)) * n;
    return (
      h +
      ((mi.h[j0 + i0] * (1 - f) + mi.h[j0 + i1] * f) * (1 - g) + (mi.h[j1 + i0] * (1 - f) + mi.h[j1 + i1] * f) * g) * this.micro
    );
  }

  /** Height of the mesh as drawn for an eye at (ex, ez), whose squares grow with distance. Keeps far stones on the ground. */
  drawn(x, z, ex, ez) {
    const d = Math.max(Math.abs(x - ex), Math.abs(z - ez)),
      H2 = this.N * 0.5,
      l = Math.max(0, Math.ceil(Math.log2(d / (H2 * 0.96) / this.base))),
      c = this.base * 2 ** l;
    if (c < 1) return this.height(x, z);
    const m = Math.min(1, Math.max(0, (d / (c * H2) - 0.62) / 0.3)),
      k = c * (1 + m),
      a = this._mesh(x, z, c, k);
    return m > 0 ? a + (this._mesh(x, z, c * 2, k) - a) * m : a;
  }

  _mesh(x, z, c, k) {
    const i = Math.floor(x / c) * c,
      j = Math.floor(z / c) * c,
      f = (x - i) / c,
      g = (z - j) / c,
      a = this._coarse(i, j, k),
      b = this._coarse(i + c, j, k),
      e = this._coarse(i, j + c, k),
      h = this._coarse(i + c, j + c, k);
    return (a * (1 - f) + b * f) * (1 - g) + (e * (1 - f) + h * f) * g;
  }

  /** The shader's groundHeight without fine relief, for squares of size c. */
  _coarse(x, z, c) {
    const r = Math.max(Math.abs(x), Math.abs(z));
    let h = look(this.tiles[2], x, z);
    for (let t = 1; t >= 0; t--) {
      const e = this.tiles[t],
        k = Math.min(1, Math.max(0, (r - e.a) / (e.b - e.a))),
        m = Math.min(1, Math.max(0, (c - e.cell * 4) / (e.cell * 6))),
        w = (1 - k * k * (3 - 2 * k)) * (1 - m * m * (3 - 2 * m));
      if (w > 0) h += (look(e, x, z) - h) * w;
    }
    return h;
  }

  /** Average ground around a point, for standing things on. */
  level(x, z, r = 0.6) {
    let s = 0;
    for (let i = 0; i < 6; i++) s += this.height(x + Math.cos(i * 1.047) * r, z + Math.sin(i * 1.047) * r);
    return s / 6;
  }

  normal(x, z, e = 0.5, out = new THREE.Vector3()) {
    return out
      .set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e))
      .normalize();
  }

  /** Material weights at a point: { rock, tone, third, sun } from 0 to 1. */
  mask(x, z) {
    const r = Math.max(Math.abs(x), Math.abs(z)),
      t = r < this.tiles[0].a ? this.tiles[0] : r < this.tiles[1].a ? this.tiles[1] : this.tiles[2],
      i = Math.max(0, Math.min(t.n - 1, Math.floor(x / t.cell + t.n / 2))),
      j = Math.max(0, Math.min(t.n - 1, Math.floor(z / t.cell + t.n / 2))),
      k = (j * t.n + i) * 4,
      m = t.M,
      s = t.mips[0].data;
    return { rock: m[k] / 255, tone: m[k + 1] / 255, third: m[k + 2] / 255, sun: s[k + 3] / 255 };
  }

  /** Strength 0..1 of the swept patch under the ship. */
  sweep(x, z, k) {
    this.u.uPad.value.x = x;
    this.u.uPad.value.y = z;
    this.u.uPad.value.w = k;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    for (const k of ['tH0', 'tH1', 'tH2', 'tHm', 'tN0', 'tN1', 'tN2', 'tM0', 'tM1', 'tM2', 'tMi']) this.u[k].value.dispose();
    this.object.removeFromParent();
  }
}

function look(t, x, z) {
  const n = t.n;
  let u = x / t.cell + n / 2 - 0.5,
    v = z / t.cell + n / 2 - 0.5;
  u = u < 0 ? 0 : u > n - 1.001 ? n - 1.001 : u;
  v = v < 0 ? 0 : v > n - 1.001 ? n - 1.001 : v;
  const i = Math.floor(u),
    j = Math.floor(v),
    f = u - i,
    g = v - j,
    k = j * n + i,
    h = t.h;
  return (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + n] * (1 - f) + h[k + n + 1] * f) * g;
}
