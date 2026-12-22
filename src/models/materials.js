// Shared physical materials for all hardware. Values follow measured metals and paints.
import * as THREE from 'three';
import { canvas, canvasTexture, normalCanvas, seeded, grime } from './kit.js';

const cache = new Map();
const once = (k, make) => {
  if (!cache.has(k)) {
    const v = make();
    if (v.isTexture) v.userData.shared = true;
    cache.set(k, v);
  }
  return cache.get(k);
};

/** Riveted panels, one tile = 4 m square. */
const panelHeight = () =>
  once('panelHeight', () =>
    canvas(1024, 1024, (c, w, h) => {
      const r = seeded(5);
      c.fillStyle = '#808080';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          const v = 122 + r() * 12;
          c.fillStyle = `rgb(${v},${v},${v})`;
          c.fillRect(x * 256 + 2, y * 256 + 2, 252, 252);
        }
      c.strokeStyle = '#3c3c3c';
      c.lineWidth = 3;
      for (let i = 0; i <= 4; i++) {
        c.beginPath();
        c.moveTo(i * 256, 0);
        c.lineTo(i * 256, h);
        c.moveTo(0, i * 256);
        c.lineTo(w, i * 256);
        c.stroke();
      }
      c.fillStyle = '#a6a6a6';
      for (let i = 0; i < 4; i++)
        for (let k = 0; k < 64; k++)
          for (const o of [9, 247]) {
            c.beginPath();
            c.arc(i * 256 + o, k * 16 + 8, 1.8, 0, 7);
            c.fill();
            c.beginPath();
            c.arc(k * 16 + 8, i * 256 + o, 1.8, 0, 7);
            c.fill();
          }
    })
  );

const concreteCanvas = () =>
  once('concrete', () =>
    canvas(1024, 1024, (c, w, h) => {
      const r = seeded(9);
      c.fillStyle = '#85827b';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) {
        const v = 90 + r() * 90;
        c.fillStyle = `rgba(${v},${v * 0.98},${v * 0.92},${r() * 0.2})`;
        const s = r() * r() * 34 + 1;
        c.beginPath();
        c.ellipse(r() * w, r() * h, s, s * (0.4 + r() * 0.6), r() * 3, 0, 7);
        c.fill();
      }
      c.strokeStyle = 'rgba(40,38,34,.55)';
      c.lineWidth = 2.5;
      for (let i = 0; i <= 2; i++) {
        c.beginPath();
        c.moveTo(i * 512, 0);
        c.lineTo(i * 512, h);
        c.moveTo(0, i * 512);
        c.lineTo(w, i * 512);
        c.stroke();
      }
      c.strokeStyle = 'rgba(48,45,40,.35)';
      c.lineWidth = 1.1;
      for (let i = 0; i < 26; i++) {
        let x = r() * w,
          y = r() * h,
          a = r() * 6;
        c.beginPath();
        c.moveTo(x, y);
        for (let k = 0; k < 26; k++) {
          a += (r() - 0.5) * 0.9;
          x += Math.cos(a) * 9;
          y += Math.sin(a) * 9;
          c.lineTo(x, y);
        }
        c.stroke();
      }
      grime(c, w, h, r, { spots: 700, streaks: 30, dark: 0.12 });
    })
  );

/** Crinkled multilayer insulation foil. */
const foilNormal = () =>
  once('foilNormal', () => {
    const n = 512,
      c = canvas(n, n, (ctx) => {
        const r = seeded(31),
          img = ctx.createImageData(n, n),
          pts = [];
        for (let i = 0; i < 130; i++) pts.push([r() * n, r() * n, r() * 2 - 1, r() * 2 - 1, r()]);
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) {
            let b = 1e9,
              bp = null;
            for (const p of pts) {
              let dx = Math.abs(x - p[0]),
                dy = Math.abs(y - p[1]);
              if (dx > n / 2) dx = n - dx;
              if (dy > n / 2) dy = n - dy;
              const d = dx * dx + dy * dy * 1.6;
              if (d < b) {
                b = d;
                bp = p;
              }
            }
            let dx = x - bp[0],
              dy = y - bp[1];
            if (dx > n / 2) dx -= n;
            if (dx < -n / 2) dx += n;
            if (dy > n / 2) dy -= n;
            if (dy < -n / 2) dy += n;
            const v = 128 + (dx * bp[2] + dy * bp[3]) * 1.5 + bp[4] * 26,
              i = (y * n + x) * 4;
            img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
            img.data[i + 3] = 255;
          }
        ctx.putImageData(img, 0, 0);
      });
    return canvasTexture(normalCanvas(c, 5), { srgb: false, repeat: [1, 1] });
  });

