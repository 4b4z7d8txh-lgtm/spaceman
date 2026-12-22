// A thin cloud deck at a fixed altitude, drawn on the exact sphere so it works from below, inside and above.
// Its colour comes from the sunlight that actually reaches that height, so it glows pink after sunset on the ground.
import * as THREE from 'three';
import { NOISE, ATMOSPHERE, ATMOSPHERE_KEYS } from './glsl.js';

export class CloudShell {
  /** Shares the planet's uniforms. height is in planet radii. */
  constructor(planet, { height = 0.0014, cover = 0.5, scale = 900, stretch = 3, opacity = 0.85, seed = 0 } = {}) {
    const p = planet.u;
    this.u = {
      uH: { value: height },
      uCover: { value: cover },
      uScale: { value: scale },
      uStretch: { value: stretch },
      uOpacity: { value: opacity },
      uSeed: { value: seed },
      uTime: p.uTime,
      uAmb: { value: new THREE.Color(0, 0, 0) }
    };
    for (const k of ['uCam', 'uSun', 'uSunE', ...ATMOSPHERE_KEYS]) this.u[k] = p[k];
    const r = ((planet.look.atmosphere?.top || 1.01) * 1.002).toFixed(5);
    this.object = new THREE.Mesh(
      new THREE.SphereGeometry(1, 96, 48),
      new THREE.ShaderMaterial({
        vertexShader: `varying vec3 vP; void main() { vP = position * ${r}; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0); }`,
        fragmentShader: /* glsl */ `
        precision highp float; varying vec3 vP; uniform vec3 uCam, uSun, uAmb; uniform float uSunE, uH, uCover, uScale, uStretch, uOpacity, uTime, uSeed;
        ${NOISE}
        ${ATMOSPHERE}
        void main() {
          vec3 d = normalize(vP - uCam); float R = 1.0 + uH; vec2 a = sphereHit(uCam, d, R);
          float t = a.x > 0.0 ? a.x : a.y; if (t <= 0.0 || t > 1e8) discard;
          vec2 g = sphereHit(uCam, d, 1.0); if (g.x > 0.0 && g.x < t) discard;
          vec3 p = uCam + d * t; vec3 e = normalize(vec3(p.z, 0.0, -p.x)), n = cross(p, e);
          float lon = atan(-p.z, p.x), lat = asin(clamp(p.y / R, -1.0, 1.0));
          vec2 q = vec2(lon * cos(lat) , lat * uStretch) * uScale + uSeed + vec2(uTime * 0.004, 0.0);
          q += (vec2(fbm(q * 0.6), fbm(q * 0.6 + 9.0)) - 0.5) * 1.6;
          float f = fbm(q) * 0.72 + fbm(q * 4.3 + 3.0) * 0.28; float c = smoothstep(1.0 - uCover, 1.0 - uCover + 0.34, f);
          float c2 = smoothstep(1.0 - uCover, 1.0 - uCover + 0.34, fbm(q + vec2(dot(uSun, e), dot(uSun, n) * uStretch) * 0.35) * 0.72 + 0.13);
          float al = c * uOpacity * exp(-t * 14.0); al *= smoothstep(0.0, 0.0006, t); if (al < 0.004) discard;
          vec3 sunT = sunTransmittance(p, uSun); float mu = dot(d, uSun);
          float ph = 0.30 + 0.75 * pow(max(mu, 0.0), 5.0);
          vec3 col = (sunT * uSunE * ph * (1.15 - 0.6 * c2) + uAmb) * 0.9;
          vec3 T; vec3 L = scatter(uCam, d, 0.0, t, uSun, 8, 0.5, T);
          col = col * T + L * uSunE;
          gl_FragColor = vec4(col * al, al);
        }`,
        uniforms: this.u,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor
      })
    );
    this.object.scale.copy(planet.mesh.scale);
    this.object.renderOrder = 6;
    planet.spin.add(this.object);
  }

  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}
