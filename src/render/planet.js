// A planet or moon seen from space: real mission maps, relief lighting, clouds, city lights,
// rings with mutual shadows, and a scattering atmosphere. All shading happens in the body's own
// space where its radius is 1, so the same code serves a distant dot and a view from low orbit.
import * as THREE from 'three';
import { NOISE, ATMOSPHERE, ATMOSPHERE_KEYS, atmosphereUniforms } from './glsl.js';
import { loadTexture, releaseTexture } from '../app/assets.js';

const VERT = /* glsl */ `
varying vec3 vP;
#ifdef SHAPE
varying vec3 vN;
#endif
#include <common>
#include <logdepthbuf_pars_vertex>
void main() { vP = position;
#ifdef SHAPE
vN = normal;
#endif
gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`;

const RING_COMMON = /* glsl */ `
uniform sampler2D tRing; uniform vec2 uRingR; uniform float uHasRing;
vec4 ringAt(float r) { float u = (r - uRingR.x) / (uRingR.y - uRingR.x); if (u < 0.0 || u > 1.0) return vec4(0.0); return texture2D(tRing, vec2(u, 0.5)); }
`;

const SURFACE_FRAG = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCam, uSun; uniform float uTime, uSunE, uRelief, uLunar, uGas, uHasNormal, uHasClouds, uHasNight, uHasMap, uAmbient, uDetail, uEdge, uMapGain;
uniform vec3 uTint, uAvg, uLimb; uniform sampler2D tMap, tNormal, tClouds, tNight, tWater;
uniform vec4 uShine;        // direction to a bright neighbour (parent planet) and its strength
uniform vec3 uShineCol;
uniform vec4 uEclipse;      // neighbour position (radii) and radius, for eclipse shadows
uniform float uAlt, uAltGain; uniform sampler2D tAlt;   // a second map from an instrument that sees through cloud or haze
varying vec3 vP;
#ifdef SHAPE
varying vec3 vN;
#endif
${NOISE}
${ATMOSPHERE}
${RING_COMMON}

vec4 sampleSphere(sampler2D t, vec2 uv, vec2 dx, vec2 dy) { return textureGrad(t, uv, dx, dy); }
float D_ggx(float nh, float a) { float a2 = a * a; float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d); }

