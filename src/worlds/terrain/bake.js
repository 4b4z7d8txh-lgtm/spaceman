// Light that never moves is worked out once: slopes, open sky and long shadows for a finished tile.
import { smooth, clamp } from './noise.js';
import { bilinear } from './field.js';

const SLOPE = 3; // steepest slope stored, matches SLOPE_MAX in the shaders

/** Slope to a byte. The square root spends precision on gentle ground; a little noise hides the steps. */
const enc = (s, r) => {
  const a = Math.min(Math.abs(s) / SLOPE, 1),
    v = Math.sqrt(a) * (s < 0 ? -1 : 1);
  return clamp(127.5 + v * 127.5 + r, 0, 255);
};

function shrink(a, n) {
  const m = n >> 2,
    o = new Float32Array(m * m);
  for (let j = 0; j < m; j++)
    for (let i = 0; i < m; i++) {
      let s = 0;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) s += a[(j * 4 + y) * n + i * 4 + x];
      o[j * m + i] = s / 16;
    }
  return { a: o, n: m };
}

/**
 * Height of the shadow cast over every sample by the ground towards the Sun, found in one pass per tile.
 * (dx, dz) points at the Sun along the ground, tan is the tangent of its height. outer is the same result for the wider tile.
 */
function sweep(h, n, cell, dx, dz, tan, outer) {
  const S = new Float32Array(n * n),
    xMajor = Math.abs(dx) >= Math.abs(dz),
    main = xMajor ? dx : dz,
    side = (xMajor ? dz : dx) / Math.abs(main),
    step = (cell / Math.abs(main)) * tan,
    dir = main > 0 ? 1 : -1,
    o = (0.5 - n / 2) * cell;
  const sa = xMajor ? 1 : n,
    sb = xMajor ? n : 1; // strides along and across the sweep
  const out = (a, b) => {
    if (!outer) return -1e9;
    const p = o + a * cell,
      q = o + b * cell;
    return bilinear(outer.S, outer.n, outer.cell, xMajor ? p : q, xMajor ? q : p);
  };
  const first = dir > 0 ? n - 1 : 0;
  for (let b = 0; b < n; b++) S[first * sa + b * sb] = out(first, b);
  for (let c = 1; c < n; c++) {
    const a = dir > 0 ? n - 1 - c : c,
      pa = a + dir;
    for (let b = 0; b < n; b++) {
      const q = b + side;
      let v;
      if (q < 0 || q > n - 1) v = out(pa, clamp(q, 0, n - 1));
      else {
        const i = Math.min(n - 2, Math.floor(q)),
          f = q - i,
          k = pa * sa + i * sb,
          u = k + sb,
          p0 = h[k] > S[k] ? h[k] : S[k],
          p1 = h[u] > S[u] ? h[u] : S[u];
        v = p0 + (p1 - p0) * f;
      }
      S[a * sa + b * sb] = v - step;
    }
  }
  return S;
}

/**
 * Returns N (slope east, slope south, open sky, sunlight) and M (rock, tone, third, spare) as bytes, plus the shadow
 * heights the next finer tile starts from.
 */
export function bake(f, sun, outer = null, { blur = 0.35, ao = 1 } = {}) {
  const { n, cell, h } = f,
    N = new Uint8Array(n * n * 4),
    M = new Uint8Array(n * n * 4),
    len = Math.hypot(sun[0], sun[2]) || 1,
    el = Math.asin(clamp(sun[1], -1, 1)),
    dx = sun[0] / len,
    dz = sun[2] / len,
    d = (blur * Math.PI) / 180;
  const direct = sun[1] < 0.985;
  const A = direct ? sweep(h, n, cell, dx, dz, Math.tan(Math.max(0.002, el - d)), outer?.lo) : null,
    B = direct ? sweep(h, n, cell, dx, dz, Math.tan(el + d), outer?.hi) : null;
  const s1 = shrink(h, n),
    s2 = shrink(s1.a, s1.n),
    s3 = shrink(s2.a, s2.n);
  let r = 12345;
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k++) {
      const y = h[k],
        l = h[i ? k - 1 : k],
        e = h[i < n - 1 ? k + 1 : k],
        u = h[j ? k - n : k],
        b = h[j < n - 1 ? k + n : k],
        q = k * 4;
      r = (Math.imul(r, 1103515245) + 12345) >>> 0;
      const r1 = ((r >>> 16) & 255) / 255 - 0.5;
      r = (Math.imul(r, 1103515245) + 12345) >>> 0;
      const r2 = ((r >>> 16) & 255) / 255 - 0.5;
      N[q] = enc((e - l) / (cell * (i && i < n - 1 ? 2 : 1)), r1);
      N[q + 1] = enc((b - u) / (cell * (j && j < n - 1 ? 2 : 1)), r2);
      // Hollows see less sky: compare each sample with the mean of ever wider surroundings.
      const x = (i + 0.5 - n / 2) * cell,
        z = (j + 0.5 - n / 2) * cell,
        c1 = bilinear(s1.a, s1.n, cell * 4, x, z) - y,
        c2 = bilinear(s2.a, s2.n, cell * 16, x, z) - y,
        c3 = bilinear(s3.a, s3.n, cell * 64, x, z) - y;
      N[q + 2] =
        255 *
        (1 -
          ao *
            clamp(
              0.42 * smooth(0, 0.9, c1 / (cell * 2)) +
                0.4 * smooth(0, 0.8, c2 / (cell * 8)) +
                0.34 * smooth(0, 0.7, c3 / (cell * 32)),
              0,
              0.92
            ));
      N[q + 3] = direct ? 255 * clamp((y - B[k]) / Math.max(1e-3, A[k] - B[k])) : 255;
      if (direct && y >= A[k]) N[q + 3] = 255;
      M[q] = 255 * clamp(f.rock[k]);
      M[q + 1] = 255 * clamp(f.tone[k]);
      M[q + 2] = 255 * clamp(f.third[k]);
      M[q + 3] = 255;
    }
  return { N, M, lo: A && { S: A, n, cell }, hi: B && { S: B, n, cell } };
}

