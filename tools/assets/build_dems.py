"""Real ground: cut square height tiles around a landing point out of mission elevation models.

Sources (all public domain, NASA/USGS):
  Taurus-Littrow  LROC NAC DTM, 1.5 m (Haase et al.), LOLA/Kaguya merge, 59 m
  Tranquility     LOLA/Kaguya merge, 59 m
  Jezero          HiRISE DTM, 1 m, and CTX DTM, 20 m (USGS/JPL, Mars 2020 landing maps)

Heights are written as compressed 16-bit grids (see write_heights in common.py).
Rows run north to south, columns west to east. The landing point is the centre of every tile.
"""
import json
import os
import sys

import numpy as np
import rasterio
import scipy.ndimage as ndi

from common import write_heights

RAW = os.environ.get('SPACEMAN_RAW', 'raw')
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'terrain')
D = np.pi / 180
MOON, MARS = 1737400.0, 3396190.0


def grid(n, cell):
    a = (np.arange(n) + 0.5 - n / 2) * cell
    return np.meshgrid(a, -a)                     # east, north


def sample(z, col, row, order=3):
    return ndi.map_coordinates(z, [row, col], order=order, mode='nearest', prefilter=order > 1)


def fill(z, bad):
    if not bad.any():
        return z
    i = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True)
    return z[tuple(i)]


def write(name, z, cell, step):
    lo = float(np.floor(z.min()))
    q = np.round((z - lo) / step).astype(np.int64)
    if q.max() > 65535:
        raise SystemExit(f'{name}: range too large for step {step}')
    path = os.path.join(OUT, f'{name}.bin')
    write_heights(path, q)
    print(f'{name:18s} {z.shape[0]} x {cell} m  {z.min():.1f}..{z.max():.1f} m  {os.path.getsize(path) // 1024} KB', flush=True)
    return dict(file=f'terrain/{name}.bin', n=z.shape[0], cell=cell, base=lo, step=step)


def band(name, src, lat, lon, order=3):
    """LOLA/Kaguya window saved by sldem.py: 512 pixels per degree, centred on (lat, lon), 0.5 m units."""
    a = np.load(os.path.join(RAW, f'sldem_{src}.npy')).astype(np.float32) * 0.5
    h, w = a.shape
    # The altimeter's ground tracks run north to south and leave stripes: find what is narrow across and long along them.
    for _ in range(2):
        fine = a - ndi.median_filter(a, (1, 11))
        a = a - np.clip(ndi.gaussian_filter1d(ndi.median_filter(fine, (9, 1)), 5, axis=0), -30, 30)
    a = ndi.gaussian_filter(a, (0.5, 1.1))
    a = ndi.spline_filter(a, 3) if order > 1 else a

    def at(la, lo):
        return ndi.map_coordinates(a, [(lat - la) * 512 + h / 2 - 0.5, (lo - lon) * 512 + w / 2 - 0.5], order=order, mode='nearest', prefilter=False)
    return at


def taurus():
    lon0 = 30.7
    x0, y0 = 2058 + 210, 612262 - 140             # our ship lands 250 m from Challenger
    with rasterio.open(os.path.join(RAW, 'APOLLO17_DTM_150CM.TIFF')) as f:
        z = f.read(1).astype(np.float32)
        left, top, res = f.bounds.left, f.bounds.top, f.res[0]
    bad = ~np.isfinite(z) | (z < -9000)
    z = fill(z, bad)
    # Two stereo strips meet at easting 0. The overlap carries matching noise: smooth it there and nowhere else.
    c0, c1 = int((-230 - left) / res), int((215 - left) / res)
    s = z[:, c0 - 60:c1 + 60]
    soft = ndi.gaussian_filter(ndi.median_filter(s, (9, 9)), 9)
    ramp = np.clip(np.minimum(np.arange(s.shape[1]) - 60, s.shape[1] - 61 - np.arange(s.shape[1])) / 40 + 0.5, 0, 1)
    z[:, c0 - 60:c1 + 60] = s * (1 - ramp) + soft * ramp
    wide = band('sldem', 'taurus', 20.1911, 30.7723)

    def height(cell, n):
        e, no = grid(n, cell)
        x, y = x0 + e, y0 + no
        zz = ndi.gaussian_filter(z, max(0, cell / res / 2.6)) if cell > 2 else z
        col, row = (x - left) / res - 0.5, (top - y) / res - 0.5
        inner = sample(zz, col, row, 1 if cell > 4 else 3)
        if cell < 10:
            return inner
        # Spherical transverse Mercator back to latitude and longitude.
        d = y / MOON
        la, lo = np.arcsin(np.sin(d) / np.cosh(x / MOON)) / D, lon0 + np.arctan2(np.sinh(x / MOON), np.cos(d)) / D
        outer = wide(la, lo)
        edge = np.minimum(np.minimum(col, z.shape[1] - 1 - col), np.minimum(row, z.shape[0] - 1 - row)) * res
        w = np.clip((edge - 60) / 900, 0, 1)
        w = w * w * (3 - 2 * w)
        off = np.median((inner - outer)[w > 0.9])
        return inner * w + (outer + off) * (1 - w)
    ref = float(height(2, 64)[32, 32])
    return dict(far=write('taurus_far', height(32, 1024) - ref, 32, 0.1), mid=write('taurus_mid', height(6, 1024) - ref, 6, 0.05), near=write('taurus_near', height(2, 1024) - ref, 2, 0.02), elevation=round(ref, 1))


