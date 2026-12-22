// Things people have left on other worlds, and the small survey beacons that mark natural features.
// Sizes follow the real hardware. Each maker returns { object, solids: [{ x, z, r, top }] } in its own frame, metres, Y up.
import * as THREE from 'three';
import { Kit, canvas, canvasTexture, normalCanvas, seeded } from './kit.js';
import { MAT } from './materials.js';
import { shipwreck } from './wreck.js';

const std = (o) => new THREE.MeshStandardMaterial(o),
  TAU = Math.PI * 2;

/** Metal mesh of the lunar rover's tyres, with titanium chevrons. */
function meshTyre() {
  const c = canvas(512, 128, (g, w, h) => {
    g.fillStyle = '#26282b';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8f9398';
    g.lineWidth = 1.6;
    for (let i = -h; i < w + h; i += 9) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + h, h);
      g.moveTo(i + h, 0);
      g.lineTo(i, h);
      g.stroke();
    }
    g.strokeStyle = '#c3c7cb';
    g.lineWidth = 11;
    for (let i = 0; i < 16; i++) {
      const x = ((i + 0.5) * w) / 16;
      g.beginPath();
      g.moveTo(x - 12, 8);
      g.lineTo(x + 12, h / 2);
      g.lineTo(x - 12, h - 8);
      g.stroke();
    }
  });
  return std({
    map: canvasTexture(c),
    normalMap: canvasTexture(normalCanvas(c, 2.5), { srgb: false }),
    roughness: 0.55,
    metalness: 0.6
  });
}

function flagTexture() {
  // Fifty years of raw sunlight have bleached the dyes.
  return canvasTexture(
    canvas(760, 400, (g, w, h) => {
      const s = h / 13;
      for (let i = 0; i < 13; i++) {
        g.fillStyle = i % 2 ? '#d9d5cc' : '#b98e86';
        g.fillRect(0, i * s, w, s + 1);
      }
      g.fillStyle = '#7e8798';
      g.fillRect(0, 0, w * 0.4, s * 7);
      g.fillStyle = '#e4e1da';
      for (let r = 0; r < 9; r++)
        for (let q = 0; q < (r % 2 ? 5 : 6); q++) {
          const x = w * 0.4 * ((q + (r % 2 ? 1 : 0.5)) / 6),
            y = (s * 7 * (r + 0.7)) / 9.4;
          g.beginPath();
          for (let k = 0; k < 10; k++) {
            const a = -Math.PI / 2 + (k * Math.PI) / 5,
              q2 = k % 2 ? 4 : 9.5;
            g.lineTo(x + Math.cos(a) * q2, y + Math.sin(a) * q2);
          }
          g.fill();
        }
      g.fillStyle = 'rgba(255,250,240,.18)';
      g.fillRect(0, 0, w, h);
    })
  );
}

