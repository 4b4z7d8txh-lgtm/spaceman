// The launch vehicle: a two-stage kerosene and liquid-oxygen rocket about 71 m tall with the ship on top.
// Origin: engine exit plane of the first stage, on the centre line.
import * as THREE from 'three';
import { Kit, canvas, canvasTexture, normalCanvas, seeded, grime, disposeTree } from './kit.js';
import { MAT } from './materials.js';
import { Ship, patchCanvas } from './ship.js';

export const R = 2.6;
export const S1_H = 40,
  INTER = 5.2,
  S2_H = 11.5;
const S1_BASE = 2.2; // engine section below the tanks

function hull(h, { name = false, frost = 0.35, frostTop = 0.06, seed = 1, bands = [] } = {}) {
  const px = 2048,
    py = Math.round(Math.min(4096, (2048 * h) / (2 * Math.PI * R)));
  const color = canvas(px, py, (c, w, H) => {
    const r = seeded(seed),
      m = H / h;
    c.fillStyle = '#dcdad4';
    c.fillRect(0, 0, w, H);
    for (let i = 0; i < 12; i++)
      for (let y = 0; y < h / 2.4; y++) {
        const v = 214 + r() * 9;
        c.fillStyle = `rgb(${v},${v - 1},${v - 4})`;
        c.fillRect((i * w) / 12, H - (y + 1) * 2.4 * m, w / 12 - 1, 2.4 * m - 1);
      }
    for (const [y0, y1, col] of bands) {
      c.fillStyle = col;
      c.fillRect(0, H - y1 * m, w, (y1 - y0) * m);
    }
    c.strokeStyle = 'rgba(88,86,82,.50)';
    c.lineWidth = 2;
    for (let y = 0; y < h; y += 2.4) {
      c.beginPath();
      c.moveTo(0, H - y * m);
      c.lineTo(w, H - y * m);
      c.stroke();
    }
    // Frost over the cold oxygen tank.
    for (let i = 0; i < 2600 * frost; i++) {
      const y = H * (frostTop + (0.62 - frostTop) * r()),
        g = r();
      c.fillStyle = `rgba(246,250,255,${0.05 + g * 0.1})`;
      const s = 4 + r() * 38;
      c.beginPath();
      c.ellipse(r() * w, y, s, s * (1 + r() * 2.5), 0, 0, 7);
      c.fill();
    }
    grime(c, w, H, r, { spots: 700, streaks: 240, dark: 0.055 });
    if (name) {
      for (const x of [0.25, 0.75]) {
        c.save();
        c.translate(w * x, H * 0.45);
        c.rotate(-Math.PI / 2);
        c.fillStyle = '#15181c';
        c.font = `640 ${Math.round(2.35 * m)}px Archivo, sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('SPACEMAN', 0, 0);
        c.restore();
      }
      const pc = patchCanvas(512),
        s = 2.5 * m;
      for (const x of [0.25, 0.75]) c.drawImage(pc, w * x - s / 2, H * 0.085, s, s);
    }
  });
  const bump = canvas(px / 2, py / 2, (c, w, H) => {
    const m = H / h;
    c.fillStyle = '#808080';
    c.fillRect(0, 0, w, H);
    for (let y = 0; y < h; y += 2.4) {
      c.fillStyle = '#9c9c9c';
      c.fillRect(0, H - y * m - 3, w, 5);
      c.fillStyle = '#5a5a5a';
      c.fillRect(0, H - y * m + 2, w, 1.5);
    }
    c.fillStyle = '#6e6e6e';
    for (let i = 0; i < 12; i++) c.fillRect((i * w) / 12, 0, 1.5, H);
    c.fillStyle = '#8c8c8c';
    for (let i = 0; i < 96; i++) c.fillRect((i * w) / 96, 0, 1, H);
  });
  return { map: canvasTexture(color), normalMap: canvasTexture(normalCanvas(bump, 1.4), { srgb: false }) };
}

export class Rocket {
  constructor() {
    const o = (this.object = new THREE.Group());
    const M = {
      white: MAT.whitePlain(),
      black: MAT.black(),
      carbon: MAT.carbon(),
      steel: MAT.steel(),
      dark: MAT.dark(),
      nozzle: MAT.nozzle(),
      grey: MAT.grey(),
      hot: MAT.nozzleHot()
    };
    // --- first stage ---
    this.stage1 = new THREE.Group();
    o.add(this.stage1);
    const h1 = hull(S1_H, {
      name: true,
      seed: 21,
      bands: [
        [0, 1.4, '#1b1d20'],
        [38.4, 40, '#1b1d20']
      ]
    });
    const skin1 = new THREE.MeshStandardMaterial({ ...h1, roughness: 0.42, metalness: 0 });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(R, R, S1_H, 96, 1, true), skin1);
    tank.position.y = S1_BASE + S1_H / 2;
    this.stage1.add(tank);
    const k = new Kit(),
      yI = S1_BASE + S1_H;
    k.cyl(M.black, R + 0.24, R + 0.02, S1_BASE, 0, S1_BASE / 2 + 0.55, 0, { seg: 64, open: true });
    k.cyl(M.dark, R + 0.12, R + 0.12, 0.08, 0, 1.45, 0, { seg: 64 });
    const noz = (x, z) => {
      k.lathe(
        M.nozzle,
        [
          [0.16, 1.5],
          [0.2, 1.25],
          [0.3, 0.95],
          [0.42, 0.52],
          [0.5, 0.05],
          [0.52, 0],
          [0.47, 0.06],
          [0.38, 0.52],
          [0.26, 0.95],
          [0.16, 1.2]
        ],
        28,
        x,
        0,
        z
      );
      k.cyl(M.steel, 0.21, 0.17, 0.3, x, 1.5, z, { seg: 16 });
      for (let i = 0; i < 4; i++) k.torus(M.steel, 0.29 + i * 0.055, 0.012, x, 0.95 - i * 0.24, z, { seg: 24, tube: 4 });
    };
    noz(0, 0);
    for (let i = 0; i < 8; i++) noz(Math.sin((i * Math.PI) / 4) * 1.72, Math.cos((i * Math.PI) / 4) * 1.72);
    // Cable raceways, feed line and hold-down lugs.
    for (const a of [0, Math.PI]) {
      k.at(0, S1_BASE + S1_H / 2, 0, 0, a, 0);
      k.box(M.white, 0.42, S1_H - 0.6, 0.24, 0, 0, R + 0.1, 0, 0, 0, 0.05);
      for (let y = -18; y <= 18; y += 3) k.box(M.grey, 0.5, 0.1, 0.27, 0, y, R + 0.1);
      k.up();
    }
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      k.at(0, 0, 0, 0, a, 0)
        .box(M.steel, 0.5, 0.9, 0.42, 0, 1.5, R + 0.3, 0, 0, 0, 0.06)
        .up();
    }
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      k.at(0, yI - 1.2, 0, 0, a + 0.4, 0)
        .box(M.black, 0.55, 0.7, 0.14, 0, 0, R + 0.04, 0, 0, 0, 0.04)
        .up();
    }
    // Interstage: bare carbon fibre with stiffening ribs.
    k.cyl(M.carbon, R, R, INTER, 0, yI + INTER / 2, 0, { seg: 96, open: true });
    k.cyl(M.dark, R - 0.06, R - 0.06, INTER, 0, yI + INTER / 2, 0, { seg: 48, open: true, rx: Math.PI });
    for (let y = 0.4; y < INTER; y += 0.88) k.torus(M.black, R + 0.005, 0.045, 0, yI + y, 0, { seg: 96, tube: 6 });
    k.sphere(M.steel, R - 0.1, 0, yI - 0.9, 0, { seg: 48, sy: 0.42, theta: Math.PI / 2 });
    this.stage1.add(k.build());
    // --- second stage ---
    const y2 = yI + INTER;
    this.stage2 = new THREE.Group();
    o.add(this.stage2);
    const h2 = hull(S2_H, { frost: 0.5, frostTop: 0.12, seed: 44, bands: [[S2_H - 0.8, S2_H, '#1b1d20']] });
    const t2 = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, S2_H, 96, 1, true),
      new THREE.MeshStandardMaterial({ ...h2, roughness: 0.42, metalness: 0 })
    );
    t2.position.y = y2 + S2_H / 2;
    this.stage2.add(t2);
    const q = new Kit();
    q.lathe(
      M.hot,
      [
        [0.24, y2 - 0.2],
        [0.34, y2 - 0.7],
        [0.72, y2 - 1.8],
        [1.08, y2 - 3.0],
        [1.32, y2 - 4.2],
        [1.35, y2 - 4.2],
        [1.1, y2 - 2.98],
        [0.74, y2 - 1.76],
        [0.38, y2 - 0.7]
      ],
      56
    );
    for (let i = 0; i < 5; i++) q.torus(M.steel, 0.55 + i * 0.17, 0.02, 0, y2 - 1.15 - i * 0.66, 0, { seg: 48, tube: 5 });
    q.cyl(M.steel, 0.34, 0.5, 0.7, 0, y2 - 0.05, 0, { seg: 24 });
    q.sphere(M.steel, R - 0.05, 0, y2 + 0.1, 0, { seg: 48, sy: -0.36, theta: Math.PI / 2 });
    q.torus(M.steel, R - 0.03, 0.06, 0, y2 + 0.02, 0, { seg: 72 });
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      q.sphere(M.dark, 0.34, Math.sin(a) * 1.75, y2 - 0.42, Math.cos(a) * 1.75, { seg: 16 });
    }
    q.at(0, y2 + S2_H / 2, 0, 0, 0, 0)
      .box(M.white, 0.34, S2_H - 0.5, 0.18, 0, 0, R + 0.07, 0, 0, 0, 0.04)
      .up();
    // Adapter that carries the ship: panels open around the service module.
    const yA = y2 + S2_H;
    q.cyl(M.white, R, R - 0.1, 0.7, 0, yA + 0.35, 0, { seg: 72, open: true });
    this.stage2.add(q.build());
    this.adapter = new THREE.Group();
    o.add(this.adapter);
    this.panels = [];
    const H = 5.9;
    for (let i = 0; i < 4; i++) {
      const p = new Kit();
      const mat = i % 2 ? M.white : M.white;
      p.cyl(mat, R - 0.1, 2.17, H, 0, H / 2, 0, { seg: 24, open: true, arc: Math.PI / 2 - 0.012, start: (i * Math.PI) / 2 });
      p.cyl(M.dark, R - 0.16, 2.12, H, 0, H / 2, 0, {
        seg: 24,
        open: true,
        arc: Math.PI / 2 - 0.012,
        start: (i * Math.PI) / 2
      });
      const g = p.build();
      g.children.forEach((m) => {
        m.material = m.material.clone();
        m.material.side = THREE.DoubleSide;
      });
      const a = (i * Math.PI) / 2 + Math.PI / 4,
        hinge = new THREE.Group();
      hinge.position.y = yA + 0.7;
      hinge.add(g);
      this.adapter.add(hinge);
      this.panels.push({ hinge, axis: new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)) });
    }
    // --- the ship and its launch escape tower ---
    this.ship = new Ship();
    this.ship.setLegs(0);
    this.ship.setWings(0);
    this.shipY = yA + 0.95 - 0.62;
    this.ship.object.position.y = this.shipY;
    o.add(this.ship.object);
    const e = new Kit(),
      yT = this.shipY + this.ship.top;
    e.lathe(
      M.white,
      [
        [1.02, yT - 1.55],
        [0.99, yT - 1.0],
        [0.92, yT - 0.55],
        [0.78, yT - 0.18],
        [0.62, yT + 0.05]
      ],
      40
    );
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      e.beam(M.grey, [Math.sin(a) * 0.62, yT, Math.cos(a) * 0.62], [Math.sin(a) * 0.36, yT + 2.3, Math.cos(a) * 0.36], 0.05);
      e.beam(
        M.grey,
        [Math.sin(a) * 0.62, yT, Math.cos(a) * 0.62],
        [Math.sin(a + 1.57) * 0.36, yT + 2.3, Math.cos(a + 1.57) * 0.36],
        0.03
      );
    }
    e.cyl(M.white, 0.42, 0.4, 4.3, 0, yT + 4.45, 0, { seg: 32 });
    e.lathe(
      M.white,
      [
        [0.4, yT + 6.6],
        [0.28, yT + 7.3],
        [0.1, yT + 7.9],
        [0.05, yT + 8.6],
        [0, yT + 8.6]
      ],
      24
    );
    e.cyl(M.black, 0.43, 0.43, 0.28, 0, yT + 5.9, 0, { seg: 32 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      e.at(Math.sin(a) * 0.5, yT + 2.55, Math.cos(a) * 0.5, 0, a, 0)
        .cyl(M.nozzle, 0.19, 0.08, 0.6, 0, -0.1, 0.06, { rx: -0.5, seg: 18, open: true })
        .up();
    }
    this.les = e.build();
    o.add(this.les);
    this.height = yT + 8.6;
    this.y2 = y2;
    this.yA = yA;
    this.hatchY = this.shipY + 2.3 + 3.1 + 0.12 + 0.86;
    this.mats = M;
  }

  openPanels(t) {
    for (const p of this.panels) p.hinge.quaternion.setFromAxisAngle(p.axis, t * 0.9);
  }

  dispose() {
    this.ship.dispose();
    disposeTree(this.object);
  }
}
