// The light and air of one place: Sun, sky, haze, shadows and the curve of the ground.
// Every surface in a landing scene shares these uniforms, so nothing looks pasted in.
import * as THREE from 'three';
import { SHADOW_GLSL } from './shadow.js';

const D = Math.PI / 180;

export const SKY_GLSL = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uSkyZen, uSkyHor, uSkyLow, uGlowA, uGlowB; uniform vec4 uSkyK, uAir, uBank; uniform vec3 uBankCol, uEye;
float skyHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float skyNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(skyHash(i), skyHash(i + vec2(1, 0)), f.x), mix(skyHash(i + vec2(0, 1)), skyHash(i + vec2(1, 1)), f.x), f.y); }
/** Colour of the air in a direction, without the solar disc. */
vec3 skyColor(vec3 d) {
  float y = clamp(d.y, 0.0, 1.0), t = pow(1.0 - y, uSkyK.x), s = max(dot(d, uSunDir), 0.0);
  vec3 c = mix(uSkyZen, uSkyHor, t) + uGlowA * pow(s, uSkyK.y) + uGlowB * pow(s, uSkyK.z) * (0.35 + 0.65 * t);
  return mix(c, uSkyLow, smoothstep(0.0, -0.25, d.y));
}
/** Haze between the eye and a point. Thickness falls with height. */
vec3 throughAir(vec3 c, vec3 wp) {
  if (uAir.x <= 0.0) return c;
  vec3 v = wp - uEye; float l = length(v); v /= max(l, 1e-3); float H = uAir.y, a = exp(-max(uEye.y - uAir.w, 0.0) / H), b = exp(-max(wp.y - uAir.w, 0.0) / H), dy = (wp.y - uEye.y) / H;
  float od = uAir.x * l * (abs(dy) > 1e-3 ? (a - b) / dy : a), f = min(1.0 - exp(-od), uAir.z);
  return mix(c, skyColor(normalize(vec3(v.x, max(v.y, 0.0) * 0.6 + 0.012, v.z))), f);
}`;

/** Light on natural ground. Set LUNAR for airless dust, which scatters light back towards the Sun. */
export const SHADE_GLSL = /* glsl */ `
uniform vec3 uAmb, uBounce; uniform float uLunar;
float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d); }
vec3 shadeGround(vec3 alb, vec3 n, vec3 wp, float sun, float ao, float rough, float gloss) {
  vec3 V = normalize(uEye - wp); float nl = max(dot(n, uSunDir), 0.0), nv = clamp(dot(n, V), 0.0, 1.0), cg = dot(V, uSunDir), g = acos(clamp(cg, -1.0, 1.0));
  float f = nl; if (uLunar > 0.0) f = mix(nl, 2.0 * nl / (nl + nv + 0.08) * (0.42 + 0.62 * exp(-g * 0.75) + 0.55 * exp(-g * 11.0)), uLunar);
  vec3 c = alb * (uSunCol * f * sun * 0.31831 + (uAmb * (0.55 + 0.45 * n.y) + uBounce * (0.55 - 0.45 * n.y)) * ao);
  if (gloss > 0.0) {
    vec3 h = normalize(V + uSunDir); float vh = clamp(dot(V, h), 0.0, 1.0), F = 0.03 + 0.97 * pow(1.0 - vh, 5.0), Fe = 0.03 + 0.97 * pow(1.0 - nv, 5.0) * (1.0 - rough * 0.7); vec3 r = reflect(-V, n); r.y = abs(r.y);
    c += gloss * (uSunCol * sun * nl * min(ggx(max(dot(n, h), 0.0), max(rough * rough, 0.02)) * F * 0.25 / max(0.12, nl * nv + 0.1), 12.0) + (uAir.x > 0.0 ? skyColor(r) : uAmb * 0.32) * Fe * ao);
  }
  return c;
}`;

const DOME_FRAG = /* glsl */ `
precision highp float; ${SKY_GLSL} uniform vec4 uDisc; uniform vec4 uWisp, uBand; uniform vec3 uWispCol; uniform float uTime, uHigh; varying vec3 vD;
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * skyNoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vD); vec3 c = skyColor(d);
  if (uWisp.x > 0.0 && d.y > 0.0) {                       // thin high cloud, or broad mottling in a thick sky
    vec2 q = d.xz / (d.y + uWisp.z) * uWisp.y + uTime * 0.002; float n = fbm(q + vec2(fbm(q * 0.7 + 3.0) * 1.7, 0.0)), k = smoothstep(uWisp.w, 1.0, n) * uWisp.x * smoothstep(0.0, 0.12, d.y);
    float s = max(dot(d, uSunDir), 0.0); c = mix(c, uWispCol * (1.0 + 1.6 * pow(s, 14.0)), k);
  }
  if (uBand.w > 0.0) {                                    // stacked sheets of thin haze, brightest towards the Sun
    float e = asin(clamp(d.y, -1.0, 1.0)), s = max(dot(d, uSunDir), 0.0), w = skyNoise(vec2(atan(d.z, d.x) * 2.5, 3.0)) * 0.35; c += uWispCol * uBand.w * exp(-max(e, 0.0) * uBand.x) * (0.55 + 0.45 * sin(e * uBand.y + w * 6.0)) * (0.25 + 0.75 * pow(s, 3.0)) * smoothstep(-0.06, 0.02, e);
  }
  if (uBank.x > 0.0) {                                    // a bank of fog lying on the sea
    float az = max(dot(normalize(d.xz + 1e-5), uBank.yz), 0.0), top = 0.022 + 0.050 * uBank.x * az + 0.030 * (fbm(vec2(atan(d.z, d.x) * 9.0, 2.0)) - 0.5); c = mix(c, uBankCol, smoothstep(top, top * 0.35, d.y) * smoothstep(0.15, 0.7, az) * 0.92);
  }
  c *= 1.0 - uHigh * (0.55 + 0.42 * smoothstep(-0.05, 0.45, d.y));                                  // the sky darkens towards space
  float a = dot(d, uSunDir); if (uDisc.x > 0.0 && a > 0.9) { float ang = acos(min(a, 1.0)) / uDisc.x, e = fwidth(ang) + 1e-4; float mu = sqrt(max(0.0, 1.0 - ang * ang)); c += uSunCol * uDisc.y * smoothstep(1.0 + e, 1.0 - e, ang) * (0.45 + 0.55 * mu); }
  gl_FragColor = vec4(c, 1.0);
}`;

const v3 = (a) => new THREE.Vector3(...a);

export class Daylight {
  /**
   * site.sun: [azimuth, height] in degrees, clockwise from north. site.sky and site.air describe the atmosphere;
   * leave them out for an airless world.
   */
  constructor(site, shadows) {
    const s = site.sky || {},
      az = site.sun[0] * D,
      el = site.sun[1] * D,
      a = site.air || {},
      k = site.sunlight ?? 10,
      c = site.sunColor || [1, 0.96, 0.9];
    this.sun = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    this.airless = !site.air;
    this.shadows = shadows;
    this.sunCol = new THREE.Color(c[0] * k, c[1] * k, c[2] * k);
    this.u = {
      uSunDir: { value: this.sun },
      uSunCol: { value: v3([c[0] * k, c[1] * k, c[2] * k]) },
      uEye: { value: new THREE.Vector3() },
      uSkyZen: { value: v3(s.zenith || [0, 0, 0]) },
      uSkyHor: { value: v3(s.horizon || [0, 0, 0]) },
      uSkyLow: { value: v3(s.low || s.horizon || [0, 0, 0]) },
      uGlowA: { value: v3(s.glow || [0, 0, 0]) },
      uGlowB: { value: v3(s.halo || [0, 0, 0]) },
      uSkyK: { value: new THREE.Vector4(s.power ?? 4, s.glowPower ?? 60, s.haloPower ?? 5, 0) },
      uAir: { value: new THREE.Vector4(a.density || 0, a.height || 1000, a.most ?? 1, a.base || 0) },
      uBank: { value: new THREE.Vector4(...(s.bank || [0, 1, 0, 0])) },
      uBankCol: { value: v3(s.bankColor || [0, 0, 0]) },
      uAmb: { value: v3(site.ambient || [0.1, 0.1, 0.1]) },
      uBounce: { value: v3(site.bounce || [0.1, 0.1, 0.1]) },
      uLunar: { value: site.lunar ?? (site.air ? 0 : 0.75) },
      uBend: { value: new THREE.Vector4(0, 0, 0.5 / (site.radius * 1000), 0) },
      ...shadows.u
    };
    const r = site.sunRadius ?? 0.267 * D;
    this.discRadius = r;
    this.domeU = {
      ...this.u,
      uDisc: { value: new THREE.Vector4(s.disc === false ? 0 : r, s.discGain ?? 60, 0, 0) },
      uWisp: { value: new THREE.Vector4(...(s.wisps || [0, 1, 0.1, 0.5])) },
      uWispCol: { value: v3(s.wispColor || [1, 1, 1]) },
      uBand: { value: new THREE.Vector4(...(s.bands || [1, 1, 0, 0])) },
      uTime: { value: 0 },
      uHigh: { value: 0 }
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 32),
      new THREE.ShaderMaterial({
        uniforms: this.domeU,
        side: THREE.BackSide,
        depthTest: false,
        depthWrite: false,
        fragmentShader: DOME_FRAG,
        blending: this.airless ? THREE.AdditiveBlending : THREE.NormalBlending,
        vertexShader:
          'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 10.0, 1.0); gl_Position.z = gl_Position.w * 0.99999; }'
      })
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1000;
    /** Drives the standard materials; its shadow comes from the shared maps. */
    this.light = new THREE.DirectionalLight(0xffffff, 1);
    this.light.color.setRGB(c[0], c[1], c[2]);
    this.light.intensity = k;
    this.light.position.copy(this.sun).multiplyScalar(100);
    this.light.target.position.set(0, 0, 0);
    this.group = new THREE.Group();
    this.group.add(this.light, this.light.target);
  }

  update(camera, t) {
    this.u.uEye.value.copy(camera.position);
    this.u.uBend.value.x = camera.position.x;
    this.u.uBend.value.y = camera.position.z;
    this.domeU.uTime.value = t;
  }

  /** How far the ground has curved away at this distance from the eye. */
  drop(x, z) {
    const b = this.u.uBend.value;
    return ((x - b.x) ** 2 + (z - b.y) ** 2) * b.z;
  }

  /** Teach a standard material about this place: soft object shadows, haze and curvature. */
  lit(m) {
    if (m.userData.lit === this) return m;
    m.userData.lit = this;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform vec4 uBend;')
        .replace(
          '#include <project_vertex>',
          `vec4 wP4 = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
