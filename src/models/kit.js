// Builds hardware out of simple solids and merges everything per material, so a launch tower is a few draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const Y = new THREE.Vector3(0, 1, 0);

export class Kit {
  constructor() {
    this.bins = new Map();
    this.stack = [new THREE.Matrix4()];
  }
  get top() {
    return this.stack[this.stack.length - 1];
  }

  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(s, s, s)
    );
    this.stack.push(this.top.clone().multiply(m));
    return this;
  }
  up() {
    this.stack.pop();
    return this;
  }

  add(mat, geo, m) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g === geo) g = geo.clone();
    if (m) g.applyMatrix4(m);
    g.applyMatrix4(this.top);
    if (!g.attributes.uv)
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!this.bins.has(mat)) this.bins.set(mat, []);
    this.bins.get(mat).push(g);
    return this;
  }

  _place(geo, x, y, z, rx, ry, rz) {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(1, 1, 1)
    );
  }

  /** Box whose texture coordinates are in metres, so panel and concrete textures keep their scale. */
  box(mat, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, bevel = 0) {
    const g = bevel ? beveledBox(w, h, d, bevel) : new THREE.BoxGeometry(w, h, d);
    if (!bevel) {
      const uv = g.attributes.uv,
        dims = [
          [d, h],
          [d, h],
          [w, d],
          [w, d],
          [w, h],
          [w, h]
        ];
      for (let f = 0; f < 6; f++)
        for (let i = 0; i < 4; i++) uv.setXY(f * 4 + i, uv.getX(f * 4 + i) * dims[f][0], uv.getY(f * 4 + i) * dims[f][1]);
    }
    return this.add(mat, g, this._place(g, x, y, z, rx, ry, rz));
  }

  cyl(
    mat,
    r0,
    r1,
    h,
    x = 0,
    y = 0,
    z = 0,
    { seg = 24, open = false, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2, start = 0 } = {}
  ) {
    const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, open, start, arc);
    return this.add(mat, g, this._place(g, x, y, z, rx, ry, rz));
  }

  sphere(mat, r, x = 0, y = 0, z = 0, { seg = 24, sy = 1, theta = Math.PI } = {}) {
    const g = new THREE.SphereGeometry(r, seg, Math.round(seg / 2), 0, Math.PI * 2, 0, theta);
    g.scale(1, sy, 1);
    return this.add(mat, g, this._place(g, x, y, z, 0, 0, 0));
  }

  torus(mat, R, r, x = 0, y = 0, z = 0, { rx = Math.PI / 2, ry = 0, rz = 0, seg = 32, tube = 8, arc = Math.PI * 2 } = {}) {
    const g = new THREE.TorusGeometry(R, r, tube, seg, arc);
    return this.add(mat, g, this._place(g, x, y, z, rx, ry, rz));
  }

  lathe(mat, pts, seg = 48, x = 0, y = 0, z = 0) {
    const g = new THREE.LatheGeometry(
      pts.map((p) => new THREE.Vector2(p[0], p[1])),
      seg
    );
    return this.add(mat, g, this._place(g, x, y, z, 0, 0, 0));
  }

  /** Straight member between two points: rectangular if d is given, round otherwise. */
  beam(mat, a, b, w, d = null, seg = 6) {
    const A = new THREE.Vector3(...a),
      B = new THREE.Vector3(...b),
      dir = B.clone().sub(A),
      len = dir.length();
    const g = d == null ? new THREE.CylinderGeometry(w, w, len, seg, 1, true) : new THREE.BoxGeometry(w, len, d);
    const q = new THREE.Quaternion().setFromUnitVectors(Y, dir.multiplyScalar(1 / len));
    return this.add(mat, g, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  }

  tube(mat, pts, r, seg = 24, radial = 8) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    return this.add(mat, new THREE.TubeGeometry(curve, seg, r, radial), null);
  }

  /** Square lattice mast: four legs, rings and zig-zag bracing. */
  lattice(mat, x, z, y0, y1, w0, w1, bay, r) {
    const n = Math.max(1, Math.round((y1 - y0) / bay));
    const corner = (i, k) => {
      const t = k / n,
        w = (w0 + (w1 - w0) * t) / 2,
        y = y0 + (y1 - y0) * t;
      return [x + (i === 0 || i === 3 ? -w : w), y, z + (i < 2 ? -w : w)];
    };
    for (let i = 0; i < 4; i++) {
      this.beam(mat, corner(i, 0), corner(i, n), r * 1.5, null, 5);
      for (let k = 0; k < n; k++) {
        this.beam(mat, corner(i, k + 1), corner((i + 1) % 4, k + 1), r, null, 4);
        this.beam(
          mat,
          corner((i + k) % 2 ? i : (i + 1) % 4, k),
          corner((i + k) % 2 ? (i + 1) % 4 : i, k + 1),
          r * 0.8,
          null,
          4
        );
      }
    }
    return this;
  }

  build({ cast = true, receive = true } = {}) {
    const group = new THREE.Group();
    for (const [mat, list] of this.bins) {
      const g = mergeGeometries(list, false);
      list.forEach((x) => x.dispose());
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      group.add(mesh);
    }
    this.bins.clear();
    return group;
  }
}