void main() {
  #include <logdepthbuf_fragment>
  #ifdef RAYCAST
    // Close to the ground a tessellated sphere is not round enough: intersect the exact one instead.
    vec3 rd = normalize(vP - uCam); vec2 gh = sphereHit(uCam, rd, 1.0);
    if (gh.x < 0.0 || gh.x > 1e8) discard;
    vec3 n0 = normalize(uCam + rd * gh.x);
  #else
    vec3 n0 = normalize(vP);
  #endif
  #ifdef SHAPE
    vec3 p0 = vP;
  #else
    vec3 p0 = n0;
  #endif
  vec3 toCam = uCam - p0; float dist = length(toCam); vec3 v = toCam / dist;
  float lon = atan(-n0.z, n0.x), lat = asin(clamp(n0.y, -1.0, 1.0));
  vec2 uv = vec2(lon / 6.2831853 + 0.5, 0.5 - lat / 3.14159265);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= floor(dx.x + 0.5); dy.x -= floor(dy.x + 0.5);
  vec3 east = normalize(vec3(n0.z, 0.0, -n0.x) + vec3(1e-6)), north = cross(n0, east);

  vec3 alb = uAvg;
  if (uHasMap > 0.5) {
    if (uGas > 0.5) {
      // Zonal winds: two phases of a slow shear cross-fade so the bands drift without smearing.
      float zonal = (sin(lat * 16.0) * 0.6 + sin(lat * 7.0 + 1.0) * 0.4) * 0.010;
      float ph = fract(uTime / 90.0), ph2 = fract(uTime / 90.0 + 0.5);
      float w = abs(ph * 2.0 - 1.0);
      vec2 wob = vec2(vnoise3(n0 * 26.0 + vec3(0.0, uTime * 0.02, 0.0)) - 0.5, vnoise3(n0 * 26.0 + 9.0) - 0.5) * 0.0016;
      vec3 a = sampleSphere(tMap, uv + vec2(zonal * (ph - 0.5), 0.0) + wob, dx, dy).rgb;
      vec3 b = sampleSphere(tMap, uv + vec2(zonal * (ph2 - 0.5), 0.0) + wob, dx, dy).rgb;
      alb = mix(a, b, w);
    } else alb = sampleSphere(tMap, uv, dx, dy).rgb;
    alb *= uMapGain;
  }
  alb *= uTint;
  #ifdef SHAPE
    n0 = normalize(vN); east = normalize(vec3(n0.z, 0.0, -n0.x) + vec3(1e-6)); north = cross(n0, east);
  #endif

  vec3 n = n0;
  float foot = max(length(dFdx(n0)), length(dFdy(n0)));
  if (uHasNormal > 0.5) {
    vec3 m = sampleSphere(tNormal, uv, dx, dy).xyz * 2.0 - 1.0; m.xy *= uRelief;
    n = normalize(east * m.x + north * m.y + n0 * max(m.z, 0.15));
  }
  if (uDetail > 0.001) {
    // Synthetic fine texture, faded in only where the real map runs out of pixels.
    float mag = smoothstep(1.6, 0.35, foot * 652.0) * uDetail;
    if (mag > 0.003) {
      vec3 q = n0 * 900.0; float e = 0.35;
      float f0 = fbm3(q), fe = fbm3(q + east * e), fn = fbm3(q + north * e);
      n = normalize(n - (east * (fe - f0) + north * (fn - f0)) * mag * 1.5);
      alb *= 1.0 + (f0 - 0.48) * mag * 0.55;
    }
  }

  vec3 l = uSun; float ndl = dot(n, l), ndl0 = dot(n0, l), ndv = max(dot(n, v), 0.02);
  vec3 sunT = uAtmTop > 1.0005 ? sunTransmittance(n0 * 1.0002, l) : vec3(1.0);
  float day = clamp(ndl, 0.0, 1.0);
  float horizon = smoothstep(-0.02, 0.03, ndl0);
  float shadow = 1.0;

  if (uHasRing > 0.5) {
    float t = -n0.y / l.y;
    if (t > 0.0) { vec3 q = n0 + l * t; float a = ringAt(length(q.xz)).a; shadow *= mix(1.0, exp(-2.6 * a / max(0.25, abs(l.y) + 0.12)), 0.93); }
  }
  if (uEclipse.w > 0.0) {
    vec3 c = uEclipse.xyz - n0; float along = dot(c, l);
    if (along > 0.0) { float d = length(c - l * along); shadow *= smoothstep(uEclipse.w * 0.94, uEclipse.w * 1.06, d); }
  }

  // Diffuse: Lambert for ice, haze and air; Lommel-Seeliger for airless dust, which has no limb darkening.
  float lambert = day;
  float ls = max(ndl, 0.0) / (max(ndl, 0.0) + ndv) * 1.55;
  float phase = acos(clamp(dot(l, v), -1.0, 1.0));
  ls *= 0.86 + 0.5 * exp(-phase * 6.0);
  float diff = mix(lambert, ls, uLunar) * horizon;
  if (uGas > 0.5) diff = pow(clamp(ndl0 * 1.03 + 0.03, 0.0, 1.0), 0.86) * mix(1.0, pow(max(dot(n0, v), 0.0), 0.42), uEdge);
  vec3 col = alb * diff * shadow * sunT * uSunE;
  col += alb * uAmbient * uSunE;
  col += alb * uShineCol * max(dot(n, uShine.xyz), 0.0) * uShine.w * uSunE;

  if (uHasClouds > 0.5) {
    float water = sampleSphere(tWater, uv, dx, dy).r;
    vec2 cuv = uv + vec2(uTime * 0.000018, 0.0);
    vec2 sunUV = vec2(dot(l, east) / max(0.2, cos(lat)) / 6.2831853, -dot(l, north) / 3.14159265);
    float cl = sampleSphere(tClouds, cuv, dx, dy).r;
    float mag = smoothstep(1.4, 0.3, foot * 652.0);
    if (mag > 0.01) {
      // Break up magnified cloud edges with finer turbulence.
      float f = fbm3(n0 * 1500.0 + vec3(uTime * 0.01)); float f2 = fbm3(n0 * 5200.0);
      cl = mix(cl, clamp(cl * (0.55 + 0.9 * f) + (f2 - 0.5) * 0.30 * smoothstep(0.02, 0.35, cl), 0.0, 1.0), mag);
    }
    float cs = sampleSphere(tClouds, cuv + sunUV * 0.0022, dx, dy).r;
    vec3 h = normalize(l + v);
    float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(h, v), 0.0, 1.0), 5.0);
    float wave = 0.16 + 0.10 * vnoise3(n0 * 60.0);
    float spec = D_ggx(max(dot(n0, h), 0.0), wave) * fres * max(ndl0, 0.0) * 0.55;
    vec3 sky = vec3(0.10, 0.20, 0.42) * 0.10 * pow(1.0 - clamp(dot(n0, v), 0.0, 1.0), 3.0) * max(ndl0, 0.0);
    col += water * (spec * sunT + sky) * uSunE * (1.0 - cl);
    col *= 1.0 - cs * 0.55 * smoothstep(0.0, 0.25, ndl0);
    float cd = pow(cl, 0.85);
    float relief = 1.0 - 0.55 * clamp(cs - cl + 0.10, 0.0, 1.0);
    vec3 cc = vec3(0.93, 0.95, 0.97) * relief * (0.80 * clamp(ndl0 * 1.08 + 0.05, 0.0, 1.0)) * sunT * uSunE;
    col = mix(col, cc, clamp(cd * 1.08, 0.0, 0.97));
    if (uHasNight > 0.5) {
      float nightK = smoothstep(0.06, -0.12, ndl0);
      vec3 city = sampleSphere(tNight, uv, dx, dy).rgb;
      col += pow(city, vec3(1.35)) * vec3(1.0, 0.80, 0.56) * nightK * (1.0 - cl * 0.8) * 0.75;
    }
  }
  col += uLimb * pow(1.0 - clamp(dot(n0, v), 0.0, 1.0), 3.0) * max(ndl0 + 0.1, 0.0) * uSunE;

  if (uAtmTop > 1.0005) {
    vec3 T; vec2 hit = sphereHit(uCam, -v, uAtmTop);
    float t0 = max(hit.x, 0.0);
    vec3 L = scatter(uCam, -v, t0, max(t0 + 1e-4, dist), l, 12, 0.5, T);
    col = col * T + L * uSunE;
  }
  if (uAlt > 0.0) {
    vec3 seen = sampleSphere(tAlt, uv, dx, dy).rgb * uAltGain * pow(max(dot(n0, v), 0.0), 0.40) * (0.30 + 0.70 * smoothstep(-0.35, 0.75, ndl0));
    col = mix(col, seen, uAlt);
  }
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}`;

const SHELL_FRAG = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCam, uSun; uniform float uSunE; uniform float uLayer; uniform float uStepsF, uAlt;
varying vec3 vP;
${NOISE}
${ATMOSPHERE}
void main() {
  #include <logdepthbuf_fragment>
  vec3 d = normalize(vP - uCam);
  vec2 a = sphereHit(uCam, d, uAtmTop);
  if (a.y <= 0.0) discard;
  float t0 = max(a.x, 0.0), t1 = a.y;
  vec2 g = sphereHit(uCam, d, 1.0);
  if (g.x > 0.0 && g.x < 1e8) t1 = min(t1, g.x);
  vec3 T;
  float j = hash12(gl_FragCoord.xy) * 0.6 + 0.2;
  vec3 L = scatter(uCam, d, t0, t1, uSun, int(uStepsF), j, T) * uSunE;
  if (uLayer > 0.0) {
    // Thin detached haze layers, as seen on Titan, Pluto and Triton.
    float b = dot(-uCam, d); float hmin = length(uCam + d * b) - 1.0;
    float s = 0.0; for (int i = 0; i < 4; i++) { float c = (float(i) + 1.0) * (uAtmTop - 1.0) * 0.17, q = (hmin - c) / ((uAtmTop - 1.0) * 0.018); s += exp(-q * q) * (0.8 - 0.16 * float(i)); }
    vec3 pt = uCam + d * b; float lit = smoothstep(-0.25, 0.2, dot(normalize(pt), uSun));
    float fwd = 0.10 + 0.9 * pow(clamp(0.5 + 0.5 * dot(d, uSun), 0.0, 1.0), 4.0);
    L += L * s * uLayer * fwd + vec3(0.30, 0.42, 0.75) * s * uLayer * 0.05 * lit * uSunE * fwd;
  }
  gl_FragColor = vec4(L, 1.0 - dot(T, vec3(0.3333))) * (1.0 - uAlt);
}`;

