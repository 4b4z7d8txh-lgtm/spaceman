// Fine relief underfoot: a 64 m tile that repeats without a seam, one kind for each sort of ground.
import { Noise, stream, smooth, mix } from './noise.js';

const N = 512,
  CELL = 0.125,
  EXT = N * CELL;

const kinds = {
  /** Dust worked over by small impacts for billions of years. */
  regolith(t, r) {
    t.noise(0.06, 9, 4, 0.42);
    t.pits(r, 620, 0.5, 1.4, 0.5);
    t.pits(r, 130, 1.2, 3.6, 0.62);
    t.pits(r, 20, 3, 8, 0.6);
  },
  /** Wind ripples with sharp crests that fork and join. */
  ripples(t) {
    const { nz } = t;
    t.each((x, y) => {
      const w = nz.at((x / EXT) * 6, (y / EXT) * 6, 6) * 1.6 + nz.at((x / EXT) * 14, (y / EXT) * 14, 14) * 0.7,
        p = ((x / EXT) * 26 + (y / EXT) * 9 + w) % 1,
        q = p < 0 ? p + 1 : p,
        saw = q < 0.68 ? q / 0.68 : (1 - q) / 0.32,
        patch = smooth(-0.35, 0.5, nz.at((x / EXT) * 4 + 9, (y / EXT) * 4, 4));
      return Math.pow(saw, 1.5) * 0.17 * (0.25 + 0.75 * patch);
    });
    t.noise(0.022, 20, 4, 0.5);
  },
  /** Desert dune surface: low, close ripples. */
  sand(t) {
    const { nz } = t;
    t.each((x, y) => {
      const w = nz.at((x / EXT) * 7, (y / EXT) * 7, 7) * 1.7 + nz.at((x / EXT) * 23, (y / EXT) * 23, 23) * 0.5,
        p = ((x / EXT) * 104 + (y / EXT) * 34 + w) % 1,
        q = p < 0 ? p + 1 : p,
        saw = q < 0.7 ? q / 0.7 : (1 - q) / 0.3;
      return saw * 0.02;
    });
    t.noise(0.05, 5, 3, 0.45);
  },
  /** Flat broken plates with dirt between them, as Venera 13 saw. */
  slabs(t) {
    t.plates(26, 0.26, 0.09, 0.05);
    t.plates(64, 0.1, 0.05, 0.03, 40);
    t.noise(0.03, 12, 4, 0.5);
    t.noise(0.008, 128, 2, 0.6);
  },
  /** Shattered, refrozen ice. */
  ice(t, r) {
    t.plates(18, 0.13, 0.05, 0.05);
    t.noise(0.045, 14, 5, 0.55);
    t.ridges(0.1, 8, 3);
    t.pits(r, 60, 0.8, 2.4, 0.5);
  },
  /** Fresh plume fall: soft, rounded. */
  snow(t) {
    t.noise(0.06, 10, 4, 0.42);
    t.noise(0.012, 90, 2, 0.5);
  },
  /** Lumpy frost with pits where ice has turned to gas. */
  frost(t, r) {
    t.lumps(0.13, 22, 3);
    t.noise(0.03, 40, 3, 0.55);
    t.pits(r, 260, 0.6, 2.2, 0.9);
  },
  /** Cooled lava: ropes, blisters and cracks. */
  lava(t) {
    const { nz } = t;
    t.each((x, y) => {
      const w = nz.at((x / EXT) * 8, (y / EXT) * 8, 8) * 1.4 + nz.at((x / EXT) * 20, (y / EXT) * 20, 20) * 0.5;
      return (
        0.055 *
        Math.pow(Math.abs(Math.sin(((x / EXT) * 30 + w * 1.6) * Math.PI)), 0.6) *
        smooth(-0.3, 0.4, nz.at((x / EXT) * 5, (y / EXT) * 5, 5))
      );
    });
    t.plates(14, 0.14, 0.03, 0.05);
    t.noise(0.04, 18, 4, 0.55);
  },
  /** Rounded cobbles in dark mud. */
  shore(t, r) {
    t.noise(0.05, 10, 4, 0.5);
    t.noise(0.01, 120, 2, 0.5);
    t.pits(r, 80, 0.5, 1.4, 0.2);
  }
};

