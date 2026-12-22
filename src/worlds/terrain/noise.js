// Seeded noise for building landscapes. Gradient noise keeps slopes natural; every function is deterministic.
const GX = new Float64Array(256),
  GY = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const a = (i / 256) * Math.PI * 2;
  GX[i] = Math.cos(a) * 1.55;
  GY[i] = Math.sin(a) * 1.55;
}

/** Small, fast random stream: () => 0..1 */
export function stream(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth step from 0 at a to 1 at b. Works in both directions: a may be larger than b. */
export const smooth = (a, b, x) => {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
/** Smooth maximum and minimum with blend width k. */
export const smax = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
};
export const smin = (a, b, k) => -smax(-a, -b, k);

// Octaves are turned by about 37 degrees so that no grid direction survives.
const C = 0.8,
  S = 0.6;

export class Noise {
  constructor(seed = 1) {
    const r = stream(seed),
      p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1)),
        t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    this.p = new Uint8Array(1024);
    for (let i = 0; i < 1024; i++) this.p[i] = p[i & 255];
    this.f1 = 0;
    this.f2 = 0;
    this.id = 0;
    this.dx = 0;
    this.dy = 0;
  }

  /** Gradient noise, about -1 to 1. per makes it repeat every `per` units (up to 256). */
  at(x, y, per = 256) {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      fx = x - xi,
      fy = y - yi,
      p = this.p;
    let x0 = xi % per,
      y0 = yi % per;
    if (x0 < 0) x0 += per;
    if (y0 < 0) y0 += per;
    let x1 = x0 + 1,
      y1 = y0 + 1;
    if (x1 >= per) x1 = 0;
    if (y1 >= per) y1 = 0;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10),
      v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = p[p[x0 & 255] + (y0 & 255)],
      b = p[p[x1 & 255] + (y0 & 255)],
      c = p[p[x0 & 255] + (y1 & 255)],
      d = p[p[x1 & 255] + (y1 & 255)];
    const n0 = GX[a] * fx + GY[a] * fy,
      n1 = GX[b] * (fx - 1) + GY[b] * fy,
      n2 = GX[c] * fx + GY[c] * (fy - 1),
      n3 = GX[d] * (fx - 1) + GY[d] * (fy - 1);
    const t0 = n0 + (n1 - n0) * u,
      t1 = n2 + (n3 - n2) * u;
    return t0 + (t1 - t0) * v;
  }

  /** Rolling noise. x and y in units of the longest wavelength. */
  fbm(x, y, oct = 6, gain = 0.5) {
    let s = 0,
      a = 1;
    for (let i = 0; i < oct; i++) {
      s += a * this.at(x, y);
      const t = (C * x - S * y) * 2.03 + 17.3;
      y = (S * x + C * y) * 2.03 - 9.1;
      x = t;
      a *= gain;
    }
    return s;
  }

  /** Sharp crests, 0 to about 1. */
  ridge(x, y, oct = 5, gain = 0.5) {
    let s = 0,
      a = 0.55,
      w = 1;
    for (let i = 0; i < oct; i++) {
      let n = 1 - Math.abs(this.at(x, y)) * 1.35;
      n = n < 0 ? 0 : n * n;
      s += a * n * w;
      w = n > 1 ? 1 : n;
      const t = (C * x - S * y) * 2.07 + 5.7;
      y = (S * x + C * y) * 2.07 + 11.9;
      x = t;
      a *= gain;
    }
    return s;
  }

  /** Soft bumps with sharp valleys, 0 to about 1. */
  billow(x, y, oct = 5, gain = 0.5) {
    let s = 0,
      a = 0.6;
    for (let i = 0; i < oct; i++) {
      s += a * Math.abs(this.at(x, y)) * 1.4;
      const t = (C * x - S * y) * 2.05 + 3.1;
      y = (S * x + C * y) * 2.05 + 7.7;
      x = t;
      a *= gain;
    }
    return s;
  }

  /** Nearest and second nearest scattered points: this.f1, this.f2 (distances), this.id (0..1), this.dx, this.dy (offset to the point). */
  cells(x, y, jitter = 0.9, per = 256) {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      p = this.p;
    let f1 = 9,
      f2 = 9;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        let cx = (xi + i) % per,
          cy = (yi + j) % per;
        if (cx < 0) cx += per;
        if (cy < 0) cy += per;
        const h = p[p[cx & 255] + (cy & 255)],
          k = p[h + 71],
          ox = xi + i + 0.5 + (h / 255 - 0.5) * jitter - x,
          oy = yi + j + 0.5 + (k / 255 - 0.5) * jitter - y,
          d = ox * ox + oy * oy;
        if (d < f1) {
          f2 = f1;
          f1 = d;
          this.id = p[k + 33] / 255;
          this.dx = ox;
          this.dy = oy;
        } else if (d < f2) f2 = d;
      }
    this.f1 = Math.sqrt(f1);
    this.f2 = Math.sqrt(f2);
    return this.f1;
  }

  /** Distance from the border between cells: 0 on the border. Exact, so cracks keep an even width. */
  border(x, y, jitter = 0.9, per = 256) {
    this.cells(x, y, jitter, per);
    const mx = this.dx,
      my = this.dy,
      xi = Math.floor(x),
      yi = Math.floor(y),
      p = this.p;
    let best = 9;
    for (let j = -2; j <= 2; j++)
      for (let i = -2; i <= 2; i++) {
        let cx = (xi + i) % per,
          cy = (yi + j) % per;
        if (cx < 0) cx += per;
        if (cy < 0) cy += per;
        const h = p[p[cx & 255] + (cy & 255)],
          k = p[h + 71],
          ox = xi + i + 0.5 + (h / 255 - 0.5) * jitter - x,
          oy = yi + j + 0.5 + (k / 255 - 0.5) * jitter - y,
          ex = ox - mx,
          ey = oy - my,
          l = Math.hypot(ex, ey);
        if (l > 1e-5) {
          const d = (((mx + ox) * ex + (my + oy) * ey) * 0.5) / l;
          if (d < best) best = d;
        }
      }
    return best;
  }
}
