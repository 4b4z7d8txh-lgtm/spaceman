// Full-size models of real spacecraft, used only for the pictures on the knowledge cards.
// Built from published dimensions, in metres. +Y is the way the antenna or heat shield points.
import * as THREE from 'three';
import { Kit, canvas, canvasTexture, normalCanvas } from '/src/models/kit.js';
import { MAT } from '/src/models/materials.js';

const TAU = Math.PI * 2,
  HALF = Math.PI / 2,
  std = (o) => new THREE.MeshStandardMaterial(o),
  once = {},
  keep = (k, f) => (once[k] ||= f());

/** Solar cells in strings, with thin bright wires between them. */
const cells = () =>
  keep('cells', () => {
    const c = canvas(512, 512, (g, w, h) => {
      g.fillStyle = '#141c38';
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const v = Math.random();
          g.fillStyle = `rgb(${22 + v * 10},${30 + v * 13},${58 + v * 20})`;
          g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
          g.fillStyle = 'rgba(170,185,215,.30)';
          for (let k = 1; k < 6; k++) g.fillRect(x * 64 + 2, y * 64 + k * 10, 60, 1);
        }
      g.fillStyle = 'rgba(205,200,180,.5)';
      for (let i = 0; i <= 8; i++) {
        g.fillRect(i * 64 - 1, 0, 2, h);
        g.fillRect(0, i * 64 - 1, w, 2);
      }
    });
    return std({ map: canvasTexture(c, { repeat: [0.9, 0.9] }), roughness: 0.2, metalness: 0.35 });
  });
const back = () => keep('back', () => std({ color: 0xb8a37c, roughness: 0.7, metalness: 0.15 }));
const gold = () =>
  keep('gold', () => {
    const m = MAT.gold();
    m.color.set(0xd09a45);
    m.normalMap = m.normalMap.clone();
    m.normalMap.repeat.set(1.1, 1.1);
    m.normalMap.needsUpdate = true;
    return m;
  });
const blanket = () =>
  keep('blanket', () => {
    const m = MAT.black();
    const g = MAT.gold();
    m.normalMap = g.normalMap;
    m.normalScale = new THREE.Vector2(0.8, 0.8);
    m.color.set(0x24252a);
    m.roughness = 0.5;
    m.metalness = 0.35;
    return m;
  });
/** White thermal blanket: soft quilting and faint seams, so large plain surfaces do not look like plastic. */
const quilt = () =>
  keep('quilt', () =>
    canvasTexture(
      normalCanvas(
        canvas(512, 512, (g, w, h) => {
          g.fillStyle = '#808080';
          g.fillRect(0, 0, w, h);
          for (let i = 0; i < 1400; i++) {
            const v = 100 + Math.random() * 70;
            g.fillStyle = `rgba(${v},${v},${v},.10)`;
            g.beginPath();
            g.ellipse(
              Math.random() * w,
              Math.random() * h,
              6 + Math.random() * 40,
              3 + Math.random() * 14,
              Math.random() * 3,
              0,
              TAU
            );
            g.fill();
          }
          g.strokeStyle = 'rgba(40,40,40,.75)';
          g.lineWidth = 2;
          for (let i = 0; i <= 4; i++) {
            g.strokeRect(i * 128, -4, 128, h + 8);
            g.strokeRect(-4, i * 128, w + 8, 128);
          }
        }),
        2.4
      ),
      { srgb: false, repeat: [0.8, 0.8] }
    )
  );
const white = () =>
    keep('white', () =>
      std({ color: 0xe4e2dc, roughness: 0.62, normalMap: quilt(), normalScale: new THREE.Vector2(0.7, 0.7) })
    ),
  grey = () => keep('grey', () => MAT.grey()),
  dark = () => keep('dark', () => MAT.dark()),
  black = () => keep('black', () => MAT.black()),
  silver = () => keep('silver', () => MAT.silver()),
  nozzle = () => keep('nozzle', () => MAT.nozzle());