export function microTile(kind, seed) {
  const nz = new Noise(seed),
    h = new Float32Array(N * N),
    r = stream(seed + 3);
  const each = (fn) => {
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) h[k] += fn(i * CELL, j * CELL, k);
  };
  const t = {
    nz,
    h,
    each,
    /** Rolling noise with whole-number frequencies, so it repeats. */
    noise(amp, freq, oct, gain) {
      for (let o = 0; o < oct && freq * 2 ** o <= 200; o++) {
        const f = freq * 2 ** o,
          a = amp * gain ** o;
        each((x, y) => a * nz.at((x / EXT) * f + o * 0.37, (y / EXT) * f, f));
      }
    },
    ridges(amp, freq, oct) {
      for (let o = 0; o < oct; o++) {
        const f = freq * 2 ** o,
          a = amp * 0.5 ** o;
        each((x, y) => {
          const v = 1 - Math.abs(nz.at((x / EXT) * f, (y / EXT) * f, f)) * 1.6;
          return v > 0 ? a * v * v * v : 0;
        });
      }
    },
    lumps(amp, freq, oct) {
      for (let o = 0; o < oct; o++) {
        const f = freq * 2 ** o,
          a = amp * 0.5 ** o;
        each((x, y) => {
          nz.cells((x / EXT) * f, (y / EXT) * f, 0.9, f);
          return a * (1 - smooth(0, 0.75, nz.f1));
        });
      }
    },
    /** Plates at slightly different heights with sunken joints. count: plates across the tile; drop: step between them. */
    plates(count, gap, drop, tilt, off = 0) {
      each((x, y) => {
        const u =
            (x / EXT) * count + nz.at((x / EXT) * count * 1.5 + off, (y / EXT) * count * 1.5, Math.round(count * 1.5)) * 0.22,
          v =
            (y / EXT) * count +
            nz.at((x / EXT) * count * 1.5, (y / EXT) * count * 1.5 + off + 7, Math.round(count * 1.5)) * 0.22;
        const b = nz.border(u, v, 0.95, count),
          id = nz.id,
          w = smooth(0.0, gap, b);
        return (
          w * (drop * (0.4 + id) + (nz.dx * (id - 0.5) + nz.dy * (0.5 - ((id * 7) % 1))) * tilt * 2) - (1 - w) * drop * 0.5
        );
      });
    },
    /** Small craters and dimples, wrapped at the edges. */
    pits(rnd, count, lo, hi, sharp) {
      for (let c = 0; c < count; c++) {
        const cx = rnd() * EXT,
          cy = rnd() * EXT,
          D = lo * (hi / lo) ** (rnd() ** 1.6),
          R = D / 2,
          age = rnd(),
          dep = D * mix(0.02, 0.13, age * age) * sharp,
          rim = dep * 0.24,
          reach = R * 2,
          i0 = Math.floor((cx - reach) / CELL),
          i1 = Math.ceil((cx + reach) / CELL),
          j0 = Math.floor((cy - reach) / CELL),
          j1 = Math.ceil((cy + reach) / CELL);
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const q = Math.hypot(i * CELL - cx, j * CELL - cy) / R;
            if (q > 2) continue;
            const k = ((j + N) % N) * N + ((i + N) % N),
              b = q * q;
            h[k] += q < 1 ? -dep * (1 - b) * (1 - 0.35 * b) + rim * b * b : (rim / (q * q * q)) * (1 - smooth(1.2, 2, q));
          }
      }
    }
  };
  kinds[kind](t, r);
  return { n: N, cell: CELL, h };
}