const RING_VERT = /* glsl */ `
varying vec3 vP;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`;

const RING_FRAG = /* glsl */ `
precision highp float;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCam, uSun; uniform float uSunE; uniform float uRingGain; varying vec3 vP;
${NOISE}
${RING_COMMON}
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vP.xz); vec4 c = ringAt(r);
  float foot = fwidth(r);
  // Fine ringlets below the resolution of the profile, faded with distance.
  float k = smoothstep(0.0028, 0.0004, foot);
  float fine = vnoise(vec2(r * 900.0, 1.0)) * 0.6 + vnoise(vec2(r * 2600.0, 7.0)) * 0.4;
  c.a *= mix(1.0, 0.72 + 0.56 * fine, k);
  if (c.a < 0.003) discard;
  vec3 v = normalize(uCam - vP);
  float lit = sign(uSun.y) * sign(v.y);
  float mu = max(abs(v.y), 0.035), mu0 = max(abs(uSun.y), 0.04);
  float tau = c.a * 2.4;
  float refl = (1.0 - exp(-tau * (1.0 / mu + 1.0 / mu0))) * mu0 / (mu + mu0);
  float trans = mu0 / max(abs(mu0 - mu), 0.02) * abs(exp(-tau / max(mu, mu0)) - exp(-tau / min(mu, mu0)));
  float ph = dot(v, uSun);
  float back = 1.0 + 0.55 * exp(-acos(clamp(ph, -1.0, 1.0)) * 9.0);
  float fwd = pow(max(-ph, 0.0), 6.0) * 2.2;
  float shade = lit > 0.0 ? refl * 2.3 * back : trans * 0.85 * (1.0 + fwd);
  // Shadow of the planet, with a soft penumbra.
  float along = dot(-vP, uSun); float s = 1.0;
  if (along < 0.0) {} else { float d = length(vP + uSun * along); s = smoothstep(0.985, 1.015, d); }
  vec3 col = c.rgb * shade * s * uSunE * uRingGain;
  col += c.rgb * 0.012 * uSunE * (1.0 - s);
  float alpha = 1.0 - exp(-tau / mu * 0.9);
  gl_FragColor = vec4(col * 0.9, clamp(alpha, 0.0, 1.0));
}`;

