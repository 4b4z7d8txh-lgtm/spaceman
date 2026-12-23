// Rocket exhaust, ray-marched inside a bounding cylinder so it looks right from any angle.
// Local space: the nozzle exit is the origin and the exhaust flows along -Y.
import * as THREE from 'three';
import { noiseVolume } from './noise3d.js';

const FRAG = /* glsl */ `
precision highp float; precision highp sampler3D;
uniform sampler3D tNoise; uniform vec3 uCamL; uniform float uTime, uThrottle, uLen, uR0, uSpread, uVac, uNozzles, uRing, uGain, uSunlit, uFlow; uniform int uSteps;
uniform vec3 uCore, uMid, uEdge; uniform vec3 uSunCol; uniform sampler2D tDepth; uniform vec2 uRes, uNF; uniform float uSoftZ;
varying vec3 vP, vV; varying float vRb;
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 ro = uCamL, rd = normalize(vP - uCamL);
  float Rb = vRb;
  // Ray against the bounding cylinder and its caps.
  float a = dot(rd.xz, rd.xz), b = dot(ro.xz, rd.xz), c = dot(ro.xz, ro.xz) - Rb * Rb; float disc = b * b - a * c;
  if (disc < 0.0) discard;
  float q = sqrt(disc); float t0 = (-b - q) / max(a, 1e-6), t1 = (-b + q) / max(a, 1e-6);
  float ya = (-uLen - ro.y) / rd.y, yb = (0.0 - ro.y) / rd.y; t0 = max(max(t0, min(ya, yb)), 0.0); t1 = min(t1, max(ya, yb));
  if (uSoftZ > 0.5) { float d = texture2D(tDepth, gl_FragCoord.xy / uRes).r; float z = uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); t1 = min(t1, z * length(vV) / -vV.z); }
  if (t1 <= t0) discard;
  float dt = (t1 - t0) / float(uSteps); float t = t0 + dt * h12(gl_FragCoord.xy + fract(uTime) * 61.0);
  vec3 col = vec3(0.0); float T = 1.0;
  for (int i = 0; i < uSteps; i++) {
    vec3 p = ro + rd * t; t += dt;
    float s = -p.y; float f = clamp(s / uLen, 0.0, 1.0); float r = length(p.xz);
    float R = uR0 * (1.0 + uSpread * pow(f, mix(0.9, 0.55, uVac)));
    float n = texture(tNoise, vec3(p.xz / uR0 * 0.16, s / uR0 * 0.055 - uTime * uFlow)).r;
    float n2 = texture(tNoise, vec3(p.xz / uR0 * 0.42 + 0.3, s / uR0 * 0.13 - uTime * uFlow * 2.1)).g;
    float turb = (n * 0.65 + n2 * 0.35 - 0.42);
    float x = r / R + turb * mix(0.55, 1.9, smoothstep(0.0, 0.55, f)) * (1.0 - uVac * 0.6);
    float body = smoothstep(1.0, 0.35, x);
    float d = body * mix(1.0, 0.0, smoothstep(0.35, 1.0, f + turb * 0.5)) * (1.0 - uVac * 0.72);
    // Separate jets near the nozzles, merging a few diameters down.
    float ang = atan(p.z, p.x); float jet = 1.0;
    if (uNozzles > 1.5) { float w = cos(ang * uNozzles) * 0.5 + 0.5; float ringD = abs(r - uRing) / (uR0 * 0.30);
      jet = mix(max(smoothstep(1.1, 0.2, ringD + (1.0 - w) * 0.9), smoothstep(uR0 * 0.30, uR0 * 0.06, r)), 1.0, smoothstep(0.0, uR0 * 2.6, s)); }
    d *= jet;
    // Shock diamonds: standing pressure waves in the overexpanded core.
    float cell = uR0 * 1.15; float k = fract(s / cell); float dia = pow(max(0.0, 1.0 - abs(k - 0.42) * 2.6 - r / (uR0 * 0.62)), 1.5) * exp(-s / (cell * 5.0)) * (1.0 - uVac);
    float heat = clamp(1.15 - x * 1.05 - f * 0.70, 0.0, 1.0);
    vec3 e = mix(uEdge, uMid, smoothstep(0.05, 0.50, heat)); e = mix(e, uCore, smoothstep(0.45, 0.95, heat));
    float bright = mix(0.30, 1.0, smoothstep(0.0, uR0 * 1.6, s)) * (0.35 + 2.1 * heat * heat);
    float thin = mix(1.0, pow(uR0 / R, 1.35) * 1.5, uVac);
    vec3 em = e * bright * d * thin + uCore * dia * 2.6 * step(0.001, d);
    // In vacuum the gas expands into a faint shell that catches sunlight.
    float shell = smoothstep(1.0, 0.75, r / R) * (0.35 + 0.65 * smoothstep(0.55, 0.92, r / R)) * uVac * exp(-f * 2.4) * (0.6 + 0.8 * n);
    em += (e * 0.20 + uSunCol * uSunlit * 0.55) * shell * mix(1.0, 0.35 + thin, uVac);
    float dens = (d * 1.6 * mix(1.0, 0.55, uVac) + shell * 0.05) / uR0 * dt;
    float at = exp(-dens * 0.85);
    col += T * em * dens; T *= at;
    if (T < 0.02) break;
  }
  col *= uGain * uThrottle;
  gl_FragColor = vec4(col, (1.0 - T) * uThrottle * 0.55 * (1.0 - uVac));
}`;

