// The Eduard Bohlen, a cargo ship that ran aground in fog in 1909 and now lies in the dunes of the Skeleton Coast.
// The hull is a pair of curved plates whose holes and torn edges come from one mask, with frames, boilers and
// engine showing through. Metres. The bow points along +Z, the open side is +X, and y = 0 is the level of the sand inside.
import * as THREE from 'three';
import { Kit, canvas, canvasTexture, normalCanvas, seeded } from './kit.js';

const LEN = 92,
  BEAM = 6.3,
  KEEL = -4.2,
  SPAN = 15; // half width, lowest point, height covered by the mask
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
  ss = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  },
  mix = (a, b, t) => a + (b - a) * t;

/** Smooth noise that repeats every px by py cells. */
function lattice(seed) {
  const r = seeded(seed),
    T = Float32Array.from({ length: 4096 }, () => r()),
    at = (x, y) => T[(x * 73 + y * 179) & 4095];
  return (x, y, px = 4096, py = 4096) => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      u = x - xi,
      v = y - yi,
      su = u * u * (3 - 2 * u),
      sv = v * v * (3 - 2 * v),
      x0 = ((xi % px) + px) % px,
      x1 = (x0 + 1) % px,
      y0 = ((yi % py) + py) % py,
      y1 = (y0 + 1) % py;
    return mix(mix(at(x0, y0), at(x1, y0), su), mix(at(x0, y1), at(x1, y1), su), sv);
  };
}
const fbm = (n, x, y, oct, px, py) => {
  let s = 0,
    a = 0.5,
    t = 0;
  for (let i = 0; i < oct; i++) {
    s += a * n(x, y, px && px << i, py && py << i);
    t += a;
    a *= 0.5;
    x *= 2;
    y *= 2;
  }
  return s / t;
};

