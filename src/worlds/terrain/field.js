// A square tile of ground: heights in metres and three material weights. Tiles of growing size nest around the
// landing point, and recipes run on each at its own resolution, so detail finer than a tile can hold is left out.
import { Noise, stream, smooth, clamp } from './noise.js';

export class Field {
  /** level: position in the stack, 0 = finest. stack: every tile's { n, cell }. */
  constructor(n, cell, level, stack) {
    this.n = n;
    this.cell = cell;
    this.level = level;
    this.stack = stack;
    this.ext = n * cell;
    this.h = new Float32Array(n * n);
    this.rock = new Float32Array(n * n);
    this.tone = new Float32Array(n * n);
    this.third = new Float32Array(n * n);
  }

  /** Octaves of noise that this tile can resolve, from the longest wavelength down to `to`. */
  oct(wave, to = 0) {
    return Math.max(0, Math.min(12, Math.floor(Math.log2(wave / Math.max(to, this.cell * 2.4))) + 1));
  }
  /** Weight for a feature of this size: 0 when the tile is too coarse for it. */
  sees(size) {
    return smooth(this.cell * 2.2, this.cell * 4.5, size);
  }

  /** fn(x east, z south, index) for every sample. Assign to this.h[index] and the masks. */
  each(fn) {
    const { n, cell } = this,
      o = (0.5 - n / 2) * cell;
    for (let j = 0, k = 0; j < n; j++) {
      const z = o + j * cell;
      for (let i = 0; i < n; i++, k++) fn(o + i * cell, z, k);
    }
  }

  /** Only the samples inside a circle. fn(x, z, index, distance) */
  disc(cx, cz, r, fn) {
    const { n, cell } = this,
      o = (0.5 - n / 2) * cell,
      i0 = Math.max(0, Math.ceil((cx - r - o) / cell)),
      i1 = Math.min(n - 1, Math.floor((cx + r - o) / cell)),
      j0 = Math.max(0, Math.ceil((cz - r - o) / cell)),
      j1 = Math.min(n - 1, Math.floor((cz + r - o) / cell));
    for (let j = j0; j <= j1; j++) {
      const z = o + j * cell;
      for (let i = i0; i <= i1; i++) {
        const x = o + i * cell,
          d = Math.hypot(x - cx, z - cz);
        if (d < r) fn(x, z, j * n + i, d);
      }
    }
  }

  /** Height by bilinear lookup, clamped at the edge. */
  get(x, z) {
    return bilinear(this.h, this.n, this.cell, x, z);
  }

  /** Everything within `flat` metres of a point settles to its mean height, easing back over `ease` metres. */
  level_(x, z, flat, ease, y = null) {
    if (y == null) {
      let s = 0,
        c = 0;
      this.disc(x, z, Math.max(flat, this.cell * 1.5), (a, b, k) => {
        s += this.h[k];
        c++;
      });
      y = c ? s / c : this.get(x, z);
    }
    this.disc(x, z, flat + ease, (a, b, k, d) => {
      const w = 1 - smooth(flat, flat + ease, d);
      this.h[k] += (y - this.h[k]) * w;
    });
    return y;
  }

  /**
   * Impact craters from the measured power law: the number larger than D falls as D^-slope.
   * density is relative to a surface that can hold no more. fresh is the share with sharp rims and bright ejecta.
   */
  craters({
    seed = 1,
    min = 1,
    max = 500,
    density = 0.4,
    slope = 2,
    fresh = 0.12,
    depth = 1,
    soften = 0,
    clear = 0,
    rough = 0.06,
    rays = 1,
    keep = null
  }) {
    const nz = new Noise(seed + 5);
    for (let hi = max, band = 0; hi > min; hi /= 2, band++) {
      const lo = Math.max(min, hi / 2);
      if (hi < this.cell * 2.4) break;
      // Every tile must agree on where the craters of a size band are, so the band's area comes from the widest tile that shows it.
      let reach = 0;
      for (const s of this.stack) if (hi > s.cell * 2.4) reach = Math.max(reach, (s.n * s.cell) / 2);
      reach += hi;
      const km = (d) => Math.pow(d / 1000, -slope) * 0.079,
        per = (km(lo) - km(hi)) * density,
        count = Math.min(60000, Math.round(per * ((2 * reach) / 1000) ** 2)),
        r = stream(seed * 97 + band * 13 + 1),
        half = this.ext / 2;
      for (let c = 0; c < count; c++) {
        const x = (r() * 2 - 1) * reach,
          z = (r() * 2 - 1) * reach,
          u = r(),
          D = lo * Math.pow(1 - u * (1 - Math.pow(lo / hi, slope)), -1 / slope),
          age = r(),
          oval = r(),
          turn = r() * 6.283;
        if (Math.abs(x) > half + D * 2 || Math.abs(z) > half + D * 2) continue;
        if (clear && Math.hypot(x, z) < clear + D * 0.9) continue;
        if (keep && !keep(x, z, D)) continue;
        const f = age < fresh ? 1 : 1 - ((age - fresh) / (1 - fresh)) * 0.92;
        this.crater(x, z, D, {
          fresh: clamp(f - soften),
          depth,
          rough,
          nz,
          oval: 1 - oval * oval * 0.18,
          turn,
          rays: age < fresh ? rays : 0
        });
      }
    }
  }