export class Plume {
  /** r0: exit radius of the engine cluster in metres. nozzles and ring lay out the separate jets near the exit. */
  constructor(
    renderer,
    {
      r0 = 2,
      length = 60,
      spread = 0.9,
      nozzles = 1,
      ring = 0,
      gain = 9,
      steps = 22,
      core = [1.0, 0.9, 0.7],
      mid = [1.0, 0.56, 0.19],
      edge = [1.0, 0.24, 0.05],
      flow = 2.2,
      depth = null,
      halo = 0
    } = {}
  ) {
    this.u = {
      uSoftZ: { value: 0 },
      ...(depth || {
        tDepth: { value: null },
        uRes: { value: new THREE.Vector2(1, 1) },
        uNF: { value: new THREE.Vector2(0.1, 1000) }
      }),
      tNoise: { value: noiseVolume(renderer) },
      uCamL: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uThrottle: { value: 0 },
      uLen: { value: length },
      uR0: { value: r0 },
      uSpread: { value: spread },
      uVac: { value: 0 },
      uNozzles: { value: nozzles },
      uRing: { value: ring },
      uGain: { value: gain },
      uSteps: { value: Math.max(8, Math.round(steps)) },
      uCore: { value: new THREE.Color(...core) },
      uMid: { value: new THREE.Color(...mid) },
      uEdge: { value: new THREE.Color(...edge) },
      uSunlit: { value: 0 },
      uSunCol: { value: new THREE.Color(1, 1, 1) },
      uFlow: { value: flow }
    };
    const g = new THREE.CylinderGeometry(1, 1, 1, 24, 1);
    g.translate(0, -0.5, 0);
    this.object = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        vertexShader: `uniform float uLen, uR0, uSpread; varying vec3 vP, vV; varying float vRb; void main() { vRb = uR0 * (1.0 + uSpread) * 1.12; vP = vec3(position.x * vRb * 1.06, position.y * uLen, position.z * vRb * 1.06); vV = (modelViewMatrix * vec4(vP, 1.0)).xyz; gl_Position = projectionMatrix * vec4(vV, 1.0); }`,
        fragmentShader: FRAG,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor
      })
    );
    this.object.frustumCulled = false;
    this.object.renderOrder = 25;
    if (depth) {
      this.object.layers.set(1);
      this.object.onBeforeRender = (r, sc, cam) => {
        this.u.uSoftZ.value = cam.layers.mask === 2 ? 1 : 0;
      };
    }
    this._inv = new THREE.Matrix4();
    if (halo) {
      // Glare: light spilling into haze and the lens around the flame.
      this.halo = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          uniforms: { uSize: { value: halo }, uCol: { value: new THREE.Color(...mid) }, uAmt: { value: 0 } },
          transparent: true,
          depthWrite: false,
          depthTest: false,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneFactor,
          vertexShader:
            'uniform float uSize; varying vec2 vQ; void main() { vQ = position.xy; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * uSize; gl_Position = projectionMatrix * c; }',
          fragmentShader:
            'uniform vec3 uCol; uniform float uAmt; varying vec2 vQ; void main() { float r = length(vQ); float k = 1.0 - r; float g = (exp(-r * 8.0) * 1.1 + exp(-r * 3.2) * 0.13) * k * k * step(0.0, k); gl_FragColor = vec4(uCol * g * uAmt, 0.0); }'
        })
      );
      this.halo.position.y = -length * 0.16;
      this.halo.frustumCulled = false;
      this.halo.renderOrder = 26;
      if (depth) this.halo.layers.set(1);
      this.object.add(this.halo);
    }
  }

  set(o) {
    if (o.throttle != null) this.u.uThrottle.value = o.throttle;
    if (o.length != null) this.u.uLen.value = o.length;
    if (o.spread != null) this.u.uSpread.value = o.spread;
    if (o.vacuum != null) this.u.uVac.value = o.vacuum;
    if (o.sunlit != null) this.u.uSunlit.value = o.sunlit;
    if (o.sunColor) this.u.uSunCol.value.copy(o.sunColor);
    this.object.visible = this.u.uThrottle.value > 0.003;
  }

  update(camera, time) {
    if (!this.object.visible) return;
    this.object.updateWorldMatrix(true, false);
    this._inv.copy(this.object.matrixWorld).invert();
    this.u.uCamL.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this._inv);
    this.u.uTime.value = time;
    if (this.halo) {
      const d = this.u.uCamL.value.length();
      this.halo.material.uniforms.uAmt.value =
        this.u.uThrottle.value * (1 - this.u.uVac.value * 0.85) * 1.4 * Math.min(1, Math.max(0.1, d / 260));
    }
  }

  dispose() {
    this.halo?.geometry.dispose();
    this.halo?.material.dispose();
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}
