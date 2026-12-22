// What a rocket engine does to loose ground: thin sheets of dust racing outwards along the surface.
// Without air the streaks are straight, see-through and gone the moment the engine stops.
import * as THREE from 'three';

const A = 80,
  R = 30,
  SHELLS = 3;

const VERT = /* glsl */ `
attribute vec4 aPolar;   // direction x, z, radius, shell
uniform float uCone, uSkin; varying vec3 vW; varying vec4 vP; varying float vZ;
void main() { vP = aPolar; vec3 p = position; p.y += uSkin + aPolar.z * 0.004 + aPolar.w * (0.18 + min(aPolar.z, 22.0) * uCone); vW = p; vec4 mv = viewMatrix * vec4(p, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`;

const FRAG = /* glsl */ `
precision highp float; uniform sampler2D tDepth; uniform vec2 uRes, uNF; uniform float uSoftZ, uTime, uK, uReach, uSpeed; uniform vec3 uTone, uSunC, uAmbC, uSunD; varying vec3 vW; varying vec4 vP; varying float vZ;
float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0, 1);
  return mix(mix(mix(hash(i), hash(i + e.yxx), f.x), mix(hash(i + e.xyx), hash(i + e.yyx), f.x), f.y), mix(mix(hash(i + e.xxy), hash(i + e.yxy), f.x), mix(hash(i + e.xyy), hash(i + e.yyy), f.x), f.y), f.z); }
void main() {
  float r = vP.z, sh = vP.w, t = uTime * uSpeed; vec2 d = vP.xy;
  float n = noise(vec3(d * 8.0 + sh * 5.0, r * 0.07 - t * 0.07)) * 0.50 + noise(vec3(d * 24.0 + sh * 9.0, r * 0.13 - t * 0.13)) * 0.32 + noise(vec3(d * 60.0, r * 0.30 - t * 0.30)) * 0.18;
  float body = smoothstep(0.24, 0.80, n), fall = smoothstep(0.7, 3.4, r) * pow(1.0 - smoothstep(0.10, 1.0, r / uReach), 1.6);
  vec3 V = normalize(cameraPosition - vW); float a = 1.0 - exp(-uK * body * fall * (1.0 - 0.55 * sh) * 0.16 / max(abs(V.y), 0.07));
  if (uSoftZ > 0.5) { float z0 = texture2D(tDepth, gl_FragCoord.xy / uRes).r, z = uNF.x * uNF.y / (uNF.y - z0 * (uNF.y - uNF.x)); a *= smoothstep(0.0, 0.6, z - vZ); }
  a *= smoothstep(0.3, 2.5, vZ); if (a < 0.004) discard;
  float fw = max(dot(-V, uSunD), 0.0); vec3 c = uTone * (uSunC * (0.24 + 0.55 * pow(fw, 5.0)) + uAmbC) * (0.80 + 0.45 * n);
  gl_FragColor = vec4(c * a, a);
}`;

export class Blast {
  constructor(terrain, day, tone, depth, { reach = 54, air = false } = {}) {
    this.terrain = terrain;
    this.reach = reach;
    const n = A * (R + 1) * SHELLS,
      pos = new Float32Array(n * 3),
      pol = new Float32Array(n * 4),
      idx = [];
    let k = 0;
    for (let s = 0; s < SHELLS; s++)
      for (let j = 0; j <= R; j++) {
        const r = 0.6 + (reach - 0.6) * Math.pow(j / R, 1.9);
        for (let i = 0; i < A; i++) {
          const a = (i / A) * Math.PI * 2;
          pol.set([Math.cos(a), Math.sin(a), r, s / (SHELLS - 1)], k * 4);
          if (j < R) {
            const i2 = (i + 1) % A,
              b = k - i;
            idx.push(b + i, b + i2, b + A + i, b + i2, b + A + i2, b + A + i);
          }
          k++;
        }
      }
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(pos, 3);
    g.setAttribute('position', this.pos);
    this.pol = new THREE.BufferAttribute(pol, 4);
    g.setAttribute('aPolar', this.pol);
    g.setIndex(idx);
    const amb = day.u.uAmb.value;
    this.u = {
      uTime: { value: 0 },
      uK: { value: 0 },
      uReach: { value: reach },
      uSpeed: { value: air ? 34 : 88 },
      uCone: { value: air ? 0.085 : 0.03 },
      uSkin: { value: 0.05 },
      uTone: { value: new THREE.Color(...tone) },
      uSunC: { value: day.sunCol },
      uAmbC: { value: new THREE.Color(amb.x, amb.y, amb.z) },
      uSunD: { value: day.sun },
      uSoftZ: { value: 0 },
      ...depth
    };
    this.object = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor
      })
    );
    this.object.frustumCulled = false;
    this.object.renderOrder = 19;
    this.object.visible = false;
    this.object.layers.set(1);
    this.object.onBeforeRender = (r, sc, cam) => {
      this.u.uSoftZ.value = cam.layers.mask === 2 ? 1 : 0;
    };
    this.x = 1e9;
    this.z = 0;
  }

  /** Centre the sheets under the engine. k is how hard the ground is being blown, 0 to 1. */
  set(x, z, k) {
    this.object.visible = k > 0.01;
    this.u.uK.value = k;
    if (k <= 0.01 || (x - this.x) ** 2 + (z - this.z) ** 2 < 0.5) return;
    this.x = x;
    this.z = z;
    const p = this.pos.array,
      q = this.pol.array;
    for (let i = 0, n = this.pos.count; i < n; i++) {
      const px = x + q[i * 4] * q[i * 4 + 2],
        pz = z + q[i * 4 + 1] * q[i * 4 + 2];
      p[i * 3] = px;
      p[i * 3 + 1] = this.terrain.height(px, pz);
      p[i * 3 + 2] = pz;
    }
    this.pos.needsUpdate = true;
  }

  update(dt) {
    this.u.uTime.value = (this.u.uTime.value + dt) % 600;
  }
  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}
