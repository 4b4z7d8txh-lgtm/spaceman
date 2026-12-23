// Tall streams of gas, ice and dust seen from far away: Enceladus's jets, Triton's plumes and Io's volcanic umbrellas.
// Each stream is a ribbon along a path that always turns its flat side to the eye.
import * as THREE from 'three';

const NOISE = /* glsl */ `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

const SOFT = /* glsl */ `
uniform sampler2D tDepth; uniform vec2 uRes, uNF; uniform float uSoftZ;
float behind(float z, float w) { if (uSoftZ < 0.5) return 1.0; float d = texture2D(tDepth, gl_FragCoord.xy / uRes).r, s = uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); return smoothstep(0.0, w, s - z); }`;

const VERT = /* glsl */ `
attribute vec3 aDir; attribute vec4 aRib; attribute vec2 aFade; uniform vec4 uBend; varying vec4 vR; varying vec2 vF; varying vec3 vW; varying float vZ;
void main() {
  vec3 p = position; vec2 b = p.xz - uBend.xy; p.y -= dot(b, b) * uBend.z; vec3 v = normalize(cameraPosition - p), s = cross(aDir, v); float l = length(s); s /= max(l, 1e-3);
  p += s * aRib.y * aRib.x; vR = aRib; vF = aFade; vW = p; vec4 mv = viewMatrix * vec4(p, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
precision highp float; ${NOISE}${SOFT}
uniform vec3 uTone, uSunC, uAmbC, uSunD; uniform vec4 uK; uniform float uTime; varying vec4 vR; varying vec2 vF; varying vec3 vW; varying float vZ;
void main() {
  float x = vR.y, s = vF.y, t = uTime * uK.x; vec2 q = vec2(x * 1.7 + s * 13.0, vR.z * uK.w - t);
  float n = noise(q * vec2(1.0, 0.55)) * 0.5 + noise(q * vec2(2.3, 1.2) + 5.0) * 0.3 + noise(q * vec2(5.0, 2.6) + 9.0) * 0.2, e = max(0.0, 1.0 - x * x);
  float a = vF.x * e * e * exp(-x * x * uK.z) * mix(1.0, smoothstep(0.18, 0.82, n) * 1.7, uK.y) * behind(vZ, vR.x * 0.5 + 0.5) * smoothstep(0.4, 6.0, vZ); if (a < 0.002) discard;
  vec3 V = normalize(cameraPosition - vW); float c = dot(-V, uSunD), g = 0.62, hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
  vec3 col = uTone * (uSunC * (0.10 + 0.085 * hg) * (0.75 + 0.5 * n) + uAmbC); a = 1.0 - exp(-a); gl_FragColor = vec4(col * a, a);
}`;

const pre = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor
};
const softly = (m, u) => {
  m.frustumCulled = false;
  m.layers.set(1);
  m.onBeforeRender = (r, s, cam) => {
    u.uSoftZ.value = cam.layers.mask === 2 ? 1 : 0;
  };
  return m;
};

export class Columns {
  /** streams: [{ path: [[x, y, z, half width, strength], …], seed }]. look: { tone, speed, grain, core, scale } */
  constructor(streams, day, depth, { tone = [1, 1, 1], speed = 0.3, grain = 0.8, core = 2.2, scale = 1, order = 17 } = {}) {
    const p = [],
      d = [],
      r = [],
      f = [],
      ix = [],
      a = new THREE.Vector3(),
      b = new THREE.Vector3();
    for (const { path, seed = 0 } of streams) {
      const base = p.length / 3;
      let run = 0;
      path.forEach((q, i) => {
        a.set(...path[Math.max(0, i - 1)].slice(0, 3));
        b.set(...path[Math.min(path.length - 1, i + 1)].slice(0, 3));
        const dir = b.sub(a).normalize();
        if (i)
          run +=
            Math.hypot(q[0] - path[i - 1][0], q[1] - path[i - 1][1], q[2] - path[i - 1][2]) /
            Math.max(0.5, (q[3] + path[i - 1][3]) / 2);
        for (const s of [-1, 1]) {
          p.push(q[0], q[1], q[2]);
          d.push(dir.x, dir.y, dir.z);
          r.push(q[3], s, run, 0);
          f.push(q[4], seed);
        }
        if (i) {
          const k = base + i * 2;
          ix.push(k - 2, k - 1, k, k - 1, k + 1, k);
        }
      });
    }
    const g = new THREE.BufferGeometry(),
      am = day.u.uAmb.value;
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('aDir', new THREE.Float32BufferAttribute(d, 3));
    g.setAttribute('aRib', new THREE.Float32BufferAttribute(r, 4));
    g.setAttribute('aFade', new THREE.Float32BufferAttribute(f, 2));
    g.setIndex(ix);
    this.u = {
      uBend: day.u.uBend,
      uTime: { value: 0 },
      uTone: { value: new THREE.Color(...tone) },
      uSunC: { value: day.sunCol },
      uSunD: { value: day.sun },
      uAmbC: { value: new THREE.Color(am.x, am.y, am.z) },
      uK: { value: new THREE.Vector4(speed, grain, core, scale) },
      uSoftZ: { value: 0 },
      ...depth
    };
    this.object = softly(
      new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, ...pre })),
      this.u
    );
    this.object.renderOrder = order;
  }

  update(t) {
    this.u.uTime.value = t;
  }
  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}

const FOUNTAIN = /* glsl */ `
precision highp float; ${NOISE}${SOFT} uniform vec3 uTone, uSunC, uSunD; uniform float uTime, uGain; varying vec2 vUv; varying vec3 vW; varying float vZ;
void main() {
  // Gas and dust thrown up without air fall back along arcs. Together they fill a dome whose skin is the brightest part.
  vec2 p = vec2(vUv.x * 2.0 - 1.0, vUv.y); float x = p.x * 1.55, h = 1.0 - x * x / 1.75, d = h - p.y; if (d < 0.0 || p.y < 0.0) discard;
  float an = atan(x, p.y + 0.12), r = length(vec2(x, p.y)), n = noise(vec2(an * 15.0, r * 2.2 - uTime * 0.05)) * 0.6 + noise(vec2(an * 41.0, r * 5.0 - uTime * 0.09)) * 0.4;
  float skin = 0.10 / sqrt(d + 0.03), jx = x / (0.035 + p.y * 0.12), jet = exp(-jx * jx) * (1.1 - p.y * 0.8), a = (skin * smoothstep(0.0, 0.16, d) + jet * 0.7) * (0.35 + 0.95 * n) * smoothstep(0.0, 0.10, p.y + 0.02) * uGain;
  a = 1.0 - exp(-a * behind(vZ, 400.0)); if (a < 0.002) discard; float c = dot(normalize(vW - cameraPosition), uSunD); gl_FragColor = vec4(uTone * uSunC * (0.075 + 0.10 * pow(max(c, 0.0), 3.0)) * a, a * 0.75);
}`;

/** A volcanic fountain far beyond the horizon. az: degrees from north, wide and tall in degrees of sky, low: how far its foot is below the horizon. */
export class Fountain {
  constructor(day, depth, { az, tall = 16, wide = 30, low = 3, tone = [0.75, 0.86, 1.0], gain = 0.6, dist = 42000 }) {
    const D = Math.PI / 180,
      w = Math.tan((wide * D) / 2) * dist * 2,
      h = Math.tan((tall + low) * D) * dist,
      g = new THREE.PlaneGeometry(w, h);
    g.translate(0, h / 2 - Math.tan(low * D) * dist, 0);
    this.u = {
      uTone: { value: new THREE.Color(...tone) },
      uSunC: { value: day.sunCol },
      uSunD: { value: day.sun },
      uTime: { value: 0 },
      uGain: { value: gain },
      uSoftZ: { value: 0 },
      ...depth
    };
    this.day = day;
    this.at = new THREE.Vector3(Math.sin(az * D) * dist, 0, -Math.cos(az * D) * dist);
    this.object = softly(
      new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: this.u,
          fragmentShader: FOUNTAIN,
          ...pre,
          vertexShader:
            'varying vec2 vUv; varying vec3 vW; varying float vZ; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vZ = -mv.z; gl_Position = projectionMatrix * mv; }'
        })
      ),
      this.u
    );
    this.object.renderOrder = 6;
    this.object.rotation.y = Math.PI - az * D;
  }

  update(t) {
    this.u.uTime.value = t;
    const e = this.day.u.uEye.value;
    this.object.position.set(this.at.x + e.x, e.y, this.at.z + e.z);
  }
  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}

const FALL = /* glsl */ `
attribute vec4 aSeed; uniform vec3 uVel, uBox; uniform vec4 uShape; uniform float uTime; varying vec2 vQ; varying float vA;
void main() {
  vec3 v = uVel * (0.75 + 0.5 * aSeed.w), s = aSeed.xyz * uBox + v * uTime; s.xz += vec2(sin(uTime * 0.7 + aSeed.w * 40.0), cos(uTime * 0.6 + aSeed.x * 40.0)) * uShape.z; vec3 p = mod(s - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5 + cameraPosition;
  vec3 up = normalize(uVel + 1e-5), to = normalize(cameraPosition - p), side = normalize(cross(up, to)); vec3 w = uShape.y > 1.5 ? side * position.x + up * position.y * uShape.y : side * position.x + cross(to, side) * position.y;
  float d = distance(cameraPosition, p); p += w * uShape.x * (0.6 + 0.8 * aSeed.y); vQ = position.xy; vA = smoothstep(uBox.x * 0.5, uBox.x * 0.32, d) * smoothstep(0.35, 1.0, d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

/** Snow, rain or drifting grains that fill the air around the eye. */
export class Fall {
  constructor(
    day,
    {
      count = 1200,
      box = [26, 14, 26],
      vel = [0, -1, 0],
      size = 0.01,
      stretch = 1,
      sway = 0,
      tone = [1, 1, 1],
      alpha = 0.8,
      sun = 0.22
    }
  ) {
    const g = new THREE.InstancedBufferGeometry(),
      q = new THREE.PlaneGeometry(2, 2),
      s = new Float32Array(count * 4);
    for (let i = 0; i < s.length; i++) s[i] = Math.random();
    g.index = q.index;
    g.setAttribute('position', q.attributes.position);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4));
    g.instanceCount = count;
    const c = day.sunCol,
      a = day.u.uAmb.value,
      col = new THREE.Color(tone[0] * (c.r * sun + a.x), tone[1] * (c.g * sun + a.y), tone[2] * (c.b * sun + a.z));
    this.u = {
      uVel: { value: new THREE.Vector3(...vel) },
      uBox: { value: new THREE.Vector3(...box) },
      uShape: { value: new THREE.Vector4(size, stretch, sway, 0) },
      uTime: { value: 0 },
      uCol: { value: col },
      uAlpha: { value: alpha }
    };
    this.object = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: FALL,
        fragmentShader:
          'precision highp float; uniform vec3 uCol; uniform float uAlpha; varying vec2 vQ; varying float vA; void main() { float a = smoothstep(1.0, 0.25, length(vQ)) * vA * uAlpha; if (a < 0.01) discard; gl_FragColor = vec4(uCol, a); }',
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    this.object.frustumCulled = false;
    this.object.renderOrder = 30;
  }

  update(t) {
    this.u.uTime.value = t;
  }
  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}

const WHIRL_V = /* glsl */ `
// uFoot: where it touches the ground, and strength. uForm: height, radius at the foot, radius at the top, seed.
uniform vec4 uFoot, uForm; uniform float uTime; varying vec2 vQ; varying vec3 vW; varying float vZ;
vec3 spine(float v) { float t = uTime * 0.32 + uForm.w, h = v * uForm.x; return vec3(h * (sin(t + v * 2.6) * 0.06 + sin(t * 0.43 + uForm.w) * 0.15 * v), h, h * (cos(t * 0.9 + v * 3.1) * 0.06 + cos(t * 0.37) * 0.12 * v)); }
void main() {
  float v = position.y; vec3 c = spine(v), p = uFoot.xyz + c, d = normalize(spine(v + 0.02) - c), s = normalize(cross(d, cameraPosition - p));
  float w = mix(uForm.y, uForm.z, pow(v, 0.85)) * (1.0 + 0.14 * sin(v * 17.0 - uTime * 1.7 + uForm.w)); p += s * position.x * w * 2.5; vQ = vec2(position.x * 2.5, v); vW = p; vec4 mv = viewMatrix * vec4(p, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv;
}`;

const WHIRL_F = /* glsl */ `
precision highp float; ${NOISE}${SOFT} uniform vec3 uTone, uSunC, uAmbC, uSunD; uniform vec4 uFoot, uForm; uniform float uTime; varying vec2 vQ; varying vec3 vW; varying float vZ;
float wall(float th, float y) { float n = noise(vec2(th * 1.7 + y * 0.75, y * 0.9)) * 0.62 + noise(vec2(th * 4.3 + y * 1.9, y * 2.3 + 4.0)) * 0.38; return smoothstep(0.24, 0.86, n); }
void main() {
  // A hollow, turning tube: the near and far walls slide past each other, and the edges look densest.
  float x = vQ.x, v = vQ.y, h = v * uForm.x, y = h / 7.0 - uTime * 0.55, sp = uTime * 2.6 / (1.0 + v * 2.0), tube = 0.0;
  if (abs(x) < 1.0) { float th = asin(x); tube = (wall(th + sp, y) * 0.62 + wall(3.1416 - th + sp + 9.0, y) * 0.38) * (0.42 + 0.30 / sqrt(1.06 - x * x)) * smoothstep(1.0, 0.80, abs(x)); }
  float puff = noise(vec2(x * 1.3 - uTime * 0.9 + uForm.w, h * 0.35)) * 0.6 + noise(vec2(x * 3.1 + uTime * 1.3, h * 0.8 + 3.0)) * 0.4, skirt = exp(-h / 3.4) * exp(-x * x * 0.62) * (0.25 + 1.1 * puff) * smoothstep(2.5, 1.7, abs(x));
  float a = (tube * 1.75 * pow(max(1.0 - v, 0.0), 1.25) * smoothstep(0.0, 0.02, v + 0.006) + skirt * 1.1) * uFoot.w * behind(vZ, 3.0) * smoothstep(1.0, 8.0, vZ); if (a < 0.002) discard;
  float c = dot(normalize(vW - cameraPosition), uSunD), g = 0.55, hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); a = 1.0 - exp(-a);
  gl_FragColor = vec4(uTone * (uSunC * (0.11 + 0.075 * hg) * (0.82 + 0.36 * puff) + uAmbC) * a, a);
}`;

/** A dust devil: a thin turning column that leans, sways and wanders. Move it by setting u.uFoot. */
export class Whirl {
  constructor(day, depth, { height = 120, foot = 3, top = 13, seed = 0, tone = [1, 1, 1] }) {
    const p = [],
      ix = [],
      n = 40;
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) p.push(s, (i / n) ** 1.4, 0);
    for (let i = 0; i < n; i++) {
      const k = i * 2;
      ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    const g = new THREE.BufferGeometry(),
      am = day.u.uAmb.value;
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    this.u = {
      uFoot: { value: new THREE.Vector4() },
      uForm: { value: new THREE.Vector4(height, foot, top, seed) },
      uTime: { value: 0 },
      uTone: { value: new THREE.Color(...tone) },
      uSunC: { value: day.sunCol },
      uSunD: { value: day.sun },
      uAmbC: { value: new THREE.Color(am.x, am.y, am.z) },
      uSoftZ: { value: 0 },
      ...depth
    };
    this.object = softly(
      new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: WHIRL_V, fragmentShader: WHIRL_F, ...pre })),
      this.u
    );
    this.object.renderOrder = 17;
  }

  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}
