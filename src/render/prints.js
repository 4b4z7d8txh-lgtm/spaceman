// Marks pressed into soft ground: boot prints as the player walks, and wheel tracks left by earlier visitors.
// Each mark darkens or brightens the ground already drawn, by how much its slopes gain or lose sunlight.
import * as THREE from 'three';
import { SKY_GLSL } from './daylight.js';
import { SHADOW_GLSL } from './shadow.js';

const HEAD = /* glsl */ `
precision highp float; ${SKY_GLSL}${SHADOW_GLSL} uniform vec3 uAmb; uniform float uDepth; varying vec2 vU; varying vec3 vP, vN, vT; varying float vA;
float band(float x, float p, float w) { return smoothstep(w, w * 0.55, abs(fract(x / p) - 0.5)); }`;

const BOOT = /* glsl */ `
float relief(vec2 p) {
  float z = p.y / 0.165, w = 0.052 + 0.013 * smoothstep(-0.2, 0.7, z) - 0.010 * smoothstep(0.25, -0.15, abs(z + 0.12)), e = min(w - abs(p.x), (1.0 - abs(z)) * 0.10 - max(0.0, abs(p.x) / w - 0.45) * 0.045);
  float in_ = smoothstep(-0.002, 0.010, e), lug = band(p.y + 0.012 * abs(p.x) / 0.05, 0.034, 0.30) * smoothstep(0.006, 0.014, e);
  return -in_ * (0.020 - 0.010 * lug) + 0.007 * smoothstep(-0.026, -0.006, e) * (1.0 - in_);
}`;
const TYRE = /* glsl */ `
float relief(vec2 p) {
  float e = 0.115 - abs(p.x), in_ = smoothstep(-0.006, 0.016, e); return -in_ * (0.017 - 0.010 * band(p.y + abs(p.x) * 0.8, 0.12, 0.26)) + 0.008 * smoothstep(-0.040, -0.008, e) * (1.0 - in_);
}`;
const CLEAT = /* glsl */ `
float relief(vec2 p) {
  float e = 0.165 - abs(p.x), in_ = smoothstep(-0.008, 0.016, e); return -in_ * (0.016 - 0.009 * band(p.y + 0.012 * sin(p.x * 40.0), 0.069, 0.30)) + 0.008 * smoothstep(-0.050, -0.010, e) * (1.0 - in_);
}`;
const TAIL = /* glsl */ `
void main() {
  vec2 e = vec2(0.0035, 0.0); float h = relief(vU), hx = (relief(vU + e.xy) - relief(vU - e.xy)) / (2.0 * e.x), hy = (relief(vU + e.yx) - relief(vU - e.yx)) / (2.0 * e.x);
  float px = length(fwidth(vU)), k = 1.0 - smoothstep(0.02, 0.09, px); hx *= k; hy *= k;                 // fine tread melts away before it can shimmer
  vec3 N = normalize(vN), T = normalize(vT - N * dot(vT, N)), B = cross(T, N), n = normalize(N - (T * hx + B * hy) * uDepth); float sh = objectShadow(vP, N);
  vec3 a = uAmb + uSunCol * 0.31831 * max(dot(N, uSunDir), 0.0) * sh, b = uAmb * (1.0 + h * 14.0) + uSunCol * 0.31831 * max(dot(n, uSunDir), 0.0) * sh * (1.0 + h * 9.0 * (1.0 - N.y * uSunDir.y));
  gl_FragColor = vec4(mix(vec3(1.0), clamp(b / max(a, 1e-4), 0.22, 2.2), vA), 1.0);
}`;

const material = (day, kind, depth, vertexShader) =>
  new THREE.ShaderMaterial({
    uniforms: { ...day.u, uDepth: { value: depth } },
    vertexShader,
    fragmentShader: HEAD + { boot: BOOT, tyre: TYRE, cleat: CLEAT }[kind] + TAIL,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor
  });
// A nudge towards the eye keeps marks clear of the ground they lie on.
const PLACE =
  'vec4 mv = viewMatrix * vec4(w, 1.0); float l = length(mv.xyz); mv.xyz *= 1.0 - (0.035 + l * 0.0035) / max(l, 0.1); gl_Position = projectionMatrix * mv;';

