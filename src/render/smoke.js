// Volumetric-looking smoke, steam and dust. Particles are simulated on the CPU, depth sorted and drawn as
// one instanced batch. Each billboard uses the six-way-lit atlas, so it shades like a small cloud
// under the Sun, the sky and the glow of an engine.
import * as THREE from 'three';
import { loadTexture, releaseTexture } from '../app/assets.js';

const VERT = /* glsl */ `
attribute vec4 aPos;    // centre, size
attribute vec4 aLook;   // rotation, atlas cell, alpha, heat
attribute vec3 aTone;
varying vec2 vUv; varying vec4 vLook; varying vec3 vSunL, vUpL, vGlow, vTone; varying float vGlowA, vH, vSize, vSunK, vZ; varying vec3 vWorld;
uniform vec3 uSunDir, uGlowPos; uniform float uGlowR, uFloor, uShadowTop, uShadowSoft;
void main() {
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
  float c = cos(aLook.x), s = sin(aLook.x);
  vec2 q = position.xy; vec2 r = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  vec3 offs = vec3(r * aPos.w, 0.0);
  mv.xyz += offs; mv.xyz += normalize(-mv.xyz) * aPos.w * 0.25;
  gl_Position = projectionMatrix * mv; vZ = -mv.z;
  float cell = floor(aLook.y); vUv = (vec2(mod(cell, 4.0), floor(cell / 4.0)) + (vec2(q.x, -q.y) * 0.5 + 0.5)) / 4.0;
  // Clouds the camera is about to enter fade out instead of filling the screen.
  vLook = aLook; vTone = aTone; vSize = aPos.w; vLook.z *= smoothstep(0.35, 1.25, vZ / aPos.w);
  if (vLook.z < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  mat3 V = mat3(viewMatrix);
  vec3 l = V * uSunDir; vSunL = vec3(c * l.x + s * l.y, -s * l.x + c * l.y, l.z);
  vec3 u = V * vec3(0.0, 1.0, 0.0); vUpL = vec3(c * u.x + s * u.y, -s * u.x + c * u.y, u.z);
  vec3 g = uGlowPos - aPos.xyz; float d = length(g); g = V * (g / max(d, 1e-3));
  vGlow = vec3(c * g.x + s * g.y, -s * g.x + c * g.y, g.z);
  vGlowA = 1.0 / (1.0 + (d * d) / (uGlowR * uGlowR));
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vWorld = aPos.xyz + right * offs.x + up * offs.y; vH = vWorld.y - uFloor;
  vSunK = smoothstep(uShadowTop - uShadowSoft, uShadowTop + uShadowSoft, aPos.y);
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tA, tB; uniform vec3 uSunCol, uSkyCol, uGroundCol, uGlowCol, uFogCol; uniform float uFog, uSoft, uDensity, uSoftZ;
uniform sampler2D tDepth; uniform vec2 uRes, uNF;
varying vec2 vUv; varying vec4 vLook; varying vec3 vSunL, vUpL, vGlow, vTone; varying float vGlowA, vH, vSize, vSunK, vZ; varying vec3 vWorld;
void main() {
  vec4 a = texture2D(tA, vUv); vec3 b = texture2D(tB, vUv).rgb;
  float al = a.a * vLook.z * uDensity * smoothstep(-0.02, uSoft, vH / vSize);
  if (uSoftZ > 0.5) { float d = texture2D(tDepth, gl_FragCoord.xy / uRes).r; float z = uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); al *= smoothstep(0.0, 0.42, (z - vZ) / vSize); }
  if (al < 0.004) discard;
  #define SIX(v) (v.x * v.x * (v.x > 0.0 ? a.r : a.b) + v.y * v.y * (v.y > 0.0 ? a.g : b.r) + v.z * v.z * (v.z > 0.0 ? b.g : b.b))
  float sun = SIX(vSunL); float glow = SIX(vGlow);
  vec3 up = mix(uGroundCol, uSkyCol, 0.5 + 0.5 * vUpL.y);
  float amb = (a.r + a.b + a.g + b.r + b.g + b.b) / 6.0;
  float top = SIX(vUpL);
  vec3 col = vTone * (uSunCol * sun * vSunK + uSkyCol * (0.35 * amb + 0.65 * top) + uGroundCol * (0.3 * amb + 0.35 * b.r) + uGlowCol * vGlowA * (glow * 0.8 + amb * 0.35));
  col += vec3(1.0, 0.42, 0.10) * vLook.w * (0.4 + 1.6 * a.g);
  float f = 1.0 - exp(-length(vWorld - cameraPosition) * uFog);
  col = mix(col, uFogCol, f);
  gl_FragColor = vec4(col * al, al);
}`;

