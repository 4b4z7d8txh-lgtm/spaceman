// Tileable 3D noise volume, generated on the GPU once and shared by plumes, geysers and clouds.
// R: billowy Perlin-Worley, G: low Worley fbm, B: high Worley fbm, A: smooth value noise.
import * as THREE from 'three';
import { bus } from '../app/events.js';

const FRAG = /* glsl */ `
precision highp float; uniform float uZ, uN; varying vec2 vUv;
vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float worley(vec3 p, float per) {
  p *= per; vec3 i = floor(p), f = fract(p); float d = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z)); vec3 o = h33(mod(i + g, per) + per * 7.0); vec3 q = g + o - f; d = min(d, dot(q, q)); }
  return 1.0 - sqrt(d);
}
float grad(vec3 p, float per) {
  p *= per; vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); float r = 0.0;
  for (int k = 0; k < 8; k++) { vec3 c = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
    vec3 g = h33(mod(i + c, per) + per * 3.0) * 2.0 - 1.0; vec3 w = mix(1.0 - u, u, c); r += w.x * w.y * w.z * dot(g, f - c); }
  return r;
}
float pfbm(vec3 p, float per) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * grad(p, per); per *= 2.0; a *= 0.5; } return s; }
void main() {
  vec3 p = vec3(vUv, (uZ + 0.5) / uN);
  float pn = clamp(pfbm(p, 4.0) * 1.1 + 0.5, 0.0, 1.0);
  float w1 = worley(p, 4.0) * 0.625 + worley(p, 8.0) * 0.25 + worley(p, 16.0) * 0.125;
  float w2 = worley(p, 8.0) * 0.625 + worley(p, 16.0) * 0.25 + worley(p, 32.0) * 0.125;
  float pw = clamp((pn - (1.0 - w1) * 0.62) / (1.0 - (1.0 - w1) * 0.62), 0.0, 1.0);
  gl_FragColor = vec4(pw, w1, w2, clamp(pfbm(p + 0.37, 3.0) * 1.2 + 0.5, 0.0, 1.0));
}`;

let volume = null;
// The volume lives only on the graphics card, so it is lost whenever the card is reset.
bus.on('restored', () => {
  volume = null;
});

export function noiseVolume(renderer, size = 64) {
  if (volume) return volume;
  const rt = new THREE.WebGL3DRenderTarget(size, size, size, { depthBuffer: false });
  const t = rt.texture;
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.generateMipmaps = false;
  const mat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: FRAG,
    uniforms: { uZ: { value: 0 }, uN: { value: size } },
    depthTest: false,
    depthWrite: false
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const prev = renderer.getRenderTarget();
  for (let z = 0; z < size; z++) {
    mat.uniforms.uZ.value = z;
    renderer.setRenderTarget(rt, z);
    renderer.render(scene, cam);
  }
  renderer.setRenderTarget(prev);
  quad.geometry.dispose();
  mat.dispose();
  volume = t;
  return t;
}
