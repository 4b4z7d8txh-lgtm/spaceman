// The Sun, in visible light or through an extreme-ultraviolet filter like NASA's Solar Dynamics Observatory.
import * as THREE from 'three';
import { NOISE } from './glsl.js';

const SURF_FRAG = /* glsl */ `
precision highp float; varying vec3 vP; uniform vec3 uCam; uniform float uTime, uMode, uGain, uWarm;
${NOISE}
vec3 warp(vec3 p, float t) { return vec3(fbm3(p + t), fbm3(p + 17.3 - t), fbm3(p + 41.7 + t * 0.7)) - 0.48; }
float cells(vec3 p) { // granulation: bright cells, dark lanes
  vec3 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z)); vec3 h = hash33(i + g);
    h = 0.5 + 0.42 * sin(uTime * 0.35 + 6.2831 * h);
    float d = dot(g + h - f, g + h - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return sqrt(d2) - sqrt(d1);
}
vec4 spots(vec3 n) { // umbra, penumbra, faculae, active-region glow
  float u = 0.0, p = 0.0, fac = 0.0, act = 0.0;
  for (int i = 0; i < 9; i++) {
    float fi = float(i); float lat = (hash11(fi * 3.7 + 2.0) * 22.0 + 7.0) * (hash11(fi * 9.1) > 0.5 ? 1.0 : -1.0) * 0.01745;
    float lon = hash11(fi * 5.3 + 1.0) * 6.2831;
    vec3 c = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
    float s = 0.016 + 0.034 * hash11(fi * 7.7);
    vec3 q = n + (vnoise3(n * 60.0 + fi) - 0.5) * 0.018 + (vnoise3(n * 21.0 + fi * 3.0) - 0.5) * 0.030;
    float d = length(q - c); float e = length((q - c) - normalize(cross(c, vec3(0, 1, 0))) * s * 2.4);
    u = max(u, max(smoothstep(s * 0.52, s * 0.40, d), smoothstep(s * 0.30, s * 0.22, e)));
    p = max(p, max(smoothstep(s, s * 0.84, d), smoothstep(s * 0.62, s * 0.5, e)));
    fac = max(fac, smoothstep(s * 4.6, s * 1.0, d)); act = max(act, smoothstep(s * 8.0, 0.0, d));
  }
  return vec4(u, p, fac, act);
}
void main() {
  vec3 n = normalize(vP); vec3 v = normalize(uCam - n); float mu = clamp(dot(n, v), 0.0, 1.0);
  float rot = uTime * 0.004 * (1.0 - 0.2 * n.y * n.y); float cr = cos(rot), sr = sin(rot);
  vec3 q = vec3(cr * n.x + sr * n.z, n.y, -sr * n.x + cr * n.z);
  vec4 sp = spots(q);
  // Visible light: white-hot photosphere with limb darkening.
  float foot = length(fwidth(n));
  float g = mix(cells(q * 95.0), 0.42, smoothstep(0.003, 0.010, foot));
  float g2 = fbm3(q * 34.0 + uTime * 0.02);
  float limb = 0.30 + 0.93 * mu - 0.23 * mu * mu;
  float I = limb * (0.93 + (0.17 + 0.16 * uWarm) * (g - 0.42) + (0.10 + 0.22 * uWarm) * (g2 - 0.48));
  I += sp.z * (1.0 - mu) * 0.22 * smoothstep(0.35, 0.7, fbm3(q * 70.0));
  float stria = 0.75 + 0.5 * vnoise3(q * 260.0);
  I *= mix(1.0, 0.70 * stria, sp.y); I *= mix(1.0, 0.24, sp.x);
  // Seen close, through a dark golden solar filter; from afar it is simply white.
  vec3 pale = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.955, 0.90), smoothstep(0.0, 0.75, mu)), gold = mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.70, 0.30), smoothstep(0.0, 0.85, mu));
  vec3 vis = mix(I, I * I * 1.06, uWarm) * mix(pale, gold, uWarm) * 3.4;
  // Extreme ultraviolet, false colour: hot plasma traced along magnetic loops.
  vec3 w = warp(q * 2.6, uTime * 0.006);
  float a = fbm3(q * 7.0 + w * 3.2 + vec3(0, uTime * 0.012, 0));
  float th = fbm3(q * 26.0 + w * 9.0); float fil = 1.0 - abs(fbm3(q * 11.0 + w * 6.0 + 4.0) * 2.0 - 0.96);
  float net = pow(clamp(th * 1.5 - 0.18, 0.0, 1.0), 2.0);
  float E = 0.20 + 0.70 * pow(a * 1.35, 2.4) + net * 0.38;
  E += sp.w * (1.1 * pow(fil, 7.0) + 0.6 * a) * 1.7 + sp.z * 1.0;
  E *= 1.0 - 0.75 * smoothstep(0.62, 0.92, abs(n.y) + (a - 0.5) * 0.5);
  float dark = smoothstep(0.80, 0.90, fil) * (1.0 - sp.w) * smoothstep(0.42, 0.6, a); E *= 1.0 - dark * 0.55;
  E *= 0.78 + 0.62 * pow(1.0 - mu, 1.6);
  vec3 euv = vec3(1.0, 0.44, 0.10) * E * 1.35 + vec3(1.0, 0.82, 0.45) * pow(E, 2.4) * 0.55;
  gl_FragColor = vec4(mix(vis, euv, uMode) * uGain, 1.0);
}`;

