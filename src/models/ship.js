// "Meridian", the player's spacecraft: a crew capsule on a service module with fold-out legs and solar wings.
// One ship flies every leg of the journey. Origin: centre of the footpads when standing (y = 0 is the ground).
import * as THREE from 'three';
import { Kit, canvas, canvasTexture, normalCanvas, seeded, grime, disposeTree } from './kit.js';
import { MAT } from './materials.js';

const SM_Y = 2.3; // underside of the service module above the footpads
const SM_H = 3.1,
  SM_R = 2.0,
  CAP_H = 3.5,
  CAP_R = 2.12;

function capsuleSkin() {
  return canvas(2048, 1024, (c, w, h) => {
    const r = seeded(12);
    c.fillStyle = '#d6d4cd';
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 48; x++) {
        const v = 205 + r() * 16;
        c.fillStyle = `rgb(${v},${v - 1},${v - 5})`;
        c.fillRect(((x + (y % 2) * 0.5) * w) / 48 + 1, (y * h) / 16 + 1, w / 48 - 2, h / 16 - 2);
      }
    c.strokeStyle = 'rgba(70,70,72,.55)';
    c.lineWidth = 2;
    for (let y = 0; y <= 16; y++) {
      c.beginPath();
      c.moveTo(0, (y * h) / 16);
      c.lineTo(w, (y * h) / 16);
      c.stroke();
    }
    grime(c, w, h, r, { spots: 500, streaks: 70, dark: 0.07 });
    // Name and stripe on both sides.
    for (const x of [w * 0.25, w * 0.75]) {
      c.fillStyle = '#1d2126';
      c.font = '600 78px Archivo, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('MERIDIAN', x, h * 0.8);
      c.fillStyle = '#b4552d';
      c.fillRect(x - 230, h * 0.875, 460, 9);
    }
  });
}

export function patchCanvas(size = 512) {
  return canvas(size, size, (c, w) => {
    const R = w / 2;
    c.translate(R, R);
    c.fillStyle = '#0f1720';
    c.beginPath();
    c.arc(0, 0, R * 0.97, 0, 7);
    c.fill();
    c.strokeStyle = '#d9d3c6';
    c.lineWidth = R * 0.05;
    c.beginPath();
    c.arc(0, 0, R * 0.92, 0, 7);
    c.stroke();
    c.save();
    c.beginPath();
    c.arc(0, 0, R * 0.87, 0, 7);
    c.clip();
    const g = c.createLinearGradient(0, R * 0.2, 0, R);
    g.addColorStop(0, '#6d9cc7');
    g.addColorStop(1, '#1b3f66');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, R * 1.75, R * 1.5, 0, 7);
    c.fill();
    c.strokeStyle = '#d9d3c6';
    c.lineWidth = R * 0.03;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.ellipse(R * 0.1, -R * 0.12, R * (0.34 + i * 0.2), R * (0.13 + i * 0.085), -0.45, 0, 7);
      c.stroke();
    }
    c.fillStyle = '#e0a070';
    c.beginPath();
    c.arc(R * 0.1, -R * 0.12, R * 0.12, 0, 7);
    c.fill();
    c.strokeStyle = '#f3ede2';
    c.lineWidth = R * 0.055;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-R * 0.62, R * 0.52);
    c.quadraticCurveTo(-R * 0.36, -R * 0.35, R * 0.55, -R * 0.6);
    c.stroke();
    c.restore();
  });
}

function solarCanvas() {
  return canvas(512, 768, (c, w, h) => {
    const r = seeded(3);
    c.fillStyle = '#0a0f1d';
    c.fillRect(0, 0, w, h);
    const nx = 8,
      ny = 12;
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const v = r();
        c.fillStyle = `rgb(${12 + v * 8},${20 + v * 12},${46 + v * 22})`;
        c.fillRect((x * w) / nx + 2, (y * h) / ny + 2, w / nx - 4, h / ny - 4);
      }
    c.strokeStyle = 'rgba(170,176,190,.38)';
    c.lineWidth = 1;
    for (let i = 0; i < 64; i++) {
      c.beginPath();
      c.moveTo((i * w) / 64 + 0.5, 0);
      c.lineTo((i * w) / 64 + 0.5, h);
      c.stroke();
    }
    c.fillStyle = '#9aa0a8';
    for (let x = 0; x <= nx; x++) c.fillRect((x * w) / nx - 1.5, 0, 3, h);
    for (let y = 0; y <= ny; y++) c.fillRect(0, (y * h) / ny - 1.5, w, 3);
  });
}

