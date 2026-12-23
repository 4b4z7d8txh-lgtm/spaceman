"""Shared helpers for the Spaceman asset pipeline.

Every map produced here follows one convention: equirectangular, north up,
longitude -180..+180 (east positive) from left to right.
"""
import os
import re

os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
if os.environ.get('HTTPS_PROXY'):
    os.environ.setdefault('GDAL_HTTP_PROXY', os.environ['HTTPS_PROXY'])

import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from scipy import ndimage as ndi

Image.MAX_IMAGE_PIXELS = None

RAW = os.environ.get('SPACEMAN_RAW', 'raw')
OUT = os.environ.get('SPACEMAN_OUT', os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'textures'))
BUCKET = '/vsicurl/https://asc-pds-services.s3.us-west-2.amazonaws.com/'


def out_path(name):
    os.makedirs(OUT, exist_ok=True)
    return os.path.join(OUT, name)


def read_map(name, w, h=None, resampling=Resampling.average):
    """Read a global map at w x h, rolled so column 0 is longitude -180."""
    h = h or w // 2
    path = os.path.join(RAW, name)
    if not os.path.exists(path):
        path = BUCKET + name
    with rasterio.open(path) as d:
        data = d.read(out_shape=(d.count, h, w), resampling=resampling, masked=True)
        wkt = d.crs.to_wkt() if d.crs else ''
        m = re.search(r'PARAMETER\["central_meridian",([-\d.]+)', wkt)
        cm = float(m.group(1)) if m else None
        starts_at_zero = (cm == 180.0) or (cm is None and d.bounds.left >= -1)
    mask = ~np.ma.getmaskarray(data)
    arr = data.filled(0).astype(np.float32)
    if starts_at_zero:
        arr = np.roll(arr, w // 2, axis=-1)
        mask = np.roll(mask, w // 2, axis=-1)
    return arr, mask


def blur(a, s):
    """Gaussian blur that wraps in longitude and reflects in latitude."""
    if a.ndim == 3:
        return np.stack([blur(a[..., i], s) for i in range(a.shape[-1])], -1)
    return ndi.gaussian_filter(a, s, mode=('reflect', 'wrap'))


def masked_blur(a, m, s):
    """Blur only valid samples, extrapolating smoothly into the holes."""
    m = m.astype(np.float32)
    if a.ndim == 3:
        wm = blur(m, s) + 1e-5
        return np.stack([blur(a[..., i] * m, s) / wm for i in range(a.shape[-1])], -1)
    return blur(a * m, s) / (blur(m, s) + 1e-5)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lat_lon(h, w):
    lat = 90 - (np.arange(h) + 0.5) / h * 180
    lon = -180 + (np.arange(w) + 0.5) / w * 360
    return np.meshgrid(lat, lon, indexing='ij')


def sphere_dirs(h, w):
    lat, lon = lat_lon(h, w)
    la, lo = np.radians(lat), np.radians(lon)
    return np.stack([np.cos(la) * np.cos(lo), np.sin(la), -np.cos(la) * np.sin(lo)], -1).astype(np.float32)


# --- seamless 3D gradient noise, evaluated on arbitrary points -------------------------------

_G3 = np.array([[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
                [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]], np.float32)


def perlin3(p, seed=0):
    rng = np.random.default_rng(seed)
    perm = np.concatenate([rng.permutation(256)] * 3).astype(np.int32)
    pi = np.floor(p).astype(np.int32)
    pf = (p - pi).astype(np.float32)
    pi &= 255
    u = pf * pf * pf * (pf * (pf * 6 - 15) + 10)
    x, y, z = pi[..., 0], pi[..., 1], pi[..., 2]
    fx, fy, fz = pf[..., 0], pf[..., 1], pf[..., 2]

    def corner(ix, iy, iz):
        g = _G3[perm[perm[perm[(x + ix) & 255] + ((y + iy) & 255)] + ((z + iz) & 255)] % 12]
        return g[..., 0] * (fx - ix) + g[..., 1] * (fy - iy) + g[..., 2] * (fz - iz)

    def lerp(a, b, t):
        return a + (b - a) * t

    x00 = lerp(corner(0, 0, 0), corner(1, 0, 0), u[..., 0])
    x10 = lerp(corner(0, 1, 0), corner(1, 1, 0), u[..., 0])
    x01 = lerp(corner(0, 0, 1), corner(1, 0, 1), u[..., 0])
    x11 = lerp(corner(0, 1, 1), corner(1, 1, 1), u[..., 0])
    return lerp(lerp(x00, x10, u[..., 1]), lerp(x01, x11, u[..., 1]), u[..., 2])


def fbm3(p, octaves=6, seed=0, gain=0.5, lac=2.03, ridged=False):
    s, a, tot = 0, 1.0, 0
    q = p.astype(np.float32)
    for i in range(octaves):
        n = perlin3(q, seed + i * 17)
        if ridged:
            n = 1 - np.abs(n) * 2
            n = n * n
        s = s + n * a
        tot += a
        a *= gain
        q = q * lac + 11.3
    return s / tot


def resize_wrap(a, h, w):
    """Smooth enlargement of an equirectangular field, seamless in longitude."""
    if a.shape == (h, w):
        return a
    pad = 4
    k = w // a.shape[1]
    b = np.pad(np.pad(a, ((0, 0), (pad, pad)), mode='wrap'), ((pad, pad), (0, 0)), mode='edge')
    img = Image.fromarray(b.astype(np.float32), 'F').resize((b.shape[1] * k, b.shape[0] * k), Image.BICUBIC)
    c = np.asarray(img)
    return c[pad * k:pad * k + h, pad * k:pad * k + w]


def sphere_noise(h, w, scale, octaves=6, seed=0, gain=0.5, lac=2.03, ridged=False, stretch=1.0, warp=None):
    """Same result as fbm3 on the unit sphere, but each octave is computed only as finely as it needs."""
    total, amp, tot = np.zeros((h, w), np.float32), 1.0, 0.0
    f = scale
    for i in range(octaves):
        ww = w
        while ww // 2 >= 256 and ww // 2 > 70 * f * max(1.0, stretch):
            ww //= 2
        d = sphere_dirs(ww // 2, ww)
        if warp is not None:
            k = w // ww
            d = d + warp[::k, ::k]
        d = d * f
        if stretch != 1.0:
            d[..., 1] *= stretch
        n = perlin3(d + 11.3 * i, seed + i * 17)
        if ridged:
            n = 1 - np.abs(n) * 2
            n = n * n
        total += resize_wrap(n, h, w) * amp
        tot += amp
        amp *= gain
        f *= lac
    return total / tot


def warp_field(h, w, scale, octaves, seed, amp):
    return np.stack([sphere_noise(h, w, scale, octaves, seed + i * 5) for i in range(3)], -1) * amp


# --- output ----------------------------------------------------------------------------------

def to8(a):
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def save_webp(a, name, quality=82, **kw):
    img = Image.fromarray(to8(a) if a.dtype != np.uint8 else a)
    path = out_path(name)
    img.save(path, 'WEBP', quality=quality, method=6, **kw)
    print(f'{name:34s} {img.size} {os.path.getsize(path) / 1024:.0f} KB', flush=True)


def save_jpg(a, name, quality=88, subsampling=0):
    img = Image.fromarray(to8(a) if a.dtype != np.uint8 else a)
    path = out_path(name)
    img.save(path, 'JPEG', quality=quality, subsampling=subsampling, optimize=True, progressive=True)
    print(f'{name:34s} {img.size} {os.path.getsize(path) / 1024:.0f} KB', flush=True)


def normal_from_height(z, radius_m, strength=1.0, lat_limit=86.0):
    """Tangent-space normal map from a global height map in metres.

    R = east slope, G = north slope, B = up, encoded 0..1.
    """
    h, w = z.shape
    lat, _ = lat_lon(h, w)
    cl = np.cos(np.radians(np.clip(lat, -lat_limit, lat_limit)))
    dx = (np.roll(z, -1, 1) - np.roll(z, 1, 1)) / (2 * (2 * np.pi * radius_m / w) * cl)
    zp = np.vstack([z[:1], z, z[-1:]])
    dy = -(zp[2:] - zp[:-2]) / (2 * (np.pi * radius_m / h))
    nx, ny = -dx * strength, -dy * strength
    inv = 1 / np.sqrt(nx * nx + ny * ny + 1)
    return np.stack([nx * inv * 0.5 + 0.5, ny * inv * 0.5 + 0.5, inv * 0.5 + 0.5], -1)


def extrapolate(a, m, s):
    """Smooth field that matches the valid data and extends across arbitrarily large holes."""
    out, wsum = None, None
    for k in (1, 2.5, 6, 14):
        sig = min(s * k, a.shape[1] / 6)
        b = masked_blur(a, m, sig)
        w = smoothstep(0.02, 0.25, blur(m.astype(np.float32), sig))
        if a.ndim == 3:
            w = w[..., None]
        if out is None:
            out, wsum = b * w, w
        else:
            out, wsum = out + b * w * (1 - wsum), wsum + w * (1 - wsum)
    mean = (a * (m[..., None] if a.ndim == 3 else m)).sum((0, 1)) / max(1, m.sum())
    return out + mean * (1 - wsum)


def _wrapped(m, pad, fn):
    """Run a mask operation on a global map: columns wrap round at 180 degrees, rows repeat at the poles."""
    q = np.pad(np.pad(m, ((0, 0), (pad, pad)), mode='wrap'), ((pad, pad), (0, 0)), mode='edge')
    return fn(q)[pad:-pad, pad:-pad]


def erode(m, n):
    return _wrapped(m, n + 2, lambda q: ndi.binary_erosion(q, iterations=n))


def close(m, n):
    return _wrapped(m, 2 * n + 2, lambda q: ndi.binary_closing(q, iterations=n))


def edge_distance(m, reach):
    return _wrapped(m, reach, ndi.distance_transform_edt)


def fill_missing(a, m, feather=40, seed=1, shift=0.38, mirror=True, detail=1.0):
    """Fill unmapped regions with plausible texture borrowed from the mapped hemisphere.

    The borrowed part is mirrored across the equator and rotated in longitude, then
    matched to the smooth extrapolated tone of the real data so the seam disappears.
    """
    h, w = m.shape
    big = max(6, w // 40)
    low = extrapolate(a, m, big)
    donor, dm = a, m
    if mirror:
        donor, dm = donor[::-1], dm[::-1]
    donor = np.roll(donor, int(w * shift), axis=1)
    dm = np.roll(dm, int(w * shift), axis=1)
    inner = erode(dm, 6)
    hi = donor - masked_blur(donor, dm, w / 170)
    dm = inner
    if a.ndim == 3:
        hi = hi * dm[..., None]
    else:
        hi = hi * dm
    synth = low + hi * detail
    dist = edge_distance(m, feather * 2)
    wgt = smoothstep(2, feather, dist)
    if a.ndim == 3:
        wgt = wgt[..., None]
    return a * wgt + synth * (1 - wgt)


def grade(l, stops):
    """Map luminance to colour through (position, (r, g, b)) stops."""
    xs = [s[0] for s in stops]
    return np.stack([np.interp(l, xs, [s[1][i] for s in stops]) for i in range(3)], -1).astype(np.float32)


def lum(rgb):
    return rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722


def norm(a, lo=1, hi=99, mask=None):
    v = a[mask] if mask is not None else a
    p0, p1 = np.percentile(v[::7] if v.ndim == 1 else v[::4, ::4], [lo, hi])
    return np.clip((a - p0) / (p1 - p0 + 1e-9), 0, 1.2)


def write_packed(path, data):
    """Bytes -> compressed base64 text. Some web hosts hide or refuse binary files of an unknown type; all serve text."""
    import base64
    import zlib
    with open(path, 'wb') as f:
        f.write(base64.b64encode(zlib.compress(data, 9)))


def write_heights(path, q):
    """Unsigned 16-bit grid -> small file: each value is stored as its difference from what its neighbours predict."""
    import struct
    q = np.asarray(q, np.int64)
    p = np.pad(q, ((1, 0), (1, 0)))
    d = q - (p[1:, :-1] + p[:-1, 1:] - p[:-1, :-1])
    d[0, 0] = q[0, 0]
    z = np.where(d >= 0, d * 2, -d * 2 - 1) & 0xFFFFFFFF
    if z.max() > 65535:
        raise SystemExit('height steps too large to store')
    head = struct.pack('<HH', q.shape[1], q.shape[0])
    write_packed(path, head + (z >> 8).astype(np.uint8).tobytes() + (z & 255).astype(np.uint8).tobytes())
