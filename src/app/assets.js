// Textures and data, made from the files that preload.js fetched at the start. Pictures are unpacked only when the player
// heads for a world, because all of them at once would not fit into the memory of a phone.
import * as THREE from 'three';
import { unzlibSync } from 'three/addons/libs/fflate.module.js';

const base = new URL('./', document.baseURI).href;
export const url = (path) => new URL(path, base).href;

const files = new Map(); // path -> Blob
const addresses = new Map(); // path -> address of the blob, for <img>

export const hasFile = (path) => files.has(path);
export const keepFile = (path, blob) => void files.set(path, blob);

/** A file of the game. It comes from memory, or from the network if it was not preloaded. */
export async function readFile(path) {
  const kept = files.get(path);
  if (kept) return kept;
  const res = await fetch(url(path));
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.blob();
}

/** Address of a picture for an <img>. */
export function fileUrl(path) {
  if (!files.has(path)) return url(path);
  if (!addresses.has(path)) addresses.set(path, URL.createObjectURL(files.get(path)));
  return addresses.get(path);
}

const cache = new Map(); // key -> { promise, texture, users }
let maxSize = 4096;
let anisotropy = 4;

export function configureTextures({ size, aniso }) {
  if (size) maxSize = size;
  if (aniso) anisotropy = aniso;
}

async function decode(path, limit) {
  const blob = await readFile(path);
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      if (bmp.width > limit) {
        const w = limit,
          h = Math.round((bmp.height * limit) / bmp.width);
        const small = await createImageBitmap(bmp, {
          resizeWidth: w,
          resizeHeight: h,
          resizeQuality: 'medium',
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none'
        });
        bmp.close();
        return small;
      }
      return bmp;
    } catch {
      /* older engines: fall through to <img> */
    }
  }
  const src = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    await img.decode();
    if (img.width <= limit) return img;
    const c = document.createElement('canvas');
    c.width = limit;
    c.height = Math.round((img.height * limit) / img.width);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    setTimeout(() => URL.revokeObjectURL(src), 1000);
  }
}

/** Row 0 of every texture is the top of the image: shaders in this project use north-up v coordinates. */
export function loadTexture(path, { srgb = false, repeat = false, max = maxSize, mips = true, aniso = anisotropy } = {}) {
  const key = `${path}|${srgb}|${repeat}|${Math.min(max, maxSize)}`;
  let entry = cache.get(key);
  if (!entry) {
    entry = { users: 0, texture: null };
    entry.promise = decode(path, Math.min(max, maxSize))
      .then((image) => {
        const t = new THREE.Texture(image);
        t.flipY = false;
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
        t.generateMipmaps = mips;
        t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
        t.anisotropy = aniso;
        t.needsUpdate = true;
        t.userData.key = key;
        entry.texture = t;
        return t;
      })
      .catch((err) => {
        cache.delete(key);
        throw err;
      });
    cache.set(key, entry);
  }
  entry.users++;
  return entry.promise;
}

export function releaseTexture(texture) {
  const entry = texture && cache.get(texture.userData.key);
  if (!entry) return;
  if (--entry.users <= 0) {
    entry.texture?.dispose();
    entry.texture?.image?.close?.();
    cache.delete(texture.userData.key);
  }
}

/** Read bytes written by write_packed in tools/assets/common.py: compressed, then stored as base64 text. */
export async function loadPacked(path) {
  const text = atob(await (await readFile(path)).text()),
    packed = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) packed[i] = text.charCodeAt(i);
  const bytes = unzlibSync(packed);
  return bytes.length === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer;
}

/** Read a 16-bit height grid (written by write_heights in tools/assets/common.py) as floats from 0 to 1. */
export async function loadHeights(path) {
  const raw = new Uint8Array(await loadPacked(path)),
    w = raw[0] | (raw[1] << 8),
    h = raw[2] | (raw[3] << 8),
    n = w * h,
    z = raw.subarray(4),
    q = new Int32Array(n),
    out = new Float32Array(n);
  for (let j = 0, k = 0; j < h; j++)
    for (let i = 0; i < w; i++, k++) {
      const v = (z[k] << 8) | z[k + n],
        d = v & 1 ? -((v + 1) >> 1) : v >> 1,
        l = i ? q[k - 1] : 0,
        u = j ? q[k - w] : 0,
        c = i && j ? q[k - w - 1] : 0;
      q[k] = d + l + u - c;
      out[k] = q[k] / 65535;
    }
  return { data: out, width: w, height: h };
}

export async function loadJSON(path) {
  return JSON.parse(await (await readFile(path)).text());
}

/** Tracks a set of weighted async jobs and reports overall progress from 0 to 1. */
export class Progress {
  constructor(onChange) {
    this.total = 0;
    this.done = 0;
    this.onChange = onChange;
    this.jobs = [];
  }
  add(promise, weight = 1) {
    this.total += weight;
    const p = Promise.resolve(promise).then((v) => {
      this.done += weight;
      this.onChange?.(this.done / this.total);
      return v;
    });
    this.jobs.push(p);
    return p;
  }
  all() {
    return Promise.all(this.jobs);
  }
}

export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