const _inv = new THREE.Matrix4();
const _v = new THREE.Vector3();

export class Planet {
  /** look: visual recipe from worlds/looks.js */
  constructor(look, { segments = 160 } = {}) {
    this.look = look;
    this.object = new THREE.Group();
    this.spin = new THREE.Group(); // axial tilt is applied to object, rotation to spin
    this.object.add(this.spin);
    this.textures = [];
    this.loaded = false;
    const oblate = look.oblate || 1;
    const geo = new THREE.SphereGeometry(1, segments, Math.round(segments / 2));
    const u = {
      uCam: { value: new THREE.Vector3(0, 0, 5) },
      uSun: { value: new THREE.Vector3(1, 0, 0) },
      uTime: { value: 0 },
      uSunE: { value: look.sunE ?? 3.2 },
      uRelief: { value: look.relief ?? 1 },
      uLunar: { value: look.lunar ?? 0 },
      uGas: { value: look.gas ? 1 : 0 },
      uHasNormal: { value: 0 },
      uHasClouds: { value: 0 },
      uHasNight: { value: 0 },
      uHasMap: { value: 0 },
      uAmbient: { value: look.ambient ?? 0.0012 },
      uDetail: { value: 0 },
      uEdge: { value: look.edge ?? 0.55 },
      uMapGain: { value: look.gain ?? 1 },
      uAlt: { value: 0 },
      uAltGain: { value: look.alt?.gain ?? 1 },
      tAlt: { value: null },
      uTint: { value: new THREE.Color(...(look.tint || [1, 1, 1])) },
      uAvg: { value: new THREE.Color().setRGB(...(look.avg || [0.4, 0.4, 0.4])) },
      uLimb: { value: new THREE.Color(...(look.limb || [0, 0, 0])) },
      tMap: { value: null },
      tNormal: { value: null },
      tClouds: { value: null },
      tNight: { value: null },
      tWater: { value: null },
      uShine: { value: new THREE.Vector4(0, 1, 0, 0) },
      uShineCol: { value: new THREE.Color(1, 1, 1) },
      uEclipse: { value: new THREE.Vector4(0, 0, 0, 0) },
      tRing: { value: null },
      uRingR: { value: new THREE.Vector2(...(look.ring?.range || [1.2, 2.3])) },
      uHasRing: { value: 0 },
      ...atmosphereUniforms(look.atmosphere)
    };
    this.u = u;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: SURFACE_FRAG,
      uniforms: u,
      defines: look.shape ? { SHAPE: 1 } : {}
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.scale.set(1, oblate, 1);
    this.spin.add(this.mesh);
    if (look.atmosphere) {
      const su = {
        uCam: u.uCam,
        uSun: u.uSun,
        uSunE: u.uSunE,
        uLayer: { value: look.atmosphere.layers || 0 },
        uStepsF: { value: look.atmosphere.steps || 16 },
        uAlt: u.uAlt
      };
      for (const k of ATMOSPHERE_KEYS) su[k] = u[k];
      this.shell = new THREE.Mesh(
        new THREE.SphereGeometry(1, 128, 64),
        new THREE.ShaderMaterial({
          vertexShader: VERT.replace(
            'vP = position;',
            'vP = position * ' + (look.atmosphere.top * 1.004).toFixed(5) + ';'
          ).replace('vec4(position, 1.0)', 'vec4(vP, 1.0)'),
          fragmentShader: SHELL_FRAG,
          uniforms: su,
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
          blendEquation: THREE.AddEquation
        })
      );
      this.shell.scale.set(1, oblate, 1);
      this.shell.renderOrder = 5;
      this.spin.add(this.shell);
    }
    if (look.ring) this._buildRing(look.ring, oblate);
  }

