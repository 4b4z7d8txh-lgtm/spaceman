// Cloud rushing past a flying ship: soft wisps, streaks of ice or rain, and vapour off the wing tips.
// Everything lives in a box that travels with the camera and wraps around, so a few dozen quads never run out.
import * as THREE from 'three';
import { NOISE } from './glsl.js';

const VERT = /* glsl */ `
attribute vec4 aSeed; uniform vec3 uShift, uBox, uVel; uniform vec3 uShape; varying vec2 vQ; varying float vA, vS, vZ;
void main() {
  vec3 p = mod(aSeed.xyz * uBox - uShift, uBox) - uBox * 0.5; float d = length(p); vec3 to = normalize(-p), along = normalize(uVel + 1e-4), side = normalize(cross(along, to)), up = cross(to, side);
  float size = uShape.x * (0.55 + 0.9 * aSeed.w); vec3 q = side * position.x * size + mix(up, along, step(1.5, uShape.y)) * position.y * size * uShape.y;
  vQ = position.xy; vS = aSeed.w * 37.0 + aSeed.x * 11.0; vec4 mv = viewMatrix * vec4(cameraPosition + p + q, 1.0); vZ = -mv.z;
  vA = smoothstep(uBox.x * 0.5, uBox.x * 0.28, d) * smoothstep(uShape.z, uShape.z * 3.0, d); gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
precision highp float; ${NOISE} uniform vec3 uCol; uniform float uAlpha, uSoftZ, uPuff; uniform sampler2D tDepth; uniform vec2 uRes, uNF; varying vec2 vQ; varying float vA, vS, vZ;
void main() {
  float r = length(vQ), a = smoothstep(1.0, 0.1, r) * vA * uAlpha; if (uPuff > 0.5) a *= smoothstep(0.22, 0.80, fbm(vQ * vec2(1.5, 1.1) + vS));
  if (uSoftZ > 0.5) { float d = texture2D(tDepth, gl_FragCoord.xy / uRes).r, z = uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); a *= smoothstep(0.0, 2.5, z - vZ); }
  if (a < 0.003) discard; gl_FragColor = vec4(uCol * a, a);
}`;
const soft = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor
};

export class Mist {
  /** kind 'wisps' for torn cloud, 'streaks' for ice, snow or rain. depth: the pipeline's shared depth uniforms. */
  constructor(depth, { kind = 'wisps', count = 70, box = 90, size = 6, stretch = 1.6, near = 2 } = {}) {
    const g = new THREE.InstancedBufferGeometry(),
      q = new THREE.PlaneGeometry(2, 2),
      s = new Float32Array(count * 4);
    for (let i = 0; i < s.length; i++) s[i] = Math.random();
    g.index = q.index;
    g.setAttribute('position', q.attributes.position);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4));
    g.instanceCount = count;
    this.shift = new THREE.Vector3();
    this.u = {
      uShift: { value: this.shift },
      uBox: { value: new THREE.Vector3(box, box * 0.7, box) },
      uVel: { value: new THREE.Vector3(0, 0, 1) },
      uShape: { value: new THREE.Vector3(size, stretch, near) },
      uCol: { value: new THREE.Color(1, 1, 1) },
      uAlpha: { value: 0 },
      uPuff: { value: kind === 'wisps' ? 1 : 0 },
      uSoftZ: { value: 0 },
      ...depth
    };
    this.object = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, ...soft })
    );
    this.object.frustumCulled = false;
    this.object.layers.set(1);
    this.object.renderOrder = 8;
    this.object.onBeforeRender = (r, sc, cam) => {
      this.u.uSoftZ.value = cam.layers.mask === 2 ? 1 : 0;
    };
  }

  /** move: metres the ship covered since the last frame, already slowed to a speed the eye can follow. */
  update(move, alpha) {
    const b = this.u.uBox.value,
      s = this.shift.add(move);
    s.set(s.x % b.x, s.y % b.y, s.z % b.z);
    if (move.lengthSq() > 1e-8) this.u.uVel.value.copy(move).normalize();
    this.u.uAlpha.value = alpha;
    this.object.visible = alpha > 0.004;
  }
  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}

/** Two ribbons of condensation trailing from the wing tips. */
export class Vapour {
  constructor(tips, depth, length = 70) {
    this.tips = tips;
    this.u = {
      uAlpha: { value: 0 },
      uCol: { value: new THREE.Color(1, 1, 1) },
      uTime: { value: 0 },
      uSoftZ: { value: 0 },
      ...depth
    };
    const g = new THREE.PlaneGeometry(1, 1, 1, 24);
    g.translate(0, -0.5, 0);
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      ...soft,
      vertexShader:
        'varying vec2 vUv; varying float vZ; void main() { float f = -position.y; vUv = vec2(uv.x, f); vec4 o = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0), e = modelViewMatrix * vec4(0.0, -1.0, 0.0, 1.0), p = mix(o, e, f); vec2 s = normalize(vec2(-(e - o).y, (e - o).x) + 1e-5); p.xy += s * position.x * (0.10 + 1.5 * f); vZ = -p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: `precision highp float; ${NOISE} uniform float uAlpha, uTime, uSoftZ; uniform vec3 uCol; uniform sampler2D tDepth; uniform vec2 uRes, uNF; varying vec2 vUv; varying float vZ; void main() { float x = abs(vUv.x - 0.5) * 2.0, a = smoothstep(1.0, 0.0, x) * smoothstep(0.0, 0.02, vUv.y) * pow(max(1.0 - vUv.y, 0.0), 1.6) * uAlpha * (0.45 + 0.9 * vnoise(vec2(vUv.x * 2.0, vUv.y * 26.0 - uTime * 9.0))); if (uSoftZ > 0.5) { float d = texture2D(tDepth, gl_FragCoord.xy / uRes).r, z = uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); a *= smoothstep(0.0, 0.8, z - vZ); } if (a < 0.003) discard; gl_FragColor = vec4(uCol * a, a); }`
    });
    this.list = tips.map((t) => {
      const o = new THREE.Mesh(g, m);
      o.scale.set(1, length, 1);
      o.frustumCulled = false;
      o.layers.set(1);
      o.renderOrder = 7;
      o.onBeforeRender = (r, sc, cam) => {
        this.u.uSoftZ.value = cam.layers.mask === 2 ? 1 : 0;
      };
      t.add(o);
      return o;
    });
  }

  update(alpha, t) {
    this.u.uAlpha.value = alpha;
    this.u.uTime.value = t;
    for (const o of this.list) o.visible = alpha > 0.01;
  }
  dispose() {
    this.list[0].geometry.dispose();
    this.list[0].material.dispose();
    for (const o of this.list) o.removeFromParent();
  }
}
