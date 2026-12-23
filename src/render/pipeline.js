// HDR rendering pipeline: scene layers -> multisampled half-float target -> physically
// motivated bloom -> one composite pass (sun flare, visor, exposure, AgX tone curve, grain).
import * as THREE from 'three';
import { BROKEN } from './glsl.js';

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const DOWN_FRAG = /* glsl */ `${BROKEN}
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst; varying vec2 vUv;
vec3 s(vec2 o) { vec3 c = texture2D(tSrc, vUv + o * uTexel).rgb; if (uFirst < 0.5) return min(c, 65000.0); return broken(c) ? vec3(0.0) : min(c, 220.0); }
float karis(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * 0.35); }
void main() {
  vec3 a = s(vec2(-2., 2.)), b = s(vec2(0., 2.)), c = s(vec2(2., 2.));
  vec3 d = s(vec2(-2., 0.)), e = s(vec2(0., 0.)), f = s(vec2(2., 0.));
  vec3 g = s(vec2(-2., -2.)), h = s(vec2(0., -2.)), i = s(vec2(2., -2.));
  vec3 j = s(vec2(-1., 1.)), k = s(vec2(1., 1.)), l = s(vec2(-1., -1.)), m = s(vec2(1., -1.));
  vec3 g0 = (j + k + l + m) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25;
  vec3 g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
  if (uFirst > 0.5) {
    float w0 = karis(g0) * 0.5, w1 = karis(g1) * 0.125, w2 = karis(g2) * 0.125, w3 = karis(g3) * 0.125, w4 = karis(g4) * 0.125;
    gl_FragColor = vec4((g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4), 1.0);
  } else {
    gl_FragColor = vec4(g0 * 0.5 + (g1 + g2 + g3 + g4) * 0.125, 1.0);
  }
}`;

const UP_FRAG = /* glsl */ `
uniform sampler2D tSrc; uniform sampler2D tBase; uniform vec2 uTexel; uniform float uMix; varying vec2 vUv;
vec3 s(vec2 o) { return texture2D(tSrc, vUv + o * uTexel).rgb; }
void main() {
  vec3 c = s(vec2(0.)) * 4.0;
  c += (s(vec2(-1., 0.)) + s(vec2(1., 0.)) + s(vec2(0., -1.)) + s(vec2(0., 1.))) * 2.0;
  c += s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.));
  gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, c / 16.0, uMix), 1.0);
}`;

// Smoke and exhaust are drawn at reduced resolution, then laid over the frame. Weights favour samples at a
// similar depth, so the edges of sharp objects in front of the smoke stay sharp.
const OVER_FRAG = /* glsl */ `
precision highp float; uniform sampler2D tSoft, tDepth; uniform vec2 uRes, uNF; varying vec2 vUv;
float lin(float d) { return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
void main() {
  vec2 p = vUv * uRes - 0.5, i = floor(p), f = p - i; float z = lin(texture2D(tDepth, vUv).r); vec4 acc = vec4(0.0); float ws = 0.0;
  for (int k = 0; k < 4; k++) {
    vec2 o = vec2(float(k & 1), float(k >> 1)), uv = (i + o + 0.5) / uRes; float zl = lin(texture2D(tDepth, uv).r);
    float w = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) / (0.03 + abs(z - zl) / z) + 1e-5; acc += w * texture2D(tSoft, uv); ws += w;
  }
  gl_FragColor = acc / ws;
}`;

const COMPOSITE_VERT = /* glsl */ `${BROKEN}
uniform sampler2D tHdr; uniform vec4 uSun; uniform vec2 uSunRadius;
varying vec2 vUv; varying float vSunVis; varying vec3 vSunTint;
void main() {
  vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0);
  vSunVis = 0.0; vSunTint = vec3(1.0);
  if (uSun.z > 0.0) {
    // Measure how much of the solar disc actually reached the lens.
    float hit = 0.0; vec3 acc = vec3(0.0);
    for (int i = 0; i < 16; i++) {
      float fi = float(i); float r = sqrt((fi + 0.5) / 16.0); float a = fi * 2.399963;
      vec2 p = uSun.xy + vec2(cos(a), sin(a)) * r * uSunRadius;
      if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) continue;
      vec3 c = texture2D(tHdr, p).rgb; if (broken(c)) continue; c = min(c, 60000.0); float l = max(c.r, max(c.g, c.b));
      float v = smoothstep(uSun.w * 0.35, uSun.w, l);
      hit += v; acc += c / max(l, 1e-4) * v;
    }
    vSunVis = hit / 16.0; if (hit > 0.0) vSunTint = acc / hit;
  }
}`;

