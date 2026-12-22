// Lazy, cached texture and data loading with progress. Worlds load only when the player heads for them.
import * as THREE from 'three';

const base = new URL('./', document.baseURI).href;
export const url = (path) => new URL(path, base).href;

const cache = new Map();   // key -> { promise, texture, users }
let maxSize = 4096;
let anisotropy = 4;

export function configureTextures({ size, aniso }) {
  if (size) maxSize = size;
  if (aniso) anisotropy = aniso;
}

async function fetchBlob(path) {
  const res = await fetch(url(path));
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.blob();
}

async function decode(path, limit) {
  const blob = await fetchBlob(path);
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      if (bmp.width > limit) {
        const w = limit, h = Math.round(bmp.height * limit / bmp.width);
        const small = await createImageBitmap(bmp, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        bmp.close();
        return small;
      }
      return bmp;
    } catch { /* older engines: fall through to <img> */ }
  }
  const src = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    await img.decode();
    if (img.width <= limit) return img;
    const c = document.createElement('canvas');
    c.width = limit; c.height = Math.round(img.height * limit / img.width);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { setTimeout(() => URL.revokeObjectURL(src), 1000); }
}

/** Row 0 of every texture is the top of the image: shaders in this project use north-up v coordinates. */
export function loadTexture(path, { srgb = false, repeat = false, max = maxSize, mips = true, aniso = anisotropy } = {}) {
  const key = `${path}|${srgb}|${repeat}|${Math.min(max, maxSize)}`;
  let entry = cache.get(key);
  if (!entry) {
    entry = { users: 0, texture: null };
    entry.promise = decode(path, Math.min(max, maxSize)).then((image) => {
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
    }).catch((err) => { cache.delete(key); throw err; });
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

/** Decode a 16-bit height image (high byte in red, low byte in green) to normalised floats. */
export async function loadHeights(path) {
  const image = await decode(path, 8192);
  const c = document.createElement('canvas');
  c.width = image.width; c.height = image.height;
  const ctx = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  ctx.drawImage(image, 0, 0);
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  const out = new Float32Array(c.width * c.height);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = (px[j] * 256 + px[j + 1]) / 65535;
  image.close?.();
  return { data: out, width: c.width, height: c.height };
}

export async function loadJSON(path) {
  const res = await fetch(url(path));
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.json();
}

export async function loadBuffer(path) {
  const res = await fetch(url(path));
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.arrayBuffer();
}

/** Tracks a set of weighted async jobs and reports overall progress from 0 to 1. */
export class Progress {
  constructor(onChange) { this.total = 0; this.done = 0; this.onChange = onChange; this.jobs = []; }
  add(promise, weight = 1) {
    this.total += weight;
    const p = Promise.resolve(promise).then((v) => { this.done += weight; this.onChange?.(this.done / this.total); return v; });
    this.jobs.push(p);
    return p;
  }
  all() { return Promise.all(this.jobs); }
}

export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
