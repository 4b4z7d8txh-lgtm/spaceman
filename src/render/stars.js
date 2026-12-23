// The real night sky: catalogue stars (position, brightness, colour index) over the Milky Way
// extracted from the Tycho-2 all-sky map. Both are drawn in the opaque pass so planets always cover them;
// coordinates are ecliptic, matching the solar system scene.
import * as THREE from 'three';
import { loadPacked, loadTexture } from '../app/assets.js';

let shared = null;

function blackbody(bv) {
  // Colour index to temperature (Ballesteros), then an approximate sRGB blackbody.
  const t = (4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [r, g, b].map((v) => Math.pow(Math.max(0, Math.min(255, v)) / 255, 2.2));
}

async function loadShared() {
  const [buf, milky] = await Promise.all([
    loadPacked('textures/stars.txt'),
    loadTexture('textures/milkyway.webp', { srgb: true, max: 4096 })
  ]);
  const n = buf.byteLength / 8;
  const v = new DataView(buf);
  const pos = new Float32Array(n * 3),
    col = new Float32Array(n * 3),
    mag = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const lon = (v.getUint16(i * 8, true) / 65535) * Math.PI * 2,
      lat = ((v.getInt16(i * 8 + 2, true) / 32767) * Math.PI) / 2;
    mag[i] = v.getInt16(i * 8 + 4, true) / 1000;
    const c = blackbody(v.getInt16(i * 8 + 6, true) / 1000);
    pos[i * 3] = Math.cos(lat) * Math.cos(lon);
    pos[i * 3 + 1] = Math.sin(lat);
    pos[i * 3 + 2] = -Math.cos(lat) * Math.sin(lon);
    const m = Math.max(...c) || 1;
    for (let k = 0; k < 3; k++) col[i * 3 + k] = c[k] / m;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('mag', new THREE.BufferAttribute(mag, 1));
  return { geo, milky };
}

export class Stars {
  constructor() {
    this.object = new THREE.Group();
    this.u = { uGain: { value: 1 }, uPx: { value: 1 }, uTwinkle: { value: 0 }, uTime: { value: 0 }, uHorizon: { value: 0 } };
    this.mu = { tMap: { value: null }, uGain: { value: 1 } };
    shared ||= loadShared().catch((err) => {
      shared = null; // so that a second try asks for the files again
      throw err;
    });
    this.ready = shared.then(({ geo, milky }) => {
      this.points = new THREE.Points(
        geo,
        new THREE.ShaderMaterial({
          uniforms: this.u,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
          vertexShader: `attribute float mag; attribute vec3 color; varying vec3 vC; varying float vS; uniform float uGain, uPx, uTwinkle, uTime;
          void main() {
            vec4 mv = viewMatrix * modelMatrix * vec4(position, 0.0); gl_Position = projectionMatrix * vec4(mv.xyz, 1.0); gl_Position.z = gl_Position.w * 0.99999;
            float f = pow(2.512, -mag);            // flux relative to magnitude 0
            float s = clamp(1.25 + f * 5.5 + pow(f, 0.42) * 2.4, 1.3, 7.5); vS = s;
            gl_PointSize = s * uPx;
            float e = f * 30.0 / (s * s) + 0.010 + pow(f, 0.55) * 0.55;
            float tw = 1.0 + uTwinkle * 0.45 * sin(uTime * (4.0 + fract(mag * 37.7) * 7.0) + mag * 91.0);
            vC = mix(vec3(1.0), color, 0.75) * e * uGain * tw;
          }`,
          fragmentShader: `varying vec3 vC; varying float vS;
          void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard;
            float k = mix(1.0, exp(-r * 4.5) * 1.6, smoothstep(1.4, 3.0, vS)); gl_FragColor = vec4(vC * k, 1.0); }`
        })
      );
      this.points.frustumCulled = false;
      this.points.renderOrder = -9;
      this.mu.tMap.value = milky;
      this.milky = new THREE.Mesh(
        new THREE.SphereGeometry(1, 48, 24),
        new THREE.ShaderMaterial({
          uniforms: this.mu,
          side: THREE.BackSide,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
          vertexShader: `varying vec3 vD; void main() { vD = position; vec4 mv = viewMatrix * modelMatrix * vec4(position, 0.0); gl_Position = projectionMatrix * vec4(mv.xyz, 1.0); gl_Position.z = gl_Position.w * 0.999995; }`,
          fragmentShader: `uniform sampler2D tMap; uniform float uGain; varying vec3 vD;
          void main() { vec3 n = normalize(vD); vec2 uv = vec2(atan(-n.z, n.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(n.y, -1.0, 1.0)) / 3.14159265);
            vec2 dx = dFdx(uv), dy = dFdy(uv); dx.x -= floor(dx.x + 0.5); dy.x -= floor(dy.x + 0.5);
            vec3 c = textureGrad(tMap, uv, dx, dy).rgb; gl_FragColor = vec4(c * uGain, 1.0); }`
        })
      );
      this.milky.frustumCulled = false;
      this.milky.renderOrder = -10;
      this.object.add(this.milky, this.points);
    });
  }

  /** stars and milky are linear brightness multipliers */
  set(stars, milky = stars, twinkle = 0) {
    this.u.uGain.value = stars;
    this.mu.uGain.value = milky;
    this.u.uTwinkle.value = twinkle;
  }

  update(pixelRatio, time) {
    this.u.uPx.value = pixelRatio;
    this.u.uTime.value = time;
  }

  dispose() {
    this.points?.material.dispose();
    this.milky?.material.dispose();
    this.milky?.geometry.dispose();
    this.object.removeFromParent();
  }
}