const V = new THREE.Vector3();

export class Smoke {
  /** depth: the pipeline's shared depth uniforms, so smoke meets solid things softly. */
  constructor(max = 800, depth = null) {
    this.max = max;
    this.list = [];
    this.pool = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aLook = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aTone = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPos', this.aPos);
    g.setAttribute('aLook', this.aLook);
    g.setAttribute('aTone', this.aTone);
    g.instanceCount = 0;
    this.u = {
      tA: { value: null },
      tB: { value: null },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunCol: { value: new THREE.Color(0, 0, 0) },
      uSkyCol: { value: new THREE.Color(0.2, 0.25, 0.35) },
      uGroundCol: { value: new THREE.Color(0.05, 0.05, 0.05) },
      uGlowPos: { value: new THREE.Vector3() },
      uGlowCol: { value: new THREE.Color(0, 0, 0) },
      uGlowR: { value: 30 },
      uFogCol: { value: new THREE.Color(0, 0, 0) },
      uFog: { value: 0 },
      uFloor: { value: -1e6 },
      uSoft: { value: 0.4 },
      uDensity: { value: 1 },
      // No shadow from the horizon: far below everything, but not so far that both edges round to one number.
      uShadowTop: { value: -1e6 },
      uShadowSoft: { value: 100 },
      uSoftZ: { value: 0 },
      ...(depth || {
        tDepth: { value: null },
        uRes: { value: new THREE.Vector2(1, 1) },
        uNF: { value: new THREE.Vector2(0.1, 1000) }
      })
    };
    this.object = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor
      })
    );
    this.object.frustumCulled = false;
    this.object.renderOrder = 20;
    if (depth) {
      this.object.layers.set(1);
      // The mirrored view for water keeps its own depth buffer; only the soft pass reads the shared one.
      this.object.onBeforeRender = (r, sc, cam) => {
        this.u.uSoftZ.value = cam.layers.mask === 2 ? 1 : 0;
      };
    }
    this.wind = new THREE.Vector3();
  }

  async load() {
    const [a, b] = await Promise.all([
      loadTexture('textures/smoke_a.webp', { aniso: 1 }),
      loadTexture('textures/smoke_b.webp', { aniso: 1 })
    ]);
    this.u.tA.value = a;
    this.u.tB.value = b;
  }

  /** drag in 1/s, rise and gravity in m/s2, size grows from s0 to s1 with a square-root ease. */
  emit(o) {
    if (this.list.length >= this.max) {
      if (!o.force) return null;
      this.pool.push(this.list.shift());
    }
    const p = this.pool.pop() || {};
    p.x = o.x;
    p.y = o.y;
    p.z = o.z;
    p.vx = o.vx || 0;
    p.vy = o.vy || 0;
    p.vz = o.vz || 0;
    p.age = 0;
    p.life = o.life;
    p.s0 = o.s0;
    p.s1 = o.s1;
    p.drag = o.drag ?? 0.6;
    p.rise = o.rise || 0;
    p.alpha = o.alpha ?? 1;
    p.rot = Math.random() * 6.283;
    p.spin = (Math.random() - 0.5) * (o.spin ?? 0.25);
    p.cell = Math.floor(Math.random() * 16);
    p.heat = o.heat || 0;
    p.cool = o.cool ?? 2.5;
    p.fadeIn = o.fadeIn ?? 0.12;
    p.turb = o.turb ?? 1;
    p.seed = Math.random() * 100;
    const t = o.tone || 1;
    if (typeof t === 'number') {
      p.r = p.g = p.b = t;
    } else {
      [p.r, p.g, p.b] = t;
    }
    p.floor = o.floor ?? -1e9;
    p.wind = o.wind ?? 1;
    p.grow = o.grow ?? 0.5;
    this.list.push(p);
    return p;
  }

  update(dt, camera) {
    const L = this.list,
      w = this.wind;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.pool.push(p);
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      const wx = w.x * p.wind,
        wy = w.y * p.wind,
        wz = w.z * p.wind;
      p.vx = wx + (p.vx - wx) * k;
      p.vz = wz + (p.vz - wz) * k;
      p.vy = wy + (p.vy - wy) * k + p.rise * dt;
      const a = p.age * 0.7 + p.seed,
        tt = p.turb;
      p.x += (p.vx + Math.sin(a * 1.3 + p.y * 0.021) * tt) * dt;
      p.y += (p.vy + Math.cos(a * 1.1 + p.x * 0.017) * tt * 0.5) * dt;
      p.z += (p.vz + Math.cos(a * 0.9 + p.y * 0.019) * tt) * dt;
      if (p.y < p.floor) {
        p.y = p.floor;
        if (p.vy < 0) p.vy *= -0.15;
      }
      p.rot += p.spin * dt;
      p.d = (p.x - camera.position.x) ** 2 + (p.y - camera.position.y) ** 2 + (p.z - camera.position.z) ** 2;
      L[n++] = p;
    }
    L.length = n;
    L.sort((a, b) => b.d - a.d);
    const P = this.aPos.array,
      K = this.aLook.array,
      T = this.aTone.array;
    for (let i = 0; i < n; i++) {
      const p = L[i],
        f = p.age / p.life,
        g = Math.pow(f, p.grow);
      P[i * 4] = p.x;
      P[i * 4 + 1] = p.y;
      P[i * 4 + 2] = p.z;
      P[i * 4 + 3] = p.s0 + (p.s1 - p.s0) * g;
      const fade = Math.min(1, p.age / p.fadeIn) * (1 - f) * (1 - f) * (1 + 2 * f);
      K[i * 4] = p.rot;
      K[i * 4 + 1] = p.cell;
      K[i * 4 + 2] = p.alpha * fade;
      K[i * 4 + 3] = p.heat * Math.exp(-p.age * p.cool);
      T[i * 3] = p.r;
      T[i * 3 + 1] = p.g;
      T[i * 3 + 2] = p.b;
    }
    this.object.geometry.instanceCount = n;
    for (const at of [this.aPos, this.aLook, this.aTone]) {
      at.clearUpdateRanges();
      at.addUpdateRange(0, n * at.itemSize);
      at.needsUpdate = n > 0;
    }
    this.object.visible = n > 0;
  }

  shift(x, y, z) {
    for (const p of this.list) {
      p.x += x;
      p.y += y;
      p.z += z;
    }
  }
  clear() {
    this.pool.push(...this.list);
    this.list.length = 0;
    this.object.geometry.instanceCount = 0;
  }

  dispose() {
    releaseTexture(this.u.tA.value);
    releaseTexture(this.u.tB.value);
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}

