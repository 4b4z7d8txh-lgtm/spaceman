// The launch site's surroundings: scrubland, beach and ocean out to the horizon at dusk.
// Water reflects the baked sky plus a mirrored render of the pad, so floodlights and flame streak across it.
import * as THREE from 'three';
import { NOISE, ATMOSPHERE, ATMOSPHERE_KEYS } from './glsl.js';

const VERT = /* glsl */ `
varying vec3 vW; varying vec4 vR; uniform mat4 uMirror; uniform float uRadius;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); float d = length(w.xz); vW = w.xyz; w.y -= d * d / (2.0 * uRadius);
  vR = uMirror * vec4(vW, 1.0); gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
precision highp float; varying vec3 vW; varying vec4 vR;
uniform samplerCube tSky; uniform sampler2D tMirror; uniform float uHasMirror, uTime, uFade, uRadius, uSunE;
uniform vec3 uAmb, uGlowPos, uGlowCol, uSunDir, uSunCol; uniform vec3 uFloods[6]; uniform vec3 uFloodCol;
${NOISE}
${ATMOSPHERE}
// Sum of travelling waves. rough receives the slope variance lost to distance, which blurs the reflection.
vec2 waves(vec2 p, float d, out float rough) {
  p += 11.0 * (vec2(vnoise(p * 0.017), vnoise(p * 0.017 + 31.7)) - 0.5) + 2.6 * (vec2(vnoise(p * 0.09 + 5.0), vnoise(p * 0.09 + 19.0)) - 0.5);
  vec2 g = vec2(0.0); float a = 1.0, f = 0.043, ang = 0.7; rough = 0.0;
  float gust = 0.55 + 0.9 * vnoise(p * 0.006 + uTime * 0.02);
  for (int i = 0; i < 10; i++) {
    float k = 6.2831 * f, w = sqrt(9.81 * k); vec2 dir = vec2(cos(ang), sin(ang)); float fade = 1.0 - smoothstep(0.10, 0.42, f * d * 0.0022);
    g += dir * cos(dot(p, dir) * k + uTime * w + float(i) * 1.7) * a * fade; rough += a * a * (1.0 - fade * fade); f *= 1.53; ang += 2.399 + 0.3 * float(i & 1); a *= 0.88;
  }
  rough = sqrt(rough) * gust; return g * 0.0105 * gust;
}
float roadDist(vec2 p) { // crawlerway to the west, with a branch towards the storage tanks
  float a = max(abs(p.y + 0.00002 * p.x * p.x * 0.4), step(-46.0, p.x) * 1e3);
  vec2 q = p - vec2(-60.0, 0.0); vec2 dr = normalize(vec2(-0.62, -0.78)); float t = clamp(dot(q, dr), 0.0, 150.0); float b = length(q - dr * t);
  float c = max(abs(p.x + 210.0 + sin(p.y * 0.002) * 60.0), 0.0);
  return min(min(a, b + 2.0), c + 3.0);
}
void main() {
  vec2 p = vW.xz; float r = length(p); vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 v = toCam / dist;
  if (r < 34.0 && abs(p.y) < 36.0) discard;
  float shore = 175.0 + 24.0 * sin(p.y * 0.006) + 46.0 * (vnoise(p.yy * 0.0021) - 0.5) + 700.0 * smoothstep(900.0, 5200.0, abs(p.y)) * (vnoise(p.yy * 0.0004 + 4.0) - 0.45);
  float lagoon = smoothstep(0.60, 0.66, fbm(p * 0.00033 + 7.0) + 0.10 * smoothstep(-900.0, -2600.0, p.x)) * smoothstep(420.0, 900.0, r) * step(p.x, shore - 260.0);
  float sea = smoothstep(-1.2, 1.2, p.x - shore - (vnoise(p * 0.05) - 0.5) * 6.0);
  float water = max(sea, lagoon);
  // Light arriving at the ground.
  vec3 E = uAmb + textureLod(tSky, vec3(0.0, 1.0, 0.0), 6.0).rgb * 2.6;
  for (int i = 0; i < 6; i++) { vec2 q = p - uFloods[i].xz; float d2 = dot(q, q) + 420.0; vec2 to = normalize(-uFloods[i].xz); float beam = smoothstep(-0.2, 0.95, dot(normalize(q + 1e-3), to)); E += uFloodCol * (0.25 + beam) * 1500.0 / d2 * exp(-sqrt(d2) * 0.004); }
  vec3 gl = uGlowPos - vW; float gd2 = dot(gl, gl) + 60.0; vec3 gd = gl / sqrt(gd2); E += uGlowCol * 3.0 * max(gd.y, 0.02) / gd2;
  E += uSunCol * max(uSunDir.y, 0.0);
  // Land.
  float high = smoothstep(700.0, 2600.0, dist); // from high up, marsh and woods read as broad patches
  float n1 = fbm(p * 0.028), n2 = fbm(p * 0.21 + 3.0), n3 = vnoise(p * 1.9);
  if (high > 0.0) { n1 = mix(n1, 0.72 * fbm(p * 0.0031 + 9.0) + 0.28 * n1, high); n2 = mix(n2, 0.5, high * 0.8); }
  float fine = 1.0 - smoothstep(200.0, 1600.0, dist);
  vec3 scrub = mix(vec3(0.055, 0.062, 0.034), vec3(0.115, 0.105, 0.062), smoothstep(0.3, 0.68, n1 + (n2 - 0.5) * 0.7));
  scrub *= 0.62 + 0.76 * mix(0.5, n3 * n2 * 2.0, fine); scrub = mix(scrub, scrub * vec3(0.74, 0.80, 1.05), high);
  vec3 sand = vec3(0.36, 0.315, 0.245) * (0.8 + 0.4 * n2);
  float beach = smoothstep(46.0, 9.0, shore - p.x + (n1 - 0.5) * 40.0); vec3 alb = mix(scrub, sand, beach);
  vec3 conc = vec3(0.25, 0.243, 0.228) * (0.82 + 0.36 * n2) * (1.0 - 0.35 * smoothstep(0.96, 1.0, max(fract(p.x / 9.0), fract(p.y / 9.0))) * fine);
  float apron = smoothstep(118.0, 112.0, r + (n1 - 0.5) * 10.0); alb = mix(alb, conc, apron);
  float rd = roadDist(p); alb = mix(alb, vec3(0.19, 0.18, 0.165) * (0.8 + 0.4 * n2), smoothstep(11.0, 9.5, rd));
  // Road lamps every 60 m.
  float along = p.x < -46.0 && abs(p.y) < 40.0 ? p.x : p.y; float gap = (fract(along / 60.0) - 0.5) * 5.4, lamp = exp(-gap * gap) * exp(-rd * rd * 0.0035) * smoothstep(60.0, 90.0, r) * exp(-r * 0.0007) * smoothstep(0.38, 0.58, vnoise(vec2(along * 0.0024, 7.0)) + step(r, 420.0));
  E += vec3(1.0, 0.72, 0.42) * lamp * 1.6;
  vec3 col = alb * E * 0.3183;
  float steep = smoothstep(0.2, 0.8, v.y) * smoothstep(500.0, 2200.0, dist);
  if (water > 0.01) {
    float rough; vec2 g = waves(p, dist, rough); vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
    vec3 rf = reflect(-v, n); rf.y = abs(rf.y) + 0.004; float cosv = clamp(dot(n, v), 0.0, 1.0);
    float F = 0.02 + 0.98 * pow(1.0 - cosv, 5.0); F = mix(F, 0.62, smoothstep(1200.0, 9000.0, dist) * 0.45 * smoothstep(0.30, 0.02, v.y));
    rf = normalize(rf + vec3(0.0, rough * 0.035, 0.0)); vec3 sky = textureLod(tSky, rf, 1.4 + min(rough, 2.0)).rgb;
    if (uHasMirror > 0.5) {
      vec2 uv = vR.xy / vR.w; vec2 off = vec2(g.x * 0.55, g.y * 1.9) * min(1.0, 260.0 / dist + 0.25); vec4 m = vec4(0.0);
      for (int i = 0; i < 5; i++) { float k = (float(i) - 2.0); m += texture2D(tMirror, uv + off + vec2(0.0, k * 0.007 * min(1.0, dist / 300.0))) * 0.2; }
      sky = sky * (1.0 - clamp(m.a, 0.0, 1.0)) + m.rgb;
    }
    vec3 h = normalize(gd + v); float sp = pow(max(dot(n, h), 0.0), 240.0);
    vec3 deep = vec3(0.004, 0.012, 0.018) * E * 0.5;
    vec3 w = deep + sky * F + uGlowCol * sp * F * 0.16 / sqrt(gd2);
    // Surf line.
    float foam = mix(smoothstep(0.50, 0.76, fbm(p * vec2(0.16, 0.05) + uTime * 0.05)), 0.35 + 0.5 * vnoise(p * 0.011), smoothstep(500.0, 1800.0, dist));
    float surf = smoothstep(16.0, 2.0, abs(p.x - shore - 9.0 - 5.0 * sin(uTime * 0.33 + p.y * 0.02))) * foam * sea * max(smoothstep(1600.0, 200.0, dist), steep);
    w = mix(w, vec3(0.8) * E * 0.3183, surf * 0.7);
    col = mix(col, w, water);
  }
  // Air between here and the camera, from the same model as the sky.
  vec3 o = cameraPosition / uRadius + vec3(0.0, 1.0, 0.0), T; vec3 L = scatter(o, -v, 0.0, dist / uRadius, uSunDir, 7, 0.5, T);
  // Straight below, a camera set for the ground sees through most of the blue haze.
  L = mix(L, dot(L, vec3(0.3, 0.59, 0.11)) * vec3(0.72, 0.96, 1.5), 0.7 * steep) * (1.0 - 0.45 * steep);
  // Near the ground, the haze over distant land takes on some of the glow in the sky behind it.
  float low = smoothstep(2600.0, 300.0, cameraPosition.y) * (1.0 - steep), lum = dot(L, vec3(0.3, 0.59, 0.11));
  L = mix(L, lum * mix(vec3(0.95, 0.95, 1.1), vec3(1.7, 0.95, 0.75), smoothstep(-0.2, 0.9, dot(-v, uSunDir))), 0.8 * low);
  col = col * T + L * uSunE;
  gl_FragColor = vec4(col, uFade * smoothstep(82000.0, 46000.0, r));
}`;