const COMPOSITE_FRAG = /* glsl */ `
precision highp float; ${BROKEN}
uniform sampler2D tHdr, tBloom;
uniform vec4 uSun; uniform vec3 uSunColor;
uniform float uExposure, uBloom, uVignette, uGrain, uTime, uAspect, uVisor, uFlare, uSat, uContrast, uFrost;
uniform vec4 uFade; uniform vec3 uTint;
varying vec2 vUv; varying float vSunVis; varying vec3 vSunTint;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }

vec3 agxCurve(vec3 x) {
  vec3 x2 = x * x, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 agx(vec3 c) {
  const mat3 inM = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051,
    0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const mat3 outM = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438,
    -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  c = clamp((log2(max(inM * c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  c = agxCurve(c);
  float l = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0);
  c = l + (pow(max(c, 0.0), vec3(uContrast)) - pow(l, uContrast)) * uSat + (pow(l, uContrast) - l);
  return clamp(outM * c, 0.0, 1.0);
}

vec3 flare(vec2 uv) {
  float amt = uFlare * vSunVis * uSun.z;
  if (amt < 0.002) return vec3(0.0);
  vec2 asp = vec2(uAspect, 1.0);
  vec2 d = (uv - uSun.xy) * asp; float r = length(d); float a = atan(d.y, d.x);
  vec3 tint = vSunTint * uSunColor;
  // Diffraction starburst from an eight-bladed iris, softened with irregular streaks.
  float star = pow(abs(cos(a * 4.0 + 0.35)), 90.0) * 0.55 + pow(abs(cos(a * 4.0 + 0.72)), 260.0) * 0.25;
  star += 0.22 * pow(vnoise(vec2(a * 14.0 + 40.0, 3.0)), 3.0);
  float fall = 1.0 / (1.0 + r * r * 81.0);
  vec3 col = tint * (fall * 0.17 + star * 0.42 * exp(-r * 6.5) + 0.030 / (r * 14.0 + 0.4));
  // Internal reflections between lens elements, kept faint.
  vec2 c = (vec2(0.5) - uSun.xy);
  float edge = smoothstep(1.05, 0.25, length(c * 1.35));
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float k = i == 0 ? 0.55 : i == 1 ? 0.86 : i == 2 ? 1.28 : i == 3 ? 1.52 : i == 4 ? 1.83 : 2.25;
    float s = i == 0 ? 0.020 : i == 1 ? 0.045 : i == 2 ? 0.028 : i == 3 ? 0.075 : i == 4 ? 0.050 : 0.155;
    vec2 q = (uv - (uSun.xy + c * k)) * asp; float ang = atan(q.y, q.x);
    float poly = length(q) * (1.0 + 0.045 * cos(ang * 8.0));
    float disc = smoothstep(s, s * 0.86, poly) * (0.35 + 0.65 * smoothstep(s * 0.35, s, poly));
    vec3 gc = i == 0 ? vec3(1.0, .82, .6) : i == 1 ? vec3(.62, .82, 1.0) : i == 2 ? vec3(1.0, .7, .5) : i == 3 ? vec3(.55, .9, .78) : i == 4 ? vec3(.9, .72, 1.0) : vec3(.62, .72, .95);
    col += gc * tint * disc * (0.021 - 0.0024 * fi) * edge;
  }
  return col * amt;
}

void main() {
  vec2 uv = vUv; vec2 c = uv - 0.5;
  float visorR = 0.0; float rim = 0.0;
  if (uVisor > 0.001) {
    vec2 q = c * vec2(min(uAspect, 2.1) / 1.78, 1.0) * vec2(1.02, 1.22);
    q.y += 0.04; visorR = length(q);
    rim = smoothstep(0.50, 0.78, visorR);
    uv -= c * rim * 0.035 * uVisor;
  }
  vec3 col = texture2D(tHdr, uv).rgb;
  vec3 bloom = texture2D(tBloom, uv).rgb;
  col = broken(col) ? bloom : min(col, 60000.0); // a mirrored Sun can be brighter than the format holds
  col = mix(col, bloom, uBloom);
  col += flare(uv) * (1.0 / max(uExposure, 1e-3));
  if (uVisor > 0.001) {
    // Glass: darkened frame, a soft interior reflection and scratches that catch the Sun.
    float a = atan(c.y, c.x);
    float ar = (visorR - 0.545) * 34.0, arc = exp(-ar * ar) * (0.5 + 0.5 * sin(a * 1.0 + 2.2));
    vec3 amb = texture2D(tBloom, vec2(0.5, 0.35)).rgb;
    col *= 1.0 - rim * 0.86 * uVisor;
    col += amb * arc * 0.10 * uVisor;
    float sunNear = vSunVis * uSun.z * exp(-length((uv - uSun.xy) * vec2(uAspect, 1.0)) * 3.2);
    float scr = pow(vnoise(uv * vec2(900.0, 26.0)), 9.0) + pow(vnoise(uv.yx * vec2(760.0, 34.0) + 9.0), 9.0);
    col += uSunColor * scr * sunNear * 0.5 * uVisor / max(uExposure, 1e-3);
    float fr = smoothstep(0.36, 0.9, visorR) * vnoise(uv * vec2(7.0 * uAspect, 7.0)) * uFrost;
    col = mix(col, amb * 0.8 + 0.02, clamp(fr, 0.0, 0.85) * uVisor);
  }
  float v = dot(c * vec2(0.92, 1.05), c * vec2(0.92, 1.05));
  col *= 1.0 - uVignette * smoothstep(0.10, 0.62, v) ;
  col = agx(max(col * uExposure * uTint, 0.0));
  col = mix(col, uFade.rgb, uFade.a);
  float g = hash(gl_FragCoord.xy + fract(uTime * 7.13) * 511.0) - 0.5;
  float lum = dot(col, vec3(0.3, 0.6, 0.1));
  col += g * (uGrain * (0.35 + 0.65 * (1.0 - lum)) + 1.0 / 255.0);
  gl_FragColor = vec4(col, 1.0);
}`;