function beveledBox(w, h, d, b) {
  const s = new THREE.Shape(),
    x = w / 2 - b,
    y = h / 2 - b;
  s.moveTo(-x, -h / 2);
  s.lineTo(x, -h / 2);
  s.lineTo(w / 2, -y);
  s.lineTo(w / 2, y);
  s.lineTo(x, h / 2);
  s.lineTo(-x, h / 2);
  s.lineTo(-w / 2, y);
  s.lineTo(-w / 2, -y);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: d - 2 * b,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: 0.0001,
    bevelSegments: 1,
    steps: 1
  });
  g.translate(0, 0, -(d / 2 - b));
  return g;
}

// --- canvas textures -------------------------------------------------------------------------

export function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  draw(ctx, w, h);
  return c;
}

export function canvasTexture(c, { srgb = true, repeat = null, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  } else {
    t.wrapS = THREE.RepeatWrapping;
  }
  t.anisotropy = aniso;
  return t;
}

/** Tangent-space normal map from a greyscale height canvas. */
export function normalCanvas(src, strength = 2) {
  const w = src.width,
    h = src.height,
    s = src.getContext('2d').getImageData(0, 0, w, h).data;
  return canvas(w, h, (ctx) => {
    const out = ctx.createImageData(w, h),
      d = out.data;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const l = s[(y * w + ((x + w - 1) % w)) * 4],
          r = s[(y * w + ((x + 1) % w)) * 4],
          u = s[(((y + h - 1) % h) * w + x) * 4],
          b = s[(((y + 1) % h) * w + x) * 4];
        const nx = ((l - r) / 255) * strength,
          ny = ((b - u) / 255) * strength,
          k = 127 / Math.hypot(nx, ny, 1),
          i = (y * w + x) * 4;
        d[i] = 128 + nx * k;
        d[i + 1] = 128 + ny * k;
        d[i + 2] = 128 + k;
        d[i + 3] = 255;
      }
    ctx.putImageData(out, 0, 0);
  });
}

export function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 1013904223) >>> 0;
    s ^= s >>> 13;
    return (s >>> 0) / 4294967296;
  };
}

/** Speckle and streaks that break up perfectly flat paint. */
export function grime(ctx, w, h, rnd, { spots = 900, streaks = 60, dark = 0.05, down = true } = {}) {
  for (let i = 0; i < spots; i++) {
    ctx.fillStyle = `rgba(${rnd() > 0.5 ? '0,0,0' : '255,255,255'},${rnd() * dark})`;
    const r = rnd() * rnd() * 14 + 1;
    ctx.beginPath();
    ctx.arc(rnd() * w, rnd() * h, r, 0, 7);
    ctx.fill();
  }
  for (let i = 0; i < streaks; i++) {
    const x = rnd() * w,
      y = rnd() * h,
      l = rnd() * h * 0.25,
      g = ctx.createLinearGradient(0, y, 0, y + l);
    g.addColorStop(0, `rgba(30,26,20,${rnd() * dark * 1.6})`);
    g.addColorStop(1, 'rgba(30,26,20,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, down ? y : y - l, rnd() * 5 + 1, l);
  }
}

export function disposeTree(root) {
  const mats = new Set(),
    tex = new Set();
  root.traverse((o) => {
    o.geometry?.dispose();
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m && mats.add(m));
  });
  for (const m of mats) {
    for (const v of Object.values(m)) if (v?.isTexture) tex.add(v);
    m.dispose();
  }
  for (const t of tex) if (!t.userData.key && !t.userData.shared) t.dispose();
  root.removeFromParent();
}