  /** One crater. fresh: 1 sharp and deep, 0 nearly erased. */
  crater(x, z, D, { fresh = 1, depth = 1, rough = 0.06, nz = null, oval = 1, turn = 0, rays = 0, floor = 0, peak = 0 } = {}) {
    const see = this.sees(D);
    if (!see) return;
    const R = D / 2,
      { h } = this,
      big = clamp((D - 400) / 6000);
    const dep = D * (0.035 + 0.165 * fresh * fresh) * (1 - big * 0.45) * depth * see,
      rim = D * (0.006 + 0.036 * fresh) * depth * see,
      soft = 0.5 - 0.42 * fresh,
      reach = R * (1.5 + 1.2 * fresh + rays * 1.4),
      c = Math.cos(turn),
      s = Math.sin(turn),
      flat = 0.55 * fresh * see;
    let base = 0,
      bn = 0;
    if (flat > 0.05) {
      for (let a = 0; a < 8; a++) {
        base += this.get(x + Math.cos(a * 0.785) * R, z + Math.sin(a * 0.785) * R);
        bn++;
      }
      base /= bn;
    }
    this.disc(x, z, reach, (px, pz, k) => {
      const dx = px - x,
        dz = pz - z,
        qx = c * dx + s * dz,
        qz = (-s * dx + c * dz) / oval;
      let q = Math.hypot(qx, qz) / R;
      if (nz && rough) q *= 1 + rough * nz.at((px / D) * 2.3 + x, (pz / D) * 2.3 + z) * (0.6 + fresh);
      let y;
      if (q < 1) {
        const b = q * q;
        y = -dep * (1 - b) * (1 - soft * b) + rim * b * b * b;
        if (floor) y = Math.max(y, -dep * (1 - floor));
        if (peak) y += dep * peak * Math.exp(-q * q * 60);
        if (flat > 0.05) h[k] += (base - h[k]) * flat * (1 - b);
      } else {
        const o = 1 / (q * q * q),
          e = 1 - smooth(1.2, 1.5 + 1.2 * fresh, q);
        y = rim * o * e;
      }
      h[k] += y;
      if (rays && fresh > 0.8) {
        const ang = nz ? nz.at(Math.atan2(dz, dx) * 2.6 + x, D) : 0,
          g = Math.exp(-(q - 0.7) * (1.5 - ang)) * (q < 1 ? 0.75 : 1) * rays;
        this.tone[k] = Math.max(this.tone[k], clamp(g * 0.8) * see);
        this.rock[k] = Math.max(this.rock[k], clamp((q < 1.5 ? 0.45 : 0.2) * g * smooth(6, 40, D)) * see);
      }
    });
  }
}

export function bilinear(a, n, cell, x, z) {
  let u = x / cell + n / 2 - 0.5,
    v = z / cell + n / 2 - 0.5;
  u = u < 0 ? 0 : u > n - 1.001 ? n - 1.001 : u;
  v = v < 0 ? 0 : v > n - 1.001 ? n - 1.001 : v;
  const i = Math.floor(u),
    j = Math.floor(v),
    f = u - i,
    g = v - j,
    k = j * n + i;
  return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + n] * (1 - f) + a[k + n + 1] * f) * g;
}

/** Smooth lookup for enlarging coarse elevation models without visible facets (Catmull-Rom). */
export function bicubic(a, n, cell, x, z) {
  let u = x / cell + n / 2 - 0.5,
    v = z / cell + n / 2 - 0.5;
  u = u < 1 ? 1 : u > n - 2.001 ? n - 2.001 : u;
  v = v < 1 ? 1 : v > n - 2.001 ? n - 2.001 : v;
  const i = Math.floor(u),
    j = Math.floor(v),
    f = u - i,
    g = v - j;
  const w = (t) => [
    ((-0.5 * t + 1) * t - 0.5) * t,
    (1.5 * t - 2.5) * t * t + 1,
    ((-1.5 * t + 2) * t + 0.5) * t,
    (0.5 * t - 0.5) * t * t
  ];
  const p = w(f),
    q = w(g);
  let s = 0;
  for (let r = 0; r < 4; r++) {
    const k = (j + r - 1) * n + i - 1;
    s += q[r] * (p[0] * a[k] + p[1] * a[k + 1] + p[2] * a[k + 2] + p[3] * a[k + 3]);
  }
  return s;
}