def tranquility():
    lat, lon = 0.6741 - 90 / (MOON * D), 23.4730 + 70 / (MOON * D)   # 115 m from Eagle
    wide = band('sldem', 'tranq', 0.6741, 23.4730)
    e, no = grid(512, 64)
    z = wide(lat + no / (MOON * D), lon + e / (MOON * D * np.cos(lat * D)))
    ref = float(z[256, 256])
    return dict(far=write('tranquility_far', z - ref, 64, 0.1), elevation=round(ref, 1))


def jezero():
    x0, y0 = JEZERO
    with rasterio.open(os.path.join(RAW, 'DTM_MOLAtopography_DeltaGeoid_Jezero_C_Edited_affine_1m_Eqc_latTs0_lon0.tif')) as f:
        z = f.read(1).astype(np.float32)
        left, top, res = f.bounds.left, f.bounds.top, f.res[0]
    bad = z < -9000
    inside = ndi.distance_transform_edt(~bad)
    z = fill(z, bad)
    with rasterio.open(os.path.join(RAW, 'M20_JezeroCrater_CTXDEM_20m.tif')) as f:
        c = f.read(1).astype(np.float32)
        cl, ct, cr = f.bounds.left, f.bounds.top, f.res[0]
    cbad = c < -9000
    c = fill(c, cbad)
    k = np.cos(18.4663 * D)
    lat0 = y0 / (MARS * D)
    kx = np.cos(lat0 * D)                         # equirectangular eastings shrink with latitude

    def height(cell, n):
        e, no = grid(n, cell)
        x, y = x0 + e / kx, y0 + no               # true metres to map metres
        ct2 = ndi.gaussian_filter(c, cell / cr / 2.6) if cell > cr else c
        outer = sample(ct2, (x * k - cl) / cr - 0.5, (ct - y) / cr - 0.5, 3 if cell < 30 else 1)
        zz = ndi.gaussian_filter(z, cell / res / 2.6) if cell > 1.5 else z
        col, row = (x - left) / res - 0.5, (top - y) / res - 0.5
        inner = sample(zz, col, row, 1)
        d = ndi.map_coordinates(inside, [row, col], order=1, mode='constant', cval=0) * res
        w = np.clip((d - 40) / 400, 0, 1)
        w = w * w * (3 - 2 * w)
        off = np.median((inner - outer)[w > 0.9]) if (w > 0.9).any() else 0
        return inner * w + (outer + off) * (1 - w)
    ref = float(height(2, 64)[32, 32])
    return dict(far=write('jezero_far', height(40, 1024) - ref, 40, 0.1), mid=write('jezero_mid', height(6, 1024) - ref, 6, 0.05), near=write('jezero_near', height(2, 1024) - ref, 2, 0.02), elevation=round(ref, 1))


JEZERO = (4588712.7, 1093662.0)                   # flat ground between the delta front and Kodiak butte
SITES = dict(taurus=taurus, tranquility=tranquility, jezero=jezero)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    index = os.path.join(OUT, 'dems.json')
    data = json.load(open(index)) if os.path.exists(index) else {}
    for k in sys.argv[1:] or SITES:
        data[k] = SITES[k]()
    json.dump(data, open(index, 'w'), indent=1)
