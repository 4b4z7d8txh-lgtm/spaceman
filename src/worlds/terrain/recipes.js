// How each landing site is shaped. x is metres east, z metres south, and the ship lands at the origin.
// Masks: rock = bare rock or clean ice, tone = second colour of the ground, third = frost, salt, lava crust or dark sand.
// Sites marked "real" start from mission elevation models; the rest are simulations built from published descriptions.
import { Noise, smooth, mix, clamp, smin } from './noise.js';

/** Height below a cliff edge. s: metres beyond the edge. A steep face, then a slope of fallen rock, then the floor. */
function scarp(s, { face, steep = 1.9, talus = 0.62, drop }) {
  if (s <= 0) return 0;
  const w = face / steep;
  if (s < w) return -steep * s;
  return -smin(face + (s - w) * talus, drop, drop * 0.12);
}

/** Spurs and gullies that cut into a cliff. They wander, and fade out on the slope of fallen rock below. u: metres along the edge. */
function gullies(nz, u, s, oct) {
  const w = nz.at(u / 1900, s / 1500 + 3) * 0.6,
    fade = 1 - 0.86 * smooth(300, 1700, s);
  return (
    ((nz.ridge(u / 1080 + w, s / 4200, oct, 0.5) - 0.5) * smooth(0, 800, s) * 330 +
      (nz.ridge(u / 265 + w * 2.4, s / 1500 + 7, Math.max(0, oct - 2), 0.5) - 0.5) * smooth(0, 160, s) * 60) *
    fade
  );
}

/** Rolling ground every site shares: amplitude falls with wavelength like real plains. */
const roll = (f, nz, x, z, amp, wave, gain = 0.48) => amp * nz.fbm(x / wave, z / wave, f.oct(wave), gain);