export class Coast {
  /** planet lends its atmosphere, so distant ground and sky always agree. */
  constructor(renderer, planet, { mirror = true, size = 512, samples = 0 } = {}) {
    this.renderer = renderer;
    this.u = {
      tSky: { value: null },
      tMirror: { value: null },
      uHasMirror: { value: 0 },
      uMirror: { value: new THREE.Matrix4() },
      uTime: { value: 0 },
      uFade: { value: 1 },
      uSunE: planet.u.uSunE,
      uRadius: { value: 6371000 },
      uAmb: { value: new THREE.Color(0, 0, 0) },
      uGlowPos: { value: new THREE.Vector3(0, 20, 0) },
      uGlowCol: { value: new THREE.Color(0, 0, 0) },
      uSunDir: { value: new THREE.Vector3(-1, -0.05, 0) },
      uSunCol: { value: new THREE.Color(0, 0, 0) },
      uFloods: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, 0, 1e5)) },
      uFloodCol: { value: new THREE.Color(1, 0.86, 0.66) }
    };
    for (const k of ATMOSPHERE_KEYS) this.u[k] = planet.u[k];
    // Polar grid whose rings widen with distance.
    const rings = 74,
      seg = 128,
      pos = [],
      idx = [];
    for (let i = 0; i < rings; i++) {
      const r = 30 * Math.pow(1.115, i);
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      }
    }
    for (let i = 0; i < rings - 1; i++)
      for (let j = 0; j < seg; j++) {
        const a = i * (seg + 1) + j,
          b = a + seg + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.object = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: this.u,
        transparent: true,
        side: THREE.DoubleSide
      })
    );
    this.object.frustumCulled = false;
    this.object.renderOrder = -5;
    if (mirror) {
      this.rt = new THREE.WebGLRenderTarget(size * 2, size, { type: THREE.HalfFloatType, samples });
      this.cam = new THREE.PerspectiveCamera();
      this.u.tMirror.value = this.rt.texture;
    }
  }

  /** Render the scene upside down through the water plane. prepare(cam) lets effects re-aim at the mirrored camera. */
  reflect(scene, camera, prepare) {
    if (!this.rt || !this.object.visible) {
      this.u.uHasMirror.value = 0;
      return;
    }
    if (camera.position.y > 1500) {
      this.u.uHasMirror.value = 0;
      return;
    }
    const c = this.cam,
      d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion),
      up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    c.fov = camera.fov;
    c.aspect = camera.aspect;
    c.near = 0.5;
    c.far = camera.far;
    c.updateProjectionMatrix();
    c.position.set(camera.position.x, -camera.position.y, camera.position.z);
    c.layers.enable(1);
    d.y *= -1;
    up.y *= -1;
    c.up.copy(up).negate();
    c.lookAt(c.position.clone().add(d));
    c.updateMatrixWorld();
    prepare?.(c);
    this.object.visible = false;
    const r = this.renderer,
      prev = r.getRenderTarget(),
      col = new THREE.Color(),
      al = r.getClearAlpha();
    r.getClearColor(col);
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    r.render(scene, c);
    r.setRenderTarget(prev);
    r.setClearColor(col, al);
    this.object.visible = true;
    this.u.uMirror.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(c.projectionMatrix)
      .multiply(c.matrixWorldInverse);
    this.u.uHasMirror.value = 1;
    prepare?.(camera);
  }

  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.rt?.dispose();
    this.object.removeFromParent();
  }
}