const CORONA_FRAG = /* glsl */ `
precision highp float; varying vec2 vQ; uniform float uTime, uMode, uGain, uScale;
${NOISE}
float arc(vec2 p, float ang, float h, float w, float th) { // one magnetic loop on the limb
  float c = cos(ang), s = sin(ang); vec2 q = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  q.x -= 1.0; q.y /= w; q.x /= h; float r = length(vec2(max(q.x, 0.0), q.y));
  float n = vnoise(vec2(atan(q.x, q.y) * 5.0 + uTime * 0.25, ang * 9.0));
  float d = (r - 1.0) / th; return exp(-d * d) * step(-0.05, q.x) * (0.45 + 0.9 * n);
}
void main() {
  vec2 p = vQ * uScale; float r = length(p); float a = atan(p.y, p.x);
  if (r < 0.985) discard;
  float e = max(r - 1.0, 0.0);
  float st = fbm(vec2(a * 2.6 + 10.0, e * 0.7 - uTime * 0.012)) ; float ray = pow(vnoise(vec2(a * 34.0, e * 1.2)), 2.0) * 0.5 + pow(vnoise(vec2(a * 90.0, 3.0)), 3.0) * 0.4;
  float eq = 0.55 + 0.75 * pow(abs(cos(a)), 1.4);
  float cor = (pow(r, -7.0) * 0.55 + pow(r, -3.2) * 0.085 * (0.4 + 1.5 * st) * (0.7 + ray)) * eq;
  cor *= smoothstep(uScale, uScale * 0.55, r);
  vec3 vis = vec3(1.0, 0.94, 0.86) * cor * 1.1;
  float fl = 0.0;
  if (uMode > 0.01) {
    for (int i = 0; i < 7; i++) { float fi = float(i); float an = hash11(fi * 4.1 + 2.0) * 6.2831; float h = 0.05 + 0.13 * hash11(fi * 2.3); 
      fl += arc(p, an, h, h * (0.7 + 0.9 * hash11(fi * 8.8)), 0.13) * 0.9 + arc(p, an + 0.02, h * 0.62, h * 0.55, 0.16) * 0.6; }
    float jet = exp(-e * 24.0) * pow(vnoise(vec2(a * 60.0, uTime * 0.15 - e * 9.0)), 2.0);
    fl += jet * 1.4;
  }
  vec3 euv = vec3(1.0, 0.46, 0.12) * (cor * 1.25 + fl * 1.15 + exp(-e * 11.0) * 0.55 * (0.6 + st)) + vec3(1.0, 0.8, 0.5) * fl * fl * 0.3;
  gl_FragColor = vec4(mix(vis, euv, uMode) * uGain, 1.0);
}`;

export class Sun {
  constructor() {
    this.object = new THREE.Group();
    this.u = {
      uTime: { value: 0 },
      uMode: { value: 0 },
      uGain: { value: 1 },
      uWarm: { value: 0 },
      uCam: { value: new THREE.Vector3(0, 0, 5) },
      uScale: { value: 6 }
    };
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 128, 64),
      new THREE.ShaderMaterial({
        vertexShader:
          'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: SURF_FRAG,
        uniforms: this.u
      })
    );
    this.corona = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: `varying vec2 vQ; uniform float uScale; void main(){ vQ = position.xy; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); float s = length(modelMatrix[0].xyz);
        c.xy += position.xy * uScale * s; gl_Position = projectionMatrix * c; }`,
        fragmentShader: CORONA_FRAG,
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.corona.frustumCulled = false;
    this.corona.renderOrder = 2;
    this.object.add(this.mesh, this.corona);
    this._inv = new THREE.Matrix4();
  }

  update(cameraWorld, time) {
    this.object.updateWorldMatrix(true, true);
    this._inv.copy(this.mesh.matrixWorld).invert();
    this.u.uCam.value.copy(cameraWorld).applyMatrix4(this._inv);
    this.u.uTime.value = time;
  }

  /** 0 = white light, 1 = extreme ultraviolet */
  set mode(v) {
    this.u.uMode.value = v;
  }
  get mode() {
    return this.u.uMode.value;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.corona.geometry.dispose();
    this.corona.material.dispose();
    this.object.removeFromParent();
  }
}