const MAKERS = {
  /** A survey marker beside something worth studying: tripod, colour scale and a small lamp. */
  beacon() {
    const k = new Kit(),
      steel = MAT.grey(),
      white = MAT.whitePlain(),
      dark = MAT.black(),
      band = std({ color: 0xb4532a, roughness: 0.7 }),
      lamp = new THREE.MeshBasicMaterial({ color: 0x000000 });
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + 0.4;
      k.beam(steel, [0, 0.62, 0], [Math.cos(a) * 0.36, -0.06, Math.sin(a) * 0.36], 0.011, null, 8);
      k.cyl(dark, 0.034, 0.03, 0.02, Math.cos(a) * 0.35, 0.0, Math.sin(a) * 0.35, { seg: 12 });
    }
    k.cyl(steel, 0.016, 0.016, 0.62, 0, 0.72, 0, { seg: 12 });
    k.cyl(dark, 0.045, 0.045, 0.05, 0, 0.62, 0, { seg: 16 });
    for (let i = 0; i < 6; i++) k.cyl(i % 2 ? white : band, 0.0185, 0.0185, 0.05, 0, 0.7 + i * 0.05, 0, { seg: 12 });
    k.box(white, 0.2, 0.13, 0.012, 0, 0.93, 0.02, -0.25, 0, 0, 0.004);
    k.box(dark, 0.17, 0.1, 0.006, 0, 0.931, 0.028, -0.25);
    k.cyl(steel, 0.026, 0.026, 0.03, 0, 1.045, 0, { seg: 16 });
    k.sphere(lamp, 0.024, 0, 1.072, 0, { seg: 16 });
    const object = k.build();
    object.userData.lamp = lamp;
    return { object, solids: [{ x: 0, z: 0, r: 0.12, top: 1.0 }] };
  },

  /** Lower half of an Apollo lunar module, left behind as the launch pad for the upper half. */
  descentStage({ junk = true, seed = 3 } = {}) {
    const k = new Kit(),
      gold = MAT.gold(),
      black = MAT.black(),
      silver = MAT.silver(),
      dark = MAT.dark(),
      nozzle = MAT.nozzle(),
      white = MAT.whitePlain(),
      r = seeded(seed),
      R = 2.12;
    gold.color.set(0xc98a38);
    gold.normalMap = gold.normalMap.clone();
    gold.normalMap.repeat.set(1.4, 0.7);
    const foil = gold.clone();
    foil.color.set(0x8a5a28);
    k.cyl(gold, R, R, 1.42, 0, 2.17, 0, { seg: 8, ry: Math.PI / 8 });
    k.cyl(foil, R * 1.004, R * 1.004, 0.2, 0, 1.53, 0, { seg: 8, ry: Math.PI / 8 });
    k.cyl(black, R * 0.985, R * 0.95, 0.07, 0, 2.915, 0, { seg: 8, ry: Math.PI / 8 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4,
        q = R * 0.965;
      k.box(i % 2 ? black : silver, 1.34, 1.02, 0.05, Math.sin(a) * q, 2.25, Math.cos(a) * q, 0, a, 0, 0.02);
      k.box(black, 0.9, 0.42, 0.1, Math.sin(a) * q * 1.01, 1.86, Math.cos(a) * q * 1.01, 0, a, 0, 0.03);
    }
    // Top deck, scorched by the upper stage as it left.
    k.cyl(dark, 0.78, 0.78, 0.05, 0, 2.965, 0, { seg: 32 });
    k.cyl(black, 0.6, 0.6, 0.03, 0, 2.99, 0, { seg: 32 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      k.cyl(silver, 0.075, 0.06, 0.2, Math.sin(a) * 1.35, 3.02, Math.cos(a) * 1.35, { seg: 12 });
    }
    for (let i = 0; i < 9; i++)
      k.box(
        i % 3 ? black : silver,
        0.18 + r() * 0.4,
        0.05 + r() * 0.08,
        0.18 + r() * 0.3,
        (r() - 0.5) * 2.4,
        2.98,
        (r() - 0.5) * 2.4,
        0,
        r() * 3,
        0,
        0.01
      );
    k.lathe(
      nozzle,
      [
        [0.3, 1.52],
        [0.36, 1.3],
        [0.55, 0.98],
        [0.7, 0.66],
        [0.765, 0.44]
      ],
      40
    );
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      k.at(0, 0, 0, 0, a, 0);
      const top = [0, 2.78, 2.02],
        foot = [0, 0.2, 4.22],
        mid = [0, 1.42, 3.16];
      k.beam(foil, top, mid, 0.105, null, 12);
      k.beam(silver, mid, foot, 0.075, null, 12);
      k.torus(dark, 0.105, 0.016, ...mid, { rx: 1.02, seg: 20 });
      for (const s of [-1, 1]) {
        k.beam(foil, [s * 0.92, 1.56, 1.98], [0, 1.3, 3.24], 0.055, null, 10);
        k.beam(foil, [s * 0.92, 2.72, 1.98], [0, 2.02, 2.66], 0.045, null, 10);
        k.beam(dark, [s * 0.92, 1.56, 1.98], [s * 0.92, 2.72, 1.98], 0.03, null, 8);
      }
      k.lathe(
        foil,
        [
          [0, 0.13],
          [0.2, 0.13],
          [0.43, 0.09],
          [0.475, 0.16],
          [0.455, 0.17],
          [0.4, 0.115],
          [0.1, 0.18],
          [0, 0.18]
        ],
        32,
        ...[0, 0, 4.22]
      );
      k.box(silver, 0.92, 0.94, 0.02, 0, 1.18, 2.66, -0.42, 0, 0, 0.008);
      if (i === 0) {
        // the leg with the ladder and the plaque
        for (const s of [-0.23, 0.23]) k.beam(silver, [s, 0.92, 3.98], [s, 2.86, 2.3], 0.019, null, 8);
        for (let q = 0; q < 9; q++) {
          const t = q / 8;
          k.beam(silver, [-0.23, 0.95 + t * 1.86, 3.955 - t * 1.62], [0.23, 0.95 + t * 1.86, 3.955 - t * 1.62], 0.014, null, 8);
        }
        k.box(gold, 0.92, 0.05, 0.86, 0, 2.93, 2.42, 0, 0, 0, 0.015);
        for (const s of [-0.44, 0.44]) {
          k.beam(silver, [s, 2.95, 2.82], [s, 3.4, 2.82], 0.014, null, 8);
          k.beam(silver, [s, 3.4, 2.82], [s, 3.4, 2.06], 0.014, null, 8);
        }
        k.box(MAT.steel(), 0.23, 0.195, 0.012, 0, 1.92, 3.17, -0.72, 0, 0, 0.004);
      } else k.beam(dark, [0.12, 0.1, 4.5], [0.65 * (i - 2) + 0.2, 0.03, 5.3], 0.012, null, 6); // the contact probe, bent flat on landing
      k.up();
    }
    if (junk) {
      for (const [x, z, a, s] of [
        [1.5, 4.2, 0.4, 1],
        [-1.4, 5.0, 1.2, 0.8],
        [2.6, 3.2, 2.0, 0.7]
      ])
        k.box(white, 0.62 * s, 0.3 * s, 0.44 * s, x, 0.13 * s, z, 0.1, a, 0.08, 0.1 * s);
      k.box(MAT.whitePlain(), 0.55, 0.24, 0.8, -1.95, 0.14, 3.7, 0, 0.6, 0.05, 0.05);
    }
    return {
      object: k.build(),
      solids: [
        { x: 0, z: 0, r: 2.35, top: 2.95 },
        ...[0, 1, 2, 3].map((i) => ({
          x: Math.sin((i * Math.PI) / 2) * 4.22,
          z: Math.cos((i * Math.PI) / 2) * 4.22,
          r: 0.55,
          top: 0.2
        }))
      ]
    };
  },

  /** The nylon flag, held out by a rod because there is no wind. */
  flag({ fallen = false } = {}) {
    const k = new Kit(),
      pole = std({ color: 0xb9b19c, roughness: 0.4, metalness: 0.8 });
    k.beam(pole, [0, -0.2, 0], [0, 2.32, 0], 0.0125, null, 10);
    k.beam(pole, [0, 2.29, 0], [1.42, 2.29, 0], 0.009, null, 8);
    const g = new THREE.PlaneGeometry(1.42, 0.86, 48, 24),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 1.42 + 0.5,
        v = 0.5 - p.getY(i) / 0.86;
      p.setXYZ(
        i,
        u * 1.42 + 0.01,
        2.27 - v * 0.86 + 0.02 * Math.sin(u * 9) * v,
        0.055 * Math.sin(u * 15 + v * 2.4) * (0.35 + 0.65 * v) + 0.03 * Math.sin(u * 5.2 - v * 5) * v
      );
    }
    g.computeVertexNormals();
    const cloth = std({ map: flagTexture(), roughness: 0.75, side: THREE.DoubleSide }),
      object = k.build();
    object.add(new THREE.Mesh(g, cloth));
    if (fallen) {
      const o = new THREE.Group();
      object.rotation.set(-Math.PI / 2 + 0.035, 0.5, 0, 'YXZ');
      object.position.y = 0.06;
      o.add(object);
      return { object: o, solids: [] };
    }
    return { object, solids: [{ x: 0, z: 0, r: 0.08, top: 2.3 }] };
  },

  /** The Lunar Roving Vehicle of Apollo 15, 16 and 17. */
  lrv() {
    const k = new Kit(),
      alu = MAT.grey(),
      dark = MAT.dark(),
      gold = MAT.gold(),
      tan = std({ color: 0xa8763f, roughness: 0.6, side: THREE.DoubleSide }),
      web = std({ color: 0xcfc8b8, roughness: 0.9 }),
      tyre = meshTyre(),
      white = MAT.whitePlain(),
      net = std({ color: 0xc9a25c, roughness: 0.45, metalness: 0.7, side: THREE.DoubleSide }),
      X = 0.915,
      F = -1.143;
    for (const x of [-0.62, 0.62]) k.beam(alu, [x, 0.42, -1.45], [x, 0.42, 1.45], 0.032, null, 10);
    for (const z of [-1.45, -0.75, 0, 0.75, 1.45]) k.beam(alu, [-0.62, 0.42, z], [0.62, 0.42, z], 0.026, null, 10);
    k.box(alu, 1.26, 0.02, 1.6, 0, 0.445, 0.02);
    k.box(gold, 1.1, 0.24, 0.72, 0, 0.56, F + 0.02, 0, 0, 0, 0.03);
    for (const z of [F, -F])
      for (const s of [-1, 1]) {
        k.cyl(tyre, 0.4, 0.4, 0.225, s * X, 0.405, z, { seg: 48, open: true, rz: Math.PI / 2 });
        for (const q of [-1, 1]) k.torus(alu, 0.385, 0.018, s * X + q * 0.112, 0.405, z, { rx: 0, ry: Math.PI / 2, seg: 40 });
        k.cyl(gold, 0.13, 0.13, 0.2, s * X, 0.405, z, { seg: 24, rz: Math.PI / 2 });
        for (let i = 0; i < 6; i++) {
          const a = (i * TAU) / 6;
          k.beam(alu, [s * X, 0.405, z], [s * X, 0.405 + Math.sin(a) * 0.38, z + Math.cos(a) * 0.38], 0.011, null, 6);
        }
        k.beam(alu, [s * 0.6, 0.46, z - 0.1], [s * 0.8, 0.405, z], 0.024, null, 8);
        k.beam(alu, [s * 0.6, 0.46, z + 0.1], [s * 0.8, 0.405, z], 0.024, null, 8);
        k.cyl(tan, 0.475, 0.475, 0.3, s * X, 0.405, z, {
          seg: 32,
          open: true,
          rz: Math.PI / 2,
          arc: 2.1,
          start: s > 0 ? -0.1 + Math.PI * 0.0 + 1.6 - 1.05 : 0.55
        });
      }
    for (const s of [-0.36, 0.36]) {
      k.box(web, 0.46, 0.035, 0.42, s, 0.76, 0.18, 0.04, 0, 0, 0.012);
      k.box(web, 0.46, 0.5, 0.03, s, 1.02, 0.42, 0.16, 0, 0, 0.012);
      for (const q of [-0.23, 0.23]) {
        k.beam(alu, [s + q, 0.46, 0.0], [s + q, 0.76, 0.0], 0.012, null, 8);
        k.beam(alu, [s + q, 0.46, 0.4], [s + q, 1.28, 0.47], 0.012, null, 8);
      }
    }
    k.box(dark, 0.3, 0.24, 0.12, 0, 0.98, -0.42, -0.5, 0, 0, 0.02);
    k.beam(alu, [0, 0.45, -0.46], [0, 0.95, -0.42], 0.022, null, 8);
    k.cyl(dark, 0.018, 0.022, 0.16, 0, 0.86, 0.06, { seg: 12 });
    k.box(dark, 0.1, 0.035, 0.07, 0, 0.945, 0.06, 0, 0, 0, 0.012);
    // High-gain dish aimed at Earth, television camera, tools.
    k.beam(alu, [-0.55, 0.6, -1.42], [-0.55, 1.52, -1.42], 0.016, null, 8);
    k.at(-0.55, 1.62, -1.42, 0.62, 0.9, 0);
    k.lathe(
      net,
      Array.from({ length: 9 }, (_, i) => [0.02 + i * 0.058, (i * 0.058) ** 2 * 0.62]),
      28
    );
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      k.beam(alu, [0, 0, 0], [Math.cos(a) * 0.485, 0.146, Math.sin(a) * 0.485], 0.005, null, 5);
    }
    k.beam(alu, [0, 0, 0], [0, 0.34, 0], 0.012, null, 8);
    k.cyl(white, 0.03, 0.03, 0.05, 0, 0.35, 0, { seg: 12 });
    k.up();
    k.beam(alu, [0.58, 0.6, -1.46], [0.58, 1.02, -1.46], 0.018, null, 8);
    k.box(gold, 0.13, 0.13, 0.32, 0.58, 1.1, -1.46, 0, 0.35, 0, 0.012);
    k.cyl(dark, 0.045, 0.045, 0.12, 0.655, 1.1, -1.66, { seg: 16, rx: Math.PI / 2, ry: 0.35 });
    k.beam(alu, [0.18, 0.8, -1.3], [0.18, 1.62, -1.3], 0.008, null, 6);
    k.box(alu, 1.1, 0.03, 0.44, 0, 0.62, 1.38);
    k.box(white, 0.34, 0.3, 0.3, -0.32, 0.8, 1.4, 0, 0.1, 0, 0.03);
    k.box(web, 0.3, 0.36, 0.22, 0.12, 0.82, 1.42, 0, -0.1, 0, 0.05);
    for (const [x, y] of [
      [0.4, 1.42],
      [0.46, 1.3],
      [0.34, 1.36]
    ])
      k.beam(alu, [x, 0.62, 1.42], [x + 0.03, y, 1.46], 0.01, null, 6);
    return {
      object: k.build(),
      solids: [
        { x: 0, z: -0.85, r: 0.95, top: 0.9 },
        { x: 0, z: 0.75, r: 0.95, top: 0.9 }
      ]
    };
  },

  /** Science station left running by Apollo 17: central station, power source and instruments. */
  alsep() {
    const k = new Kit(),
      white = MAT.whitePlain(),
      gold = MAT.gold(),
      dark = MAT.dark(),
      silver = MAT.silver(),
      fin = MAT.black(),
      alu = MAT.grey();
    k.box(silver, 0.7, 0.05, 0.62, 0, 0.62, 0, 0, 0, 0, 0.01);
    k.box(gold, 0.62, 0.34, 0.54, 0, 0.36, 0, 0, 0, 0, 0.03);
    k.box(white, 0.7, 0.03, 0.62, 0, 0.15, 0);
    for (const [x, z] of [
      [-0.3, -0.26],
      [0.3, -0.26],
      [-0.3, 0.26],
      [0.3, 0.26]
    ])
      k.beam(alu, [x, 0.0, z], [x, 0.62, z], 0.012, null, 6);
    k.beam(alu, [0, 0.62, 0], [0, 1.06, 0], 0.016, null, 8);
    k.cyl(gold, 0.018, 0.018, 0.58, 0.12, 1.28, -0.16, { seg: 12, rx: -0.62, ry: -0.7 });
    k.box(white, 0.1, 0.08, 0.1, 0, 1.06, 0, 0, 0.4, 0, 0.01);
    k.at(3.6, 0, 1.5, 0, 0.3, 0);
    k.cyl(dark, 0.13, 0.13, 0.42, 0, 0.36, 0, { seg: 16 });
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      k.box(fin, 0.014, 0.44, 0.16, Math.sin(a) * 0.2, 0.36, Math.cos(a) * 0.2, 0, a, 0);
    }
    k.box(white, 0.56, 0.04, 0.46, 0, 0.1, 0, 0, 0, 0, 0.01);
    k.up();
    k.at(-3.0, 0, 2.4, 0, 0.7, 0);
    k.box(white, 0.28, 0.24, 0.28, 0, 0.26, 0, 0, 0, 0, 0.02);
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4 + 0.78;
      k.beam(alu, [Math.cos(a) * 0.12, 0.16, Math.sin(a) * 0.12], [Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26], 0.008, null, 6);
    }
    k.up();
    k.at(-1.6, 0, -3.4, 0, -0.4, 0);
    k.cyl(gold, 0.16, 0.2, 0.3, 0, 0.2, 0, { seg: 16 });
    k.cyl(silver, 0.62, 0.66, 0.015, 0, 0.03, 0, { seg: 36 });
    k.up();
    k.at(2.8, 0, -3.1, 0, 1.1, 0);
    k.box(dark, 0.22, 0.1, 0.22, 0, 0.1, 0, 0, 0, 0, 0.01);
    k.beam(alu, [0, 0.1, 0], [0, 0.9, 0], 0.012, null, 8);
    k.up();
    return {
      object: k.build(),
      solids: [
        { x: 0, z: 0, r: 0.5, top: 0.65 },
        { x: 3.6, z: 1.5, r: 0.36, top: 0.6 }
      ],
      cables: [
        [
          [0.3, 0.2],
          [1.6, 0.5],
          [2.6, 1.5],
          [3.4, 1.4]
        ],
        [
          [-0.3, 0.2],
          [-1.2, 1.4],
          [-2.2, 1.5],
          [-2.8, 2.3]
        ],
        [
          [-0.1, -0.3],
          [-0.9, -1.4],
          [-0.8, -2.5],
          [-1.5, -3.2]
        ],
        [
          [0.2, -0.3],
          [1.5, -1.1],
          [1.9, -2.4],
          [2.7, -3.0]
        ],
        [
          [-0.3, 0],
          [-3, -0.6],
          [-7, 0.4],
          [-14, -1.2]
        ],
        [
          [0.3, 0.1],
          [4, -1.0],
          [9, -0.4],
          [16, -3.0]
        ]
      ]
    };
  },

  /** Apollo 11's moonquake detector, with its two solar wings. */
  psep() {
    const k = new Kit(),
      gold = MAT.gold(),
      dark = MAT.dark(),
      alu = MAT.grey(),
      cell = std({ color: 0x15203a, roughness: 0.22, metalness: 0.4 }),
      white = MAT.whitePlain();
    k.box(white, 0.86, 0.04, 0.6, 0, 0.05, 0, 0, 0, 0, 0.01);
    k.box(gold, 0.4, 0.3, 0.36, 0, 0.24, 0, 0, 0, 0, 0.03);
    k.cyl(dark, 0.13, 0.13, 0.16, 0, 0.46, 0, { seg: 20 });
    for (const s of [-1, 1]) {
      k.at(s * 0.86, 0.4, 0, 0, 0, s * 0.95);
      k.box(alu, 1.02, 0.02, 0.78, 0, 0, 0);
      k.box(cell, 0.98, 0.012, 0.74, 0, 0.016, 0);
      for (let i = -4; i <= 4; i++) k.box(alu, 0.006, 0.014, 0.74, i * 0.109, 0.018, 0);
      for (let i = -2; i <= 2; i++) k.box(alu, 0.98, 0.014, 0.006, 0, 0.018, i * 0.15);
      k.up();
      k.beam(alu, [s * 0.3, 0.06, 0.2], [s * 0.9, 0.42, 0.2], 0.01, null, 6);
      k.beam(alu, [s * 0.3, 0.06, -0.2], [s * 0.9, 0.42, -0.2], 0.01, null, 6);
    }
    k.beam(alu, [0, 0.5, 0], [0, 1.16, 0], 0.012, null, 8);
    k.cyl(gold, 0.022, 0.022, 0.42, 0.05, 1.22, 0.1, { seg: 12, rx: 0.5 });
    return { object: k.build(), solids: [{ x: 0, z: 0, r: 0.6, top: 0.5 }] };
  },

  /** A tray of one hundred corner mirrors that still returns laser light to observatories on Earth. */
  reflector() {
    const k = new Kit(),
      alu = MAT.grey(),
      dark = MAT.dark(),
      glass = std({ color: 0xdfe7ee, roughness: 0.05, metalness: 1 });
    k.beam(alu, [-0.24, 0.03, 0.26], [-0.24, 0.03, -0.3], 0.012, null, 6);
    k.beam(alu, [0.24, 0.03, 0.26], [0.24, 0.03, -0.3], 0.012, null, 6);
    k.beam(alu, [-0.24, 0.03, -0.26], [0.24, 0.03, -0.26], 0.012, null, 6);
    k.beam(alu, [-0.22, 0.03, -0.28], [-0.22, 0.24, -0.14], 0.01, null, 6);
    k.beam(alu, [0.22, 0.03, -0.28], [0.22, 0.24, -0.14], 0.01, null, 6);
    k.at(0, 0.17, 0, 0.42, 0, 0);
    k.box(alu, 0.48, 0.06, 0.48, 0, 0, 0, 0, 0, 0, 0.006);
    k.box(dark, 0.455, 0.006, 0.455, 0, 0.031, 0);
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 10; j++)
        k.cyl(glass, 0.0165, 0.0165, 0.006, -0.203 + i * 0.045, 0.036, -0.203 + j * 0.045, { seg: 10 });
    k.up();
    return { object: k.build(), solids: [{ x: 0, z: 0, r: 0.35, top: 0.35 }] };
  },

  /** Titanium tubes of rock left by Perseverance as a back-up store. */
  tubes() {
    const k = new Kit(),
      ti = std({ color: 0xa9a6a0, roughness: 0.32, metalness: 0.9 }),
      white = std({ color: 0xd9d7d0, roughness: 0.5 }),
      dark = MAT.dark(),
      at = [
        [0, 0, 0.4],
        [1.9, 0.7, 1.5],
        [3.7, -0.5, 2.3],
        [-1.8, 1.1, 0.9],
        [-3.4, -0.3, 2.8]
      ];
    for (const [x, z, a] of at) {
      k.at(x, 0.014, z, 0, a, 0);
      k.cyl(white, 0.0115, 0.0115, 0.105, 0, 0, -0.02, { seg: 16, rx: Math.PI / 2 });
      k.cyl(ti, 0.0118, 0.0118, 0.045, 0, 0, 0.055, { seg: 16, rx: Math.PI / 2 });
      k.cyl(ti, 0.0145, 0.0145, 0.012, 0, 0, 0.078, { seg: 16, rx: Math.PI / 2 });
      k.cyl(dark, 0.0145, 0.0145, 0.01, 0, 0, -0.078, { seg: 16, rx: Math.PI / 2 });
      k.up();
    }
    return { object: k.build(), solids: [] };
  },

  /** Full-size model of the Ingenuity helicopter: two rotors, four thin legs and a box no bigger than a football. */
  ingenuity() {
    const k = new Kit(),
      dark = MAT.black(),
      grey = MAT.grey(),
      white = MAT.whitePlain(),
      blade = std({ color: 0x1b1d20, roughness: 0.42, metalness: 0.1 }),
      cell = std({ color: 0x1a2b52, roughness: 0.25, metalness: 0.4 });
    k.box(white, 0.195, 0.165, 0.137, 0, 0.215, 0, 0, 0, 0, 0.012);
    k.box(grey, 0.165, 0.02, 0.112, 0, 0.13, 0, 0, 0, 0, 0.004);
    k.box(dark, 0.05, 0.035, 0.01, 0, 0.19, 0.071, 0, 0, 0, 0.003);
    k.cyl(grey, 0.012, 0.012, 0.3, 0, 0.44, 0, { seg: 14 });
    k.cyl(grey, 0.03, 0.03, 0.045, 0, 0.36, 0, { seg: 18 });
    k.cyl(grey, 0.03, 0.03, 0.045, 0, 0.47, 0, { seg: 18 });
    for (const [y, a] of [
      [0.385, 0.5],
      [0.495, 1.9]
    ])
      for (const f of [0, Math.PI]) {
        k.at(0, y, 0, 0, a + f, 0);
        k.box(blade, 0.1, 0.007, 0.03, 0.075, 0, 0, 0.16, 0, 0, 0.002);
        k.box(blade, 0.3, 0.006, 0.068, 0.265, 0, 0.004, 0.13, 0, 0, 0.002);
        k.box(blade, 0.2, 0.005, 0.045, 0.505, 0, 0.002, 0.09, 0, 0, 0.002);
        k.up();
      }
    k.box(dark, 0.425, 0.008, 0.165, 0, 0.605, 0, 0, 0, 0, 0.002);
    k.box(cell, 0.405, 0.004, 0.15, 0, 0.611, 0, 0, 0, 0, 0.001);
    k.cyl(grey, 0.003, 0.003, 0.14, 0.12, 0.68, 0, { seg: 6 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4,
        c = Math.cos(a),
        q = Math.sin(a);
      k.beam(dark, [c * 0.07, 0.29, q * 0.06], [c * 0.3, 0.02, q * 0.3], 0.0055, null, 8);
      k.sphere(grey, 0.014, c * 0.3, 0.014, q * 0.3, { seg: 10 });
    }
    return { object: k.build(), solids: [{ x: 0, z: 0, r: 0.35, top: 0.6 }] };
  },

  /** Venera 13: a pressure sphere on a landing ring, with its lens caps lying where they fell. */
  venera() {
    const k = new Kit(),
      hull = std({ color: 0x8d8a80, roughness: 0.55, metalness: 0.5 }),
      dark = MAT.dark(),
      ring = std({ color: 0x6c665a, roughness: 0.7, metalness: 0.5 }),
      white = std({ color: 0xb9b3a4, roughness: 0.8 }),
      black = MAT.black();
    k.lathe(
      ring,
      [
        [0.68, 0.02],
        [0.98, 0.0],
        [1.06, 0.1],
        [1.02, 0.24],
        [0.74, 0.26],
        [0.66, 0.14],
        [0.68, 0.02]
      ],
      48
    );
    for (let i = 0; i < 48; i++) {
      const a = (i * TAU) / 48;
      k.box(ring, 0.03, 0.14, 0.09, Math.sin(a) * 1.04, 0.03, Math.cos(a) * 1.04, 0, a, 0);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12,
        b = a + (i % 2 ? 0.26 : -0.26);
      k.beam(
        dark,
        [Math.sin(a) * 0.86, 0.22, Math.cos(a) * 0.86],
        [Math.sin(b) * 0.4, 0.78, Math.cos(b) * 0.4],
        0.022,
        null,
        8
      );
    }
    k.sphere(hull, 0.48, 0, 1.12, 0, { seg: 40 });
    k.cyl(ring, 0.5, 0.5, 0.07, 0, 1.12, 0, { seg: 40 });
    k.cyl(white, 0.3, 0.3, 0.34, 0, 1.7, 0, { seg: 32 });
    k.lathe(
      hull,
      [
        [0.3, 1.72],
        [0.98, 1.78],
        [1.0, 1.82],
        [0.3, 1.84]
      ],
      48
    );
    k.cyl(hull, 0.27, 0.2, 0.44, 0, 2.05, 0, { seg: 32 });
    k.tube(
      black,
      Array.from({ length: 60 }, (_, i) => [Math.cos(i * 0.62) * 0.205, 1.9 + i * 0.0125, Math.sin(i * 0.62) * 0.205]),
      0.01,
      240,
      6
    );
    k.sphere(dark, 0.06, 0, 2.7, 0);
    for (const s of [0, Math.PI]) {
      k.at(0, 0, 0, 0, s, 0);
      k.box(dark, 0.2, 0.16, 0.14, 0, 0.92, 0.5, 0.3, 0, 0, 0.02);
      k.cyl(MAT.glass(), 0.045, 0.045, 0.02, 0, 0.9, 0.585, { seg: 20, rx: 1.87 });
      k.cyl(white, 0.1, 0.1, 0.045, 0.12, 0.02, 1.55, { seg: 24 });
      k.up();
    }
    k.beam(dark, [0.72, 0.34, 0.6], [1.3, 0.05, 1.22], 0.018, null, 8);
    k.box(white, 0.12, 0.05, 0.12, 1.32, 0.03, 1.24, 0, 0.7, 0, 0.01);
    for (let i = 0; i < 8; i++)
      k.box(i % 2 ? white : black, 0.05, 0.012, 0.09, -0.55 - i * 0.05, 0.27, 0.86 - i * 0.035, 0, 0.6, 0);
    return { object: k.build(), solids: [{ x: 0, z: 0, r: 1.1, top: 1.8 }] };
  },

  /** Huygens as it came to rest on Titan in 2005: a 1.3 m saucer with spin vanes, sunk a little into damp grit. */
  huygens() {
    const k = new Kit(),
      shell = std({ color: 0xa9a294, roughness: 0.5, metalness: 0.55 }),
      foam = std({ color: 0xb79d6a, roughness: 0.85 }),
      dark = MAT.dark(),
      black = MAT.black(),
      white = MAT.whitePlain(),
      silver = MAT.silver();
    k.at(0, 0, 0, 0.05, 0, 0.09);
    k.lathe(
      shell,
      [
        [0, -0.1],
        [0.22, -0.085],
        [0.42, -0.02],
        [0.56, 0.09],
        [0.645, 0.22],
        [0.655, 0.27],
        [0.63, 0.31]
      ],
      64
    );
    k.lathe(
      foam,
      [
        [0.63, 0.31],
        [0.6, 0.37],
        [0.52, 0.42],
        [0.5, 0.425],
        [0, 0.43]
      ],
      64
    );
    k.torus(silver, 0.652, 0.012, 0, 0.255, 0, { seg: 72 });
    for (let i = 0; i < 36; i++) {
      const a = (i * TAU) / 36;
      k.box(silver, 0.012, 0.085, 0.06, Math.sin(a) * 0.615, 0.12, Math.cos(a) * 0.615, 0, a, 0.42);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + 0.5;
      k.box(dark, 0.09, 0.1, 0.07, Math.sin(a) * 0.6, 0.33, Math.cos(a) * 0.6, 0, a, 0, 0.012);
    }
    k.cyl(white, 0.155, 0.155, 0.17, 0.1, 0.51, -0.12, { seg: 32 });
    k.cyl(black, 0.135, 0.135, 0.02, 0.1, 0.6, -0.12, { seg: 32 });
    k.cyl(white, 0.075, 0.075, 0.12, -0.27, 0.485, 0.16, { seg: 24 });
    k.box(foam, 0.2, 0.1, 0.16, -0.22, 0.475, -0.2, 0, 0.5, 0, 0.02);
    for (const [x, z] of [
      [0.33, 0.2],
      [-0.05, 0.36]
    ]) {
      k.cyl(silver, 0.035, 0.035, 0.1, x, 0.47, z, { seg: 16 });
      k.cyl(silver, 0.055, 0.02, 0.02, x, 0.53, z, { seg: 20 });
    }
    k.beam(silver, [0.42, 0.42, -0.22], [0.42, 0.72, -0.22], 0.006, null, 6);
    // Camera and light windows beside the rim, and the parachute lines where they fell.
    k.box(black, 0.12, 0.09, 0.05, 0.2, 0.2, 0.595, 0.35, 0.33, 0, 0.012);
    k.cyl(MAT.glass(), 0.022, 0.022, 0.012, 0.19, 0.2, 0.625, { seg: 16, rx: Math.PI / 2 + 0.35 });
    k.up();
    for (let i = 0; i < 5; i++)
      k.tube(
        white,
        [
          [0.1 + i * 0.012, 0.6, -0.16],
          [0.18 + i * 0.05, 0.42, -0.52],
          [0.24 + i * 0.09, 0.06, -0.86],
          [0.5 + i * 0.16, 0.012, -1.25 - i * 0.1],
          [1.0 + i * 0.12, 0.01, -1.6 - i * 0.22]
        ],
        0.0035,
        40,
        5
      );
    return { object: k.build(), solids: [{ x: 0, z: 0, r: 0.68, top: 0.5 }] };
  },

  shipwreck
};

