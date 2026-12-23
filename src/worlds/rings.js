// Ring brightness and opacity by distance from the planet's centre, in planetary radii.
// Saturn's boundaries are the measured ones (km / 60,268): C 74,658, B 92,000 to 117,580,
// Cassini Division to 122,170, A to 136,775 with the Encke (133,589) and Keeler (136,505) gaps, F 140,180.
import * as THREE from 'three';

function noise1(seed) {
  const g = new Float32Array(4096);
  let s = seed >>> 0;
  for (let i = 0; i < g.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    g[i] = s / 4294967296;
  }
  return (x) => {
    const i = Math.floor(x),
      f = x - i,
      u = f * f * (3 - 2 * f);
    return g[i & 4095] * (1 - u) + g[(i + 1) & 4095] * u;
  };
}

function bake(range, width, fn) {
  const data = new Uint8Array(width * 4);
  const sub = 6;
  for (let i = 0; i < width; i++) {
    const acc = [0, 0, 0, 0];
    for (let k = 0; k < sub; k++) {
      const r = range[0] + (range[1] - range[0]) * ((i + (k + 0.5) / sub) / width);
      const c = fn(r);
      for (let j = 0; j < 4; j++) acc[j] += c[j] / sub;
    }
    for (let j = 0; j < 4; j++) data[i * 4 + j] = Math.max(0, Math.min(255, Math.round(acc[j] * 255)));
  }
  const t = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

export function saturnRings() {
  const n = noise1(77),
    R = 60268;
  const f = (r, s) => n(r * s + 100);
  const rough = (r) => 0.5 * f(r, 90) + 0.3 * f(r, 260) + 0.2 * f(r, 800);
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const C = [0.52, 0.47, 0.41],
    B = [0.93, 0.85, 0.71],
    A = [0.83, 0.78, 0.69],
    D = [0.6, 0.56, 0.5];
  return bake([1.105, 2.34], 4096, (r) => {
    const km = r * R;
    let a = 0,
      c = C;
    if (km < 74658) a = 0.012 * f(r, 200);
    else if (km < 92000) {
      const t = (km - 74658) / (92000 - 74658);
      a = 0.055 + 0.07 * t + 0.05 * rough(r);
      if (f(r, 55) > 0.72) a += 0.1; // C ring plateaus
      if (Math.abs(km - 87500) < 160) a *= 0.1; // Maxwell gap
      c = mix(C, B, t * 0.35);
    } else if (km < 117580) {
      const t = (km - 92000) / (117580 - 92000);
      a = 0.62 + 0.3 * Math.min(1, t * 2.1) + 0.24 * (rough(r) - 0.5) * (1.4 - t);
      if (t > 0.27 && t < 0.8) a = 0.93 + 0.06 * (f(r, 300) - 0.5);
      c = mix(mix(C, B, 0.62), B, Math.min(1, t * 2.4));
      c = c.map((v) => v * (0.9 + 0.18 * rough(r)));
    } else if (km < 122170) {
      const t = (km - 117580) / (122170 - 117580);
      a = 0.09 + 0.07 * rough(r) + (t > 0.62 ? 0.05 : 0);
      if (km < 117930) a = 0.006; // Huygens gap
      c = D;
    } else if (km < 136775) {
      const t = (km - 122170) / (136775 - 122170);
      a = 0.62 - 0.16 * t + 0.14 * (rough(r) - 0.5);
      if (Math.abs(km - 133589) < 165) a = 0.0; // Encke gap
      if (Math.abs(km - 136505) < 32) a = 0.05; // Keeler gap
      c = A.map((v) => v * (0.92 + 0.16 * rough(r)));
    } else if (Math.abs(km - 140180) < 130) {
      a = 0.1;
      c = D;
    }
    return [...c, a];
  });
}

export function uranusRings() {
  // Nine narrow, charcoal-dark main rings; epsilon is the widest.
  const rings = [
    [1.637, 0.35],
    [1.652, 0.35],
    [1.666, 0.3],
    [1.75, 0.5],
    [1.786, 0.5],
    [1.834, 0.25],
    [1.863, 0.45],
    [1.89, 0.55],
    [2.0012, 1.0]
  ];
  return bake([1.62, 2.02], 2048, (r) => {
    let a = 0;
    for (const [c, s] of rings) a += s * Math.exp(-Math.pow((r - c) / (s > 0.9 ? 0.0011 : 0.0005), 2));
    return [0.3, 0.3, 0.31, Math.min(1, a) * 0.8];
  });
}