export class Pipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.samples = 4;
    this.levels = 6;
    this.scale = 1;
    this.width = 1;
    this.height = 1;
    this.hdr = null;
    this.mips = [];
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(geo, null);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    const pass = (vert, frag, uniforms) =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms,
        depthTest: false,
        depthWrite: false,
        toneMapped: false
      });
    this.down = pass(FULLSCREEN_VERT, DOWN_FRAG, {
      tSrc: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uFirst: { value: 0 }
    });
    this.up = pass(FULLSCREEN_VERT, UP_FRAG, {
      tSrc: { value: null },
      tBase: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uMix: { value: 0.6 }
    });
    this.composite = pass(COMPOSITE_VERT, COMPOSITE_FRAG, {
      tHdr: { value: null },
      tBloom: { value: null },
      uSun: { value: new THREE.Vector4(0, 0, 0, 40) },
      uSunRadius: { value: new THREE.Vector2(0.004, 0.007) },
      uSunColor: { value: new THREE.Color(1, 0.95, 0.88) },
      uExposure: { value: 1 },
      uBloom: { value: 0.055 },
      uVignette: { value: 0.42 },
      uGrain: { value: 0.013 },
      uTime: { value: 0 },
      uAspect: { value: 1.78 },
      uVisor: { value: 0 },
      uFlare: { value: 1 },
      uFrost: { value: 0 },
      uSat: { value: 1.3 },
      uContrast: { value: 1.34 },
      uFade: { value: new THREE.Vector4(0, 0, 0, 0) },
      uTint: { value: new THREE.Color(1, 1, 1) }
    });
    this.u = this.composite.uniforms;
    /** Shared with soft materials: the solid scene's depth, its near and far planes, and the size of the soft buffer. */
    this.depth = {
      tDepth: { value: null },
      uRes: { value: new THREE.Vector2(1, 1) },
      uNF: { value: new THREE.Vector2(0.1, 1000) }
    };
    this.softScale = 0.5;
    this.over = pass(FULLSCREEN_VERT, OVER_FRAG, { tSoft: { value: null }, ...this.depth });
    Object.assign(this.over, {
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor
    });
    this._v = new THREE.Vector3();
  }

  setQuality({ samples, levels, soft = 0.5 }) {
    this.samples = samples;
    this.softScale = soft;
    this.levels = levels;
    this.resize(this.cssW || 1, this.cssH || 1, this.scale, true);
  }

  resize(cssW, cssH, scale, force = false) {
    const w = Math.max(2, Math.round(cssW * scale));
    const h = Math.max(2, Math.round(cssH * scale));
    this.cssW = cssW;
    this.cssH = cssH;
    this.scale = scale;
    if (!force && w === this.width && h === this.height && this.hdr) return;
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this._free();
    this.hdr = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: this.samples,
      depthBuffer: true,
      stencilBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType),
      resolveDepthBuffer: false
    });
    this.soft = null;
    this.depth.tDepth.value = this.hdr.depthTexture;
    this.mips = [];
    let mw = w,
      mh = h;
    const opt = {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false
    };
    for (let i = 0; i < this.levels; i++) {
      mw = Math.max(1, mw >> 1);
      mh = Math.max(1, mh >> 1);
      this.mips.push({
        w: mw,
        h: mh,
        d: new THREE.WebGLRenderTarget(mw, mh, opt),
        u: new THREE.WebGLRenderTarget(mw, mh, opt)
      });
      if (Math.min(mw, mh) < 6) break;
    }
    this.u.uAspect.value = w / h;
  }

  _free() {
    this.hdr?.depthTexture?.dispose();
    this.hdr?.dispose();
    this.soft?.dispose();
    this.mips.forEach((m) => {
      m.d.dispose();
      m.u?.dispose();
    });
  }

  _pass(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCam);
  }

  /** Project the Sun's direction for the lens flare. dir points from the camera to the Sun. */
  setSun(camera, dir, angularRadius, strength, threshold = 40, color = null) {
    const u = this.u;
    if (!dir || strength <= 0) {
      u.uSun.value.z = 0;
      return;
    }
    const v = this._v.copy(dir).multiplyScalar(1000).add(camera.position).project(camera);
    const front = this._v2 || (this._v2 = new THREE.Vector3());
    camera.getWorldDirection(front);
    const facing = front.dot(dir) > 0.05;
    const x = v.x * 0.5 + 0.5,
      y = v.y * 0.5 + 0.5;
    const off = Math.max(Math.abs(v.x), Math.abs(v.y));
    u.uSun.value.set(x, y, facing && off < 1.02 ? strength : 0, threshold);
    const ry = (Math.tan(angularRadius) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) * 0.5;
    u.uSunRadius.value.set(Math.max(ry / camera.aspect, 0.8 / this.width), Math.max(ry, 0.8 / this.height)).multiplyScalar(0.8);
    if (color) u.uSunColor.value.copy(color);
  }

  /** Draw a scene's smoke and exhaust (everything on layer 1) into the small buffer and lay it over the frame. */
  _soft({ scene, camera }) {
    const r = this.renderer,
      w = Math.max(1, Math.round(this.width * this.softScale)),
      h = Math.max(1, Math.round(this.height * this.softScale));
    if (!this.soft)
      this.soft = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        stencilBuffer: false,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        generateMipmaps: false
      });
    this.depth.uRes.value.set(w, h);
    this.depth.uNF.value.set(camera.near, camera.far);
    const auto = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;
    camera.layers.set(1);
    r.setRenderTarget(this.soft);
    r.setClearColor(0x000000, 0);
    r.clear(true, false, false);
    r.render(scene, camera);
    r.setClearColor(0x000000, 1);
    camera.layers.set(0);
    scene.matrixWorldAutoUpdate = auto;
    this.over.uniforms.tSoft.value = this.soft.texture;
    // On a chip without anti-aliasing the depth belongs to the picture being drawn, which cannot be read meanwhile.
    const { tDepth } = this.depth;
    if (!this.samples) tDepth.value = null;
    this._pass(this.over, this.hdr);
    tDepth.value = this.hdr.depthTexture;
    r.setRenderTarget(this.hdr);
  }

  /** layers: [{ scene, camera, clearDepth, soft }] drawn back to front into one HDR frame. */
  render(layers, time) {
    const r = this.renderer;
    r.setRenderTarget(this.hdr);
    r.setClearColor(0x000000, 1);
    r.clear(true, true, false);
    for (const l of layers) {
      if (l.clearDepth) r.clearDepth();
      const soft = l.soft && hasSoft(l.scene);
      this.hdr.resolveDepthBuffer = !!soft;
      r.render(l.scene, l.camera);
      if (soft) {
        this.hdr.resolveDepthBuffer = false;
        this._soft(l);
      }
    }
    let src = this.hdr.texture,
      sw = this.width,
      sh = this.height;
    for (let i = 0; i < this.mips.length; i++) {
      const m = this.mips[i];
      this.down.uniforms.tSrc.value = src;
      this.down.uniforms.uTexel.value.set(1 / sw, 1 / sh);
      this.down.uniforms.uFirst.value = i === 0 ? 1 : 0;
      this._pass(this.down, m.d);
      src = m.d.texture;
      sw = m.w;
      sh = m.h;
    }
    for (let i = this.mips.length - 2; i >= 0; i--) {
      const m = this.mips[i],
        n = this.mips[i + 1];
      this.up.uniforms.tSrc.value = i === this.mips.length - 2 ? n.d.texture : n.u.texture;
      this.up.uniforms.tBase.value = m.d.texture;
      this.up.uniforms.uTexel.value.set(1 / n.w, 1 / n.h);
      this.up.uniforms.uMix.value = 0.62;
      this._pass(this.up, m.u);
    }
    this.u.tHdr.value = this.hdr.texture;
    this.u.tBloom.value = this.mips.length > 1 ? this.mips[0].u.texture : this.mips[0].d.texture;
    this.u.uTime.value = time % 100;
    this._pass(this.composite, null);
  }

  dispose() {
    this._free();
  }
}

/** Is anything on the soft layer switched on at the moment? */
function hasSoft(scene) {
  let list = scene.userData.soft;
  if (!list || scene.userData.softCount !== scene.children.length) {
    list = [];
    scene.traverse((o) => {
      if (o.isMesh && o.layers.mask === 2) list.push(o);
    });
    scene.userData.soft = list;
    scene.userData.softCount = scene.children.length;
  }
  return list.some((o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  });
}