const DEC = Float32Array.from({ length: 256 }, (_, i) => {
  const v = i / 127.5 - 1;
  return v * Math.abs(v) * SLOPE;
});

/** Smaller copies for viewing at a distance, averaged on true slopes rather than on their packed form. */
export function mipmaps(N, n) {
  const out = [{ data: N, width: n, height: n }];
  let sx = new Float32Array(n * n),
    sz = new Float32Array(n * n),
    src = N;
  for (let k = 0; k < n * n; k++) {
    sx[k] = DEC[N[k * 4]];
    sz[k] = DEC[N[k * 4 + 1]];
  }
  while (n > 1) {
    const m = n >> 1,
      d = new Uint8Array(m * m * 4),
      ax = new Float32Array(m * m),
      az = new Float32Array(m * m);
    for (let j = 0; j < m; j++)
      for (let i = 0; i < m; i++) {
        const k = j * m + i,
          a = j * 2 * n + i * 2,
          b = a + 1,
          c = a + n,
          e = c + 1;
        ax[k] = (sx[a] + sx[b] + sx[c] + sx[e]) / 4;
        az[k] = (sz[a] + sz[b] + sz[c] + sz[e]) / 4;
        d[k * 4] = enc(ax[k], 0.5);
        d[k * 4 + 1] = enc(az[k], 0.5);
        for (let q = 2; q < 4; q++) d[k * 4 + q] = (src[a * 4 + q] + src[b * 4 + q] + src[c * 4 + q] + src[e * 4 + q] + 2) >> 2;
      }
    out.push({ data: d, width: m, height: m });
    sx = ax;
    sz = az;
    src = d;
    n = m;
  }
  return out;
}

/** Slopes, height and sunlight of the repeating fine-relief tile. */
export function bakeMicro(h, n, cell, sun) {
  const N = new Uint8Array(n * n * 4);
  let lo = 1e9,
    hi = -1e9,
    sum = 0;
  for (const v of h) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
    sum += v;
  }
  const mean = sum / h.length;
  for (let i = 0; i < h.length; i++) h[i] -= mean;
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k++) {
      const q = k * 4,
        e = h[j * n + ((i + 1) % n)],
        w = h[j * n + ((i + n - 1) % n)],
        s = h[((j + 1) % n) * n + i],
        u = h[((j + n - 1) % n) * n + i];
      N[q] = enc((e - w) / (2 * cell), 0);
      N[q + 1] = enc((s - u) / (2 * cell), 0);
      N[q + 2] = 255 * clamp((h[k] + mean - lo) / Math.max(1e-6, hi - lo));
      N[q + 3] = 255;
    }
  if (sun[1] < 0.9) {
    // Long morning shadows of small bumps, traced on the wrapped tile with a soft edge.
    const len = Math.hypot(sun[0], sun[2]),
      dx = sun[0] / len,
      dz = sun[2] / len,
      tan = sun[1] / len,
      steps = Math.min(48, Math.ceil((hi - lo) / (tan * cell)));
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i < n; i++, k++) {
        let over = 0;
        for (let s = 1; s <= steps; s++) {
          const d = s < 6 ? s : s * 1.6 - 3.6,
            u = i + dx * d,
            v = j + dz * d,
            a = Math.floor(u),
            b = Math.floor(v),
            f = u - a,
            g = v - b,
            a0 = ((a % n) + n) % n,
            b0 = ((b % n) + n) % n,
            a1 = (a0 + 1) % n,
            b1 = (b0 + 1) % n,
            y = (h[b0 * n + a0] * (1 - f) + h[b0 * n + a1] * f) * (1 - g) + (h[b1 * n + a0] * (1 - f) + h[b1 * n + a1] * f) * g,
            o = (y - h[k] - d * cell * tan) / (0.022 + d * cell * 0.03);
          if (o > over) {
            over = o;
            if (o >= 1) break;
          }
        }
        N[k * 4 + 3] = 255 * (1 - 0.88 * clamp(over));
      }
  }
  return { n, cell, h, N, lo: lo - mean, hi: hi - mean };
}