const panelNormal = () =>
  once('panelNormal', () => canvasTexture(normalCanvas(panelHeight(), 2.2), { srgb: false, repeat: [0.25, 0.25] }));

const std = (o) => new THREE.MeshStandardMaterial(o);

export const MAT = {
  white: () =>
    std({
      color: 0xd9d8d3,
      roughness: 0.46,
      metalness: 0.0,
      normalMap: panelNormal(),
      normalScale: new THREE.Vector2(0.5, 0.5)
    }),
  whitePlain: () => std({ color: 0xdddcd7, roughness: 0.5, metalness: 0.0 }),
  black: () => std({ color: 0x131417, roughness: 0.58, metalness: 0.1 }),
  carbon: () =>
    std({
      color: 0x1b1c1f,
      roughness: 0.42,
      metalness: 0.25,
      normalMap: panelNormal(),
      normalScale: new THREE.Vector2(0.4, 0.4)
    }),
  grey: () => std({ color: 0x74777b, roughness: 0.5, metalness: 0.55 }),
  steel: () =>
    std({
      color: 0x8d9094,
      roughness: 0.38,
      metalness: 0.85,
      normalMap: panelNormal(),
      normalScale: new THREE.Vector2(0.35, 0.35)
    }),
  dark: () => std({ color: 0x3a3d41, roughness: 0.6, metalness: 0.6 }),
  tower: () => std({ color: 0x59606a, roughness: 0.62, metalness: 0.45 }),
  towerRed: () => std({ color: 0x6b4438, roughness: 0.66, metalness: 0.3 }),
  concrete: () =>
    std({
      color: 0xb4afa5,
      roughness: 0.93,
      metalness: 0,
      map: once('concreteTex', () => canvasTexture(concreteCanvas(), { repeat: [0.06, 0.06] }))
    }),
  nozzle: () => std({ color: 0x54504b, roughness: 0.34, metalness: 0.92, side: THREE.DoubleSide }),
  nozzleHot: () => std({ color: 0x3c3531, roughness: 0.5, metalness: 0.8, side: THREE.DoubleSide }),
  gold: () =>
    std({
      color: 0xe2ab55,
      roughness: 0.34,
      metalness: 0.9,
      normalMap: foilNormal(),
      normalScale: new THREE.Vector2(1.3, 1.3)
    }),
  goldDull: () =>
    std({
      color: 0xa87f45,
      roughness: 0.66,
      metalness: 0.75,
      normalMap: foilNormal(),
      normalScale: new THREE.Vector2(0.8, 0.8)
    }),
  silver: () =>
    std({
      color: 0xb9bcc0,
      roughness: 0.28,
      metalness: 0.95,
      normalMap: foilNormal(),
      normalScale: new THREE.Vector2(0.75, 0.75)
    }),
  glass: () => std({ color: 0x0a0d12, roughness: 0.08, metalness: 0.2 }),
  lampWarm: (k = 40) => {
    const m = new THREE.MeshBasicMaterial();
    m.color.setRGB(1 * k, 0.86 * k, 0.66 * k);
    return m;
  },
  lampRed: (k = 14) => {
    const m = new THREE.MeshBasicMaterial();
    m.color.setRGB(k, 0.08 * k, 0.03 * k);
    return m;
  }
};