/** A flat solar panel: cells on the +Z side, frame and backing behind. */
function panel(k, w, h, x, y, z = 0) {
  k.box(cells(), w, h, 0.03, x, y, z + 0.012);
  k.box(back(), w * 1.005, h * 1.005, 0.024, x, y, z - 0.012);
  k.box(grey(), w * 1.01, 0.04, 0.05, x, y + h / 2, z - 0.01);
  k.box(grey(), w * 1.01, 0.04, 0.05, x, y - h / 2, z - 0.01);
}
/** Parabolic dish opening towards +Y, with feed and struts. */
function dish(k, r, y, { depth = 0.24, feed = true, mat = white() } = {}) {
  const pts = [],
    inner = [];
  for (let i = 0; i <= 24; i++) {
    const q = i / 24;
    pts.push([q * r, y + depth * r * q * q]);
  }
  for (let i = 24; i >= 0; i--) {
    const q = i / 24;
    inner.push([q * r * 0.99, y - 0.03 + depth * r * q * q]);
  }
  k.lathe(mat, pts.slice().reverse(), 72);
  k.lathe(mat, inner.slice().reverse(), 72);
  k.torus(mat, r, 0.018, 0, y + depth * r, 0, { seg: 72 });
  if (feed) {
    k.cyl(mat, 0.1 * r, 0.14 * r, 0.1 * r, 0, y + r * 0.72, 0, { seg: 24 });
    k.cyl(mat, 0.09 * r, 0.06 * r, 0.26 * r, 0, y + r * 0.13, 0, { seg: 24 });
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + 0.5;
      k.beam(
        mat,
        [Math.cos(a) * r * 0.7, y + depth * r * 0.49, Math.sin(a) * r * 0.7],
        [Math.cos(a) * r * 0.12, y + r * 0.7, Math.sin(a) * r * 0.12],
        0.014 * r,
        null,
        8
      );
    }
  }
}
/** Radioisotope power source: finned black cylinder from a to b. */
function rtg(k, a, b, r, fins = 8) {
  const A = new THREE.Vector3(...a),
    B = new THREE.Vector3(...b),
    d = B.clone().sub(A),
    l = d.length(),
    m = A.clone().add(B).multiplyScalar(0.5),
    q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
    M = new THREE.Matrix4().compose(m, q, new THREE.Vector3(1, 1, 1));
  k.add(black(), new THREE.CylinderGeometry(r, r, l, 20), M);
  for (let i = 0; i < fins; i++)
    k.add(
      dark(),
      new THREE.BoxGeometry(r * 3.4, l * 0.9, 0.012),
      M.clone().multiply(new THREE.Matrix4().makeRotationY((i * Math.PI) / fins))
    );
}
/** Thin open lattice boom. */
function boom(k, a, b, w, bays, mat = grey()) {
  const A = new THREE.Vector3(...a),
    B = new THREE.Vector3(...b),
    d = B.clone().sub(A).normalize(),
    s = new THREE.Vector3()
      .crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0))
      .normalize(),
    t = new THREE.Vector3().crossVectors(d, s),
    P = (i, j) => {
      const q = A.clone().lerp(B, i / bays),
        an = (j * TAU) / 3;
      return q
        .addScaledVector(s, Math.cos(an) * w)
        .addScaledVector(t, Math.sin(an) * w)
        .toArray();
    };
  for (let j = 0; j < 3; j++) k.beam(mat, P(0, j), P(bays, j), w * 0.09, null, 5);
  for (let i = 0; i <= bays; i++)
    for (let j = 0; j < 3; j++) {
      k.beam(mat, P(i, j), P(i, (j + 1) % 3), w * 0.06, null, 4);
      if (i < bays) k.beam(mat, P(i, j), P(i + 1, (j + 1) % 3), w * 0.045, null, 4);
    }
}

