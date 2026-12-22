// The launch complex: pad mound with a flame trench, service tower, lightning masts, tanks and floodlights.
// Origin: ground level under the rocket. +X is the ocean, -Z is the tower side.
import * as THREE from 'three';
import { Kit, disposeTree, seeded } from './kit.js';
import { MAT } from './materials.js';

export const DECK = 9.2; // height of the engine exit plane above the ground

export class Pad {
  constructor(hatchY) {
    const o = (this.object = new THREE.Group());
    const M = {
      con: MAT.concrete(),
      tower: MAT.tower(),
      red: MAT.towerRed(),
      dark: MAT.dark(),
      steel: MAT.steel(),
      white: MAT.whitePlain(),
      grey: MAT.grey(),
      glass: MAT.glass(),
      lamp: MAT.lampWarm(26),
      win: MAT.lampWarm(5),
      beacon: MAT.lampRed(16)
    };
    this.mats = M;
    const k = new Kit();
    // Mound: two sloped halves either side of the trench, which runs east to west.
    const mound = (s) => {
      const sh = new THREE.Shape();
      sh.moveTo(-58, 0);
      sh.lineTo(58, 0);
      sh.lineTo(38, 7.4);
      sh.lineTo(-38, 7.4);
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 30, bevelEnabled: false });
      g.translate(0, 0, s > 0 ? 6.5 : -36.5);
      k.add(M.con, g);
      const side = new THREE.Shape();
      side.moveTo(0, 0);
      side.lineTo(16, 0);
      side.lineTo(0, 7.4);
      side.closePath();
      const g2 = new THREE.ExtrudeGeometry(side, { depth: 76, bevelEnabled: false });
      g2.rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2);
      g2.translate(s > 0 ? 38 : -38, 0, s > 0 ? 36.5 : -36.5);
      k.add(M.con, g2);
    };
    mound(1);
    mound(-1);
    k.box(M.dark, 116, 0.4, 13, 0, -0.1, 0);
    // Flame deflector: a steel wedge that splits the exhaust both ways.
    {
      const s = new THREE.Shape();
      s.moveTo(-17, 0);
      s.quadraticCurveTo(-3.6, 0.7, 0, 6.6);
      s.quadraticCurveTo(3.6, 0.7, 17, 0);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 12.8, bevelEnabled: false });
      g.translate(0, 0.1, -6.4);
      k.add(M.dark, g);
    }
    // Launch mount: ring table on eight legs with hold-down arms.
    k.torus(M.steel, 4.1, 0.55, 0, DECK - 0.9, 0, { seg: 40, tube: 8 });
    k.cyl(M.grey, 5.0, 4.6, 0.7, 0, DECK - 1.15, 0, { seg: 40, open: true });
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const c = Math.cos(a),
        s = Math.sin(a);
      k.beam(M.steel, [c * 4.6, DECK - 1.2, s * 4.6], [c * 6.2, Math.abs(s * 9) < 6.5 ? 0 : 7.2, s * 9.0], 0.34, null, 10);
    }
    k.box(M.grey, 13, 0.5, 17, -9.5, 7.6, 0);
    k.box(M.grey, 13, 0.5, 17, 9.5, 7.6, 0);
    this.clamps = [];
    // Service tower.
    const tx = 0,
      tz = -15.5,
      W = 9,
      top = hatchY + 14;
    for (const [x, z] of [
      [-W / 2, -W / 2],
      [W / 2, -W / 2],
      [W / 2, W / 2],
      [-W / 2, W / 2]
    ])
      k.beam(M.tower, [tx + x, 7.4, tz + z], [tx + x, top, tz + z], 0.55, 0.55);
    const bay = 6,
      floors = Math.floor((top - 7.4) / bay);
    for (let f = 1; f <= floors; f++) {
      const y = 7.4 + f * bay;
      k.box(M.tower, W, 0.22, W, tx, y, tz);
      for (const [x, z, sx, sz] of [
        [0, -W / 2, W, 0.3],
        [0, W / 2, W, 0.3],
        [-W / 2, 0, 0.3, W],
        [W / 2, 0, 0.3, W]
      ]) {
        k.box(M.tower, sx, 0.42, sz, tx + x, y - 0.2, tz + z);
        k.box(M.tower, sx, 0.05, sz * 0.2 + (sz === W ? W * 0.8 : 0), tx + x, y + 1.1, tz + z);
      }
      for (const [a, b] of [
        [
          [-W / 2, -W / 2],
          [W / 2, -W / 2]
        ],
        [
          [W / 2, -W / 2],
          [W / 2, W / 2]
        ],
        [
          [W / 2, W / 2],
          [-W / 2, W / 2]
        ],
        [
          [-W / 2, W / 2],
          [-W / 2, -W / 2]
        ]
      ]) {
        const u = f % 2 ? a : b,
          v = f % 2 ? b : a;
        k.beam(M.tower, [tx + u[0], y - bay, tz + u[1]], [tx + v[0], y, tz + v[1]], 0.13, null, 5);
      }
      if (f % 2 === 0) k.box(M.lamp, 0.55, 0.1, 0.18, tx + (f % 4 ? 2.6 : -2.6), y - 0.35, tz + W / 2 + 0.1);
      k.box(M.lamp, 0.26, 0.07, 0.26, tx + W / 2 - 0.7, y - 0.28, tz - 1.5);
    }
    k.box(M.red, 3.0, top - 7.4 + 4, 3.0, tx - 2.4, 7.4 + (top - 7.4 + 4) / 2, tz - 2.2);
    for (const s of [0, 1])
      k.beam(
        M.grey,
        [tx + 3.4 + s * 0.5, 7.4, tz + W / 2 - 0.5],
        [tx + 3.4 + s * 0.5, top - 14, tz + W / 2 - 0.5],
        0.16,
        null,
        8
      );
    k.lattice(M.tower, tx, tz, top, top + 16, 3, 1.1, 2.6, 0.1);
    k.sphere(M.beacon, 0.42, tx, top + 16.4, tz, { seg: 12 });
    // Umbilical arms that stay with the tower.
    this.arms = [];
    for (const [y, len] of [
      [DECK + 20, 9.6],
      [DECK + 46.5, 9.4],
      [DECK + 57, 9.2]
    ]) {
      const a = new Kit();
      a.lattice(M.tower, 0, 0, 0, len, 1.3, 0.9, 1.5, 0.05);
      const g = a.build();
      g.rotation.x = Math.PI / 2;
      const hinge = new THREE.Group();
      hinge.position.set(tx + 3.6, y, tz + W / 2);
      hinge.add(g);
      const hose = new Kit();
      hose.tube(
        M.dark,
        [
          [0, -0.5, 1],
          [0, -1.4, len * 0.5],
          [-0.8, -0.8, len * 0.85],
          [-2.2, 0.2, len + 0.4]
        ],
        0.13,
        20,
        6
      );
      const hg = hose.build();
      hinge.add(hg);
      o.add(hinge);
      this.arms.push({ hinge, open: 1.25 });
    }
    // Crew access arm with the white room at the hatch.
    {
      const a = new Kit(),
        len = 11.3;
      a.box(M.white, 2.1, 0.22, len, 0, 0, len / 2);
      a.box(M.white, 2.1, 0.16, len, 0, 2.5, len / 2);
      for (let z = 0.4; z < len; z += 1.35)
        for (const x of [-1.02, 1.02]) {
          a.beam(M.grey, [x, 0, z], [x, 2.5, z], 0.05);
          a.beam(M.grey, [x, 0, z], [x, 2.5, Math.min(len, z + 1.35)], 0.03);
        }
      a.box(M.white, 3.0, 3.0, 2.5, 0, 1.3, len + 0.5, 0, 0, 0, 0.12);
      a.box(M.lamp, 1.2, 0.06, 0.3, 0, 2.38, 3);
      a.box(M.lamp, 1.2, 0.06, 0.3, 0, 2.38, 7);
      const g = a.build();
      const hinge = new THREE.Group();
      hinge.position.set(tx - 4.2, hatchY - 1.1, tz + W / 2);
      hinge.rotation.y = 0.4;
      hinge.add(g);
      o.add(hinge);
      this.crewArm = { hinge, open: -1.45, base: 0.4 };
    }
    // Lightning masts and catenary wires.
    const masts = [
      [-62, -58],
      [66, -56],
      [2, 82]
    ];
    for (const [x, z] of masts) {
      k.lattice(M.tower, x, z, 0, 108, 9, 2.4, 6, 0.17);
      k.beam(M.white, [x, 108, z], [x, 132, z], 0.5, null, 10);
      k.sphere(M.beacon, 0.6, x, 108.4, z, { seg: 10 });
      k.sphere(M.beacon, 0.5, x, 132.4, z, { seg: 10 });
      k.sphere(M.beacon, 0.45, x, 54, z + 3, { seg: 10 });
    }
    for (let i = 0; i < 3; i++) {
      const a = masts[i],
        b = masts[(i + 1) % 3];
      k.tube(
        M.dark,
        [0, 0.25, 0.5, 0.75, 1].map((t) => [
          a[0] + (b[0] - a[0]) * t,
          132 - Math.sin(Math.PI * t) * 9,
          a[1] + (b[1] - a[1]) * t
        ]),
        0.05,
        24,
        4
      );
    }
    // Water tower for the sound-suppression deluge, propellant spheres and service buildings.
    for (const [x, z] of [
      [-3, -3],
      [3, -3],
      [3, 3],
      [-3, 3]
    ])
      k.beam(M.grey, [-84 + x * 1.3, 0, 30 + z * 1.3], [-84 + x, 62, 30 + z], 0.35, null, 8);
    k.cyl(M.white, 5.2, 5.2, 13, -84, 68, 30, { seg: 32 });
    k.sphere(M.white, 5.2, -84, 74.5, 30, { seg: 32, sy: 0.35, theta: Math.PI / 2 });
    k.sphere(M.white, 5.2, -84, 61.5, 30, { seg: 32, sy: -0.4, theta: Math.PI / 2 });
    k.beam(M.grey, [-84, 0, 30], [-84, 60, 30], 0.7, null, 12);
    for (const [x, z] of [
      [-128, -96],
      [-104, -112]
    ]) {
      k.sphere(M.white, 9.2, x, 13, z, { seg: 40 });
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        k.beam(
          M.grey,
          [x + Math.cos(a) * 9, 0, z + Math.sin(a) * 9],
          [x + Math.cos(a) * 8.8, 13, z + Math.sin(a) * 8.8],
          0.28,
          null,
          7
        );
      }
    }
    const r = seeded(7);
    for (const [x, z, w, h, d] of [
      [-120, 62, 26, 7, 16],
      [-168, 18, 20, 9, 34],
      [-96, 112, 18, 5, 12],
      [-190, -70, 30, 12, 22],
      [70, -120, 16, 5, 10]
    ]) {
      k.box(M.con, w, h, d, x, h / 2, z);
      k.box(M.dark, w * 0.4, 1.4, d * 0.4, x + 3, h + 0.7, z);
      for (let i = 0; i < w / 3; i++)
        if (r() > 0.45) k.box(M.win, 1.3, 0.9, 0.08, x - w / 2 + 1.8 + i * 3, h * 0.6, z + d / 2 + 0.03);
      for (let i = 0; i < d / 3; i++)
        if (r() > 0.45) k.box(M.win, 0.08, 0.9, 1.3, x + w / 2 + 0.03, h * 0.6, z - d / 2 + 1.8 + i * 3);
    }
    // Floodlight banks aimed at the rocket.
    this.floods = [];
    for (const [x, z] of [
      [58, 34],
      [50, -46],
      [-56, 40],
      [-50, -44],
      [20, 66],
      [88, 2]
    ]) {
      k.lattice(M.tower, x, z, 0, 20, 1.6, 0.9, 1.9, 0.07);
      const a = Math.atan2(-x, -z);
      k.at(x, 21.6, z, 0, a, 0).at(0, 0, 0, -0.25);
      k.box(M.dark, 4.4, 2.6, 0.3, 0, 0, 0);
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 2; j++)
          k.cyl(M.lamp, 0.42, 0.42, 0.12, -1.6 + i * 1.07, -0.6 + j * 1.2, 0.2, { rx: Math.PI / 2, seg: 14 });
      k.up().up();
      this.floods.push(new THREE.Vector3(x, 21.6, z));
    }
    o.add(k.build());
    this.object = o;
  }

  /** 0 = connected, 1 = swung clear. */
  setArms(t) {
    const e = t * t * (3 - 2 * t);
    for (const a of this.arms) a.hinge.rotation.y = a.open * e;
  }
  setCrewArm(t) {
    const e = t * t * (3 - 2 * t);
    this.crewArm.hinge.rotation.y = this.crewArm.base + (this.crewArm.open - this.crewArm.base) * e;
  }

  dispose() {
    disposeTree(this.object);
  }
}
