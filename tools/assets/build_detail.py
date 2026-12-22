"""Close-up ground textures, made from scratch and seamless in both directions.

Each is one image: red and green hold the surface slope (as a normal map: red = east, green = north), blue the height.
"""
import os
import sys

import numpy as np
import scipy.ndimage as ndi
from PIL import Image

N = 1024
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'textures', 'ground')
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N


def spectral(rng, beta, lo=1, hi=N // 2, aniso=1.0):
    """Noise with a power-law spectrum between two frequencies (cycles per tile), unit variance."""
    f = np.fft.fft2(rng.standard_normal((N, N)))
    fy, fx = np.fft.fftfreq(N, 1 / N)[:, None], np.fft.fftfreq(N, 1 / N)[None, :]
    k = np.hypot(fx, fy * aniso)
    a = np.where((k >= lo) & (k <= hi), np.maximum(k, 1) ** (-beta / 2), 0)
    z = np.fft.ifft2(f * a).real
    return ((z - z.mean()) / z.std()).astype(np.float32)


def warp(z, dx, dy):
    return ndi.map_coordinates(z, [(yy + dy) * N, (xx + dx) * N], order=1, mode='grid-wrap')


def cells(rng, count, order=2):
    """Distances to the nearest scattered points on a wrapped tile, and the index of the nearest."""
    from scipy.spatial import cKDTree
    p = rng.random((count, 2))
    t = cKDTree(p, boxsize=1.0)
    d, i = t.query(np.stack([yy.ravel() % 1, xx.ravel() % 1], 1), k=order)
    return d.reshape(N, N, order).astype(np.float32), i.reshape(N, N, order), p


def stones(rng, z, count, r0, r1, power=2.6, bury=0.45, flat=0.75, angular=0.35):
    """Scatter half-buried stones, big ones first. Radii in tile units."""
    r = r0 * (1 - rng.random(count) * (1 - (r0 / r1) ** (power - 1))) ** (-1 / (power - 1))
    cover = np.zeros_like(z)
    for R in np.sort(r)[::-1]:
        c = rng.random(2) * N
        px = R * N
        m = int(np.ceil(px * 1.5)) + 1
        g = np.arange(-m, m + 1)
        gy, gx = np.meshgrid(g, g, indexing='ij')
        a, e = rng.random() * np.pi, 0.62 + rng.random() * 0.38
        u, v = (gx * np.cos(a) + gy * np.sin(a)) / px, (-gx * np.sin(a) + gy * np.cos(a)) / (px * e)
        d = np.hypot(u, v)
        for _ in range(4):                                    # flat broken faces
            an, off = rng.random() * 2 * np.pi, 0.62 + rng.random() * 0.4
            d = np.maximum(d, (u * np.cos(an) + v * np.sin(an)) / off * (1 - angular) + d * angular)
        h = np.sqrt(np.maximum(0, 1 - d * d)) * R * flat
        tilt = (u * (rng.random() - .5) + v * (rng.random() - .5)) * R * 0.5
        h = np.where(d < 1, np.minimum(h + tilt * (d < 1), R * (0.45 + 0.4 * rng.random())), 0)
        iy, ix = (int(c[0]) + g) % N, (int(c[1]) + g) % N
        w = np.ix_(iy, ix)
        base = z[w].mean() - R * bury * 0.5
        top = np.where(d < 1, base + h, -1e9)
        cover[w] = np.where(top > z[w], 1, cover[w])
        z[w] = np.maximum(z[w], top)
    return cover


def pits(rng, z, count, r0, r1, depth=0.22, power=2.6):
    r = r0 * (1 - rng.random(count) * (1 - (r0 / r1) ** (power - 1))) ** (-1 / (power - 1))
    for R in r:
        c, px = rng.random(2) * N, R * N
        m = int(np.ceil(px * 2)) + 1
        g = np.arange(-m, m + 1)
        gy, gx = np.meshgrid(g, g, indexing='ij')
        q = np.hypot(gx, gy) / px
        k = 0.3 + 0.7 * rng.random()
        h = np.where(q < 1, -depth * R * 2 * (1 - q * q) + depth * R * 0.45 * q ** 4, depth * R * 0.45 / np.maximum(q, 1) ** 3 * np.clip(2 - q, 0, 1)) * k
        z[np.ix_((int(c[0]) + g) % N, (int(c[1]) + g) % N)] += h.astype(np.float32)


def save(name, z, strength=1.0, tint=None, quality=90):
    """z in tile units. strength exaggerates slopes a little for texture viewed at arm's length."""
    gx = (np.roll(z, -1, 1) - np.roll(z, 1, 1)) * N / 2 * strength
    gy = (np.roll(z, -1, 0) - np.roll(z, 1, 0)) * N / 2 * strength
    k = 1 / np.sqrt(1 + gx * gx + gy * gy)
    h = tint if tint is not None else z
    lo, hi = np.percentile(h, 1), np.percentile(h, 99)
    b = np.clip((h - lo) / (hi - lo), 0, 1)
    b = np.clip(b - b.mean() + 0.5, 0, 1)
    im = np.stack([-gx * k * 127.5 + 127.5, gy * k * 127.5 + 127.5, b * 255], -1)
    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, f'{name}.webp')
    Image.fromarray(np.clip(im + 0.5, 0, 255).astype(np.uint8)).save(p, 'WEBP', quality=quality, method=6)
    print(f'{name:10s} rms slope {np.sqrt((gx ** 2 + gy ** 2).mean()):.2f}  {os.path.getsize(p) // 1024} KB', flush=True)


