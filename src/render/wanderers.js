// Everything in the solar system that is too far away to draw as a globe: bright dots, orbit lines and the asteroid belt.
import * as THREE from 'three';
import { LOOKS } from '../worlds/looks.js';
import { helio, D0 } from '../worlds/orbits.js';
import { data } from '../app/data.js';

const place = (h) => {
  const k = D0 / Math.sqrt(h.r);
  return [h.x * k, h.z * k, -h.y * k];
};

export class Wanderers {
  constructor(sys) {
    this.object = new THREE.Group();
    this.ids = data.order.filter((id) => id !== 'sun');
    const n = this.ids.length,
      pos = new Float32Array(n * 3),
      col = new Float32Array(n * 3),
      rad = new Float32Array(n);
    this.vis = new Float32Array(n).fill(1);
    this.ids.forEach((id, i) => {
      const b = sys[id],
        c = LOOKS[id].avg,
        m = Math.max(...c);
      pos.set([b.pos.x, b.pos.y, b.pos.z], i * 3);
      col.set(
        c.map((v) => 0.45 + (0.55 * v) / m),
        i * 3
      );
      rad[i] = b.radius;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('tint', new THREE.BufferAttribute(col, 3));
    g.setAttribute('radius', new THREE.BufferAttribute(rad, 1));
    g.setAttribute('vis', new THREE.BufferAttribute(this.vis, 1));
    this.u = { uPx: { value: 1 }, uFocal: { value: 900 }, uGain: { value: 1 } };
    this.dots = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        depthWrite: false,
        transparent: true,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec3 tint; attribute float radius, vis; uniform float uPx, uFocal; varying vec3 vC; varying float vS;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float a = radius / max(1.0, length(mv.xyz)) * uFocal; float s = clamp(2.2 + a * 2.0 + pow(a, 0.5) * 2.2, 2.4, 14.0);
          gl_PointSize = s * uPx; vS = s; vC = tint * vis * clamp(0.22 + a * 1.4, 0.0, 2.2); if (vis < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
        fragmentShader: `uniform float uGain; varying vec3 vC; varying float vS; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; gl_FragColor = vec4(vC * uGain * (exp(-r * 7.0) * 2.4 + exp(-r * 2.4) * 0.18), 1.0); }`
      })
    );
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 1;
    this.object.add(this.dots);

    // Orbits, sampled through one real year of each planet.
    this.lineMat = new THREE.LineBasicMaterial({
      color: 0x8fa4bd,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.lines = new THREE.Group();
    this.object.add(this.lines);
    const now = Date.now();
    for (const id of data.order) {
      const w = data.worlds[id];
      if (id === 'sun' || w.parent) continue;
      const pts = [],
        N = 360,
        year = w.facts.year * 86400000;
      for (let i = 0; i < N; i++) pts.push(new THREE.Vector3(...place(helio(id, new Date(now + (i / N) * year)))));
      this.lines.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), this.lineMat));
    }

    // Asteroid belt (2.1 to 3.3 AU) and the inner Kuiper Belt (39 to 48 AU). Dots are far closer together than the real thing.
    const N = 5200,
      bp = new Float32Array(N * 3),
      bs = new Float32Array(N);
    let s = 9871;
    const R = () => (s = (Math.imul(s, 48271) >>> 0) % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) {
      const k = i > 3600,
        r = k ? 39 + R() * 9 : 2.1 + (R() + R()) * 0.6,
        a = R() * 6.2832,
        inc = (R() - 0.5) * (k ? 0.3 : 0.22) * (0.4 + R()),
        d = D0 * Math.sqrt(r);
      bp.set([Math.cos(a) * Math.cos(inc) * d, Math.sin(inc) * d, Math.sin(a) * Math.cos(inc) * d], i * 3);
      bs[i] = 0.4 + R() ** 6 * 2.4;
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
    bg.setAttribute('size', new THREE.BufferAttribute(bs, 1));
    this.bu = { uPx: this.u.uPx, uGain: { value: 0.5 } };
    this.belt = new THREE.Points(
      bg,
      new THREE.ShaderMaterial({
        uniforms: this.bu,
        depthWrite: false,
        transparent: true,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute float size; uniform float uPx; varying float vA; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float d = length(mv.xyz); gl_PointSize = clamp(size * 90.0 / d, 1.2, 4.0) * uPx; vA = clamp(size * 160.0 / d, 0.05, 1.0) * smoothstep(3.0, 40.0, d); }`,
        fragmentShader:
          'uniform float uGain; varying float vA; void main() { gl_FragColor = vec4(vec3(0.62, 0.55, 0.48) * vA * uGain, 1.0); }'
      })
    );
    this.belt.frustumCulled = false;
    this.belt.renderOrder = 1;
    this.object.add(this.belt);
  }

  /** Hide the dots of worlds that are drawn as globes. */
  setDrawn(set) {
    this.ids.forEach((id, i) => {
      this.vis[i] = set.has(id) ? 0 : 1;
    });
    this.dots.geometry.attributes.vis.needsUpdate = true;
  }

  update(pixelRatio, focal, lines) {
    this.u.uPx.value = pixelRatio;
    this.u.uFocal.value = focal;
    this.lineMat.opacity = lines;
    this.lines.visible = lines > 0.004;
  }

  dispose() {
    this.object.traverse((o) => {
      o.geometry?.dispose();
    });
    this.dots.material.dispose();
    this.belt.material.dispose();
    this.lineMat.dispose();
    this.object.removeFromParent();
  }
}
