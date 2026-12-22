// Stones, from pebbles to blocks the size of a van. Their places come from a seeded hash of the ground, so every
// visit finds the same ones, and only those near the player exist at any moment.
import * as THREE from 'three';
import { SKY_GLSL, SHADE_GLSL } from './daylight.js';
import { SHADOW_GLSL, CASTER } from './shadow.js';
import { Noise, stream, smooth } from '../worlds/terrain/noise.js';

const SHAPES = 5;

const VERT = /* glsl */ `
uniform vec4 uBend; attribute vec4 aInfo; varying vec3 vP, vW, vN, vO; varying vec4 vI;
void main() {
  vec4 w = instanceMatrix * vec4(position, 1.0); vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vP = w.xyz; vec2 b = w.xz - uBend.xy; w.y -= dot(b, b) * uBend.z; vW = w.xyz; vO = position * sc; vN = normalize(mat3(instanceMatrix) * (normal / (sc * sc))); vI = aInfo;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
precision highp float; ${SKY_GLSL}${SHADOW_GLSL}${SHADE_GLSL}
uniform sampler2D tB; uniform vec3 uB1, uB2, uDust; uniform vec4 uRk; varying vec3 vP, vW, vN, vO; varying vec4 vI;
void main() {
  vec3 N = normalize(vN), a = abs(N), w = pow(a, vec3(5.0)); w /= w.x + w.y + w.z; vec3 p = vP / uRk.x + vI.x * 7.0, dx = dFdx(p), dy = dFdy(p), bump = vec3(0.0); float h = 0.0;
  if (w.x > 0.02) { vec3 t = textureGrad(tB, p.zy, dx.zy, dy.zy).rgb; bump += w.x * vec3(0.0, t.y * 2.0 - 1.0, t.x * 2.0 - 1.0); h += w.x * t.z; }
  if (w.y > 0.02) { vec3 t = textureGrad(tB, p.xz, dx.xz, dy.xz).rgb; bump += w.y * vec3(t.x * 2.0 - 1.0, 0.0, 1.0 - t.y * 2.0); h += w.y * t.z; }
  if (w.z > 0.02) { vec3 t = textureGrad(tB, p.xy, dx.xy, dy.xy).rgb; bump += w.z * vec3(t.x * 2.0 - 1.0, t.y * 2.0 - 1.0, 0.0); h += w.z * t.z; }
  vec3 n = normalize(N + bump * uRk.y); float up = (vP.y - vI.y) / max(vI.z, 0.01);                    // 0 at the ground, 1 at the top
  vec3 alb = mix(uB1, uB2, clamp(h * 0.75 + vI.w * 0.5 - 0.1, 0.0, 1.0)) * (0.55 + 0.9 * h) * (0.82 + 0.36 * vI.w);
  float dust = clamp(smoothstep(0.45, 0.95, N.y + (h - 0.5) * 0.7) * uRk.z + smoothstep(0.20, 0.0, up) * 0.32, 0.0, 1.0); alb = mix(alb, uDust, dust);
  float ao = smoothstep(-0.25, 0.55, up) * 0.65 + 0.35, sun = objectShadow(vP, N) * smoothstep(-0.02, 0.08, dot(N, uSunDir)) * vI.x;
  gl_FragColor = vec4(throughAir(shadeGround(alb, n, vW, sun * smoothstep(0.02, 0.30, h + 0.12), ao, uRk.w, 0.0), vW), 1.0);
}`;

/** One stone: a ball cut by random planes, softened and roughened. */
function shape(seed, detail, { cuts = 10, soft = 18, flat = 0.75, rough = 0.09, round = 0 }) {
  const g = new THREE.IcosahedronGeometry(1, detail),
    r = stream(seed * 31 + 7),
    nz = new Noise(seed),
    planes = [];
  for (let i = 0; i < cuts; i++) {
    const y = r() * 2 - 1,
      a = r() * 6.283,
      s = Math.sqrt(1 - y * y);
    planes.push([Math.cos(a) * s, y, Math.sin(a) * s, 0.5 + r() * r() * 0.55]);
  }
  const R = (x, y, z) => {
    let s = Math.pow(1 / 1.02, soft);
    for (const p of planes) {
      const d = x * p[0] + y * p[1] + z * p[2];
      if (d > 0) s += Math.pow(d / p[3], soft);
    }
    const cut = Math.pow(s, -1 / soft),
      b = cut + (0.86 - cut) * round;
    return b * (1 + rough * nz.fbm(x * 1.7 + y * 0.9 + 3, z * 1.7 - y * 1.1 + 5, 4, 0.5));
  };
  const P = g.attributes.position,
    N = g.attributes.normal,
    v = new THREE.Vector3(),
    t = new THREE.Vector3(),
    b = new THREE.Vector3(),
    q = new THREE.Vector3(),
    at = (d, o) => {
      d.normalize();
      const k = R(d.x, d.y, d.z);
      return o.set(d.x * k, d.y * k * flat, d.z * k);
    },
    p0 = new THREE.Vector3(),
    p1 = new THREE.Vector3(),
    p2 = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize();
    t.set(-v.z, 0, v.x);
    if (t.lengthSq() < 1e-4) t.set(1, 0, 0);
    t.normalize();
    b.crossVectors(v, t);
    const e = detail > 2 ? 0.04 : detail > 1 ? 0.08 : 0.16;
    at(q.copy(v), p0);
    at(q.copy(v).addScaledVector(t, e), p1);
    at(q.copy(v).addScaledVector(b, e), p2);
    p1.sub(p0);
    p2.sub(p0);
    q.crossVectors(p1, p2).normalize();
    if (q.dot(v) < 0) q.negate();
    P.setXYZ(i, p0.x, p0.y, p0.z);
    N.setXYZ(i, q.x, q.y, q.z);
  }
  return g;
}

