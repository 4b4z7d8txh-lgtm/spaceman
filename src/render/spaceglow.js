// Faint things that glow or catch the light around a world seen from space: auroras, volcanic plumes,
// lava on the night side and lightning. Everything lives in the body's own frame, where its radius is 1.
import * as THREE from 'three';
import { NOISE } from './glsl.js';

const RAD = Math.PI / 180,
  TAU = Math.PI * 2;
const direction = (lat, lon) =>
  new THREE.Vector3(Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.sin(lat * RAD), -Math.cos(lat * RAD) * Math.sin(lon * RAD));

/** Hidden behind the globe? Worked out exactly, because the close-up globe does not write depth. */
const HIDDEN = /* glsl */ `
bool hidden(vec3 cam, vec3 p) { vec3 d = p - cam; float l = length(d); d /= l; float b = dot(cam, d), c = dot(cam, cam) - 0.9985; float q = b * b - c; return q > 0.0 && b < 0.0 && -b - sqrt(q) < l - 0.004; }
`;
const HEAD = /* glsl */ `precision highp float; uniform vec3 uCam, uSun; uniform float uTime, uGain;`;

const additive = (o) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    ...o
  });

/** Upright curtains and a softer band beneath them, following an oval around a magnetic pole. */
function auroraMesh(o, shared) {
  const pos = [],
    info = [],
    idx = [],
    N = 900,
    bands = o.bands ?? 3;
  const strip = (kind, offset, seed) => {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++)
      for (const v of [0, 1]) {
        pos.push((i / N) * TAU, v, offset);
        info.push(kind, seed);
      }
    for (let i = 0; i < N; i++) {
      const a = base + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  strip(1, 0, 0.5);
  for (let b = 0; b < bands; b++) strip(0, (b - (bands - 1) / 2) * (o.gap ?? 1.3), b + 1.7);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('info', new THREE.Float32BufferAttribute(info, 2));
  g.setIndex(idx);
  const axis = direction(o.lat, o.lon),
    t1 = new THREE.Vector3(0, 1, 0).cross(axis).normalize(),
    t2 = axis.clone().cross(t1);
  const mesh = new THREE.Mesh(
    g,
    additive({
      uniforms: {
        ...shared,
        uAxis: { value: axis },
        uT1: { value: t1 },
        uT2: { value: t2 },
        uShape: { value: new THREE.Vector4(o.radius * RAD, o.low ?? 0.016, o.high ?? 0.05, (o.wide ?? 2.6) * RAD) },
        uBase: { value: new THREE.Color(...o.base) },
        uTop: { value: new THREE.Color(...o.top) },
        uSoft: { value: o.soft ?? 0 },
        uDay: shared.uDay
      },
      vertexShader: /* glsl */ `
      attribute vec2 info; uniform vec3 uAxis, uT1, uT2; uniform vec4 uShape; uniform float uTime; varying vec3 vP; varying vec3 vK; varying vec2 vI;
      void main() {
        float a = position.x, v = position.y, s = info.y; vI = info; vK = vec3(a, v, s);
        float wave = sin(a * 3.0 + s * 2.0 + uTime * 0.020) * 0.9 + sin(a * 7.0 - s + uTime * 0.031) * 0.5 + sin(a * 17.0 + s * 5.0 - uTime * 0.05) * 0.22 + sin(a * 41.0 + s * 3.0 + uTime * 0.09) * 0.10;
        float rho = uShape.x + (position.z + wave) * 0.01745, h = mix(uShape.y, uShape.z, v);
        if (info.x > 0.5) { rho += (v - 0.5) * 2.0 * uShape.w; h = uShape.y * 1.15; }
        vec3 n = cos(rho) * uAxis + sin(rho) * (cos(a) * uT1 + sin(a) * uT2); vP = n * (1.0 + h);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
      }`,
      fragmentShader: /* glsl */ `${HEAD} uniform vec3 uBase, uTop; uniform float uDay, uSoft; varying vec3 vP; varying vec3 vK; varying vec2 vI;
      ${NOISE}${HIDDEN}
      void main() {
        if (hidden(uCam, vP)) discard;
        vec3 n = normalize(vP); float a = vK.x, v = vK.y, s = vK.z, night = mix(smoothstep(0.08, -0.16, dot(n, uSun)), 1.0, uDay);
        vec2 ring = vec2(cos(a), sin(a));
        float big = smoothstep(0.30, 0.72, vnoise3(vec3(ring * 2.3, s + uTime * 0.012)) * 0.65 + vnoise3(vec3(ring * 6.1, s * 2.0 - uTime * 0.02)) * 0.45);
        vec3 col; float k;
        if (vI.x > 0.5) { float q = abs(v - 0.5) * 2.0; float bend = (vnoise3(vec3(ring * 5.0, 3.0 + uTime * 0.015)) - 0.5) * 9.0 + (vnoise3(vec3(ring * 22.0, 8.0)) - 0.5) * 2.2, fil = vnoise(vec2(a * 13.0 + s, v * 15.0 + bend)), fil2 = vnoise(vec2(a * 31.0 - s, v * 34.0 + bend * 2.0));
          k = exp(-q * q * 4.2) * (0.10 + 0.90 * big) * mix(0.10 + 0.75 * pow(max(1.0 - abs(fil * 2.0 - 1.0), 0.0), 5.0) + 0.40 * pow(max(1.0 - abs(fil2 * 2.0 - 1.0), 0.0), 6.0), pow(fbm(n.xz * 9.0 + n.y * 7.0 + uTime * 0.01), 2.0) * 1.9, uSoft) * (0.6 + 0.7 * vnoise(vec2(a * 160.0, uTime * 0.2))) * 0.42; col = uBase; }
        else {
          float rays = 0.35 + 0.65 * vnoise(vec2(a * 210.0 + s * 9.0 + uTime * 0.25, v * 0.6 + s)) + 0.45 * vnoise(vec2(a * 620.0 - uTime * 0.4, s));
          float fade = smoothstep(0.0, 0.05, v) * exp(-v * 3.1); k = fade * rays * big; col = mix(uBase, uTop, smoothstep(0.10, 0.75, v)) ;
          float side = 1.0 - abs(dot(normalize(vP - uCam), n)); k *= 0.55 + 0.9 * side * side;       // edge-on curtains stack up
        }
        gl_FragColor = vec4(col * k * night * uGain, 0.0);
      }`
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return mesh;
}

/** Eruption plumes: umbrellas of falling frost on Io, fans of fine ice on Enceladus. Brightest with the Sun behind them. */
function plumeMesh(list, shared) {
  const n = list.length,
    g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  g.instanceCount = n;
  const at = new Float32Array(n * 3),
    size = new Float32Array(n * 4),
    tint = new Float32Array(n * 4);
  list.forEach((p, i) => {
    const d = direction(p.lat, p.lon);
    at.set([d.x, d.y, d.z], i * 3);
    size.set([p.width, p.height, p.jet ? 1 : 0, i * 1.37 + 0.4], i * 4);
    tint.set([...(p.color || [0.9, 0.95, 1]), p.gain ?? 1], i * 4);
  });
  g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 3));
  g.setAttribute('size', new THREE.InstancedBufferAttribute(size, 4));
  g.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 4));
  const mesh = new THREE.Mesh(
    g,
    additive({
      uniforms: shared,
      vertexShader: /* glsl */ `attribute vec3 at; attribute vec4 size, tint; uniform vec3 uCam; varying vec3 vP; varying vec2 vQ; varying vec4 vS, vT;
      void main() { vec3 side = normalize(cross(at, uCam - at) + vec3(1e-5)); vQ = position.xy; vS = size; vT = tint; vP = at * (0.999 + position.y * size.y) + side * position.x * size.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: /* glsl */ `${HEAD} varying vec3 vP; varying vec2 vQ; varying vec4 vS, vT; ${NOISE}${HIDDEN}
      void main() {
        if (hidden(uCam, vP)) discard;
        float x = vQ.x, y = vQ.y, s = vS.w, k;
        if (vS.z > 0.5) {                                                                        // a fan of separate jets that spread and thin out
          k = 0.0; float wob = (fbm(vec2(x * 3.0 + s, y * 5.0 - uTime * 0.10)) - 0.5) * 0.10 * y;
          for (int i = 0; i < 9; i++) { float f = float(i), lean = (hash11(f * 3.1 + s) - 0.5) * 1.25, start = (hash11(f * 7.7 + s) - 0.5) * 0.26, w = 0.0045 + y * (0.030 + 0.085 * hash11(f + s)), d = (x + wob - start - lean * y) / w; k += exp(-d * d) * (0.25 + 0.75 * hash11(f * 1.9 + s)) * 0.010 / w; }
          float dx = x / (0.10 + y * 0.75); k = k * exp(-y * 3.4) + exp(-dx * dx * 1.6) * exp(-y * 4.2) * 0.16; k *= 0.55 + 0.9 * fbm(vec2(x * 9.0 / (0.25 + y), y * 7.0 - uTime * 0.30 + s)); k *= smoothstep(1.0, 0.45, y) * smoothstep(1.0, 0.6, abs(x));
        } else {                                                                                  // a fountain that rises, spreads and falls back as an umbrella
          float cap = 1.0 - x * x * 1.06, r = y / max(cap, 0.02), dome = smoothstep(1.02, 0.90, r) * step(0.0, cap); float shell = dome * (0.28 + 1.1 * pow(clamp(r, 0.0, 1.0), 7.0));
          float stem = exp(-x * x * 90.0 / (0.3 + y * 2.0)) * smoothstep(1.0, 0.6, y) * 0.9; float grain = 0.70 + 0.6 * fbm(vec2(atan(x, y + 0.15) * 9.0 + s, length(vec2(x, y)) * 5.0 - uTime * 0.16)); k = (shell + stem) * grain * smoothstep(1.0, 0.86, abs(x));
        }
        float along = dot(vP, uSun), dark = along < 0.0 ? smoothstep(0.985, 1.02, length(vP - uSun * along)) : 1.0;
        float mu = dot(normalize(vP - uCam), uSun), glow = 0.10 + 0.9 * pow(clamp(mu * 0.5 + 0.5, 0.0, 1.0), 5.0) * 2.2;
        gl_FragColor = vec4(vT.rgb * vT.a * k * glow * mix(0.06, 1.0, dark) * uGain, 0.0);
      }`
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return mesh;
}

/** Points that shine by themselves on the dark side: lava lakes, or lightning when flash is above zero. */
function sparkMesh(list, shared) {
  const pos = [],
    a = [],
    tint = [];
  for (const [i, s] of list.entries()) {
    const d = direction(s.lat, s.lon).multiplyScalar(1.0008);
    pos.push(d.x, d.y, d.z);
    a.push(s.size, s.flash ? 1 : 0, (i * 0.618) % 1);
    tint.push(...s.color);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('spark', new THREE.Float32BufferAttribute(a, 3));
  g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3));
  const mesh = new THREE.Points(
    g,
    additive({
      uniforms: shared,
      vertexShader: /* glsl */ `attribute vec3 spark, tint; uniform vec3 uCam, uSun; uniform float uTime, uPx; varying vec3 vC; varying float vHide; ${NOISE}${HIDDEN}
      void main() {
        vec3 n = normalize(position); float night = smoothstep(0.03, -0.12, dot(n, uSun)), face = max(dot(n, normalize(uCam - position)), 0.0), k = 1.0;
        if (spark.y > 0.5) { float slot = floor(uTime * 0.45 + spark.z * 9.0), t = fract(uTime * 0.45 + spark.z * 9.0), on = step(0.72, hash11(slot * 1.7 + spark.z * 91.0)); k = on * (exp(-t * 26.0) + 0.7 * step(0.10, t) * exp(-(t - 0.10) * 30.0)); }
        vC = tint * k * night * smoothstep(0.0, 0.25, face); vHide = hidden(uCam, position) ? 1.0 : 0.0;
        vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(spark.x * uPx * length(modelMatrix[0].xyz) / -mv.z, 1.5, 64.0);
      }`,
      fragmentShader: /* glsl */ `precision highp float; uniform float uGain; varying vec3 vC; varying float vHide; void main() { if (vHide > 0.5) discard; float d = length(gl_PointCoord - 0.5) * 2.0; float k = exp(-d * d * 14.0) + 0.16 * exp(-d * d * 3.2) * smoothstep(1.0, 0.7, d); gl_FragColor = vec4(vC * k * uGain, 0.0); }`
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return mesh;
}

const seeded = (s) => () => {
  s = (s * 16807) % 2147483647;
  return s / 2147483647;
};
/** Storm flashes spread over bands of latitude. */
const lightning = (n, bands, seed, color, size) => {
  const r = seeded(seed);
  return Array.from({ length: n }, () => {
    const [a, b] = bands[Math.floor(r() * bands.length)];
    return { lat: a + (b - a) * r(), lon: r() * 360 - 180, size: size * (0.6 + 0.8 * r()), color, flash: true };
  });
};
const lava = (list) => list.map(([lat, lon, size]) => ({ lat, lon, size: size * 0.55, color: [3.0, 0.95, 0.24] }));

// Real places: magnetic poles, Io's best-known volcanoes (east longitudes) and the four "tiger stripes" of Enceladus.
export const GLOWS = {
  earth: {
    auroras: [
      {
        lat: 80.8,
        lon: -72.7,
        radius: 23,
        low: 0.0155,
        high: 0.056,
        wide: 2.4,
        gap: 1.5,
        base: [0.1, 1.0, 0.36],
        top: [0.52, 0.1, 0.34],
        bands: 3
      },
      {
        lat: -80.8,
        lon: 107.3,
        radius: 23,
        low: 0.0155,
        high: 0.056,
        wide: 2.4,
        gap: 1.5,
        base: [0.1, 1.0, 0.36],
        top: [0.52, 0.1, 0.34],
        bands: 3
      }
    ],
    sparks: lightning(
      90,
      [
        [-15, 12],
        [5, 28],
        [-32, -12]
      ],
      77,
      [1.6, 1.9, 2.8],
      0.035
    )
  },
  jupiter: {
    auroras: [
      {
        lat: 80,
        lon: 165,
        radius: 15,
        low: 0.004,
        high: 0.02,
        wide: 1.6,
        base: [0.5, 0.34, 1.0],
        top: [0.24, 0.12, 0.75],
        bands: 2,
        gap: 0.9
      },
      {
        lat: -80,
        lon: 20,
        radius: 13,
        low: 0.004,
        high: 0.02,
        wide: 1.6,
        base: [0.5, 0.34, 1.0],
        top: [0.24, 0.12, 0.75],
        bands: 2,
        gap: 0.9
      }
    ],
    sparks: lightning(
      80,
      [
        [42, 66],
        [-62, -44],
        [8, 16]
      ],
      31,
      [1.8, 2.1, 2.8],
      0.022
    )
  },
  saturn: {
    auroras: [
      {
        lat: 89.5,
        lon: 0,
        radius: 14,
        low: 0.005,
        high: 0.022,
        wide: 1.4,
        base: [0.6, 0.22, 0.55],
        top: [0.3, 0.1, 0.55],
        bands: 2,
        gap: 0.8
      },
      {
        lat: -89.5,
        lon: 0,
        radius: 14,
        low: 0.005,
        high: 0.022,
        wide: 1.4,
        base: [0.6, 0.22, 0.55],
        top: [0.3, 0.1, 0.55],
        bands: 2,
        gap: 0.8
      }
    ]
  },
  io: {
    plumes: [
      { lat: -18.7, lon: 104.7, width: 0.33, height: 0.165, color: [0.62, 0.72, 1.0], gain: 0.85 },
      { lat: -1.5, lon: -153.9, width: 0.1, height: 0.045, color: [0.72, 0.8, 1.0], gain: 1.1 },
      { lat: 62, lon: -123, width: 0.32, height: 0.19, color: [0.62, 0.72, 1.0], gain: 0.65 },
      { lat: 13, lon: 51, width: 0.13, height: 0.06, color: [0.7, 0.8, 1.0], gain: 0.8 },
      { lat: -28, lon: -116, width: 0.09, height: 0.04, color: [0.7, 0.8, 1.0], gain: 0.8 }
    ],
    sparks: lava([
      [13, 51, 0.2],
      [-18.7, 104.7, 0.11],
      [-1.5, -153.9, 0.09],
      [-12, 117, 0.1],
      [62, -123, 0.12],
      [-28, -116, 0.08],
      [-40, 86, 0.1],
      [23, -26, 0.07],
      [38, 33, 0.06],
      [-51, 20, 0.08],
      [17, -100, 0.06],
      [-31, 45, 0.06],
      [42, 74, 0.07],
      [7, 140, 0.07],
      [-9, 175, 0.05],
      [28, -60, 0.05],
      [-22, -20, 0.06],
      [-58, -90, 0.07],
      [50, 150, 0.06],
      [-5, 78, 0.05],
      [-35, 150, 0.06],
      [30, 105, 0.05],
      [-14, -75, 0.05],
      [4, -5, 0.05]
    ])
  },
  enceladus: {
    plumes: [
      [-83, 10],
      [-86, 60],
      [-79, -40],
      [-88, -140],
      [-84, 130],
      [-77, 40],
      [-81, -95]
    ].map(([lat, lon], i) => ({
      lat,
      lon,
      width: 0.85 + 0.12 * (i % 3),
      height: 1.05 + 0.28 * ((i * 7) % 3),
      jet: true,
      color: [0.86, 0.94, 1.0],
      gain: 0.34
    }))
  },
  neptune: {
    auroras: [
      {
        lat: 43,
        lon: 40,
        radius: 9,
        low: 0.012,
        high: 0.022,
        wide: 9.5,
        soft: 1,
        base: [0.1, 0.75, 0.72],
        top: [0.1, 0.35, 0.65],
        bands: 0
      },
      {
        lat: -43,
        lon: -140,
        radius: 9,
        low: 0.012,
        high: 0.022,
        wide: 9.5,
        soft: 1,
        base: [0.1, 0.75, 0.72],
        top: [0.1, 0.35, 0.65],
        bands: 0
      }
    ]
  }
};

/** All the glows of one world as a single group. Add it to Planet.spin. */
export class SpaceGlow {
  constructor(id) {
    const o = GLOWS[id] || {};
    this.object = new THREE.Group();
    this.u = {
      uCam: { value: new THREE.Vector3(0, 0, 5) },
      uSun: { value: new THREE.Vector3(1, 0, 0) },
      uTime: { value: 0 },
      uGain: { value: 1 },
      uDay: { value: 0 },
      uPx: { value: 1200 }
    }; // uDay 1 shows auroras in sunlight too, as ultraviolet cameras do
    for (const a of o.auroras || []) this.object.add(auroraMesh(a, this.u));
    if (o.plumes) this.object.add(plumeMesh(o.plumes, this.u));
    if (o.sparks) this.object.add(sparkMesh(o.sparks, this.u));
  }
  /** planet has already been updated, so its camera and Sun are in the body's frame. px: view height in pixels / tan(half fov) / 2. */
  update(planet, time, px, gain = 1) {
    this.u.uCam.value.copy(planet.u.uCam.value);
    this.u.uSun.value.copy(planet.u.uSun.value);
    this.u.uTime.value = time;
    this.u.uPx.value = px;
    this.u.uGain.value = gain;
  }
  dispose() {
    this.object.traverse((o) => {
      if (o.geometry) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    this.object.removeFromParent();
  }
}