def regolith():
    """Two metres of impact-worked dust: clods, little pits, a few fragments."""
    r = np.random.default_rng(1)
    z = spectral(r, 2.9, 2, 60) * 0.0034 + spectral(r, 1.9, 40, 380) * 0.0009
    pits(r, z, 240, 0.006, 0.05, 0.15)
    c = stones(r, z, 5200, 0.0018, 0.0075, 3.2, 0.5, 0.8)
    c = np.maximum(c, stones(r, z, 60, 0.006, 0.022, 2.6, 0.6, 0.7))
    z = ndi.gaussian_filter(z, 0.9, mode='wrap')
    z += spectral(r, 0.6, 200, 512) * 0.00022
    save('regolith', z, 1.0, z / z.std() * 0.55 + spectral(r, 1.4, 3, 300) * 0.5 + ndi.gaussian_filter(c, 1, mode='wrap') * 0.7)


def sand():
    """One metre of wind-sorted sand."""
    r = np.random.default_rng(2)
    w = spectral(r, 3.2, 1, 10) * 0.028
    p = (xx + w) * 14 + yy * 3
    s = p - np.floor(p)
    z = np.where(s < 0.68, s / 0.68, (1 - s) / 0.32) ** 1.3 * 0.0052
    z = ndi.gaussian_filter(z.astype(np.float32), 5, mode='wrap') + spectral(r, 2.6, 2, 40) * 0.0016 + spectral(r, 0.5, 120, 512) * 0.00030
    save('sand', z, 1.0, z / z.std() * 0.35 + spectral(r, 0.4, 100, 512) * 0.7 + spectral(r, 2, 2, 30) * 0.3)


def gravel():
    """Two metres of dusty ground strewn with small broken stones."""
    r = np.random.default_rng(3)
    z = spectral(r, 2.8, 2, 60) * 0.0030 + spectral(r, 1.4, 60, 420) * 0.0006
    c = stones(r, z, 900, 0.004, 0.034, 2.7, 0.55, 0.62, 0.2)
    c = np.maximum(c, stones(r, z, 5200, 0.0016, 0.006, 3.0, 0.5, 0.8))
    z = ndi.gaussian_filter(z, 0.7, mode='wrap') + spectral(r, 0.5, 200, 512) * 0.0002
    save('gravel', z, 1.0, ndi.gaussian_filter(c, 0.8, mode='wrap') * 1.3 + spectral(r, 1.6, 3, 300) * 0.5)