export const RECIPES = {
  // ------------------------------------------------------------------ the Moon
  taurus: {
    // real
    micro: 'regolith',
    build(f, { seed, ground }) {
      const nz = new Noise(seed),
        o = f.oct(22, 1);
      f.each((x, z, k) => {
        const y = ground(x, z),
          n = nz.fbm(x / 900, z / 900, f.oct(900), 0.55);
        f.h[k] = y + (o ? 0.22 * nz.fbm(x / 22, z / 22, o, 0.52) : 0) + (f.cell > 4 ? 0 : 0.35 * nz.fbm(x / 90, z / 90, 3));
        // Bright, old highland rock on the massifs; a pale landslide at the foot of South Massif; dark volcanic dust on the valley floor.
        const slide = smooth(2700, 1500, Math.hypot((x + 5000) * 0.8, z - 700) + n * 700);
        f.tone[k] = clamp(smooth(25, 210, y + n * 60) * 0.95 + slide * 0.7 + nz.fbm(x / 160, z / 160, f.oct(160)) * 0.1);
        f.rock[k] = smooth(300, 1500, y) * smooth(0.1, 0.6, n) * 0.35;
      });
      f.craters({ seed, min: 2.2, max: 11, density: 0.75, fresh: 0.1 });
      if (f.cell > 20)
        f.craters({
          seed: seed + 9,
          min: 90,
          max: 700,
          density: 0.05,
          soften: 0.3,
          keep: (x, z) => Math.max(Math.abs(x), Math.abs(z)) > 7600
        });
    }
  },
  tranquility: {
    // real beyond 60 m, simulated below
    micro: 'regolith',
    build(f, { seed, ground }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        f.h[k] = ground(x, z) + roll(f, nz, x, z, 0.9, 120, 0.5);
        f.tone[k] = clamp(0.1 + 0.16 * nz.fbm(x / 420, z / 420, f.oct(420), 0.6));
      });
      f.craters({
        seed,
        min: 1.8,
        max: 260,
        density: 0.55,
        fresh: 0.09,
        clear: 14,
        keep: (x, z, D) => Math.hypot(x + 70, z + 90) > 9 + D * 0.7
      });
      f.crater(-8, -84, 33, { fresh: 0.62, nz, rays: 0 });
      f.crater(485, -45, 182, { fresh: 0.95, nz, rays: 1, rough: 0.08 }); // Little West and West craters
    }
  },

  // ------------------------------------------------------------------ Mars
  jezero: {
    // real
    micro: 'ripples',
    build(f, { seed, ground }) {
      const nz = new Noise(seed),
        o = f.oct(30, 1);
      f.each((x, z, k) => {
        const y = ground(x, z),
          e = f.cell * 1.5,
          sl = Math.hypot(ground(x + e, z) - ground(x - e, z), ground(x, z + e) - ground(x, z - e)) / (2 * e),
          n = nz.fbm(x / 340, z / 340, f.oct(340), 0.55),
          steep = smooth(0.16, 0.46, sl);
        // Layered delta rock weathers into small steps where the slope is steep.
        const bed = (y + n * 3) / 2.6,
          step = (Math.floor(bed) + smooth(0.25, 0.75, bed - Math.floor(bed)) - bed) * 2.6;
        f.h[k] = y + step * steep * 0.55 * f.sees(9) + (o ? 0.16 * nz.fbm(x / 30, z / 30, o, 0.5) * (1 + steep * 3) : 0);
        f.rock[k] = clamp(steep * 0.95 + smooth(0.3, 0.75, nz.fbm(x / 70 + 3, z / 70, f.oct(70), 0.6)) * 0.5);
        f.tone[k] = clamp(smooth(8, 46, y + n * 9) * 0.75 + n * 0.16 + 0.05);
        f.third[k] = clamp(smooth(0.05, 0.5, nz.fbm(x / 150 + 9, z / 150, f.oct(150), 0.55)) * (1 - steep) * smooth(24, 2, y));
      });
      f.craters({ seed, min: 3, max: 26, density: 0.05, fresh: 0.05, soften: 0.35, clear: 25 });
    }
  },
  olympus: {
    micro: 'regolith',
    build(f, { seed }) {
      const nz = new Noise(seed),
        cx = 9400,
        cz = 14200,
        R = Math.hypot(cx, cz) - 340;
      // Three of the nested pits: the wide one whose rim is a short walk away, and two that sank further inside it.
      const pits = [
        [cx, cz, R, 620, 1.75, 1480],
        [13400, 11800, 8600, 420, 1.6, 980],
        [1500, 19300, 7600, 260, 1.3, 520]
      ];
      f.each((x, z, k) => {
        let y = 0,
          first = 0,
          cliff = 0,
          slope = 0;
        const o = f.oct(1080);
        for (let i = 0; i < 3; i++) {
          const [px, pz, r, face, steep, drop] = pits[i],
            d = Math.hypot(x - px, z - pz);
          if (r - d < -2600) {
            if (!i) first = r - d;
            continue;
          }
          const u = Math.atan2(z - pz, x - px) * r + i * 9100;
          let q =
            r -
            d +
            nz.fbm(u / 5200, 3 + i, f.oct(5200), 0.5) * 420 * (i ? 1 : smooth(0, 2500, Math.hypot(x, z))) +
            nz.at(u / 700, 9 + i) * 60;
          q += gullies(nz, u, q, o);
          if (!i) first = q;
          y += scarp(q, { face, steep, talus: 0.58, drop });
          const ragged = nz.fbm(u / 420, q / 700, f.oct(420), 0.55) * 420;
          cliff = Math.max(cliff, smooth(6, 60, q) * smooth((face / steep) * 1.9 + 260, (face / steep) * 0.8, q + ragged));
          slope = Math.max(slope, smooth(0, 200, q) * smooth(drop * 2.0, drop * 1.4, q));
        }
        // Inside: flat floors of old lava with wrinkle ridges. Outside: overlapping flows and curved cracks along the rim.
        const s = first,
          floor = smooth(900, 3200, s) * (1 - slope),
          wr = nz.ridge(x / 5200, z / 5200, 4, 0.5);
        let h = y + floor * (Math.pow(wr, 4) * 80 + roll(f, nz, x, z, 16, 1500));
        const top = smooth(40, -60, s),
          u0 = Math.atan2(z - cz, x - cx) * R;
        h +=
          top *
          (roll(f, nz, x, z, 9, 900, 0.5) +
            5 * smooth(0.02, 0.14, nz.fbm(x / 740 + 5.4, z / 1700 + 0.4, f.oct(740), 0.5)) -
            5.5 * Math.exp(-(((s + 170 + nz.at(u0 / 260, 2) * 26) / 17) ** 2)) -
            8 * Math.exp(-(((s + 610 + nz.at(u0 / 420, 5) * 60) / 34) ** 2)) +
            (R - Math.hypot(x - cx, z - cz)) * -0.006);
        f.h[k] = h;
        f.rock[k] = clamp(
          cliff + top * smooth(0.25, 0.6, nz.fbm(x / 60, z / 60, f.oct(60), 0.6)) * 0.55 + floor * smooth(0.45, 0.85, wr) * 0.45
        );
        f.tone[k] = clamp(0.35 + 0.3 * nz.fbm(x / 1300, z / 1300, f.oct(1300), 0.55) + floor * 0.12 - slope * 0.15);
        f.third[k] = 0;
      });
      f.craters({
        seed,
        min: 3,
        max: 420,
        density: 0.035,
        fresh: 0.1,
        clear: 30,
        keep: (x, z) => {
          const s = R - Math.hypot(x - cx, z - cz);
          return s < -260 || s > 5200;
        }
      });
    }
  },
  stickney: {
    micro: 'regolith',
    bake: { blur: 0.4 },
    build(f, { seed }) {
      const nz = new Noise(seed),
        R = 4400,
        cx = -4330,
        cz = 300;
      f.each((x, z, k) => {
        const d = Math.hypot(x - cx, z - cz) / R,
          n = nz.fbm(x / 2600, z / 2600, f.oct(2600), 0.5);
        let y = n * 95 + roll(f, nz, x + 90, z, 9, 260, 0.52);
        y += d < 1 ? -1150 * (1 - d * d) * (1 - 0.35 * d * d) + 60 * d ** 6 : 60 / (d * d * d);
        // Grooves: long rows of shallow pits that cross the whole moon.
        for (const [an, off, w, dep, sp] of [
          [0.28, 420, 95, 17, 150],
          [0.28, 860, 70, 12, 120],
          [0.36, -240, 60, 9, 105],
          [0.2, 1500, 130, 22, 210]
        ]) {
          const c = Math.cos(an),
            s = Math.sin(an),
            p = x * c + z * s - off + nz.at(z / 900, off) * 40,
            q = -x * s + z * c,
            bead = 0.62 + 0.38 * Math.cos((q / sp) * 6.283 + nz.at(q / 400, off) * 3);
          y -= dep * bead * Math.exp(-((p / w) ** 2));
        }
        f.h[k] = y;
        f.tone[k] = clamp(smooth(1.5, 0.96, d + n * 0.12) * 0.8 + 0.1);
        f.rock[k] = smooth(0.35, 0.7, nz.fbm(x / 80, z / 80, f.oct(80), 0.6)) * 0.35;
      });
      f.craters({ seed, min: 2.4, max: 900, density: 0.62, fresh: 0.07, clear: 24 });
      f.craters({ seed: seed + 3, min: 900, max: 2400, density: 0.35, fresh: 0.05, keep: (x, z) => Math.hypot(x, z) > 2400 });
    }
  },
  swift: {
    micro: 'regolith',
    bake: { blur: 0.4 },
    build(f, { seed }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        const n = nz.fbm(x / 1900, z / 1900, f.oct(1900), 0.42);
        f.h[k] = n * 85 + roll(f, nz, x, z + 50, 4.5, 330, 0.42);
        f.tone[k] = clamp(0.12 + smooth(0.0, 0.7, n) * 0.6 + 0.2 * nz.fbm(x / 210, z / 640, f.oct(210), 0.55));
      });
      // Craters here are half buried: loose dust has slid into them and hidden all the small ones.
      f.craters({ seed, min: 14, max: 700, density: 0.3, fresh: 0.05, soften: 0.45, clear: 60 });
      f.craters({ seed: seed + 4, min: 2.4, max: 14, density: 0.1, soften: 0.5, clear: 12 });
      f.crater(-560, 90, 1000, { fresh: 0.6, nz, rough: 0.04, floor: 0.25 });
    }
  },

  // ------------------------------------------------------------------ inner planets
  caloris: {
    micro: 'regolith',
    build(f, { seed }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        const n = nz.fbm(x / 2600, z / 2600, f.oct(2600), 0.5);
        let y = n * 16 + roll(f, nz, x, z, 2.2, 150, 0.5),
          rock = 0;
        // Three long troughs where the lava plain was pulled apart: flat floors, straight walls.
        for (const [an, off, w, dep] of [
          [1.02, 640, 330, 150],
          [1.22, -1500, 420, 210],
          [0.86, 3400, 560, 260]
        ]) {
          const c = Math.cos(an),
            s = Math.sin(an),
            p = Math.abs(x * s + z * c - off + nz.fbm((x * c - z * s) / 2100, off, f.oct(2100), 0.45) * 90),
            wall = smooth(w + dep * 0.95, w, p);
          y -= dep * wall;
          rock = Math.max(rock, wall * (1 - wall) * 3.0);
        }
        f.h[k] = y;
        f.rock[k] = clamp(rock * 0.8);
        f.tone[k] = clamp(0.4 + 0.35 * n + 0.15 * nz.fbm(x / 210, z / 210, f.oct(210), 0.6));
      });
      f.craters({ seed, min: 2.2, max: 1500, density: 0.4, fresh: 0.1, clear: 26 });
      // Hollows: shallow, bright, flat-floored pits found only on Mercury.
      f.disc(-330, -300, 420, (x, z, k, d) => {
        const c = nz.border(x / 74 + nz.at(x / 46, z / 46) * 0.35, z / 74 + nz.at(x / 46 + 9, z / 46) * 0.35, 0.9),
          id = nz.id,
          on = id * 0.7 + 0.5 * smooth(420, 90, d) > 0.74 ? 1 : 0,
          pit = on * smooth(0.05, 0.13, c) * f.sees(20);
        f.h[k] -= 13 * pit;
        f.third[k] = Math.max(
          f.third[k],
          clamp(on * 0.8 + 0.3 * smooth(420, 160, d) * smooth(0.4, 0.8, id)) * smooth(420, 330, d)
        );
        f.rock[k] *= 1 - pit;
      });
    }
  },
  phoebe: {
    micro: 'slabs',
    bake: { ao: 0.9 },
    build(f, { seed }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        const n = nz.fbm(x / 3600, z / 3600, f.oct(3600), 0.5),
          r = Math.hypot(x, z);
        let y = n * 62 * smooth(200, 2600, r) + roll(f, nz, x, z, 5, 420, 0.5) + roll(f, nz, x, z, 0.5, 26, 0.5) * f.sees(12);
        // A low shield volcano to the north-east and folded highland on the southern skyline.
        const v = Math.hypot(x - 5200, z + 5600);
        y += 640 * Math.exp(-((v / 2700) ** 2)) - 130 * Math.exp(-((v / 520) ** 2));
        y += smooth(5200, 9500, z + n * 900) * (380 + 520 * nz.ridge(x / 2600, z / 5200, f.oct(2600), 0.52));
        const flow = smooth(0.0, 0.1, nz.at(x / 900 + 3, z / 1500)) * 4 * f.sees(30);
        f.h[k] = y + flow;
        f.rock[k] = clamp(0.4 + 0.55 * nz.fbm(x / 95, z / 95, f.oct(95), 0.55) + smooth(200, 700, y) * 0.5);
        f.tone[k] = clamp(0.35 + 0.4 * nz.fbm(x / 330 + 4, z / 330, f.oct(330), 0.6));
      });
    }
  },
  namib: {
    micro: 'sand',
    bake: { blur: 0.5 },
    build(f, { seed }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        // Dunes run roughly north to south: a long windward side, a sharp crest and a slip face at the angle sand can hold.
        const bend = 430 * nz.fbm(z / 2300, 1.5, Math.min(4, f.oct(2300)), 0.42) + 90 * nz.at(z / 420, 6),
          u = (x + bend + 610) / 1500,
          c = Math.floor(u),
          t = u - c,
          tall = 128 * (0.62 + 0.42 * nz.at(z / 1500 + c * 3.7, c * 5.1)) * (1 + 0.16 * nz.at(z / 380 + c, 2)),
          up = 0.34,
          down = tall / 0.6 / 1500;
        let y =
          t < up
            ? tall * Math.pow(smooth(0, up * 1.25, t) / smooth(0, up * 1.25, up), 1.15)
            : t < up + down
              ? tall * (1 - (t - up) / down)
              : 0;
        const lee = t >= up && t < up + down ? 1 : 0,
          r = Math.hypot(x, z);
        // Smaller dunes ride on the big ones.
        const p = (z / 88 + nz.fbm(x / 260, z / 260, 3, 0.5) * 1.3 + x / 330) % 1,
          q = p < 0 ? p + 1 : p,
          small = (q < 0.76 ? smooth(0, 0.76, q) : (1 - q) / 0.24) * 3.1 * f.sees(60);
        y += small * (1 - lee) * smooth(0, 10, y + 6) * (0.35 + 0.65 * smooth(6, 60, y));
        y += 2.4 + 0.004 * (x + 400) + roll(f, nz, x, z, 0.7, 160, 0.5);
        const shore = -430 + 120 * nz.fbm(z / 900, 4, Math.min(5, f.oct(900)), 0.5),
          s = x - shore; // the Atlantic lies to the west
        y = s < 260 ? smin(y, 0.03 * s + Math.max(0, s - 60) * 0.55, 6) : y;
        if (s < 0) y = Math.max(-26, s * 0.05);
        y = mix(y, 5.4, smooth(120, 40, r));
        // The wreck of the Eduard Bohlen: sand fills the hull and drifts against its windward side.
        const wx = x - 112,
          wz = z + 82,
          al = -0.53 * wx - 0.848 * wz,
          ac = -0.848 * wx + 0.53 * wz,
          d = Math.hypot(Math.max(0, Math.abs(al) - 36) * 0.7, ac) - 6.2;
        if (d < 46) {
          y = mix(y, 4.6 + 0.35 * nz.at(al / 9, ac / 7), smooth(46, 8, d));
          y += d < 0 ? 1.45 : ac > 0 ? Math.exp(-d / 4.2) : 0.6 * Math.exp(-d / 2.6);
        }
        f.h[k] = y;
        f.tone[k] = clamp(0.35 + smooth(4, 110, y) * 0.5 + 0.2 * nz.fbm(x / 700, z / 700, f.oct(700), 0.5));
        f.third[k] = smooth(26, 4, s) * smooth(-40, -4, s) * 0.95;
        f.rock[k] = 0;
      });
    }
  },

  // ------------------------------------------------------------------ moons of Jupiter
  loki: {
    micro: 'lava',
    build(f, { seed }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        const n = nz.fbm(x / 1900, z / 1900, f.oct(1900), 0.5),
          r = Math.hypot(x, z),
          shore = -250 + 190 * nz.fbm(x / 1100, 2, f.oct(1100), 0.52) * smooth(60, 700, r),
          s = z - shore + 46 * nz.fbm(x / 210 + 4, z / 210, f.oct(210), 0.55) * smooth(700, 60, Math.abs(z - shore)),
          wall = z - 1150 - 260 * nz.fbm(x / 1700, 7, f.oct(1700), 0.5);
        // Lava lake to the north, its old floor underfoot, and the wall of the great crater to the south.
        let y = 2.2 + 0.012 * s + roll(f, nz, x, z, 1.7, 160, 0.52);
        y = s < 26 ? smin(y, s * 0.16, 1.5) : y;
        if (s < 0) y = Math.max(-9, s * 0.22);
        y +=
          (140 + scarp(-wall + 40, { face: 60, steep: 1.6, talus: 0.7, drop: 140 }) + smooth(0, 900, wall) * (18 * n + 12)) *
          smooth(-400, -120, wall);
        // Mountains on Io are single blocks of crust pushed up and tilted, far taller than Everest.
        for (const [mx, mz, w, l, hgt, an] of [
          [9200, 5200, 3000, 4700, 5600, 0.5],
          [-9400, 7600, 3300, 3900, 4300, -0.7],
          [3400, 13200, 2300, 5200, 3700, 1.3]
        ]) {
          const c = Math.cos(an),
            q = Math.sin(an),
            a = (x - mx) * c + (z - mz) * q,
            b = -(x - mx) * q + (z - mz) * c,
            e = Math.max(Math.abs(a) / w, Math.abs(b) / l) + nz.fbm(x / 2300, z / 2300, f.oct(2300), 0.5) * 0.2;
          if (e < 1.5)
            y +=
              hgt *
              smooth(1.15, 0.4, e) *
              (0.72 + (0.4 * a) / w) *
              (0.85 + 0.35 * nz.ridge(x / 1500, z / 1500, f.oct(1500), 0.5));
        }
        f.h[k] = y;
        const hot = smooth(140, 0, s + n * 60);
        f.tone[k] = clamp(
          0.4 + 0.5 * n + 0.42 * nz.fbm(x / 150, z / 150 + 6, f.oct(150), 0.6) + hot * 0.9 - smooth(200, 900, s) * 0.12
        );
        f.rock[k] = clamp(hot * 0.85 + smooth(160, 600, y) * 0.55);
        f.third[k] = clamp(
          smooth(-0.05, 0.42, nz.fbm(x / 420 + 8, z / 420, f.oct(420), 0.6)) * smooth(90, 380, s) + smooth(900, 2600, y) * 0.5
        );
      });
    }
  },
  conamara: {
    micro: 'ice',
    build(f, { seed }) {
      const nz = new Noise(seed),
        rz = new Noise(seed + 7);
      f.each((x, z, k) => {
        // The crust broke into rafts that drifted, turned and froze again in rough slush.
        const wx = x / 1500 + 0.31 + nz.fbm(x / 1100, z / 1100, f.oct(1100), 0.5) * 0.13,
          wz = z / 1500 + 0.27 + nz.fbm(x / 1100 + 9, z / 1100, f.oct(1100), 0.5) * 0.13,
          b = nz.border(wx, wz, 0.95) * 1500,
          id = nz.id,
          px = nz.dx,
          pz = nz.dy,
          raft = id > 0.36 ? smooth(70, 112, b) : 0;
        const a = id * 40,
          c = Math.cos(a),
          s = Math.sin(a),
          g = (x * c + z * s) / 210 + rz.at(x / 1500, z / 1500) * 0.8,
          ridge = Math.pow(1 - Math.abs((g - Math.floor(g)) * 2 - 1), 1.7),
          g2 = (x * s - z * c) / 540 + id * 5,
          r2 = Math.exp(-(((g2 - Math.floor(g2) - 0.5) * 11) ** 2)) + Math.exp(-(((g2 - Math.floor(g2) - 0.34) * 11) ** 2));
        const slush = nz.billow(x / 95, z / 95, f.oct(95), 0.55) * 14 + nz.fbm(x / 400, z / 400, f.oct(400), 0.5) * 9,
          deck =
            46 +
            id * 56 +
            (px * (id - 0.5) + pz * (0.7 - id)) * 95 +
            ridge * 7 +
            r2 * 13 +
            rz.fbm(x / 120, z / 120, f.oct(120), 0.5) * 1.6;
        const calm = smooth(90, 34, Math.hypot(x, z));
        f.h[k] = mix(mix(slush, deck, raft), 7, calm * (1 - raft));
        const edge = raft * (1 - raft) * 4;
        f.rock[k] = clamp(edge * 0.9 + 0.12);
        f.third[k] = clamp(
          (1 - raft) * (0.45 + 0.6 * nz.fbm(x / 240, z / 240, f.oct(240), 0.6)) + raft * (1 - ridge) * 0.32 + r2 * raft * 0.5
        );
        f.tone[k] = clamp(0.4 + 0.35 * rz.fbm(x / 800, z / 800, f.oct(800), 0.5) + edge * 0.4);
      });
      f.craters({ seed, min: 4, max: 70, density: 0.012, fresh: 0.35, clear: 40 });
    }
  },
  uruk: {
    micro: 'ice',
    build(f, { seed }) {
      const nz = new Noise(seed);
      const tooth = (p) => {
        const q = p - Math.floor(p);
        return q < 0.62 ? q / 0.62 : (1 - q) / 0.38;
      }; // tilted fault blocks: one side steeper
      f.each((x, z, k) => {
        const w = nz.fbm(x / 5200, z / 5200, 3, 0.45) * 900,
          band = smooth(-260, 260, x * 0.5 - z * 0.86 + 2300 + nz.at(x / 2600, z / 2600) * 700),
          g = (an, wave, ph) => {
            const p = (x * Math.cos(an) + z * Math.sin(an) + w * 0.5) / wave + ph;
            return tooth(p);
          };
        const A = g(0.62, 940, 0.42) * 118 + g(0.6, 372, 0.2) * 40 + g(0.64, 150, 0.6) * 11 * f.sees(80),
          B = g(2.05, 1300, 0.1) * 150 + g(2.08, 460, 0.5) * 46 + g(2.02, 170, 0.3) * 12 * f.sees(80),
          ridge = mix(B, A, band),
          y = ridge + roll(f, nz, x, z, 9, 300, 0.52);
        f.h[k] = y;
        f.tone[k] = clamp(smooth(95, 15, ridge) * 0.85 + 0.2 * nz.fbm(x / 420, z / 420, f.oct(420), 0.6));
        f.third[k] = clamp(smooth(80, 150, ridge + nz.fbm(x / 130, z / 130, f.oct(130), 0.6) * 30) * 0.9);
        f.rock[k] = clamp(0.2 + 0.4 * nz.fbm(x / 90, z / 90, f.oct(90), 0.6));
      });
      f.level_(0, 0, 26, 60);
      f.craters({ seed, min: 3, max: 900, density: 0.12, fresh: 0.16, clear: 34 });
      f.crater(1240, -980, 760, { fresh: 1, nz, rays: 1.5, peak: 0.25 });
    }
  },
  valhalla: {
    micro: 'frost',
    build(f, { seed }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        const n = nz.fbm(x / 2300, z / 2300, f.oct(2300), 0.5);
        let y = n * 46 + roll(f, nz, x, z, 5, 210, 0.5),
          th = 0;
        const R = Math.hypot(x + 21000, z - 9000);
        // Rings of the Valhalla impact: long scarps, each a frozen ripple.
        const p = (R - 23300 + nz.fbm(x / 3000, z / 3000, 4, 0.5) * 900) / 3900,
          q = p - Math.floor(p);
        y += 190 * (q < 0.12 ? q / 0.12 : 1 - (q - 0.12) / 0.88) - 90;
        th = smooth(0.0, 0.08, q) * smooth(0.22, 0.12, q);
        // Knobs: what is left of crater rims after their ice turned to gas. Frost stays on the cold tops, dark dust slides down.
        const kn = 230,
          d = nz.cells(x / kn + nz.at(x / 190, z / 190) * 0.25, z / kn, 0.95),
          id = nz.id,
          big = id > 0.45 ? 1 : 0,
          cone = big * smooth(0.36 + id * 0.1, 0.02, d) ** 1.35 * (26 + 74 * id * id) * smooth(60, 160, Math.hypot(x, z));
        y += cone;
        f.h[k] = y;
        f.third[k] = clamp(smooth(20, 46, cone + nz.fbm(x / 40, z / 40, f.oct(40), 0.6) * 12) + th * 0.75);
        f.tone[k] = clamp(0.35 + 0.4 * n);
        f.rock[k] = clamp(smooth(8, 26, cone) * 0.5 + th * 0.4);
      });
      f.craters({ seed, min: 2.6, max: 1300, density: 0.3, fresh: 0.05, soften: 0.25, clear: 26 });
    }
  },

  // ------------------------------------------------------------------ moons of Saturn
  ligeia: {
    micro: 'shore',
    bake: { ao: 0.9 },
    build(f, { seed }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        const r = Math.hypot(x, z),
          wx = x + nz.fbm(x / 1500, z / 1500, f.oct(1500), 0.5) * 420,
          wz = z + nz.fbm(x / 1500 + 7, z / 1500, f.oct(1500), 0.5) * 420,
          ridge = nz.ridge(wx / 3100, wz / 3100, f.oct(3100), 0.5);
        // River valleys flooded by a methane sea, so the coast is all inlets and headlands.
        let y = (ridge - 0.44) * 260 + (z + 420) * 0.034 * smooth(9000, 1500, r) - smooth(-1300, -5200, z + x * 0.25) * 190;
        y += smooth(3000, 12000, z) * 240 * ridge;
        const river = Math.abs(x - 330 - 190 * nz.fbm(z / 700, 5, 4, 0.5));
        y = mix(
          mix(
            y,
            (z + 150 + 120 * nz.fbm(x / 230, z / 420 + 2, f.oct(230), 0.5)) * 0.024,
            smooth(1700, 420, r + 260 * nz.fbm(x / 700, z / 700 + 5, 3, 0.5))
          ),
          Math.min(y, (z + 190) * 0.012 - 1.4),
          smooth(46, 16, river) * smooth(-230, -60, z) * smooth(2600, 1500, z)
        );
        y += roll(f, nz, x, z, 0.7, 60, 0.5) * smooth(-2, 6, y);
        f.h[k] = y < -40 ? -40 : y;
        f.tone[k] = clamp(0.4 + 0.5 * nz.fbm(x / 520, z / 520, f.oct(520), 0.55));
        f.rock[k] = clamp(smooth(22, 90, y) * 0.6 + smooth(0.3, 0.7, nz.fbm(x / 60, z / 60, f.oct(60), 0.6)) * 0.4);
        f.third[k] = clamp(smooth(2.6, 0.2, y) + smooth(44, 14, river) * 0.8);
      });
    }
  },
  baghdad: {
    micro: 'snow',
    build(f, { seed }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        const line = 420 * nz.fbm(x / 5200, 3, Math.min(4, f.oct(5200)), 0.4) - 420 * nz.fbm(0, 3, 4, 0.4),
          s = z + 470 - line,
          a = Math.abs(s),
          n = nz.fbm(x / 1200, z / 1200, f.oct(1200), 0.5);
        // A tiger stripe: two ridges with a trench between them, and at the bottom the crack where the jets rise.
        let y = 96 * Math.exp(-(((a - 640) / 250) ** 2)) - 205 * Math.exp(-((a / 330) ** 2)) + n * 24;
        const f2 = nz.at(x / 60, z / 60) * 5;
        y -= 120 * smooth(26, 7, a + f2) * f.sees(20);
        for (const [an, off, w] of [
          [0.9, 760, 22],
          [-0.7, 1500, 30],
          [1.25, -1900, 26],
          [2.4, 2600, 40]
        ]) {
          const p = x * Math.cos(an) + z * Math.sin(an) - off + nz.at(x / 500, z / 500 + off) * 60;
          y += 13 * Math.exp(-(((Math.abs(p) - w * 1.7) / w) ** 2)) - 15 * Math.exp(-((p / w) ** 2));
        }
        const flute = nz.ridge(x / 130, z / 620, f.oct(130), 0.5);
        y += (flute - 0.5) * 11 * smooth(620, 300, a) * smooth(30, 120, a);
        y += smooth(900, 2300, a) * (nz.ridge(x / 700, z / 360, f.oct(360), 0.5) - 0.5) * 46;
        f.h[k] = y;
        f.third[k] = clamp(
          smooth(170, 20, a + nz.at(x / 90, z / 90) * 40) + smooth(0.72, 0.95, flute) * smooth(620, 200, a) * 0.6
        );
        f.tone[k] = clamp(0.4 + 0.4 * n);
        f.rock[k] = clamp(smooth(120, 30, a) * 0.7);
      });
      f.level_(0, 0, 18, 46);
    }
  },

  // ------------------------------------------------------------------ moons of Uranus and Neptune, Pluto and Charon
  messina: {
    micro: 'ice',
    build(f, { seed }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        const an = 0.5,
          u = x * Math.cos(an) + z * Math.sin(an),
          v = -x * Math.sin(an) + z * Math.cos(an),
          wob =
            nz.fbm(u / 6200, 2, f.oct(6200), 0.5) * 620 * smooth(200, 3500, Math.hypot(x, z)) +
            nz.fbm(u / 700, 8, f.oct(700), 0.5) * 60;
        let s = -v - 330 + wob,
          y = 0,
          face = 0;
        // Steps down into the canyon, where Titania froze, swelled and split.
        for (const [at, face0, drop] of [
          [0, 260, 620],
          [3300, 190, 520],
          [6100, 240, 760]
        ]) {
          const q = s - at + gullies(nz, u + at, s - at, f.oct(620)) * 0.8;
          y += scarp(q, { face: face0, steep: 1.7, talus: 0.6, drop });
          face = Math.max(face, smooth(6, 40, q) * smooth(face0 / 1.2, face0 / 2.6, q));
        }
        const far = s - 21000 - wob * 2;
        y += smooth(0, 2600, far) * 1750;
        f.h[k] = y + roll(f, nz, x, z, 22, 1700, 0.5) + roll(f, nz, x, z, 2, 90, 0.5) * f.sees(40);
        f.rock[k] = clamp(face + smooth(0.4, 0.7, nz.fbm(x / 80, z / 80, f.oct(80), 0.6)) * 0.3);
        f.tone[k] = clamp(0.35 + 0.4 * nz.fbm(x / 1500, z / 1500, f.oct(1500), 0.55));
        f.third[k] = clamp(face * 0.75 + smooth(0, 1500, far) * 0.4);
      });
      f.craters({
        seed,
        min: 2.6,
        max: 2600,
        density: 0.22,
        fresh: 0.12,
        clear: 28,
        keep: (x, z, D) => {
          const v = -x * Math.sin(0.5) + z * Math.cos(0.5);
          return v > -330 + D * 0.7 || -v > 9400;
        }
      });
    }
  },
  verona: {
    micro: 'ice',
    build(f, { seed }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        const u = z,
          r = Math.hypot(x, z),
          wob =
            nz.fbm(u / 9000, 4, f.oct(9000), 0.45) * 1500 * smooth(300, 5000, r) + nz.fbm(u / 820, 6, f.oct(820), 0.52) * 90;
        let s = -x - 300 + wob;
        // Verona Rupes: the tallest known cliff. The edge is close; the bottom is some ten kilometres down.
        const q = s + gullies(nz, u, s, f.oct(620)) * 1.7 * smooth(0, 1200, s),
          y = scarp(q, { face: 5200, steep: 2.5, talus: 1.15, drop: 9800 }),
          face = smooth(4, 60, q) * smooth(3900, 2400, q),
          floor = smooth(-9000, -9700, y);
        let h = y;
        // Above: the parallel ridges of Miranda's patchwork surface.
        const g = (x * 0.35 + z * 0.94 + nz.at(x / 1900, z / 1900) * 500) / 760,
          t = g - Math.floor(g);
        h +=
          smooth(20, -260, s) *
            (110 * Math.pow(1 - Math.abs(t * 2 - 1), 1.4) * smooth(260, 1500, r) + roll(f, nz, x, z, 12, 700, 0.5)) +
          floor * roll(f, nz, x, z, 240, 5200, 0.5);
        const streak = nz.fbm(u / 130, y / 2600, f.oct(130), 0.55);
        f.h[k] = h + face * streak * 42 * smooth(0, 500, q);
        f.rock[k] = clamp(face * 0.95 + smooth(0.4, 0.7, nz.fbm(x / 80, z / 80, f.oct(80), 0.6)) * 0.3);
        f.third[k] = clamp(face * smooth(0.0, 0.5, streak) * 0.95);
        f.tone[k] = clamp(0.35 + 0.4 * nz.fbm(x / 1100, z / 1100, f.oct(1100), 0.55));
      });
      f.level_(0, 0, 24, 60);
      f.craters({
        seed,
        min: 2.6,
        max: 1700,
        density: 0.2,
        fresh: 0.12,
        clear: 30,
        keep: (x, z, D) => x > -300 + D * 0.7 || x < -11500
      });
    }
  },
  cap: {
    micro: 'frost',
    build(f, { seed }) {
      const nz = new Noise(seed),
        vents = [
          [300, -330, 1],
          [-760, -1050, 0.9],
          [1650, -900, 1.2],
          [-2300, 700, 1.1],
          [3900, -3300, 1.6],
          [-4600, -4200, 1.8]
        ];
      f.each((x, z, k) => {
        const n = nz.fbm(x / 2100, z / 2100, f.oct(2100), 0.48),
          pit = nz.border(x / 640 + nz.at(x / 500, z / 500) * 0.3, z / 640, 0.9);
        let y =
          n * 34 +
          roll(f, nz, x, z, 2.4, 130, 0.5) +
          15 * smooth(0.0, 0.32, pit) +
          smooth(4200, 11000, Math.hypot(x, z)) * 210 * nz.billow(x / 2600, z / 2600, f.oct(2600), 0.45);
        let dark = 0;
        for (const [vx, vz, s] of vents) {
          const dx = x - vx,
            dz = z - vz,
            d = Math.hypot(dx, dz);
          y -= 7 * s * Math.exp(-((d / (15 * s)) ** 2)) * f.sees(20);
          y += 5 * s * Math.exp(-(((d - 34 * s) / (17 * s)) ** 2)) * f.sees(20);
          const a = dx * 0.83 - dz * 0.56,
            b = dx * 0.56 + dz * 0.83,
            w = 26 * s + Math.max(0, a) * 0.26;
          dark = Math.max(
            dark,
            smooth(1.2, 0.15, Math.abs(b) / w + nz.fbm(x / 150, z / 150, f.oct(150), 0.6) * 0.34) *
              smooth(-55 * s, 20, a) *
              smooth(1500 * s, 180 * s, a)
          );
        } // soot carried downwind
        f.h[k] = y;
        f.third[k] = clamp(dark);
        f.tone[k] = clamp(0.42 + 0.55 * nz.fbm(x / 900 + 3, z / 900, f.oct(900), 0.55));
        f.rock[k] = clamp(smooth(0.35, 0.7, nz.fbm(x / 70, z / 70, f.oct(70), 0.6)) * 0.4);
      });
      f.craters({ seed, min: 4, max: 200, density: 0.012, fresh: 0.2, clear: 40 });
    }
  },
  sputnik: {
    micro: 'frost',
    build(f, { seed }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        const r = Math.hypot(x, z),
          shore = -2300 + 800 * nz.fbm(z / 3800, 2, f.oct(3800), 0.5),
          s = shore - x + 0.22 * z,
          b = nz.border(x / 1650 + 0.27 + nz.at(x / 1500, z / 1500) * 0.16, z / 1650 + 0.3, 0.85) * 1650;
        // Nitrogen ice turns over like slow porridge. Each cell is a low dome with a trough around it.
        let y = 24 * smooth(0, 620, b) - 15 * Math.exp(-((b / 34) ** 2)) + roll(f, nz, x, z, 2.2, 170, 0.45);
        const pits = nz.cells(x / 96 + nz.at(x / 230, z / 230) * 0.4, z / 62, 0.95),
          field = smooth(0.02, 0.32, nz.fbm(x / 1100 + 5, z / 1100, 3, 0.5)) * smooth(130, 330, r);
        y -= 9 * smooth(0.46, 0.12, pits) * field * f.sees(26);
        // The shore: blocks of water ice as big as the Rockies, adrift on softer ice.
        const m = smooth(-200, 1500, s),
          wx = x / 4300 + 0.2 + nz.fbm(x / 2900, z / 2900, f.oct(2900), 0.5) * 0.16,
          wz = z / 4300 + nz.fbm(x / 2900 + 4, z / 2900, f.oct(2900), 0.5) * 0.16,
          e = nz.border(wx, wz, 0.9) * 4300,
          id = nz.id,
          tilt = (nz.dx * (id - 0.5) + nz.dy * (0.5 - ((id * 3) % 1))) * 900;
        const edge = clamp((e + nz.fbm(x / 640, z / 640, f.oct(640), 0.5) * 260) / 1350),
          block = id > 0.16 ? Math.pow(edge, 0.86) : 0,
          rough = nz.ridge(x / 1500, z / 1500, f.oct(1500), 0.46),
          top = Math.max(0, block * (700 + 1150 * id + tilt) * (0.8 + 0.36 * rough));
        y += m * top;
        f.h[k] = y;
        f.rock[k] = clamp(m * smooth(120, 420, top) * 0.95);
        f.tone[k] = clamp(
          0.35 +
            0.35 * nz.fbm(x / 900, z / 900, f.oct(900), 0.5) +
            m * smooth(260, 0, top) * 0.6 +
            Math.exp(-((b / 26) ** 2)) * (1 - m) * 0.6
        );
        f.third[k] = clamp(m * smooth(900, 1700, top + rough * 500) + field * smooth(0.4, 0.1, pits) * 0.5);
      });
      f.level_(0, 0, 22, 60);
    }
  },
  serenity: {
    micro: 'ice',
    build(f, { seed }) {
      const nz = new Noise(seed);
      f.each((x, z, k) => {
        const u = x * 0.94 - z * 0.34,
          v = x * 0.34 + z * 0.94,
          r = Math.hypot(x, z),
          wob = nz.fbm(u / 7400, 1, f.oct(7400), 0.5) * 900 * smooth(200, 4200, r) + nz.fbm(u / 760, 5, f.oct(760), 0.5) * 70;
        let s = v - 360 + wob,
          y = 0,
          face = 0;
        for (const [at, face0, drop] of [
          [0, 480, 1500],
          [4300, 420, 1900]
        ]) {
          const q = s - at + gullies(nz, u + at * 3, s - at, f.oct(620)) * 1.2;
          y += scarp(q, { face: face0, steep: 2.0, talus: 0.64, drop });
          face = Math.max(face, smooth(6, 50, q) * smooth(face0 / 1.4, face0 / 3, q));
        }
        // Landslides spill across the canyon floor; the far wall stands 25 km away.
        const floor = smooth(-2900, -3350, y);
        y += floor * 190 * smooth(0.25, 0.7, nz.fbm(u / 2600, s / 5200, f.oct(2600), 0.5));
        const far = s - 22500 + wob * 1.5;
        y += smooth(0, 3800, far + (nz.ridge(u / 900, far / 4000, f.oct(900), 0.5) - 0.5) * 900) * 3300;
        f.h[k] = y + roll(f, nz, x, z, 26, 2100, 0.5) + roll(f, nz, x, z, 2, 90, 0.5) * f.sees(40);
        f.rock[k] = clamp(face + smooth(0.4, 0.7, nz.fbm(x / 80, z / 80, f.oct(80), 0.6)) * 0.3);
        f.tone[k] = clamp(0.35 + 0.45 * nz.fbm(x / 1700, z / 1700, f.oct(1700), 0.55));
        f.third[k] = clamp(face * 0.6);
      });
      f.craters({
        seed,
        min: 2.6,
        max: 2200,
        density: 0.16,
        fresh: 0.12,
        clear: 28,
        keep: (x, z, D) => {
          const v = x * 0.34 + z * 0.94;
          return v < 360 - D * 0.7 || v > 9000;
        }
      });
    }
  }
};