const CRAFT = {
  /** Parker Solar Probe: a 2.3 m carbon shield with everything else hiding in its shadow. */
  parker(k) {
    const ceramic = std({ color: 0xf2f0ea, roughness: 0.75 }),
      carbon = std({ color: 0x1e1d1d, roughness: 0.8, metalness: 0.1 }),
      hot = std({ color: 0x17181b, roughness: 0.4, metalness: 0.4 });
    k.cyl(carbon, 1.15, 1.15, 0.11, 0, 1.5, 0, { seg: 72 });
    k.cyl(ceramic, 1.13, 1.13, 0.012, 0, 1.562, 0, { seg: 72 });
    k.cyl(carbon, 1.03, 1.15, 0.03, 0, 1.43, 0, { seg: 72 });
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6,
        b = a + TAU / 12;
      k.beam(
        dark(),
        [Math.cos(a) * 0.86, 1.42, Math.sin(a) * 0.86],
        [Math.cos(b) * 0.5, 0.62, Math.sin(b) * 0.5],
        0.022,
        null,
        8
      );
      k.beam(
        dark(),
        [Math.cos(a) * 0.86, 1.42, Math.sin(a) * 0.86],
        [Math.cos(b - TAU / 6) * 0.5, 0.62, Math.sin(b - TAU / 6) * 0.5],
        0.022,
        null,
        8
      );
      k.box(hot, 0.6, 0.62, 0.02, Math.cos(b) * 0.66, 1.02, Math.sin(b) * 0.66, -0.36, HALF - b, 0);
    }
    k.cyl(gold(), 0.5, 0.5, 1.15, 0, 0.05, 0, { seg: 6 });
    k.cyl(black(), 0.52, 0.52, 0.06, 0, 0.62, 0, { seg: 6 });
    k.cyl(dark(), 0.3, 0.34, 0.12, 0, -0.58, 0, { seg: 24 });
    k.box(blanket(), 0.42, 0.4, 0.18, 0, 0.12, 0.5, 0, 0, 0, 0.03);
    k.box(blanket(), 0.34, 0.5, 0.18, 0.3, 0.0, -0.44, 0, 0.5, 0, 0.03);
    k.at(0.0, 0.06, 0.62, 0.5, 0, 0);
    k.cyl(white(), 0.3, 0.05, 0.1, 0, 0, 0, { seg: 32, rx: HALF });
    k.up();
    for (const s of [-1, 1]) {
      k.beam(grey(), [s * 0.46, 0.34, 0], [s * 0.7, 0.2, 0], 0.035, null, 8);
      k.at(s * 0.86, -0.18, 0, 0, s * HALF, 0);
      k.at(0, 0, 0, 0.42, 0, 0);
      panel(k, 0.69, 1.12, 0, 0);
      k.up().up();
    }
    for (let i = 0; i < 4; i++) {
      const a = i * HALF + 0.55;
      k.beam(
        grey(),
        [Math.cos(a) * 1.02, 1.4, Math.sin(a) * 1.02],
        [Math.cos(a) * 2.9, 2.15, Math.sin(a) * 2.9],
        0.011,
        null,
        8
      );
      k.cyl(black(), 0.05, 0.05, 0.14, Math.cos(a) * 1.05, 1.41, Math.sin(a) * 1.05, { seg: 12 });
    }
    boom(k, [0, -0.6, 0], [0.2, -3.4, -0.5], 0.05, 26);
    for (const q of [0.55, 0.78]) k.box(white(), 0.12, 0.14, 0.12, 0.2 * q, -0.6 - 2.8 * q, -0.5 * q, 0, 0, 0, 0.02);
  },

  /** ESA and NASA's Solar Orbiter: a black-faced heat shield, a gold body and two tilted wings. */
  orbiter(k) {
    const shield = std({ color: 0x15161a, roughness: 0.9 }),
      bright = std({ color: 0xc9ccd2, roughness: 0.3, metalness: 0.8 });
    k.box(gold(), 2.3, 2.6, 1.9, 0, 0, 0, 0, 0, 0, 0.05);
    k.box(shield, 2.5, 0.1, 3.1, 0, 1.75, 0, 0, 0, 0, 0.02);
    k.box(bright, 2.52, 0.03, 3.12, 0, 1.68, 0);
    for (const [x, z] of [
      [-0.8, -1],
      [0.8, -1],
      [-0.8, 1],
      [0.8, 1]
    ])
      k.beam(bright, [x, 1.3, z * 0.8], [x, 1.7, z * 1.1], 0.03, null, 8);
    for (const [x, z, r] of [
      [-0.6, 0.6, 0.12],
      [0.2, 0.9, 0.09],
      [0.6, 0.1, 0.14],
      [-0.3, -0.5, 0.1]
    ])
      k.cyl(black(), r, r, 0.02, x, 1.806, z, { seg: 24 });
    for (const s of [-1, 1]) {
      k.beam(grey(), [s * 1.15, 0.2, 0], [s * 1.9, 0.2, 0], 0.06, null, 10);
      k.at(s * 1.9, 0.2, 0, -0.55, 0, 0);
      for (let i = 0; i < 3; i++) panel(k, 2.25, 1.2, s * (1.2 + i * 2.32), 0);
      k.up();
    }
    for (let i = 0; i < 3; i++) {
      const a = [HALF, HALF + 2.2, HALF - 2.2][i];
      k.beam(grey(), [Math.cos(a) * 1.1, 1.2, Math.sin(a) * 1.0], [Math.cos(a) * 7.2, 1.5, Math.sin(a) * 6.8], 0.017, null, 8);
    }
    k.at(0, -1.3, 1.5, 1.2, 0, 0);
    dish(k, 0.55, 0, { depth: 0.2 });
    k.up();
    k.beam(dark(), [0, -1.2, 0.9], [0, -1.3, 1.5], 0.05, null, 8);
    k.beam(grey(), [0, -1.3, -0.4], [0, -5.6, -0.8], 0.035, null, 8);
    for (const y of [-3, -4.6]) k.box(gold(), 0.18, 0.2, 0.18, 0, y, -0.55, 0, 0, 0, 0.02);
  },

  /** BepiColombo's flight stack: transfer module with two 14 m wings, the European orbiter and Japan's Mio behind its sunshade. */
  bepi(k) {
    k.box(blanket(), 2.4, 1.6, 2.4, 0, -1.9, 0, 0, 0, 0, 0.08);
    k.box(white(), 2.3, 1.7, 2.3, 0, 0.0, 0, 0, 0, 0, 0.1);
    k.box(silver(), 2.0, 1.5, 0.05, 0, 0.0, -1.19);
    k.lathe(
      white(),
      [
        [1.55, 2.45],
        [1.06, 0.95],
        [1.02, 0.95],
        [1.5, 2.45]
      ],
      40
    );
    k.cyl(gold(), 0.88, 0.88, 0.8, 0, 1.55, 0, { seg: 8 });
    k.cyl(white(), 0.42, 0.42, 0.05, 0, 2.02, 0, { seg: 32 });
    for (const s of [-1, 1]) {
      k.beam(grey(), [s * 1.2, -1.9, 0], [s * 2.6, -1.9, 0], 0.07, null, 10);
      k.at(s * 2.6, -1.9, 0, -0.35, 0, 0);
      for (let i = 0; i < 5; i++) panel(k, 2.36, 1.8, s * (1.25 + i * 2.44), 0);
      k.up();
    }
    k.beam(grey(), [1.15, 0, 0.3], [1.9, 0, 0.5], 0.05, null, 8);
    k.at(1.9, 0, 0.5, 0, 0.35, 0);
    for (let i = 0; i < 3; i++) panel(k, 1.2, 1.9, 0.65 + i * 1.24, 0);
    k.up();
    for (const [x, z] of [
      [-0.55, -0.55],
      [0.55, -0.55],
      [-0.55, 0.55],
      [0.55, 0.55]
    ])
      k.lathe(
        nozzle(),
        [
          [0.1, -2.7],
          [0.17, -2.86],
          [0.19, -2.98]
        ],
        24,
        x,
        0,
        z
      );
    k.at(0, -0.3, 1.5, 1.35, 0, 0);
    dish(k, 0.55, 0, { depth: 0.22 });
    k.up();
  },

  /** The International Space Station: 109 m of truss, eight pairs of golden-blue wings and the string of modules. */
  station(k) {
    const wing = std({ map: cells().map, color: 0xd9b98a, roughness: 0.35, metalness: 0.35 }),
      mod = std({ color: 0xd4d3cd, roughness: 0.5, metalness: 0.2, normalMap: quilt() }),
      rad = std({ color: 0xf0f1ee, roughness: 0.55 });
    for (let i = -11; i <= 11; i++) {
      const x = i * 4.6;
      k.box(grey(), 4.5, 0.35, 0.35, x, 1.7, 1.7);
      k.box(grey(), 4.5, 0.35, 0.35, x, -1.7, 1.7);
      k.box(grey(), 4.5, 0.35, 0.35, x, 1.7, -1.7);
      k.box(grey(), 4.5, 0.35, 0.35, x, -1.7, -1.7);
      k.beam(grey(), [x - 2.3, -1.7, 1.7], [x + 2.3, 1.7, 1.7], 0.12, null, 5);
      k.beam(grey(), [x - 2.3, 1.7, -1.7], [x + 2.3, -1.7, -1.7], 0.12, null, 5);
      k.box(i % 3 ? silver() : mod, 3.4, 2.6, 2.4, x, 0, 0, 0, 0, 0, 0.15);
    }
    for (const x of [-49, -34, 34, 49])
      for (const s of [-1, 1]) {
        k.at(x, 0, 0, 0.18, 0, 0);
        for (const o of [-1, 1]) {
          k.box(wing, 4.6, 33, 0.05, o * 2.9, s * 20.5, 0);
          k.box(back(), 4.62, 33.1, 0.04, o * 2.9, s * 20.5, -0.05);
        }
        k.beam(grey(), [0, s * 2, 0], [0, s * 37.4, 0], 0.32, null, 6);
        k.box(grey(), 11, 0.5, 0.5, 0, s * 37.2, 0);
        k.box(grey(), 11, 0.6, 0.7, 0, s * 3.6, 0);
        k.up();
      }
    for (const x of [-13, 13]) for (let i = -1; i <= 1; i++) k.box(rad, 3.2, 0.12, 22, x + i * 3.6, -0.5, -13.5, 0.05);
    const cyl = (r, l, x, y, z, ax) => {
      k.cyl(mod, r, r, l, x, y, z, { seg: 28, rx: ax === 'z' ? HALF : 0, rz: ax === 'x' ? HALF : 0 });
      k.cyl(grey(), r * 1.03, r * 1.03, 0.35, x + (ax === 'x' ? l * 0.42 : 0), y, z + (ax === 'z' ? l * 0.42 : 0), {
        seg: 28,
        rx: ax === 'z' ? HALF : 0,
        rz: ax === 'x' ? HALF : 0
      });
    };
    cyl(2.15, 8.5, 0, -4.4, 6, 'z');
    cyl(2.2, 7.2, 0, -4.4, 14.4, 'z');
    cyl(2.2, 6.8, -6.8, -4.4, 15, 'x');
    cyl(2.2, 11.2, 8.6, -4.4, 15, 'x');
    cyl(2.2, 5.5, 0, -4.4, -2, 'z');
    cyl(1.6, 12, 0, -4.4, -11, 'z');
    cyl(2.05, 13, 0, -4.4, -24, 'z');
    cyl(1.6, 9, 0, -9.5, -14, 'y');
    cyl(1.4, 7, 0, -4.4, -34, 'z');
    cyl(1.5, 6, -5, -4.4, 2, 'x');
    cyl(1.5, 6, 0, -9, 3, 'y');
    for (const s of [-1, 1]) {
      k.box(wing, 11, 0.05, 3.2, s * 8, -4.4, -26);
      k.box(wing, 8, 0.05, 2.6, s * 6.2, -4.4, -35);
    }
    k.box(white(), 5.2, 0.3, 5.6, 9, -6.2, 22);
  },

  /** Voyager: a 3.7 m dish, a ten-sided body with the Golden Record, nuclear power and very long booms. */
  voyager(k) {
    dish(k, 1.83, 0.42, { depth: 0.18 });
    k.cyl(blanket(), 0.92, 0.92, 0.47, 0, 0.02, 0, { seg: 10 });
    k.cyl(silver(), 0.8, 0.8, 0.08, 0, 0.3, 0, { seg: 10 });
    k.sphere(blanket(), 0.36, 0, 0.02, 0, { seg: 24 });
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) * TAU) / 10;
      k.box(i % 3 ? white() : silver(), 0.42, 0.34, 0.02, Math.sin(a) * 0.885, 0.02, Math.cos(a) * 0.885, 0, a, 0, 0.005);
    }
    const a = (0.5 * TAU) / 10,
      rec = std({ color: 0xe0ad4c, roughness: 0.25, metalness: 1 });
    k.cyl(rec, 0.155, 0.155, 0.02, Math.sin(a) * 0.915, 0.02, Math.cos(a) * 0.915, { seg: 40, rx: HALF, ry: a });
    k.beam(grey(), [0.8, 0, -0.3], [1.9, -0.25, -0.7], 0.035, null, 8);
    k.beam(grey(), [0.7, -0.2, -0.5], [1.9, -0.25, -0.7], 0.022, null, 8);
    for (let i = 0; i < 3; i++) {
      const t0 = 1.95 + i * 0.62,
        f = (t) => [t, -0.25 - (t - 1.9) * 0.18, -0.7 - (t - 1.9) * 0.36];
      rtg(k, f(t0), f(t0 + 0.5), 0.13, 6);
    }
    boom(k, [-0.8, 0.05, 0.2], [-3.1, 0.15, 0.8], 0.1, 9);
    k.box(white(), 0.42, 0.55, 0.42, -2.4, 0.42, 0.62, 0, 0.3, 0, 0.03);
    k.at(-3.2, -0.05, 0.85, 0, 0.4, 0);
    k.box(blanket(), 0.5, 0.36, 0.5, 0, 0, 0, 0, 0, 0, 0.04);
    k.cyl(white(), 0.12, 0.12, 0.98, 0.1, -0.12, 0.45, { seg: 20, rx: HALF });
    k.cyl(white(), 0.075, 0.075, 0.6, -0.18, -0.1, 0.34, { seg: 20, rx: HALF });
    k.cyl(gold(), 0.26, 0.26, 0.42, 0.05, 0.36, 0.1, { seg: 20, rx: HALF });
    k.up();
    boom(k, [0.2, -0.1, 0.9], [2.1, -1.2, 13.0], 0.1, 70);
    k.box(white(), 0.14, 0.14, 0.2, 2.1, -1.2, 13);
    k.box(white(), 0.14, 0.14, 0.2, 1.15, -0.65, 7);
    for (const s of [-1, 1]) k.beam(grey(), [s * 0.3, -0.2, -0.85], [s * 6.6, -3.0, -7.6], 0.012, null, 6);
  },

  /** Galileo's Jupiter probe under its parachute, with the spent heat shield falling away. */
  probe(k) {
    const cloth = std({ color: 0xe8e4da, roughness: 0.9, side: THREE.DoubleSide }),
      band = std({ color: 0xb5a27a, roughness: 0.9, side: THREE.DoubleSide }),
      hull = std({ color: 0xb9babd, roughness: 0.35, metalness: 0.8 }),
      char = std({ color: 0x1d1714, roughness: 0.95 });
    const cap = (m, r0, r1, y0, y1) => {
      const p = [];
      for (let i = 0; i <= 10; i++) {
        const q = i / 10,
          an = q * (y1 - y0) + y0;
        p.push([Math.cos(an) * 1.9, 5.2 + Math.sin(an) * 1.25]);
      }
      k.lathe(m, p, 60);
    };
    cap(cloth, 0, 0, 0.05, 0.42);
    cap(band, 0, 0, 0.46, 0.62);
    cap(cloth, 0, 0, 0.66, 1.05);
    cap(band, 0, 0, 1.08, 1.2);
    cap(cloth, 0, 0, 1.24, 1.42);
    for (let i = 0; i < 20; i++) {
      const a = (i * TAU) / 20;
      k.beam(white(), [Math.cos(a) * 1.9, 5.26, Math.sin(a) * 1.9], [0, 0.9, 0], 0.006, null, 4);
    }
    k.sphere(hull, 0.35, 0, 0, 0, { seg: 36, sy: 0.92 });
    k.cyl(gold(), 0.37, 0.37, 0.1, 0, 0, 0, { seg: 40 });
    k.cyl(hull, 0.24, 0.3, 0.18, 0, 0.32, 0, { seg: 30 });
    k.cyl(dark(), 0.16, 0.16, 0.05, 0, 0.43, 0, { seg: 24 });
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 5;
      k.cyl(black(), 0.045, 0.045, 0.05, Math.cos(a) * 0.35, -0.1, Math.sin(a) * 0.35, { seg: 14, rz: HALF, ry: -a });
    }
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3;
      k.beam(white(), [Math.cos(a) * 0.2, 0.42, Math.sin(a) * 0.2], [0, 0.9, 0], 0.008, null, 5);
    }
    k.at(0.75, -4.1, -0.5, 0.35, 0, 0.55);
    k.lathe(
      char,
      [
        [0, -0.36],
        [0.16, -0.33],
        [0.62, 0.1],
        [0.63, 0.16],
        [0.56, 0.16],
        [0.14, -0.24],
        [0, -0.27]
      ],
      48
    );
    k.up();
  },

  /** Europa Clipper: NASA's largest planetary spacecraft, more than 30 m from wing tip to wing tip. */
  clipper(k) {
    k.cyl(silver(), 0.82, 0.82, 3.0, 0, -0.6, 0, { seg: 36 });
    k.box(gold(), 1.7, 1.3, 1.6, 0, 1.5, 0, 0, 0, 0, 0.06);
    k.box(blanket(), 1.2, 0.9, 1.3, 0, 2.5, 0, 0, 0, 0, 0.05);
    k.at(0, 1.2, 1.0, HALF, 0, 0);
    dish(k, 1.52, 0.1, { depth: 0.22 });
    k.up();
    k.cyl(dark(), 0.6, 0.7, 0.3, 0, -2.2, 0, { seg: 30 });
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      k.lathe(
        nozzle(),
        [
          [0.03, -2.4],
          [0.09, -2.6]
        ],
        14,
        Math.cos(a) * 0.55,
        0,
        Math.sin(a) * 0.55
      );
    }
    for (const s of [-1, 1]) {
      k.beam(grey(), [s * 0.8, -0.9, 0], [s * 1.6, -0.9, 0], 0.08, null, 10);
      k.at(s * 1.6, -0.9, 0, -0.25, 0, 0);
      for (let i = 0; i < 5; i++) panel(k, 2.58, 4.1, s * (1.32 + i * 2.66), 0);
      for (const x of [4.2, 9.6]) {
        k.beam(white(), [s * x, 0, -0.2], [s * x, 0, -2.6], 0.03, null, 8);
        k.beam(white(), [s * (x - 1.4), 0, -2.6], [s * (x + 1.4), 0, -2.6], 0.022, null, 6);
      }
      k.beam(grey(), [s * 13.4, 2.2, 0], [s * 13.4, 9.4, 0], 0.02, null, 6);
      k.up();
    }
    boom(k, [0, 1.6, -0.8], [0.6, 2.4, -9.0], 0.1, 40);
    k.box(white(), 0.16, 0.16, 0.2, 0.6, 2.4, -9);
    k.box(blanket(), 0.7, 0.5, 0.5, 0.7, 2.7, 0.6, 0, 0.3, 0, 0.03);
    k.cyl(black(), 0.14, 0.14, 0.4, -0.3, 3.1, 0.3, { seg: 18, rx: 0.4 });
  },

  /** ESA's Juice: a boxy body between two cross-shaped wings that collect the weak sunlight at Jupiter. */
  juice(k) {
    const skin = std({ color: 0x3a3b40, roughness: 0.55, metalness: 0.4, normalMap: blanket().normalMap });
    k.box(skin, 2.3, 3.4, 2.1, 0, 0, 0, 0, 0, 0, 0.08);
    k.box(silver(), 1.5, 1.2, 0.06, 0, 0.6, -1.08);
    k.box(gold(), 1.7, 0.5, 1.5, 0, 1.9, 0, 0, 0, 0, 0.05);
    k.at(0, 0.2, 1.1, HALF, 0, 0);
    dish(k, 1.27, 0.05, { depth: 0.22 });
    k.up();
    k.lathe(
      nozzle(),
      [
        [0.1, -1.7],
        [0.2, -1.9],
        [0.34, -2.35]
      ],
      28
    );
    for (const s of [-1, 1]) {
      k.beam(grey(), [s * 1.15, 0, 0], [s * 2.4, 0, 0], 0.07, null, 10);
      k.at(s * 2.4, 0, 0, -0.3, 0, 0);
      for (let i = 0; i < 3; i++) panel(k, 3.4, 2.5, s * (1.8 + i * 3.5), 0);
      for (const y of [-1, 1]) panel(k, 3.4, 2.5, s * 5.3, y * 2.58);
      k.up();
    }
    k.beam(grey(), [-8, -1.0, -1.3], [8, -1.0, -1.3], 0.022, null, 8);
    boom(k, [0, -1.5, -0.9], [0, -4.0, -11], 0.1, 44);
    k.box(white(), 0.18, 0.18, 0.22, 0, -4, -11);
    for (const [x, y] of [
      [0.5, 2.3],
      [-0.4, 2.35]
    ])
      k.cyl(black(), 0.13, 0.15, 0.45, x, y, 0.3, { seg: 18 });
  },

  /** Cassini, seven metres tall, still carrying the golden disc of the Huygens probe. */
  cassini(k) {
    dish(k, 2.0, 2.5, { depth: 0.2 });
    k.cyl(white(), 0.7, 0.55, 0.5, 0, 2.35, 0, { seg: 32 });
    k.cyl(gold(), 0.9, 0.9, 0.9, 0, 1.7, 0, { seg: 12 });
    k.cyl(gold(), 0.72, 0.72, 2.2, 0, 0.2, 0, { seg: 24 });
    k.cyl(blanket(), 1.0, 0.85, 0.8, 0, -1.3, 0, { seg: 12 });
    k.cyl(gold(), 0.8, 1.0, 0.5, 0, -1.95, 0, { seg: 12 });
    for (const x of [-0.4, 0.4])
      k.lathe(
        nozzle(),
        [
          [0.1, -2.2],
          [0.18, -2.4],
          [0.36, -3.1]
        ],
        28,
        x,
        0,
        0
      );
    k.at(0, 0.3, 0.95, HALF, 0, 0);
    k.lathe(
      gold(),
      [
        [0, 0.62],
        [0.35, 0.6],
        [1.0, 0.34],
        [1.35, 0.06],
        [1.35, 0.0],
        [0, -0.08]
      ],
      56
    );
    k.cyl(dark(), 0.7, 0.7, 0.2, 0, -0.1, 0, { seg: 32 });
    k.up();
    for (let i = 0; i < 3; i++) {
      const a = -HALF + (i - 1) * 1.25;
      k.beam(dark(), [Math.cos(a) * 0.8, -1.3, Math.sin(a) * 0.8], [Math.cos(a) * 1.3, -1.5, Math.sin(a) * 1.3], 0.05, null, 8);
      rtg(k, [Math.cos(a) * 1.35, -1.35, Math.sin(a) * 1.35], [Math.cos(a) * 1.75, -2.4, Math.sin(a) * 1.75], 0.16, 6);
    }
    boom(k, [0.8, 1.6, -0.3], [11.2, 2.2, -2.6], 0.12, 52);
    k.box(white(), 0.2, 0.2, 0.25, 11.2, 2.2, -2.6);
    k.box(white(), 0.2, 0.2, 0.25, 6, 1.9, -1.4);
    for (const [x, y, z] of [
      [-7.4, 4.5, -5.0],
      [-6.6, -5.2, -5.4],
      [-2.2, 1.4, -10.0]
    ])
      k.beam(grey(), [-0.6, 1.5, -0.6], [x, y, z], 0.018, null, 6);
    k.at(-1.15, 0.9, 0.35, 0, -0.9, 0);
    k.box(blanket(), 0.9, 1.0, 0.8, 0, 0, 0, 0, 0, 0, 0.05);
    k.cyl(white(), 0.17, 0.17, 1.1, 0.2, 0.18, 0.4, { seg: 24, rx: HALF });
    k.cyl(gold(), 0.1, 0.1, 0.6, -0.2, 0.2, 0.4, { seg: 20, rx: HALF });
    k.up();
    k.box(blanket(), 0.6, 0.7, 0.7, 1.05, 0.9, 0.2, 0, 0.5, 0, 0.05);
  },

  /** NASA's Dragonfly: a car-sized drone with eight rotors, built to hop across Titan. */
  dragonfly(k) {
    const foam = std({ color: 0xc9b48c, roughness: 0.85 }),
      trim = std({ color: 0x8b7a58, roughness: 0.8 }),
      blade = std({ color: 0x222428, roughness: 0.45, metalness: 0.2 });
    k.box(foam, 1.25, 0.85, 2.35, 0, 0.95, 0, 0, 0, 0, 0.16);
    k.box(trim, 1.27, 0.1, 2.37, 0, 0.84, 0, 0, 0, 0, 0.02);
    k.box(foam, 0.9, 0.35, 0.6, 0, 0.72, 1.3, -0.4, 0, 0, 0.1);
    for (const x of [-0.25, 0.25]) k.cyl(MAT.glass(), 0.05, 0.05, 0.06, x, 0.95, 1.18, { seg: 18, rx: HALF });
    k.cyl(white(), 0.42, 0.42, 0.05, 0, 1.62, 0.35, { seg: 40 });
    k.beam(grey(), [0, 1.35, 0.35], [0, 1.6, 0.35], 0.04, null, 8);
    k.beam(grey(), [0.32, 1.35, 0.85], [0.32, 1.98, 0.85], 0.022, null, 8);
    k.box(white(), 0.22, 0.12, 0.12, 0.32, 2.0, 0.85, 0, 0, 0, 0.02);
    rtg(k, [0, 1.0, -1.25], [0, 1.28, -1.88], 0.22, 6);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x = sx * 1.32,
          z = sz * 0.98;
        k.beam(foam, [sx * 0.55, 1.18, z * 0.8], [x, 1.22, z], 0.065, null, 12);
        k.cyl(foam, 0.085, 0.085, 0.62, x, 1.22, z, { seg: 18 });
        for (const [y, a] of [
          [1.56, 0.5 + sx + sz * 0.7],
          [0.88, 1.9 + sz - sx * 0.4]
        ]) {
          k.cyl(dark(), 0.05, 0.05, 0.08, x, y, z, { seg: 14 });
          for (const f of [0, Math.PI]) {
            k.at(x, y, z, 0, a + f, 0);
            k.box(blade, 0.6, 0.012, 0.1, 0.36, 0, 0, 0.14, 0, 0, 0.004);
            k.up();
          }
        }
      }
    for (const s of [-1, 1]) {
      k.tube(
        grey(),
        [
          [s * 0.82, 0.16, 1.35],
          [s * 0.82, 0.05, 1.05],
          [s * 0.82, 0.04, 0],
          [s * 0.82, 0.05, -1.05],
          [s * 0.82, 0.16, -1.35]
        ],
        0.045,
        30,
        10
      );
      for (const z of [-0.7, 0.7]) k.beam(grey(), [s * 0.5, 0.62, z * 0.9], [s * 0.82, 0.05, z], 0.03, null, 8);
      k.cyl(dark(), 0.07, 0.05, 0.3, s * 0.82, 0.2, 0.2, { seg: 14 });
    }
  },

  /** New Horizons: a gold triangle no bigger than a piano, with one power source on its corner. */
  horizons(k) {
    const s = new THREE.Shape();
    s.moveTo(-1.02, -0.62);
    s.lineTo(1.02, -0.62);
    s.lineTo(1.02, -0.3);
    s.lineTo(0.22, 1.18);
    s.lineTo(-0.22, 1.18);
    s.lineTo(-1.02, -0.3);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.62,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 2
    });
    g.rotateX(HALF);
    g.translate(0, 0.31, 0);
    k.add(gold(), g);
    dish(k, 1.05, 0.46, { depth: 0.22 });
    k.cyl(white(), 0.1, 0.16, 0.34, 0, 1.36, 0, { seg: 24 });
    k.cyl(grey(), 0.3, 0.4, 0.14, 0, 0.36, 0, { seg: 24 });
    k.beam(dark(), [0, 0, 1.15], [0, 0, 1.45], 0.1, null, 12);
    rtg(k, [0, 0, 1.45], [0, 0, 2.55], 0.14, 8);
    k.cyl(black(), 0.3, 0.3, 0.05, 0, -0.36, -0.1, { seg: 30 });
    k.cyl(white(), 0.12, 0.12, 0.5, -1.12, 0.05, -0.35, { seg: 24, rz: HALF });
    k.box(blanket(), 0.36, 0.34, 0.42, 1.12, 0.02, -0.3, 0, 0, 0, 0.03);
    k.cyl(black(), 0.07, 0.07, 0.3, 1.2, 0.12, -0.52, { seg: 18, rx: HALF });
    for (const [x, z] of [
      [-0.95, 0.35],
      [0.95, 0.35],
      [-0.95, -0.6],
      [0.95, -0.6]
    ])
      k.cyl(nozzle(), 0.03, 0.05, 0.1, x * 1.06, 0.3, z, { seg: 12 });
    for (const x of [-0.6, 0.6]) k.box(silver(), 0.42, 0.42, 0.01, x, 0.02, -0.66, 0, 0, 0);
  }
};

/** Build one spacecraft as a shadow-casting group. */
export function makeCraft(name) {
  const k = new Kit();
  CRAFT[name](k);
  return k.build();
}