/** Rusted plating, 16 by 8 metres: overlapping strakes, butt joints, rivets, flaking scale and runs. */
function plating() {
  const W = 1024,
    H = 512,
    n = lattice(41),
    height = new Float32Array(W * H),
    scale = new Float32Array(W * H);
  const face = canvas(W, H, (g) => {
    const img = g.createImageData(W, H),
      d = img.data;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const u = x / W,
          v = y / H,
          row = Math.floor(v * 5),
          lap = (v * 5) % 1,
          but = (u * 3 + row * 0.37) % 1,
          seam = Math.min(lap, 1 - lap) * 1.6,
          joint = Math.min(but, 1 - but) * 5.33;
        const big = fbm(n, u * 6, v * 3, 4, 6, 3),
          mid = fbm(n, u * 22 + 9, v * 11, 3, 22, 11),
          fine = n(u * 190, v * 95, 190, 95),
          run = fbm(n, u * 90, v * 3 + big * 1.4, 2, 90, 3),
          flake = ss(0.5, 0.545, mid * 0.7 + big * 0.3);
        const rivet = Math.min(seam, joint) < 0.1 && Math.min(seam, joint) > 0.03 && (seam < joint ? x : y) % 7 < 3 ? 1 : 0;
        const h =
          0.5 +
          flake * 0.13 +
          (fine - 0.5) * 0.1 +
          (mid - 0.5) * 0.16 +
          (lap < 0.02 ? -0.28 : 0.1 * (1 - lap)) +
          (joint < 0.03 ? -0.25 : 0) +
          rivet * 0.16;
        height[y * W + x] = clamp(h);
        // Dark scale, red-brown rust, bright orange where it is fresh, and pale salt and sand low down.
        let c = [mix(44, 104, big), mix(27, 58, big), mix(20, 36, big)];
        const o = ss(0.5, 0.72, mid) * (1 - flake * 0.4),
          s = ss(0.62, 0.86, run) * 0.55,
          k = 0.72 + fine * 0.5;
        c = [mix(c[0], 158, o * 0.75), mix(c[1], 88, o * 0.75), mix(c[2], 46, o * 0.75)];
        c = [mix(c[0], 172, s * 0.5), mix(c[1], 122, s * 0.5), mix(c[2], 82, s * 0.5)];
        const dark = lap < 0.03 || joint < 0.04 ? 0.5 : 1,
          i = (y * W + x) * 4;
        d[i] = c[0] * k * dark;
        d[i + 1] = c[1] * k * dark;
        d[i + 2] = c[2] * k * dark;
        d[i + 3] = 255;
        scale[y * W + x] = flake;
      }
    g.putImageData(img, 0, 0);
  });
  const bump = canvas(W, H, (g) => {
    const img = g.createImageData(W, H);
    for (let i = 0; i < W * H; i++) {
      const v = height[i] * 255;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
  return {
    map: canvasTexture(face, { repeat: [1 / 16, 1 / 8] }),
    normalMap: canvasTexture(normalCanvas(bump, 3.4), { srgb: false, repeat: [1 / 16, 1 / 8] })
  };
}

// Lines of the ship. t runs from the stern (0) to the bow (1).
const halfBeam = (t) =>
  BEAM * (t < 0.12 ? Math.sqrt(1 - (1 - t / 0.12) ** 2) * 0.96 + 0.04 : t > 0.7 ? 1 - ((t - 0.7) / 0.3) ** 2.1 : 1);
const deck = (t) => 4.3 + 1.7 * (2 * t - 0.92) ** 2,
  rail = (t) => deck(t) + 1.0 + 2.2 * ss(0.868, 0.872, t) + 1.9 * ss(0.142, 0.138, t);
const flare = (t) => 0.1 + 0.5 * ss(0.72, 1, t) + 0.42 * ss(0.16, 0, t);
const breadth = (t, y) => halfBeam(t) * (1 - flare(t) * (1 - clamp((y - KEEL) / (rail(t) - KEEL))) ** 1.6);

/** Where plating is left: white is steel, black is air. */
function decay(side) {
  const W = 2048,
    H = 334,
    n = lattice(side > 0 ? 7 : 19),
    n2 = lattice(side > 0 ? 71 : 57),
    r = seeded(side > 0 ? 5 : 8),
    lost = Array.from({ length: 40 * 12 }, () => r());
  return canvasTexture(
    canvas(W, H, (g) => {
      const img = g.createImageData(W, H),
        d = img.data;
      for (let py = 0; py < H; py++)
        for (let px = 0; px < W; px++) {
          const u = (px / W) * LEN,
            y = KEEL + (1 - py / H) * SPAN,
            t = u / LEN,
            mid = ss(0.14, 0.24, t) * ss(0.86, 0.72, t),
            top = rail(t);
          const a = fbm(n, u * 0.16, 3, 3),
            b = fbm(n, u * 1.3, y * 0.4, 3),
            wx = u + (n2(u * 1.7, y * 1.7) - 0.5) * 0.9,
            wy = y + (n2(u * 1.7 + 40, y * 1.7) - 0.5) * 0.7;
          // The upper edge is eaten away most amidships.
          const edge = top - mid * (0.3 + 2.7 * ss(0.45, 0.8, a)) - (b - 0.25) * (0.5 + 1.1 * mid);
          let s = (edge - y) * 1.6;
          // Whole plates drop out between the frames; sand and salt air thin the rest until it looks like lace.
          const cx = Math.floor(wx / 2.35),
            cy = Math.floor((wy - KEEL) / 1.45),
            gone = lost[(cx % 40) * 12 + Math.min(cy, 11)] < (0.035 + 0.085 * mid) * ss(-1.2, 1.5, y);
          if (gone) {
            const fx = Math.abs(((wx / 2.35) % 1) - 0.5) * 2,
              fy = Math.abs((((wy - KEEL) / 1.45) % 1) - 0.5) * 2;
            s = Math.min(s, (Math.max(fx, fy) - 0.88) * 3);
          }
          const lace = fbm(n2, u * 0.85, y * 1.1, 4);
          s = Math.min(s, (0.73 - 0.055 * mid - lace) * 9);
          const foot = ss(1.3, -0.2, y) * ss(-2.4, -1.0, y);
          s = Math.min(s, (0.76 - 0.11 * foot - fbm(n, u * 1.9, y * 0.7 + 8, 3)) * 8);
          // One broad breach amidships, where a person can walk in.
          if (side > 0) {
            const w = Math.abs(u - 0.475 * LEN + (b - 0.5) * 2.4) - 3.1 - ss(0, 5, y) * 1.2;
            s = Math.min(s, w * 1.4);
          }
          // Portholes under the forecastle and the poop.
          if (t > 0.885 || t < 0.125) {
            const q = ((u + 100) % 2.6) - 1.3,
              z = y - (top - 1.7);
            s = Math.min(s, (Math.hypot(q, z) - 0.21) * 8);
          }
          const v = clamp(0.5 + s * 0.5) * 255,
            i = (py * W + px) * 4;
          d[i] = d[i + 1] = d[i + 2] = v;
          d[i + 3] = 255;
        }
      g.putImageData(img, 0, 0);
    }),
    { srgb: false, repeat: [1 / LEN, 1 / SPAN] }
  );
}

export function shipwreck() {
  const k = new Kit(),
    r = seeded(12),
    n = lattice(3),
    skin = plating(),
    base = { ...skin, roughness: 0.96, metalness: 0.05, side: THREE.DoubleSide, normalScale: new THREE.Vector2(1.2, 1.2) };
  const steel = new THREE.MeshStandardMaterial({ ...base, color: 0xffffff }),
    frame = new THREE.MeshStandardMaterial({ color: 0x4a2e20, roughness: 0.97, metalness: 0.05, side: THREE.DoubleSide }),
    drum = new THREE.MeshStandardMaterial({ ...base, color: 0xd8c4b4 });
  const Z = (t) => (t - 0.5) * LEN,
    solids = [];
  for (const s of [-1, 1]) {
    const mat = new THREE.MeshStandardMaterial({ ...base, color: 0xffffff, alphaMap: decay(s), alphaTest: 0.5 });
    mat.alphaToCoverage = true;
    const nx = 200,
      ny = 14,
      pos = [],
      uv = [],
      idx = [];
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= ny; j++) {
        const t = i / nx,
          y = KEEL + ((rail(t) + 0.2 - KEEL) * j) / ny,
          dent = (n(t * 34 + s * 9, y * 0.35) - 0.5) * 0.42 * ss(0, 0.05, t) * ss(1, 0.9, t);
        pos.push(s * (breadth(t, y) + dent), y, Z(t) + (t > 0.86 ? ((t - 0.86) / 0.14) * (y - 4) * 0.1 : 0));
        uv.push(t * LEN, y - KEEL);
      }
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const a = i * (ny + 1) + j,
          b = a + ny + 1;
        if (s > 0) idx.push(a, b, a + 1, b, b + 1, a + 1);
        else idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    k.add(mat, g);
    // Frames: the ship's ribs, close behind the plates.
    for (let z = 2.2; z < LEN - 3; z += 1.05) {
      const t = z / LEN,
        mid = ss(0.14, 0.24, t) * ss(0.86, 0.72, t),
        top = rail(t) - 0.25 - mid * (r() < 0.25 ? 1.2 + r() * 2.6 : r() * 0.7),
        lean = (r() - 0.5) * 0.16;
      let p = null;
      if (s > 0 && Math.abs(z - 0.475 * LEN) < 3.0) continue;
      for (let j = 0; j <= 6; j++) {
        const y = -1.9 + ((top + 1.9) * j) / 6,
          q = [s * (breadth(t, y) - 0.13), y, Z(t) + (lean * j) / 6];
        if (p) k.beam(frame, p, q, 0.055, 0.17);
        p = q;
      }
      if (Math.abs(z % 2.1) < 1.05) solids.push({ x: s * breadth(t, 0.6), z: Z(t), r: 1.15, top: 4.6 });
    }
    // Stringers tie the frames together.
    for (const y of [1.1, 2.9])
      for (let i = 4; i < 62; i++) {
        if (r() < 0.14) continue;
        const a = i / 66,
          b = (i + 1) / 66;
        if (s > 0 && b > 0.43 && a < 0.52) continue;
        k.beam(frame, [s * (breadth(a, y) - 0.2), y, Z(a)], [s * (breadth(b, y) - 0.2), y, Z(b)], 0.05, 0.2);
      }
    for (let i = 3; i < 63; i++) {
      const a = i / 66,
        b = (i + 1) / 66;
      if (r() < 0.2 + 0.2 * ss(0.2, 0.3, a) * ss(0.8, 0.7, a) || (s > 0 && b > 0.43 && a < 0.52)) continue;
      k.beam(
        frame,
        [s * (breadth(a, deck(a)) - 0.12), deck(a), Z(a)],
        [s * (breadth(b, deck(b)) - 0.12), deck(b), Z(b)],
        0.1,
        0.26
      );
    }
  }
  // Deck beams, some fallen in at one end.
  for (let z = 5; z < LEN - 7; z += 2.1) {
    const t = z / LEN,
      w = breadth(t, deck(t)) - 0.15,
      y = deck(t) - 0.1,
      f = r();
    if (f < 0.3) continue;
    const drop = f < 0.52 ? 1.5 + r() * 2.6 : 0,
      x1 = f < 0.52 ? w * (0.1 + r() * 0.5) : w,
      m = r() < 0.5 ? 1 : -1;
    k.beam(frame, [-m * w, y, Z(t)], [m * x1, y - drop, Z(t) + (drop ? (r() - 0.5) * 1.6 : 0)], 0.09, 0.24);
  }
  // Raised decks at both ends still have their plating.
  for (const [a, b, lift] of [
    [0.875, 0.985, 2.05],
    [0.02, 0.136, 1.78]
  ]) {
    const pos = [],
      uv = [],
      idx = [],
      m = 14;
    for (let i = 0; i <= m; i++)
      for (const s of [-1, 0, 1]) {
        const t = mix(a, b, i / m),
          y = deck(t) + lift + (s ? 0 : 0.14),
          x = s * (breadth(t, y) - 0.04);
        pos.push(x, y - n(i * 0.8, s + 4) * 0.16, Z(t) + (t > 0.86 ? ((t - 0.86) / 0.14) * (y - 4) * 0.1 : 0));
        uv.push(x + 8, t * LEN);
      }
    for (let i = 0; i < m; i++)
      for (let j = 0; j < 2; j++) {
        const q = i * 3 + j;
        idx.push(q, q + 3, q + 1, q + 3, q + 4, q + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    k.add(steel, g);
  }
  // Break of the forecastle, with a doorway.
  {
    const t = 0.872,
      y = deck(t),
      w = breadth(t, y);
    k.box(steel, w * 0.72, 2.0, 0.05, -w * 0.6, y + 1.0, Z(t));
    k.box(steel, w * 0.8, 2.0, 0.05, w * 0.56, y + 1.0, Z(t));
    k.box(steel, w * 0.5, 0.5, 0.05, -w * 0.05, y + 1.8, Z(t));
  }
  // Boilers and the engine that turned the propeller.
  for (const x of [-2.25, 2.25]) {
    k.cyl(drum, 2.05, 2.05, 3.5, x, 1.0, Z(0.4), { seg: 40, rx: Math.PI / 2 });
    k.torus(frame, 2.05, 0.06, x, 1.0, Z(0.4) + 1.75, { rx: 0, seg: 40 });
    k.torus(frame, 2.05, 0.06, x, 1.0, Z(0.4) - 1.75, { rx: 0, seg: 40 });
    for (const o of [-0.85, 0.85]) k.torus(frame, 0.48, 0.05, x + o, 0.55, Z(0.4) + 1.77, { rx: 0, seg: 24 });
    solids.push({ x, z: Z(0.4), r: 2.3, top: 2.8 });
  }
  [
    [-1.9, 0.62],
    [0, 0.84],
    [2.1, 1.12]
  ].forEach(([z, q], i) => {
    const at = Z(0.315) + z;
    k.cyl(drum, q, q, 1.5, 0, 4.4 + i * 0.05, at, { seg: 28 });
    k.cyl(frame, q * 1.08, q * 1.08, 0.1, 0, 5.2 + i * 0.05, at, { seg: 28 });
    for (const x of [-1, 1])
      for (const o of [-0.4, 0.4]) k.beam(frame, [x * 1.15, -0.5, at + o], [x * 0.55, 3.75, at + o], 0.1, 0.18);
  });
  k.beam(frame, [0, 0.35, Z(0.315) - 3.4], [0, 0.35, Z(0.315) + 3.6], 0.17, null, 12);
  solids.push({ x: 0, z: Z(0.315), r: 1.7, top: 5 });
  // Masts, a fallen derrick, samson posts and the stump of the funnel.
  k.cyl(steel, 0.3, 0.19, 15, 0.45, 9.6, Z(0.7) + 0.7, { seg: 16, rx: 0.1, rz: -0.06 });
  k.beam(frame, [0.9, 15.4, Z(0.7) + 1.3], [0.1, 15.1, Z(0.7) + 1.2], 0.09, null, 8);
  k.beam(steel, [0.2, 3.4, Z(0.7) - 0.4], [4.6, 5.9, Z(0.7) - 10.5], 0.14, null, 10);
  k.cyl(steel, 0.27, 0.22, 6.4, -0.3, 6.4, Z(0.21), { seg: 16, rx: -0.2, rz: 0.1 });
  for (const x of [-3.4, 3.2]) k.cyl(steel, 0.22, 0.2, 4.6, x, 6.4, Z(0.565), { seg: 14, rz: x * 0.012 });
  k.cyl(steel, 1.12, 1.08, 2.6, 0.2, 4.0, Z(0.4), { seg: 32, open: true, rz: 0.13, rx: 0.05 });
  const stay = (a, b) => {
    const p = Array.from({ length: 7 }, (_, i) => {
      const f = i / 6;
      return [mix(a[0], b[0], f), mix(a[1], b[1], f) - Math.sin(f * Math.PI) * 0.5, mix(a[2], b[2], f)];
    });
    k.tube(frame, p, 0.02, 14, 4);
  };
  stay([0.9, 16.2, Z(0.7) + 1.4], [0, 8.6, Z(0.985)]);
  stay([0.9, 16.2, Z(0.7) + 1.4], [-4.6, 5.0, Z(0.64)]);
  // Rail stanchions and bollards on the forecastle.
  for (let i = 0; i < 9; i++)
    for (const s of [-1, 1]) {
      const t = 0.88 + i * 0.0125,
        y = rail(t) - 0.15;
      if (r() < 0.3) continue;
      k.beam(
        frame,
        [s * (breadth(t, y) - 0.12), y, Z(t) + 0.5],
        [s * (breadth(t, y) - 0.12 + (r() - 0.5) * 0.25), y + 0.95, Z(t) + 0.5 + (r() - 0.5) * 0.3],
        0.022,
        null,
        6
      );
    }
  for (const x of [-1.3, 1.3])
    for (const o of [0, 0.5]) k.cyl(steel, 0.15, 0.17, 0.6, x, deck(0.93) + 2.4, Z(0.93) + o, { seg: 14 });
  // Plates that have fallen on the sand outside.
  for (let i = 0; i < 16; i++) {
    const t = 0.2 + r() * 0.62,
      s = r() < 0.65 ? 1 : -1,
      d = 1.2 + r() * 4.5,
      sand = s > 0 ? Math.exp(-d / 4.2) : 0.6 * Math.exp(-d / 2.6);
    k.box(
      steel,
      0.8 + r() * 1.9,
      0.02,
      0.6 + r() * 1.2,
      s * (halfBeam(t) + d),
      sand - 1.4 + r() * 0.1,
      Z(t),
      (r() - 0.5) * 0.3,
      r() * 6,
      (r() - 0.5) * 0.3
    );
  }
  const object = k.build();
  object.rotation.set(0.01, 0, 0.055);
  return { object, solids };
}