export class Ship {
  constructor() {
    const o = (this.object = new THREE.Group());
    const M = {
      white: MAT.whitePlain(),
      black: MAT.black(),
      dark: MAT.dark(),
      steel: MAT.steel(),
      gold: MAT.gold(),
      goldDull: MAT.goldDull(),
      silver: MAT.silver(),
      glass: MAT.glass(),
      nozzle: MAT.nozzle(),
      grey: MAT.grey()
    };
    const skin = canvasTexture(capsuleSkin());
    const skinN = canvasTexture(normalCanvas(capsuleSkin(), 0.8), { srgb: false });
    M.skin = new THREE.MeshStandardMaterial({ map: skin, normalMap: skinN, roughness: 0.55, metalness: 0.02 });
    M.shield = new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.85, metalness: 0.05 });
    const k = new Kit();
    // Service module: foil bays between white radiator panels.
    const y0 = SM_Y,
      y1 = SM_Y + SM_H;
    k.cyl(M.dark, SM_R - 0.06, SM_R - 0.06, SM_H, 0, y0 + SM_H / 2, 0, { seg: 48 });
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        w = 1.34;
      const mat = i % 2 ? M.gold : M.white;
      k.at(Math.sin(a) * (SM_R - 0.03), y0 + SM_H / 2, Math.cos(a) * (SM_R - 0.03), 0, a, 0);
      k.box(mat, w, SM_H - 0.24, 0.07, 0, 0, 0, 0, 0, 0, 0.02);
      if (i % 2 === 0) for (let q = -2; q <= 2; q++) k.box(M.grey, w - 0.1, 0.025, 0.02, 0, q * 0.52, 0.045);
      k.up();
      const b = a + Math.PI / 8;
      k.beam(
        M.steel,
        [Math.sin(b) * SM_R, y0, Math.cos(b) * SM_R],
        [Math.sin(b) * SM_R, y1, Math.cos(b) * SM_R],
        0.055,
        null,
        8
      );
    }
    for (const y of [y0 + 0.03, y1 - 0.03]) k.torus(M.steel, SM_R, 0.07, 0, y, 0, { seg: 64 });
    // Propellant tanks and engine under the base.
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      k.sphere(M.silver, 0.44, Math.sin(a) * 1.18, y0 - 0.06, Math.cos(a) * 1.18, { seg: 24 });
    }
    k.cyl(M.dark, 0.5, 0.62, 0.36, 0, y0 - 0.14, 0, { seg: 24 });
    k.lathe(
      M.nozzle,
      [
        [0.17, y0 - 0.3],
        [0.2, y0 - 0.42],
        [0.34, y0 - 0.62],
        [0.52, y0 - 0.92],
        [0.66, y0 - 1.28],
        [0.72, y0 - 1.52],
        [0.74, y0 - 1.52],
        [0.68, y0 - 1.27],
        [0.54, y0 - 0.9],
        [0.36, y0 - 0.6],
        [0.22, y0 - 0.4]
      ],
      40
    );
    for (let i = 1; i < 6; i++) k.torus(M.steel, 0.3 + i * 0.078, 0.012, 0, y0 - 0.55 - i * 0.165, 0, { seg: 40, tube: 5 });
    // Attitude thruster quads.
    this.rcs = [];
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 8,
        R = SM_R + 0.12,
        x = Math.sin(a),
        z = Math.cos(a);
      k.at(x * R, y1 - 0.62, z * R, 0, a, 0);
      k.box(M.white, 0.34, 0.42, 0.22, 0, 0, 0, 0, 0, 0, 0.03);
      for (const [dx, dy, rz] of [
        [0, 0.27, 0],
        [0, -0.27, Math.PI],
        [0.23, 0, -Math.PI / 2],
        [-0.23, 0, Math.PI / 2]
      ])
        k.cyl(M.nozzle, 0.035, 0.085, 0.16, dx, dy, 0.05, { seg: 14, open: true, rz });
      k.up();
      this.rcs.push(new THREE.Vector3(x * R, y1 - 0.62, z * R));
    }
    // Capsule: heat shield, conical pressure hull, windows, hatch, docking ring.
    const c0 = y1 + 0.12;
    k.cyl(M.shield, SM_R - 0.02, CAP_R, 0.2, 0, y1 + 0.05, 0, { seg: 64 });
    k.lathe(
      M.skin,
      [
        [CAP_R, c0],
        [CAP_R + 0.01, c0 + 0.12],
        [1.86, c0 + 0.78],
        [1.46, c0 + 1.72],
        [1.02, c0 + 2.66],
        [0.92, c0 + 2.86],
        [0.78, c0 + 2.94]
      ],
      72
    );
    k.cyl(M.white, 0.8, 0.74, 0.34, 0, c0 + 3.08, 0, { seg: 40 });
    k.cyl(M.steel, 0.58, 0.58, 0.2, 0, c0 + 3.33, 0, { seg: 40 });
    k.torus(M.dark, 0.6, 0.05, 0, c0 + 3.43, 0, { seg: 40 });
    const slope = Math.atan2(1.86 - 1.46, 0.94);
    for (const [a, w, hgt, y] of [
      [-0.42, 0.42, 0.36, 1.42],
      [0.42, 0.42, 0.36, 1.42],
      [1.35, 0.36, 0.36, 1.35],
      [-1.35, 0.36, 0.36, 1.35]
    ]) {
      const R = 1.62 + (1.42 - y) * 0.42;
      k.at(Math.sin(a) * R, c0 + y, Math.cos(a) * R, 0, a, 0).at(0, 0, 0, -slope);
      k.box(M.black, w + 0.16, hgt + 0.16, 0.05, 0, 0, 0.0, 0, 0, 0, 0.02);
      k.box(M.glass, w, hgt, 0.05, 0, 0, 0.02);
      k.up().up();
    }
    // Hatch faces +Z above the ladder.
    k.at(0, c0 + 0.86, 1.86, 0, 0, 0).at(0, 0, 0, -slope);
    k.box(M.black, 1.02, 1.12, 0.05, 0, 0.02, 0.0, 0, 0, 0, 0.02);
    k.box(M.white, 0.9, 1.0, 0.07, 0, 0.02, 0.02, 0, 0, 0, 0.03);
    k.cyl(M.steel, 0.07, 0.07, 0.05, 0.3, 0, 0.07, { rx: Math.PI / 2, seg: 16 });
    k.beam(M.steel, [-0.38, -0.62, 0.06], [0.38, -0.62, 0.06], 0.02);
    k.up().up();
    // Ladder down the service module.
    for (const x of [-0.24, 0.24]) k.beam(M.steel, [x, 0.55, SM_R + 0.42], [x, y1 + 0.35, SM_R + 0.16], 0.022);
    for (let y = 0.7; y < y1 + 0.3; y += 0.3) {
      const z = SM_R + 0.42 - ((y - 0.55) / (y1 - 0.2)) * 0.26;
      k.beam(M.steel, [-0.24, y, z], [0.24, y, z], 0.016);
    }
    // High-gain antenna and floodlights.
    k.beam(M.steel, [-1.5, y1 - 0.4, -1.4], [-2.35, y1 + 0.55, -2.0], 0.035);
    k.at(-2.42, y1 + 0.66, -2.05, -0.7, 0.75, 0)
      .lathe(
        M.white,
        [
          [0.02, 0],
          [0.22, 0.03],
          [0.42, 0.11],
          [0.56, 0.21],
          [0.57, 0.22],
          [0.43, 0.13],
          [0.2, 0.05],
          [0.02, 0.02]
        ],
        36
      )
      .beam(M.steel, [0, 0, 0], [0, 0.36, 0], 0.015)
      .sphere(M.dark, 0.045, 0, 0.36, 0, { seg: 10 })
      .up();
    this.body = k.build();
    o.add(this.body);
    // Mission patch decal on the hatch side.
    const patch = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 40),
      new THREE.MeshStandardMaterial({
        map: canvasTexture(patchCanvas()),
        roughness: 0.6,
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -2
      })
    );
    const pa = 0.82;
    patch.position.set(Math.sin(pa) * 1.965, c0 + 0.62, Math.cos(pa) * 1.965);
    patch.rotation.set(-slope, pa, 0, 'YXZ');
    o.add(patch);

    this._legs(M);
    this._wings(M);
    this._fins(M);
    this.engine = new THREE.Object3D();
    this.engine.position.set(0, y0 - 1.5, 0);
    o.add(this.engine);
    this.hatch = new THREE.Vector3(0, 0, SM_R + 1.7);
    this.top = c0 + 3.45;
    this.lampMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    this.lamps = [];
    for (const a of [Math.PI / 4, -Math.PI / 4, Math.PI * 0.75, -Math.PI * 0.75]) {
      const l = new THREE.Mesh(new THREE.CircleGeometry(0.075, 14), this.lampMat);
      l.position.set(Math.sin(a) * (SM_R + 0.1), y0 + 0.16, Math.cos(a) * (SM_R + 0.1));
      l.rotation.set(0.9, a, 0, 'YXZ');
      o.add(l);
      this.lamps.push(l);
    }
    this.setLegs(1);
    this.setWings(0);
    this.setFins(0);
    this.mats = M;
  }

  _legs(M) {
    this.legs = [];
    for (let i = 0; i < 4; i++) {
      const root = new THREE.Group();
      root.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
      this.object.add(root);
      const hinge = new THREE.Group();
      hinge.position.set(0, SM_Y + 0.5, SM_R + 0.04);
      root.add(hinge);
      const k = new Kit(),
        L = 3.05;
      k.cyl(M.white, 0.085, 0.1, L * 0.62, 0, -L * 0.31, 0, { seg: 16 });
      k.cyl(M.steel, 0.055, 0.055, L * 0.42, 0, -L * 0.8, 0, { seg: 14 });
      k.torus(M.dark, 0.105, 0.03, 0, -L * 0.62, 0, { seg: 16 });
      const leg = k.build();
      hinge.add(leg);
      const fk = new Kit();
      fk.lathe(
        M.goldDull,
        [
          [0.03, 0.12],
          [0.16, 0.09],
          [0.42, 0.02],
          [0.46, 0.0],
          [0.44, -0.03],
          [0.02, -0.05]
        ],
        28
      );
      fk.sphere(M.steel, 0.09, 0, 0.1, 0, { seg: 14 });
      const foot = fk.build();
      foot.position.y = -L;
      hinge.add(foot);
      const struts = [];
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1, 10), M.steel);
        m.castShadow = true;
        m.receiveShadow = true;
        root.add(m);
        struts.push({ m, from: new THREE.Vector3(s * 0.62, SM_Y + 0.12, SM_R - 0.14) });
      }
      this.legs.push({ hinge, foot, struts, L });
    }
  }

  /** 0 = folded up along the hull, 1 = deployed. */
  setLegs(t) {
    this.legT = t;
    const e = t * t * (3 - 2 * t);
    for (const l of this.legs) {
      // Deployed angle puts the footpad exactly on the ground plane.
      const down = Math.acos((SM_Y + 0.5 - 0.05) / l.L);
      const a = Math.PI * 0.995 + (down - Math.PI * 0.995) * e;
      l.hinge.rotation.x = -a;
      l.foot.rotation.x = a * e + ((1 - e) * Math.PI) / 2;
      const knee = new THREE.Vector3(
        0,
        l.hinge.position.y - Math.cos(a) * l.L * 0.6,
        l.hinge.position.z + Math.sin(a) * l.L * 0.6
      );
      for (const s of l.struts) {
        const d = knee.clone().sub(s.from),
          len = d.length();
        s.m.position.copy(s.from).addScaledVector(d, 0.5);
        s.m.scale.set(1, len, 1);
        s.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        s.m.visible = e > 0.25;
      }
    }
  }

  _wings(M) {
    const cells = canvasTexture(solarCanvas());
    const front = new THREE.MeshStandardMaterial({ map: cells, roughness: 0.22, metalness: 0.55 });
    this.wings = [];
    for (const s of [-1, 1]) {
      const root = new THREE.Group();
      root.position.set(s * (SM_R + 0.05), SM_Y + SM_H - 0.3, 0);
      this.object.add(root);
      const hinges = [];
      let parent = root;
      const w = 1.9,
        hgt = 2.7;
      const boom = new Kit();
      boom.beam(M.steel, [0, 0, 0], [s * 0.55, 0, 0], 0.05, null, 10);
      const b = boom.build();
      root.add(b);
      for (let i = 0; i < 4; i++) {
        const hinge = new THREE.Group();
        hinge.position.x = i ? s * w : s * 0.55;
        parent.add(hinge);
        const k = new Kit();
        k.box(M.grey, w - 0.05, 0.035, hgt, (s * w) / 2, 0, 0);
        k.box(M.silver, w - 0.12, 0.012, hgt - 0.08, (s * w) / 2, -0.022, 0);
        const pg = k.build();
        hinge.add(pg);
        const f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, hgt - 0.08), front);
        f.rotation.x = -Math.PI / 2;
        f.position.set((s * w) / 2, 0.021, 0);
        f.castShadow = false;
        f.receiveShadow = true;
        hinge.add(f);
        hinges.push(hinge);
        parent = hinge;
      }
      this.wings.push({ root, hinges, s });
    }
  }

  /** 0 = stowed against the hull, 1 = fully open. */
  setWings(t) {
    this.wingT = t;
    for (const w of this.wings) {
      const e = t * t * (3 - 2 * t);
      w.hinges.forEach((h, i) => {
        h.rotation.z = (i === 0 ? -Math.PI / 2 : (i % 2 ? Math.PI : -Math.PI) * 0.985) * (1 - e) * w.s;
      });
      w.root.visible = t > 0.001;
    }
  }

  /** Swept wings for flying through the air of the giant planets. In flight +Y is forward and +Z is up. */
  _fins(M) {
    this.fins = [];
    this.tips = [];
    const y0 = SM_Y - 0.35,
      slab = (pts, thick, bevel) => {
        const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))),
          g = new THREE.ExtrudeGeometry(s, {
            depth: thick,
            bevelEnabled: true,
            bevelThickness: bevel,
            bevelSize: bevel,
            bevelSegments: 3,
            curveSegments: 1
          });
        g.translate(0, 0, -thick / 2);
        return g;
      };
    for (const s of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(s * (SM_R - 0.12), 0, -0.1);
      this.object.add(hinge);
      const k = new Kit(),
        at = (list) => (s < 0 ? list.map(([x, y]) => [-x, y]).reverse() : list),
        span = 4.1;
      const plan = [
        [0, y0],
        [span, y0 - 1.05],
        [span, y0 + 0.35],
        [0, y0 + 3.5]
      ];
      k.add(M.white, slab(at(plan), 0.1, 0.055));
      // Heat-worn leading edge, dark underside, the elevon joint and two actuator fairings.
      k.add(
        M.shield,
        slab(
          at([
            [0, y0 + 3.36],
            [span, y0 + 0.21],
            [span, y0 + 0.4],
            [0, y0 + 3.62]
          ]),
          0.09,
          0.075
        )
      );
      k.at(0, 0, -0.085)
        .add(M.black, slab(at(plan.map(([x, y], i) => [x, y + (i > 1 ? -0.1 : 0.06)])), 0.02, 0.012))
        .up();
      k.beam(M.dark, [s * 0.35, y0 + 0.42, 0.108], [s * (span - 0.12), y0 - 0.6, 0.108], 0.014);
      k.beam(M.dark, [s * 2.1, y0 - 0.52, 0.108], [s * 2.1, y0 - 0.05, 0.108], 0.014);
      for (const x of [1.1, 2.9])
        k.at(s * x, y0 + 0.3 - x * 0.26, -0.14)
          .box(M.grey, 0.13, 0.95, 0.13, 0, 0, 0, 0, 0, 0, 0.05)
          .up();
      // Upright tip.
      k.at(s * (span + 0.03), 0, 0.02, 0, 0, s * -0.1).at(0, 0, 0, 0, Math.PI / 2, 0);
      k.add(
        M.white,
        slab(
          [
            [-1.35, y0 - 1.55],
            [-1.35, y0 - 0.95],
            [0, y0 + 0.36],
            [0, y0 - 1.12]
          ],
          0.05,
          0.03
        )
      );
      k.up().up();
      const fin = k.build();
      hinge.add(fin);
      this.fins.push({ hinge, s });
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 12, 8),
        new THREE.MeshBasicMaterial({ color: s > 0 ? 0x18ff62 : 0xff2a1c })
      );
      lamp.position.set(s * (span + 0.06), y0 + 0.3, 0.03);
      hinge.add(lamp);
      const tip = new THREE.Object3D();
      tip.position.set(s * (span + 0.05), y0 - 1.1, 0.1);
      hinge.add(tip);
      this.tips.push(tip);
    }
  }

  /** 0 = folded flat against the hull, 1 = spread for flight. */
  setFins(t) {
    this.finT = t;
    const e = t * t * (3 - 2 * t);
    for (const f of this.fins) {
      f.hinge.rotation.y = f.s * (1 - e) * -1.75;
      f.hinge.visible = t > 0.001;
    }
  }

  /** Tilt the solar wings to face the Sun. */
  aimWings(a) {
    for (const w of this.wings) w.root.rotation.x = a;
  }

  setLamps(k) {
    this.lampMat.color.setRGB(k, k * 0.95, k * 0.86);
  }

  dispose() {
    disposeTree(this.object);
  }
}