wP4 = instanceMatrix * wP4;
#endif
wP4 = modelMatrix * wP4; vWP = wP4.xyz; vec2 bD = wP4.xz - uBend.xy; wP4.y -= dot(bD, bD) * uBend.z; vec4 mvPosition = viewMatrix * wP4; gl_Position = projectionMatrix * mvPosition;`
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWP; ${SKY_GLSL}\n${SHADOW_GLSL}`)
        .replace(
          '#include <lights_fragment_begin>',
          THREE.ShaderChunk.lights_fragment_begin.replace(
            'getDirectionalLightInfo( directionalLight, directLight );',
            'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= objectShadow(vWP, transformDirectionByInverseViewMatrix(geometryNormal, viewMatrix));'
          )
        )
        .replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\ngl_FragColor.rgb = throughAir(gl_FragColor.rgb, vWP);'
        );
    };
    m.customProgramCacheKey = () => 'daylight';
    m.needsUpdate = true;
    return m;
  }

  /** Apply lit() to everything in a tree. */
  adopt(root) {
    root.traverse((o) => {
      for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial) this.lit(m);
    });
    return root;
  }

  /** What the surroundings look like in every direction from one point, for reflections and soft light on hardware. */
  capture(renderer, scene, at, hide = []) {
    const cube = new THREE.WebGLCubeRenderTarget(128, {
        type: THREE.HalfFloatType,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter
      }),
      cc = new THREE.CubeCamera(0.3, 60000, cube),
      vis = hide.map((o) => o.visible);
    hide.forEach((o) => {
      o.visible = false;
    });
    const eye = this.u.uEye.value.clone(),
      bend = this.u.uBend.value.clone();
    this.u.uEye.value.copy(at);
    this.u.uBend.value.x = at.x;
    this.u.uBend.value.y = at.z;
    const gain = this.domeU.uDisc.value.x;
    this.domeU.uDisc.value.x = 0; // the Sun itself is a direct light
    cc.position.copy(at);
    const env = scene.environment;
    scene.environment = null;
    renderer.setRenderTarget(null);
    const auto = renderer.autoClear;
    renderer.autoClear = true;
    const near = cc.children.map((c) => c.layers.mask);
    cc.children.forEach((c) => c.layers.set(0));
    cc.update(renderer, scene);
    cc.children.forEach((c, i) => {
      c.layers.mask = near[i];
    });
    renderer.autoClear = auto;
    const p = new THREE.PMREMGenerator(renderer),
      rt = p.fromCubemap(cube.texture);
    p.dispose();
    cube.dispose();
    hide.forEach((o, i) => {
      o.visible = vis[i];
    });
    this.u.uEye.value.copy(eye);
    this.u.uBend.value.copy(bend);
    this.domeU.uDisc.value.x = gain;
    scene.environment = env;
    this.env?.dispose();
    this.env = rt;
    return rt.texture;
  }

  dispose() {
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.env?.dispose();
  }
}
