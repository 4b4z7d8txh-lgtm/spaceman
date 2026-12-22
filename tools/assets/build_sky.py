"""Star catalogue and Milky Way map.

stars.bin      8 bytes per star: uint16 ecliptic longitude, int16 latitude, int16 magnitude x1000, int16 B-V x1000
milkyway.webp  4096 x 2048 equirectangular glow in ecliptic coordinates with the individual stars removed
"""
import itertools
import json
import os
import struct

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

from common import RAW, blur, fbm3, out_path, save_webp, smoothstep, sphere_dirs

EPS = np.radians(23.4392911)


def equatorial(lon, lat):
    return np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], -1)


def to_ecliptic(v):
    c, s = np.cos(EPS), np.sin(EPS)
    return np.stack([v[..., 0], c * v[..., 1] + s * v[..., 2], -s * v[..., 1] + c * v[..., 2]], -1)


def from_ecliptic(v):
    c, s = np.cos(EPS), np.sin(EPS)
    return np.stack([v[..., 0], c * v[..., 1] - s * v[..., 2], s * v[..., 1] + c * v[..., 2]], -1)


def stars():
    feats = json.load(open(os.path.join(RAW, 'stars.8.json')))['features']
    rows = []
    for f in feats:
        ra, dec = f['geometry']['coordinates']
        mag = float(f['properties']['mag'])
        try:
            bv = float(f['properties']['bv'])
        except (TypeError, ValueError):
            bv = 0.6
        rows.append((mag, bv, np.radians(ra), np.radians(dec)))
    rows.sort()
    rows = np.array(rows)
    e = to_ecliptic(equatorial(rows[:, 2], rows[:, 3]))
    lon = np.arctan2(e[:, 1], e[:, 0]) % (2 * np.pi)
    lat = np.arcsin(np.clip(e[:, 2], -1, 1))
    with open(out_path('stars.bin'), 'wb') as f:
        for (mag, bv, _, _), lo, la in zip(rows, lon, lat):
            f.write(struct.pack('<HhhH', int(lo / (2 * np.pi) * 65535 + 0.5), int(la / (np.pi / 2) * 32767),
                                int(mag * 1000), int(np.clip(bv, -0.4, 2.2) * 1000) & 0xFFFF))
    print('stars.bin', len(rows), 'stars', os.path.getsize(out_path('stars.bin')) // 1024, 'KB')
    return rows


def load_faces():
    return {k: np.asarray(Image.open(os.path.join(RAW, 'sky', f'tycho2t3_80_{k}.jpg')).convert('RGB')).astype(np.float32) / 255
            for k in ('px', 'mx', 'py', 'my', 'pz', 'mz')}


FACE_AXES = {'px': (0, 1), 'mx': (0, -1), 'py': (1, 1), 'my': (1, -1), 'pz': (2, 1), 'mz': (2, -1)}


def face_orientation(face, axis, sign, dirs, flux):
    """Find which in-plane axes (and signs) of a cube face match the catalogue star positions."""
    others = [i for i in range(3) if i != axis]
    sel = dirs[:, axis] * sign > 0.6
    d, f = dirs[sel], flux[sel]
    lum = face.mean(-1)
    lum = ndi.maximum_filter(lum, 3)
    n = lum.shape[0]
    best = None
    for (a, b), sa, sb in itertools.product([others, others[::-1]], (1, -1), (1, -1)):
        u = (d[:, a] * sa / np.abs(d[:, axis]) + 1) / 2 * n
        v = (d[:, b] * sb / np.abs(d[:, axis]) + 1) / 2 * n
        ok = (u > 1) & (u < n - 2) & (v > 1) & (v < n - 2)
        score = float((lum[v[ok].astype(int), u[ok].astype(int)]).mean())
        if best is None or score > best[0]:
            best = (score, a, sa, b, sb)
    base = float(lum.mean())
    return best, base


def milkyway(rows):
    faces = load_faces()
    bright = rows[rows[:, 0] < 4.6]
    dirs = equatorial(bright[:, 2], bright[:, 3])
    flux = 2.512 ** -bright[:, 0]
    orient = {}
    for k, (axis, sign) in FACE_AXES.items():
        best, base = face_orientation(faces[k], axis, sign, dirs, flux)
        orient[k] = best
        print(k, 'score', round(best[0], 3), 'mean', round(base, 3), best[1:])
    w, h = 4096, 2048
    # Monochrome glow. The faint star clouds are kept as grain, but bright stars are capped because
    # the game draws those itself from the catalogue.
    glow, grain = {}, {}
    for k, im in faces.items():
        l = np.pad(im.mean(-1), 64, mode='reflect')
        cap = np.minimum(l, ndi.gaussian_filter(ndi.percentile_filter(l, 60, size=9), 4) * 1.6 + 0.02)
        g = ndi.gaussian_filter(cap, 5.0)
        fine = ndi.gaussian_filter(np.minimum(l, g * 2.4 + 0.015), 0.55)
        glow[k] = g[64:-64, 64:-64]
        grain[k] = fine[64:-64, 64:-64]
    d = sphere_dirs(h, w)
    # Output convention: x = cos(lat)cos(lon), y = sin(lat), z = -cos(lat)sin(lon) in ecliptic coordinates.
    q = from_ecliptic(np.stack([d[..., 0], -d[..., 2], d[..., 1]], -1).astype(np.float64))
    ax = np.abs(q)
    major = ax.argmax(-1)

    def project(src):
        out = np.zeros((h, w), np.float32)
        for k, (axis, sign) in FACE_AXES.items():
            m = (major == axis) & (q[..., axis] * sign > 0)
            _, a, sa, b, sb = orient[k]
            n = faces[k].shape[0]
            u = (q[m][:, a] * sa / ax[m][:, axis] + 1) / 2 * n - 0.5
            v = (q[m][:, b] * sb / ax[m][:, axis] + 1) / 2 * n - 0.5
            out[m] = ndi.map_coordinates(src[k], [v, u], order=1, mode='nearest')
        return out

    lo, hi = project(glow), project(grain)
    srt = np.sort(ax, -1)
    seam = smoothstep(0.97, 1.0, (srt[..., 1] / srt[..., 2]))
    lo = lo * (1 - seam) + blur(lo, 10) * seam
    hi = hi * (1 - seam) + lo * seam
    # Galactic frame, for colour and for the finest dust filaments.
    ngp = equatorial(np.radians(192.859), np.radians(27.128))
    gc = equatorial(np.radians(266.405), np.radians(-28.936))
    gy = np.cross(ngp, gc)
    gz, gx, gyv = q @ ngp, q @ gc, q @ gy
    glat = np.degrees(np.arcsin(np.clip(gz, -1, 1)))
    toward = (gx / np.sqrt(gx * gx + gyv * gyv + 1e-9)) * 0.5 + 0.5
    plane = np.exp(-(glat / 13.0) ** 2)
    floor = np.percentile(lo[np.abs(glat) > 45], 60)
    base = np.clip(lo - floor, 0, None)
    top = np.percentile(base, 99.9)
    base = np.clip(base / top, 0, 1.15)
    ratio = np.clip(hi / (lo + 0.004), 0.45, 2.3)
    g3 = np.stack([gx, gyv, gz * 2.6], -1).astype(np.float32)
    warp = np.stack([fbm3(g3 * 3.0 + i * 7, 5, 90 + i) for i in range(3)], -1) * 0.35
    fil = fbm3((g3 + warp) * 5.5, 7, 95, ridged=True)
    veil = fbm3((g3 + warp) * 2.2, 6, 99) * 0.5 + 0.5
    dust = smoothstep(0.50, 0.86, fil) * plane * 0.55 * smoothstep(0.03, 0.35, base)
    l = (base ** 1.12) * (0.80 + 0.20 * ratio) * (1 - dust) * (0.88 + 0.24 * veil)
    halo = 0.030 * np.exp(-(glat / 28.0) ** 2) * (0.55 + 0.9 * veil)
    l = l + halo
    warm = np.array([1.08, 0.955, 0.80], np.float32)
    cool = np.array([0.86, 0.945, 1.10], np.float32)
    rust = np.array([1.12, 0.86, 0.68], np.float32)
    t = np.clip(smoothstep(0.55, 1.0, toward) * np.exp(-(glat / 22.0) ** 2) * 1.1, 0, 1)[..., None]
    col = cool * (1 - t) + warm * t
    col = col * (1 - dust[..., None] * 0.9) + rust * dust[..., None] * 0.9
    save_webp(np.clip(l[..., None] * col * 0.86, 0, 1), 'milkyway.webp', 90)


if __name__ == '__main__':
    milkyway(stars())