export class Prints {
  constructor(day, max = 420) {
    this.max = max;
    this.head = 0;
    this.time = { value: 0 };
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(0.26, 0.42).rotateX(-Math.PI / 2));
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.a.setUsage(THREE.DynamicDrawUsage);
    this.b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aAt', this.a);
    g.setAttribute('aN', this.b);
    g.instanceCount = 0;
    const m = material(
      day,
      'boot',
      1,
      `uniform vec4 uBend; uniform float uTime; attribute vec4 aAt, aN; varying vec2 vU; varying vec3 vP, vN, vT; varying float vA;
      void main() { float c = cos(aAt.w), s = sin(aAt.w); vec2 q = vec2(position.x * c + position.z * s, position.z * c - position.x * s); vN = aN.xyz; vT = vec3(c, 0.0, -s); vec3 w = aAt.xyz + vec3(q.x, -(q.x * aN.x + q.y * aN.z) / aN.y, q.y); vP = w; vU = vec2(position.x, position.z);
        vec2 b = w.xz - uBend.xy; w.y -= dot(b, b) * uBend.z; float d = length(b); vA = smoothstep(0.05, 0.35, uTime - aN.w) * (1.0 - smoothstep(55.0, 90.0, d)); ${PLACE} }`
    );
    m.uniforms.uTime = this.time;
    this.object = new THREE.Mesh(g, m);
    this.object.frustumCulled = false;
    this.object.renderOrder = 2;
  }

  /** yaw as for the astronaut's body: 0 faces +Z. */
  add(x, y, z, yaw, n) {
    const i = this.head;
    this.head = (i + 1) % this.max;
    this.a.setXYZW(i, x, y, z, yaw);
    this.b.setXYZW(i, n.x, Math.max(0.3, n.y), n.z, this.time.value);
    this.a.needsUpdate = this.b.needsUpdate = true;
    this.object.geometry.instanceCount = Math.min(this.max, this.object.geometry.instanceCount + 1);
  }
  update(dt) {
    this.time.value += dt;
  }
  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}

/** A wheel track along a path of [x, z] points. kind: 'tyre' or 'cleat'. */
export function track(terrain, day, path, { kind = 'tyre', width = 0.4, depth = 1, off = 0 } = {}) {
  const c = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z))),
    L = c.getLength(),
    n = Math.min(900, Math.ceil(L / 0.35)),
    P = [],
    N = [],
    T = [],
    U = [],
    I = [],
    a = new THREE.Vector3(),
    t = new THREE.Vector3(),
    nn = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    c.getPointAt(i / n, a);
    c.getTangentAt(i / n, t);
    const sx = -t.z,
      sz = t.x;
    for (const s of [-1, 0, 1]) {
      const x = a.x + sx * (off + (s * width) / 2),
        z = a.z + sz * (off + (s * width) / 2);
      terrain.normal(x, z, 0.25, nn);
      P.push(x, terrain.height(x, z), z);
      N.push(nn.x, nn.y, nn.z);
      T.push(sx, 0, sz);
      U.push((s * width) / 2, (i / n) * L, Math.min(1, i / 8, (n - i) / 8));
    }
    if (i < n)
      for (const k of [0, 1]) {
        const q = i * 3 + k;
        I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 3));
  g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 3));
  g.setIndex(I);
  const m = material(
    day,
    kind,
    depth,
    `uniform vec4 uBend; attribute vec3 aT, aU; varying vec2 vU; varying vec3 vP, vN, vT; varying float vA;
    void main() { vec3 w = position; vP = w; vN = normal; vT = aT; vU = aU.xy; vec2 b = w.xz - uBend.xy; w.y -= dot(b, b) * uBend.z; vA = aU.z * (1.0 - smoothstep(140.0, 260.0, length(b))); ${PLACE} }`
  );
  m.side = THREE.DoubleSide;
  const o = new THREE.Mesh(g, m);
  o.renderOrder = 2;
  o.frustumCulled = false;
  return o;
}