/** Point sprites on ballistic arcs: regolith grains, ice, sparks. No air drag, as on the Moon. */
export class Grains {
  constructor(max = 1200, { color = [0.5, 0.48, 0.45], size = 0.03, glow = 0 } = {}) {
    this.max = max;
    this.head = 0;
    const g = new THREE.BufferGeometry();
    this.a = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.c = new THREE.BufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.a);
    g.setAttribute('aVel', this.b);
    g.setAttribute('aInfo', this.c);
    this.u = {
      uTime: { value: 0 },
      uG: { value: 1.62 },
      uCol: { value: new THREE.Color(...color) },
      uLight: { value: new THREE.Color(1, 1, 1) },
      uSize: { value: size },
      uH: { value: 720 },
      uGlow: { value: glow }
    };
    this.object = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute vec4 aVel; attribute vec2 aInfo; uniform float uTime, uG, uSize, uH; varying float vA;
        void main() { float t = uTime - aInfo.x; if (t < 0.0 || t > aVel.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; return; }
          vec3 p = position + aVel.xyz * t; p.y -= 0.5 * uG * t * t; vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          float s = uSize * aInfo.y * uH * projectionMatrix[1][1] / max(-mv.z, 0.05); vA = min(1.0, s) * smoothstep(aVel.w, aVel.w * 0.8, t); gl_PointSize = max(1.0, s); }`,
        fragmentShader: `uniform vec3 uCol, uLight; uniform float uGlow; varying float vA; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
          gl_FragColor = vec4(uCol * (uLight * (0.75 + 0.35 * -q.y) + uGlow), vA); }`
      })
    );
    this.object.frustumCulled = false;
    this.object.renderOrder = 12;
  }

  spawn(x, y, z, vx, vy, vz, life, scale = 1) {
    const i = this.head;
    this.head = (this.head + 1) % this.max;
    this.a.setXYZ(i, x, y, z);
    this.b.setXYZW(i, vx, vy, vz, life);
    this.c.setXY(i, this.u.uTime.value, scale);
    this.dirty = true;
  }

  update(dt, height) {
    this.u.uTime.value += dt;
    this.u.uH.value = height * 0.5;
    if (this.dirty) {
      this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
      this.dirty = false;
    }
  }

  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}

export const rand = (a, b) => a + Math.random() * (b - a);
export const onDisc = (r, out = V) => {
  const a = Math.random() * 6.2832,
    q = Math.sqrt(Math.random()) * r;
  return out.set(Math.cos(a) * q, 0, Math.sin(a) * q);
};