def rock():
    """Two metres of fractured, weathered rock."""
    r = np.random.default_rng(4)
    wx, wy = spectral(r, 3.0, 2, 24) * 0.018, spectral(r, 3.0, 2, 24) * 0.018
    z = np.zeros((N, N), np.float32)
    for n, a in ((26, 0.030), (90, 0.013), (420, 0.0050)):
        d, i, p = cells(r, n)
        h, t = r.random(n), r.random((n, 2)) - 0.5
        dy, dx = (yy - p[i[..., 0], 0] + 0.5) % 1 - 0.5, (xx - p[i[..., 0], 1] + 0.5) % 1 - 0.5
        f = h[i[..., 0]] * a + (dx * t[i[..., 0], 0] + dy * t[i[..., 0], 1]) * a * np.sqrt(n) * 1.5
        crack = np.clip((d[..., 1] - d[..., 0]) * np.sqrt(n) * 7, 0, 1)
        z += warp(ndi.gaussian_filter((f + (crack - 1) * a * 0.5).astype(np.float32), 1.6, mode='wrap'), wx, wy)
    z += spectral(r, 2.2, 6, 300) * 0.0026
    pits(r, z, 900, 0.0016, 0.007, 0.30, 3)
    z += spectral(r, 0.9, 120, 512) * 0.00035
    save('rock', z, 0.85, z / z.std() * 0.6 + spectral(r, 1.8, 3, 400) * 0.6)


def ice():
    """Four metres of old ice: shallow swells, healed cracks, wind-packed grains."""
    r = np.random.default_rng(5)
    z = spectral(r, 3.2, 2, 30) * 0.0042 + spectral(r, 1.8, 30, 300) * 0.00055
    wx, wy = spectral(r, 3.0, 2, 16) * 0.03, spectral(r, 3.0, 2, 16) * 0.03
    line = np.zeros((N, N), np.float32)
    for n, a, w in ((9, 0.0060, 26), (34, 0.0030, 34), (150, 0.0011, 30)):
        d, i, _ = cells(r, n)
        e = warp((d[..., 1] - d[..., 0]) * np.sqrt(n), wx, wy)
        g = np.exp(-(e * w) ** 2)
        z -= g * a * 0.8
        z += np.exp(-((e * w - 1.7) / 0.9) ** 2) * a * 0.35 + r.random(n)[i[..., 0]].astype(np.float32) * a * 0.5
        line = np.maximum(line, g * min(1, a / 0.0030))
    z = ndi.gaussian_filter(z, 1.0, mode='wrap') + spectral(r, 0.6, 160, 512) * 0.00018
    save('ice', z, 1.1, -line * 1.7 + spectral(r, 2.0, 2, 200) * 0.5)


def frost():
    """One metre of crystalline frost."""
    r = np.random.default_rng(6)
    z = np.abs(spectral(r, 2.6, 6, 60)) * 0.0045 + spectral(r, 2.8, 2, 20) * 0.004
    d, i, _ = cells(r, 2600)
    z += np.clip(1 - d[..., 0] * np.sqrt(2600) * 1.25, 0, 1) ** 1.3 * 0.0060 * (0.3 + 0.7 * r.random(2600)[i[..., 0]])
    z = ndi.gaussian_filter(z.astype(np.float32), 1.0, mode='wrap') + spectral(r, 0.3, 180, 512) * 0.0004
    save('frost', z, 1.0, z / z.std() * 0.8 + spectral(r, 1.2, 4, 400) * 0.35)


def lava():
    """Four metres of cooled lava crust with folded ropes and blisters."""
    r = np.random.default_rng(7)
    w = spectral(r, 3.4, 1, 7) * 0.055
    p = (yy + w) * 24
    a = np.abs(np.sin(p * np.pi)) ** 0.55
    m = np.clip(spectral(r, 3, 1, 6) * 0.7 + 0.55, 0, 1)
    z = ndi.gaussian_filter((a * m * 0.0085).astype(np.float32), 1.6, mode='wrap') + spectral(r, 2.7, 3, 80) * 0.0036
    d, i, _ = cells(r, 24)
    e = warp((d[..., 1] - d[..., 0]) * np.sqrt(24), spectral(r, 3, 2, 20) * 0.025, spectral(r, 3, 2, 20) * 0.025)
    z -= np.exp(-(e * 24) ** 2) * 0.010
    pits(r, z, 2600, 0.0012, 0.006, 0.34, 3)
    z += spectral(r, 0.8, 150, 512) * 0.0004
    save('lava', z, 0.9, z / z.std() * 0.6 + spectral(r, 1.6, 3, 300) * 0.5)


ALL = dict(regolith=regolith, sand=sand, gravel=gravel, rock=rock, ice=ice, frost=frost, lava=lava)
if __name__ == '__main__':
    for k in sys.argv[1:] or ALL:
        ALL[k]()
