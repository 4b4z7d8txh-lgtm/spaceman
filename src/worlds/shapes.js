// The two small moons of Mars are too light to pull themselves round, so they get real shapes instead of spheres.
import * as THREE from 'three';
import { loadHeights } from '../app/assets.js';

/** Sphere displaced by radius(direction, u, v), returned with averaged normals and mean radius 1. */
function displaced(radius, w = 256, h = 128) {
  const pos = new Float32Array((w + 1) * (h + 1) * 3),
    idx = [];
  for (let j = 0, k = 0; j <= h; j++)
    for (let i = 0; i <= w; i++, k += 3) {
      const u = i / w,
        v = j / h,
        lat = (0.5 - v) * Math.PI,
        lon = (u - 0.5) * Math.PI * 2;
      const x = Math.cos(lat) * Math.cos(lon),
        y = Math.sin(lat),
        z = -Math.cos(lat) * Math.sin(lon),
        r = radius(x, y, z, u, v);
      pos[k] = x * r;
      pos[k + 1] = y * r;
      pos[k + 2] = z * r;
    }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const a = j * (w + 1) + i,
        b = a + w + 1;
      if (j) idx.push(a, b, a + 1);
      if (j < h - 1) idx.push(a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Close the seam and the poles, where vertices are duplicated.
  const n = g.attributes.normal,
    W = w + 1;
  for (let j = 0; j <= h; j++) {
    const a = j * W,
      b = a + w,
      x = n.getX(a) + n.getX(b),
      y = n.getY(a) + n.getY(b),
      z = n.getZ(a) + n.getZ(b),
      l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l);
    n.setXYZ(b, x / l, y / l, z / l);
  }
  for (const j of [0, h]) for (let i = 0; i <= w; i++) n.setXYZ(j * W + i, 0, j ? -1 : 1, 0);
  g.computeBoundingSphere();
  return g;
}

let phobos = null;
/** Mars Express stereo shape model, heights in metres above an 11.1 km sphere. */
export async function phobosShape() {
  phobos ||= loadHeights('textures/phobos_shape.bin').catch((err) => {
    phobos = null; // so that a second try asks for the file again
    throw err;
  });
  const { data, width: W, height: H } = await phobos,
    lo = PHOBOS[0],
    span = PHOBOS[1] - PHOBOS[0];
  const at = (u, v) => {
    const x = (((u * W - 0.5) % W) + W) % W,
      y = Math.max(0, Math.min(H - 1.001, v * H - 0.5)),
      i = Math.floor(x),
      j = Math.floor(y),
      fx = x - i,
      fy = y - j,
      i2 = (i + 1) % W;
    const a = data[j * W + i],
      b = data[j * W + i2],
      c = data[(j + 1) * W + i],
      d = data[(j + 1) * W + i2];
    return a + (b - a) * fx + (c + (d - c) * fx - (a + (b - a) * fx)) * fy;
  };
  return displaced((x, y, z, u, v) => 1 + (lo + at(u, v) * span) / 11100);
}
const PHOBOS = [-2920, 2895];

/** Deimos: a 15 x 12.2 x 11 km ellipsoid with the broad saddle near its south pole. */
export async function deimosShape() {
  const a = 7.5 / 6.2,
    b = 6.1 / 6.2,
    c = 5.5 / 6.2;
  const lump = (x, y, z) =>
    0.035 * Math.sin(x * 3.1 + 1.2) * Math.sin(z * 2.7 - 0.4) +
    0.022 * Math.sin(y * 5.3 + x * 2.0) +
    0.012 * Math.sin(x * 8.1 + z * 6.3) * Math.sin(y * 7.0);
  const dip = (x, y, z, dx, dy, dz, w, d) => {
    const k = Math.acos(Math.max(-1, Math.min(1, x * dx + y * dy + z * dz))) / w;
    return -d * Math.exp(-k * k * 1.6);
  };
  return displaced(
    (x, y, z) =>
      1 / Math.sqrt((x / a) ** 2 + (z / b) ** 2 + (y / c) ** 2) +
      lump(x, y, z) +
      dip(x, y, z, 0.25, -0.95, 0.18, 0.55, 0.13) +
      dip(x, y, z, 0.96, 0.21, 0.03, 0.1, 0.02) +
      dip(x, y, z, 0.92, 0.12, 0.37, 0.13, 0.025)
  );
}