const CLASSES = [
  // size range (m), square size of the hash (m), view distance (m), detail bands [distance, icosphere subdivision]
  {
    lo: 1.5,
    hi: 7,
    cell: 60,
    far: 900,
    lod: [
      [70, 5],
      [260, 3],
      [1e9, 1]
    ]
  },
  {
    lo: 0.5,
    hi: 1.5,
    cell: 24,
    far: 330,
    lod: [
      [26, 4],
      [120, 2],
      [1e9, 1]
    ]
  },
  {
    lo: 0.16,
    hi: 0.5,
    cell: 9,
    far: 84,
    lod: [
      [16, 3],
      [1e9, 2]
    ]
  },
  {
    lo: 0.05,
    hi: 0.16,
    cell: 3.2,
    far: 24,
    lod: [
      [5, 2],
      [1e9, 0]
    ]
  }
];

export class Rocks {
  /**
   * look: { count: stones over 1 m per hectare, slope: how fast small ones multiply, style, size: scale of view distance }
   * clear: [{ x, z, r }] places that must stay free.
   */
  constructor(terrain, look, day, tier, { seed = 1, clear = [] } = {}) {
    this.t = terrain;
    this.look = look;
    this.seed = seed;
    this.clear = clear;
    this.k = tier.rocks;
    this.object = new THREE.Group();
    const g = terrain.look;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        ...day.u,
        tB: terrain.u.tB,
        uB1: { value: new THREE.Vector3(...(look.dark || g.b.dark)) },
        uB2: { value: new THREE.Vector3(...(look.light || g.b.light)) },
        uDust: { value: new THREE.Vector3(...(look.dust || g.a.light.map((v, i) => (v + g.a.dark[i]) / 2))) },
        uRk: { value: new THREE.Vector4(look.scale || 1.6, look.bump ?? 0.75, look.dusty ?? 0.6, 1) }
      }
    });
    this.meshes = new Map();
    this.nz = new Noise(seed + 77);
    this.classes = CLASSES.map((c) => ({ ...c, at: null, solid: [] }));
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this.solid = [];
  }

  _mesh(ci, si, li) {
    const key = ci * 100 + si * 10 + li;
    let m = this.meshes.get(key);
    if (m) return m;
    const c = this.classes[ci],
      cap = ci === 3 ? 700 : 620;
    const geo = (this._geo ||= new Map()),
      d = c.lod[li][1],
      gk = si * 10 + d;
    if (!geo.has(gk)) geo.set(gk, shape(this.seed * 7 + si, d, this.look.style || {}));
    const g = geo.get(gk).clone();
    const info = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    g.setAttribute('aInfo', info);
    m = new THREE.InstancedMesh(g, this.mat, cap);
    m.frustumCulled = false;
    m.count = 0;
    m.userData.info = info;
    if (ci < 3 && li < 2) m.layers.enable(CASTER);
    this.object.add(m);
    this.meshes.set(key, m);
    return m;
  }

  /** How rocky a spot is, relative to the site's average. */
  _here(x, z, size) {
    const k = this.t.mask(x, z),
      patch = this.nz.fbm(x / 90, z / 90, 3),
      f =
        (0.3 + 1.9 * smooth(-0.1, 0.8, patch)) *
        (0.35 + 4.2 * k.rock * k.rock + (size > 0.4 ? 0.4 : 0.8) * (this.look.tone || 0) * k.tone) *
        (1 - (this.look.sink || 0) * k.third),
      e = 4,
      sl =
        Math.hypot(this.t.height(x + e, z) - this.t.height(x - e, z), this.t.height(x, z + e) - this.t.height(x, z - e)) /
        (2 * e);
    return f * (1 - smooth(0.45, 0.8, sl));
  }

  _build(ci, px, pz) {
    const c = this.classes[ci],
      L = this.look,
      q = L.slope || 2.3,
      far = c.far * (L.size || 1),
      n0 = Math.floor((px - far) / c.cell),
      n1 = Math.floor((px + far) / c.cell),
      m0 = Math.floor((pz - far) / c.cell),
      m1 = Math.floor((pz + far) / c.cell);
    const per = (L.count / 1e4) * (Math.pow(c.lo, -q) - Math.pow(c.hi, -q)) * c.cell * c.cell * this.k,
      fill = new Map();
    c.solid = [];
    for (let j = m0; j <= m1; j++)
      for (let i = n0; i <= n1; i++) {
        const cx = (i + 0.5) * c.cell,
          cz = (j + 0.5) * c.cell,
          dc = Math.hypot(cx - px, cz - pz);
        if (dc > far + c.cell * 0.7) continue;
        const r = stream((Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(ci + 1, 83492791) ^ this.seed) >>> 0),
          want = per * this._here(cx, cz, c.lo),
          n = Math.min(40, Math.floor(want) + (r() < want % 1 ? 1 : 0));
        for (let s = 0; s < n; s++) {
          const x = (i + r()) * c.cell,
            z = (j + r()) * c.cell,
            D = c.lo * Math.pow(1 - r() * (1 - Math.pow(c.lo / c.hi, q)), -1 / q),
            si = Math.floor(r() * SHAPES),
            yaw = r() * 6.283,
            tx = (r() - 0.5) * 0.7,
            tz = (r() - 0.5) * 0.7,
            sx = 0.85 + r() * 0.35,
            sz = 0.85 + r() * 0.35,
            bury = (L.bury ?? 0.34) * (0.6 + r() * 0.8),
            shade = r(),
            d = Math.hypot(x - px, z - pz);
          if (d > far) continue;
          let ok = true;
          for (const e of this.clear)
            if ((x - e.x) ** 2 + (z - e.z) ** 2 < (e.r + D * 0.5) ** 2) {
              ok = false;
              break;
            }
          if (!ok) continue;
          const R = D / 2,
            li = c.lod.findIndex((b) => d < b[0] * (this.k < 0.6 ? 0.6 : 1)),
            m = this._mesh(ci, si, Math.max(0, li)),
            k = fill.get(m) || 0;
          if (k >= m.instanceMatrix.count) continue;
          const flat = L.style?.flat ?? 0.75,
            y = d > 60 ? this.t.drawn(x, z, px, pz) : this.t.level(x, z, R * 0.6),
            up = R * flat,
            cy = y + up * (1 - 2 * bury),
            grow = d > far * 0.82 ? 1 - (d - far * 0.82) / (far * 0.18) : 1;
          this._m.compose(
            this._p.set(x, cy - (1 - grow) * up, z),
            this._q.setFromEuler(this._e.set(tx * (L.tilt ?? 1), yaw, tz * (L.tilt ?? 1))),
            this._s.set(R * sx, R, R * sz)
          );
          m.setMatrixAt(k, this._m);
          m.userData.info.setXYZW(k, 0.15 + 0.85 * this.t.mask(x, z).sun, y, cy + up - y, shade);
          fill.set(m, k + 1);
          if (R > 0.24 && d < 40) c.solid.push({ x, z, r: R * 0.92, top: cy + up * 0.93, base: y });
        }
      }
    for (const [key, m] of this.meshes)
      if (Math.floor(key / 100) === ci) {
        m.count = fill.get(m) || 0;
        m.instanceMatrix.needsUpdate = true;
        m.userData.info.needsUpdate = true;
      }
    c.at = { x: px, z: pz };
    this.solid = this.classes.flatMap((e) => e.solid);
  }

  /** Call every frame with the player's position. At most one size class is rebuilt per call. */
  update(x, z, all = false) {
    for (let i = 0; i < this.classes.length; i++) {
      const c = this.classes[i],
        step = Math.min(c.far * 0.12, 26);
      if (!c.at || Math.hypot(x - c.at.x, z - c.at.z) > step) {
        this._build(i, x, z);
        if (!all) return;
      }
    }
  }

  /** Height of the highest stone at a point, or -Infinity. */
  top(x, z) {
    let y = -Infinity;
    for (const s of this.solid) {
      const d = ((x - s.x) ** 2 + (z - s.z) ** 2) / (s.r * s.r);
      if (d < 1) {
        const h = s.base + (s.top - s.base) * Math.min(1, Math.sqrt(1 - d) * 1.35);
        if (h > y) y = h;
      }
    }
    return y;
  }

  dispose() {
    for (const m of this.meshes.values()) {
      m.geometry.dispose();
      m.dispose();
    }
    this._geo?.forEach((g) => g.dispose());
    this.mat.dispose();
    this.object.removeFromParent();
  }
}
