"""Six-way-lit smoke atlas.

Sixteen turbulent puffs are simulated as density volumes and rendered with light arriving along each axis.
smoke_a.webp  R = lit from the right, G = lit from above, B = lit from the left, A = opacity
smoke_b.webp  R = lit from below, G = lit from the front, B = lit from behind
The game blends the six by the real light direction, so billboards shade like volumes.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

from common import fbm3, out_path, smoothstep

N = 112          # volume resolution
CELL = 256       # atlas cell in pixels
GRID = 4


def puff(seed):
    rng = np.random.default_rng(seed)
    ax = (np.arange(N) + 0.5) / N * 2 - 1
    x, y, z = np.meshgrid(ax, ax, ax, indexing='ij')
    p = np.stack([x, y, z], -1).astype(np.float32)
    warp = np.stack([fbm3(p * 1.5 + i * 7.7 + seed, 4, seed + i) for i in range(3)], -1)
    q = p + warp * 0.42
    # Cauliflower shape: a cluster of overlapping spheres, eroded by ridged noise.
    field = np.full(x.shape, -9.0, np.float32)
    n = 15
    for i in range(n):
        c = rng.normal(0, 0.27, 3) if i else np.zeros(3)
        r = rng.uniform(0.22, 0.40) if i else 0.50
        field = np.maximum(field, 1 - np.sqrt(((q - c) ** 2).sum(-1)) / r)
    bill = 1 - np.abs(fbm3(q * 4.2 + seed * 3.1, 5, seed + 31)) * 2.6
    fine = fbm3(q * 11 + seed, 4, seed + 57)
    d = field * 1.15 + (bill - 0.55) * 0.42 + fine * 0.30
    edge = smoothstep(1.0, 0.72, np.sqrt((p ** 2).sum(-1)))
    return np.clip(d * 1.9, 0, 1) * edge


def light(d, axis, positive, k):
    """Transmittance from a light at infinity along an axis."""
    a = np.flip(d, axis) if positive else d
    c = np.cumsum(a, axis) * k
    c = np.flip(c, axis) if positive else c
    return np.exp(-c)


def render(seed):
    d = puff(seed)                                         # axes: x right, y up, z towards the viewer
    k = 9.0 / N * 3.2
    soft = ndi.gaussian_filter(d, 5)
    lights = [light(d, 0, True, k), light(d, 1, True, k), light(d, 0, False, k), light(d, 1, False, k), light(d, 2, True, k), light(d, 2, False, k)]
    view = np.exp(-(np.flip(np.cumsum(np.flip(d, 2), 2), 2) - d) * k * 1.35)
    w = d * k * 1.35 * view
    alpha = 1 - np.exp(-d.sum(2) * k * 1.35)
    out = []
    for i, t in enumerate(lights):
        # Multiple scattering: brighten cores with a blurred, less absorbed copy of the light field.
        ms = np.exp(np.log(np.clip(ndi.gaussian_filter(t, 3), 1e-6, 1)) * 0.28) * (0.55 + 0.45 * np.exp(-soft * 0.8))
        l = 0.62 * t + 0.38 * ms
        out.append((w * l).sum(2) / np.maximum(alpha, 1e-3))
    img = np.stack(out + [alpha], -1)                      # x, y, channel
    img = np.flip(img.transpose(1, 0, 2), 0)               # rows from the top
    k2 = CELL / N
    return np.stack([ndi.zoom(img[..., c], k2, order=3)[:CELL, :CELL] for c in range(img.shape[-1])], -1)


def main():
    S = CELL * GRID
    a = np.zeros((S, S, 4), np.float32)
    b = np.zeros((S, S, 3), np.float32)
    for i in range(GRID * GRID):
        im = render(100 + i * 13)
        r, c = divmod(i, GRID)
        sl = np.s_[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL]
        yy, xx = np.mgrid[0:CELL, 0:CELL] / (CELL - 1) * 2 - 1
        al = im[..., 6] * smoothstep(0.98, 0.80, np.maximum(np.abs(xx), np.abs(yy)))
        a[sl] = np.stack([im[..., 0], im[..., 1], im[..., 2], al], -1)
        b[sl] = im[..., 3:6]
        print('puff', i, 'alpha', round(float(al.max()), 2), 'light', im[..., :6].max((0, 1)).round(2), flush=True)
    to = lambda v: (np.clip(v, 0, 1) * 255 + .5).astype(np.uint8)
    Image.fromarray(to(a)).save(out_path('smoke_a.webp'), 'WEBP', quality=88, method=6, exact=True)
    Image.fromarray(to(b)).save(out_path('smoke_b.webp'), 'WEBP', quality=86, method=6)


if __name__ == '__main__':
    main()