  /** Switch between the mesh (from a distance) and exact per-pixel intersection (low altitude). */
  setClose(on) {
    if (on && !this.closeMesh) {
      const r = ((this.look.atmosphere?.top || 1.002) * 1.003).toFixed(5);
      this.closeMesh = new THREE.Mesh(
        new THREE.SphereGeometry(1, 96, 48),
        new THREE.ShaderMaterial({
          vertexShader: VERT.replace('vP = position;', `vP = position * ${r};`).replace('vec4(position, 1.0)', 'vec4(vP, 1.0)'),
          fragmentShader: '#define RAYCAST\n' + SURFACE_FRAG,
          uniforms: this.u,
          side: THREE.BackSide,
          depthWrite: false
        })
      );
      this.closeMesh.scale.copy(this.mesh.scale);
      this.closeMesh.renderOrder = -1;
      this.spin.add(this.closeMesh);
    }
    if (this.closeMesh) this.closeMesh.visible = on;
    this.mesh.visible = !on;
  }

  _buildRing(ring) {
    const tex = ring.texture();
    this.ringTexture = tex;
    this.u.tRing.value = tex;
    this.u.uHasRing.value = ring.shadow === false ? 0 : 1;
    const g = new THREE.RingGeometry(ring.range[0], ring.range[1], 256, 1);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uCam: this.u.uCam,
        uSun: this.u.uSun,
        uSunE: this.u.uSunE,
        tRing: this.u.tRing,
        uRingR: this.u.uRingR,
        uHasRing: { value: 1 },
        uRingGain: { value: ring.gain ?? 1 }
      }
    });
    // Rings share the unscaled frame: their radii are true multiples of the equatorial radius.
    this.ring = new THREE.Mesh(g, m);
    this.ring.renderOrder = 6;
    this.spin.add(this.ring);
  }

  async load({ detail = 0.8, max } = {}) {
    if (this.loading) return this.loading;
    const t = this.look.maps || {};
    const want = [];
    const grab = (path, slot, flag, opts) => {
      if (!path) return;
      want.push(
        loadTexture(`textures/${path}`, { max, ...opts }).then((tex) => {
          if (this.disposed) {
            releaseTexture(tex);
            return;
          }
          this.textures.push(tex);
          this.u[slot].value = tex;
          if (flag) this.u[flag].value = 1;
        })
      );
    };
    grab(t.map, 'tMap', 'uHasMap', { srgb: true });
    grab(t.normal, 'tNormal', 'uHasNormal', {});
    grab(t.night, 'tNight', 'uHasNight', { srgb: true });
    grab(t.water, 'tWater', null, {});
    grab(t.clouds, 'tClouds', 'uHasClouds', {});
    if (this.look.shape)
      want.push(
        this.look.shape().then((g) => {
          if (this.disposed) {
            g.dispose();
            return;
          }
          this.mesh.geometry.dispose();
          this.mesh.geometry = g;
        })
      );
    this.loading = Promise.all(want).then(() => {
      this.u.uDetail.value = this.look.detail === false ? 0 : detail;
      this.loaded = true;
    });
    return this.loading;
  }

  /** The map made by radar or infrared, for worlds whose ground is hidden from our eyes. Fade it in with u.uAlt. */
  loadAlt() {
    this.altLoading ||= loadTexture(`textures/${this.look.alt.map}`, { srgb: true }).then(
      (tex) => {
        if (this.disposed) {
          releaseTexture(tex);
          return;
        }
        this.textures.push(tex);
        this.u.tAlt.value = tex;
      },
      (err) => {
        this.altLoading = null; // so that it can be tried again
        throw err;
      }
    );
    return this.altLoading;
  }

  /** sunDir: world-space unit vector from the body to the Sun. */
  update(cameraWorld, sunDir, time) {
    this.object.updateWorldMatrix(true, true);
    _inv.copy(this.mesh.matrixWorld).invert();
    this.u.uCam.value.copy(cameraWorld).applyMatrix4(_inv);
    this.u.uSun.value.copy(sunDir).transformDirection(_inv);
    this.u.uTime.value = time;
  }

  /** Light reflected by a neighbour, e.g. Earthshine or Jupitershine. dirWorld points towards it. */
  setShine(dirWorld, strength, color) {
    _inv.copy(this.mesh.matrixWorld).invert();
    _v.copy(dirWorld).transformDirection(_inv);
    this.u.uShine.value.set(_v.x, _v.y, _v.z, strength);
    if (color) this.u.uShineCol.value.setRGB(...color);
  }

  setEclipser(posWorld, radiusWorld) {
    if (!posWorld) {
      this.u.uEclipse.value.w = 0;
      return;
    }
    _inv.copy(this.mesh.matrixWorld).invert();
    _v.copy(posWorld).applyMatrix4(_inv);
    const s = this.object.getWorldScale(new THREE.Vector3()).x;
    this.u.uEclipse.value.set(_v.x, _v.y, _v.z, radiusWorld / s);
  }

  /** Unit vector in body space for a latitude and east longitude in degrees. */
  static direction(lat, lon, out = new THREE.Vector3()) {
    const la = (lat * Math.PI) / 180,
      lo = (lon * Math.PI) / 180;
    return out.set(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
  }

  dispose() {
    this.disposed = true;
    this.textures.forEach(releaseTexture);
    this.textures = [];
    this.mesh.geometry.dispose();
    this.material.dispose();
    if (this.closeMesh) {
      this.closeMesh.geometry.dispose();
      this.closeMesh.material.dispose();
    }
    if (this.shell) {
      this.shell.geometry.dispose();
      this.shell.material.dispose();
    }
    if (this.ring) {
      this.ring.geometry.dispose();
      this.ring.material.dispose();
      this.ringTexture?.dispose();
    }
    this.object.removeFromParent();
  }
}