/**
 * Build a named prop. Returns { object, solids, lamp } or null when the name is unknown.
 * day teaches its materials about local light. cables(path) receives ground paths in the prop's own frame.
 */
export function makeProp(name, day, options = {}) {
  const make = MAKERS[name];
  if (!make) return null;
  const p = make(options);
  day.adopt(p.object);
  return { ...p, lamp: p.object.userData.lamp || null };
}

/** Flat ribbon cable lying on uneven ground. toWorld maps a point of the path to [x, z]; ground gives its height. */
export function cable(path, toWorld, ground, day) {
  const c = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z))),
    n = Math.max(8, Math.ceil(c.getLength() / 0.18)),
    P = [],
    I = [],
    a = new THREE.Vector3(),
    t = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    c.getPoint(i / n, a);
    c.getTangent(i / n, t);
    for (const s of [-1, 1]) {
      const [x, z] = toWorld(a.x - t.z * s * 0.022, a.z + t.x * s * 0.022);
      P.push(x, ground(x, z) + 0.022 + 0.012 * Math.sin(i * 0.9), z);
    }
    if (i < n) {
      const q = i * 2;
      I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return new THREE.Mesh(g, day.lit(std({ color: 0xb08a4e, roughness: 0.6, side: THREE.DoubleSide })));
}
