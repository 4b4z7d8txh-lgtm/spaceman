"""Builds the global planet and moon maps in public/textures.

Inputs are NASA/USGS mosaics (see tools/assets/README.md for the list and the download
script). Run with:  SPACEMAN_RAW=/path/to/raw python tools/assets/build_maps.py [world ...]
"""
import sys

from PIL import ImageDraw
from scipy import fft as sfft
from skimage.filters import apply_hysteresis_threshold
from skimage.measure import label, regionprops

from common import *


def mercury():
    W = 4096
    a, m = read_map('Mercury_MESSENGER_MDIS_Basemap_MD3Color_Mosaic_Global_665m.tif', W)
    rgb = a.transpose(1, 2, 0) / 255
    m = m.all(0) & (rgb.max(-1) > 0.02)
    m = erode(m, 2)
    rgb = fill_missing(rgb, m, feather=24)
    l = lum(rgb)
    # The source is an enhanced-colour product. Keep a trace of its hue, as MESSENGER's
    # natural-colour frames show a nearly neutral grey-brown planet.
    lb = blur(l, 90)
    l = np.clip(0.44 + (l - lb) * 0.95 + (lb - lb.mean()) * 0.5, 0, 1)
    hue = rgb / (lum(rgb)[..., None] + 0.05)
    hue = blur(hue, 5)
    hue = 1 + (hue / hue.mean((0, 1)) - 1) * 0.16
    tone = grade(l, [(0, (0.05, 0.045, 0.042)), (0.35, (0.34, 0.315, 0.29)), (0.6, (0.60, 0.565, 0.525)), (1, (0.98, 0.96, 0.93))])
    save_webp(tone * hue, 'mercury.webp', 80)
    z, zm = read_map('Mercury_Messenger_USGS_DEM_Global_665m_v2_32bit_clon0.tif', 2048)
    z = np.where(zm[0], z[0], masked_blur(z[0], zm[0], 12))
    save_jpg(normal_from_height(z, 2439700, 2.2), 'mercury_n.jpg', 86)


def venus():
    W = 4096
    a, m = read_map('Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m.tif', W)
    rgb = a.transpose(1, 2, 0) / 255
    save_webp(rgb, 'venus_radar.webp', 78)
    # What the eye sees: an almost featureless cream cloud deck with faint sheared streaks.
    h, w = 1024, 2048
    lat, lon = lat_lon(h, w)
    la, lo = np.radians(lat), np.radians(lon)
    shear = 1.5 * np.sign(la) * np.abs(np.sin(la)) ** 1.2
    d = np.stack([np.cos(la) * np.cos(lo + shear), np.sin(la), -np.cos(la) * np.sin(lo + shear)], -1)
    warp = np.stack([fbm3(d * 1.6, 4, 5), fbm3(d * 1.6 + 7, 4, 6), fbm3(d * 1.6 + 13, 4, 7)], -1)
    p = d * np.array([1.2, 5.0, 1.2]) + warp * 0.9
    n = fbm3(p, 6, 11) + 0.45 * fbm3(d * np.array([3, 11, 3]) + warp * 1.4, 5, 23)
    n = n + 0.22 * np.cos(2 * lo + 2.6 * np.abs(la)) * np.exp(-(la / 0.55) ** 2)
    n = blur(norm(n, 1, 99), 5)
    polar = smoothstep(52, 74, np.abs(lat))
    l = 0.66 + 0.20 * n * (1 - polar) + 0.18 * polar
    rgb = grade(l, [(0.4, (0.70, 0.60, 0.42)), (0.7, (0.87, 0.80, 0.64)), (1.0, (0.96, 0.92, 0.80))])
    save_webp(rgb, 'venus.webp', 84)


def mend(c, cols, rows, half=4):
    """Join the picture across hairline gaps between mosaic frames: columns at given longitudes and rows at given latitudes."""
    H, W = c.shape
    for lines, along in ((cols, 0), (rows, 1)):
        d = c if along == 0 else c.T
        n, m = d.shape
        for v in lines:
            k = int(round((v + 180) / 360 * W - 0.5)) if along == 0 else int(round((90 - v) / 180 * H - 0.5))
            left, right = d[:, (k - half - 1) % m], d[:, (k + half + 1) % m]
            dark = np.minimum(left, right) - d[:, [(k + o) % m for o in range(-half, half + 1)]].min(1)
            on = ndi.binary_dilation(ndi.uniform_filter1d(dark, 25) > 0.05, iterations=14)
            for o in range(-half, half + 1):
                f = (o + half + 1) / (2 * half + 2)
                d[on, (k + o) % m] = (left * (1 - f) + right * f)[on]
    return c


def moon():
    W = 4096
    wac = np.load(os.path.join(RAW, 'moon_wac_6144.npy')).astype(np.float32) / 255
    wac = np.asarray(Image.fromarray(wac).resize((W, W // 2), Image.BICUBIC))
    a, _ = read_map('wms_basemaps/Moon/uv750_basemap_warp_mosaic_100m_dd_clon180_v2_addo.tif', W)
    c = mend(a[0] / 255, (9.93, 99.95, 119.62, 154.51, 158.86), (0.04,))
    bad = c < 0.03
    bad = ndi.binary_dilation(bad, iterations=3)
    # Clementine gives true albedo (dark seas, bright rays); LROC adds crisp relief.
    wl = blur(wac, 26)
    detail = wac - wl
    cf = np.where(bad, 0, c)
    cl = masked_blur(cf, ~bad, 10)
    c = np.where(bad, cl, c)
    lat, _ = lat_lon(W // 2, W)
    pole = smoothstep(58, 74, np.abs(lat))
    base = c * (1 - pole) + (masked_blur(c, np.abs(lat) < 66, 120) * 0.95) * pole
    base = norm(base, 0.5, 99.6)
    l = np.clip(0.10 + base * 0.70 + detail * (0.75 + 0.5 * pole), 0, 1)
    # Maria are slightly bluer or browner depending on titanium and iron; highlands are warm grey.
    n = fbm3(sphere_dirs(W // 8, W // 4) * 2.4, 4, 3)
    n = np.asarray(Image.fromarray(n.astype(np.float32)).resize((W, W // 2), Image.BICUBIC))
    warm = np.array([1.03, 1.0, 0.955])
    cool = np.array([0.985, 1.0, 1.02])
    k = np.clip((0.42 - base) * 2.2, 0, 1)[..., None] * smoothstep(-0.25, 0.3, n)[..., None]
    rgb = l[..., None] * (warm * (1 - k) + cool * k)
    save_webp(rgb, 'moon.webp', 82)
    z, zm = read_map('Moon_Kaguya_LALT_DEM_global_1895m.cub', W)
    save_jpg(normal_from_height(z[0], 1737400, 1.7), 'moon_n.jpg', 84)


def mars():
    W = 4096
    a, _ = read_map('wms_basemaps/Mars/MDIM21_AMESColor/MDIM21_AMES_recolor_dd360_jpeg_cog.tif', W)
    rgb = a.transpose(1, 2, 0) / 255
    l = lum(rgb)
    lat, lon = lat_lon(*l.shape)
    polar = np.maximum(smoothstep(66, 76, lat), smoothstep(-58, -70, lat))
    ice = smoothstep(0.62, 0.8, l) * smoothstep(0.30, 0.12, (rgb.max(-1) - rgb.min(-1))) * polar
    l = np.where(polar > 0.5, l, np.minimum(l, 0.52 + (l - 0.52) * 0.28))
    # Re-grade to the ochre and basalt tones seen in true-colour Viking and Hubble views.
    lb = blur(l, 40)
    l = np.clip(l + (lb - np.median(lb)) * 0.55, 0, 1)
    toned = grade(l, [(0.0, (0.07, 0.055, 0.05)), (0.18, (0.30, 0.215, 0.17)), (0.34, (0.60, 0.40, 0.27)),
                      (0.46, (0.80, 0.575, 0.395)), (0.62, (0.92, 0.75, 0.575)), (1, (1.0, 0.97, 0.92))])
    blue = np.clip((rgb[..., 2] - rgb[..., 0]) * 3.2 + 0.25, 0, 1) * (1 - ice)
    toned = toned * (1 - blue[..., None]) + blue[..., None] * np.stack([l * 0.98, l * 0.80, l * 0.72], -1)
    out = toned * (1 - ice[..., None]) + ice[..., None] * np.stack([l * 1.02, l * 1.0, l * 0.98], -1) * 1.06
    save_webp(np.clip(out, 0, 1) ** 0.96, 'mars.webp', 82)
    z, zm = read_map('wms_basemaps/Mars/MOLA/mola128_mola64_merge_90Nto90S_SimpleC_clon0_cog.tif', W)
    save_jpg(normal_from_height(z[0], 3389500, 3.0), 'mars_n.jpg', 84)


def phobos():
    a, m = read_map('Phobos_Viking_Mosaic_40ppd_DLRcontrol.tif', 2048)
    l = a[0] / 255
    l = np.clip(0.5 + (l - blur(l, 90)) * 1.35, 0, 1)
    save_webp(grade(l, [(0, (0.07, 0.06, 0.055)), (0.5, (0.47, 0.42, 0.385)), (1, (0.92, 0.88, 0.84))]), 'phobos.webp', 80)
    # Shape model from Mars Express HRSC, stored as a small height grid for mesh displacement.
    z = read_map('Phobos_ME_HRSC_DEM_Global_2ppd.tif', 512)[0][0]
    print('phobos height range m', z.min(), z.max())
    write_heights(out_path('phobos_shape.bin'), (z - z.min()) / (z.max() - z.min()) * 65535)


def deimos():
    im = np.asarray(Image.open(os.path.join(RAW, 'deimoscyl4.jpg')).convert('L').resize((2048, 1024), Image.LANCZOS)).astype(np.float32) / 255
    im = np.roll(im, 1024, axis=1)
    l = np.clip(0.52 + (im - blur(im, 120)) * 1.5, 0, 1)
    save_webp(grade(l, [(0, (0.09, 0.075, 0.065)), (0.5, (0.52, 0.455, 0.40)), (1, (0.95, 0.90, 0.84))]), 'deimos.webp', 80)


def jupiter():
    im = Image.open(os.path.join(RAW, 'jupiter_from_cassini.tif')).convert('RGB')
    a = np.asarray(im).astype(np.float32) / 255
    # Locate the framed map inside the figure.
    frame = (a[..., 2] > a[..., 0] + 0.12) & (a[..., 2] > 0.3)
    cols = np.where(frame.mean(0) > 0.6)[0]
    rows = np.where(frame.mean(1) > 0.6)[0]
    x0, x1, y0, y1 = cols.min(), cols.max(), rows.min(), rows.max()
    while frame[:, x0].mean() > 0.6:
        x0 += 1
    while frame[:, x1].mean() > 0.6:
        x1 -= 1
    while frame[y0].mean() > 0.6:
        y0 += 1
    while frame[y1].mean() > 0.6:
        y1 -= 1
    print('jupiter map crop', x0, x1, y0, y1)
    crop = im.crop((x0 + 2, y0 + 2, x1 - 1, y1 - 1)).resize((4096, 2048), Image.LANCZOS)
    a = np.asarray(crop).astype(np.float32) / 255
    # The figure runs 180W..0..180 with west longitudes increasing to the left, i.e. east to the right.
    h, w, _ = a.shape
    seam = 24
    t = np.linspace(0, 1, seam)[None, :, None]
    left, right = a[:, :seam].copy(), a[:, -seam:].copy()
    mean = (left[:, :1] + right[:, -1:]) / 2
    a[:, :seam] = mean * (1 - t) + left * t
    a[:, -seam:] = right * (1 - t) + mean * t
    # The far south was not imaged: ease the last rows into their own zonal mean.
    lat, _ = lat_lon(h, w)
    k = smoothstep(-76, -84, lat)[..., None]
    zonal = blur(a, 14)
    a = a * (1 - k) + zonal * k
    l = lum(a)[..., None]
    a = l + (a - l) * 1.08
    a = a * np.array([1.05, 1.0, 0.93])
    save_webp(np.clip(a, 0, 1), 'jupiter.webp', 86)


def bump_from_albedo(l, name, strength, sigma=22, size=2048, q=84, invert=False):
    """Approximate relief for worlds without a global elevation model."""
    z = l - blur(l, sigma)
    z = blur(z, 0.8)
    if invert:
        z = -z
    z = np.asarray(Image.fromarray(z.astype(np.float32)).resize((size, size // 2), Image.LANCZOS))
    save_jpg(normal_from_height(z * strength, 1.0 * size / (2 * np.pi)), name, q)


def io():
    a, m = read_map('Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif', 4096)
    rgb = a.transpose(1, 2, 0) / 255
    l = lum(rgb)[..., None]
    # Pull the enhanced colours back towards the pale sulphur yellow of natural-colour views.
    c = l + (rgb - l) * 0.72
    c = c * np.array([1.12, 1.01, 0.92]) * 1.17 + 0.012
    red = smoothstep(0.10, 0.30, rgb[..., 0] - rgb[..., 1])[..., None]
    c = c * (1 - red * 0.25) + red * 0.25 * rgb * np.array([1.1, 0.95, 0.9])
    save_webp(np.clip(c, 0, 1), 'io.webp', 82)
    bump_from_albedo(l[..., 0], 'io_n.jpg', 5.0, 14)


def europa():
    a, m = read_map('Europa_Voyager_GalileoSSI_global_mosaic_500m.tif', 4096)
    l = a[0] / 255
    m = m[0] & (l > 0.03)
    m = erode(m, 3)
    l = fill_missing(l, m, feather=40)
    d = l - blur(l, 60)
    base = 0.60 + (blur(l, 60) - blur(l, 60).mean()) * 1.15 + d * 1.35
    rgb = grade(base, [(0.1, (0.26, 0.17, 0.12)), (0.36, (0.56, 0.42, 0.31)), (0.54, (0.80, 0.72, 0.61)),
                       (0.72, (0.91, 0.885, 0.84)), (1.0, (1.0, 0.99, 0.975))])
    save_webp(rgb, 'europa.webp', 82)
    bump_from_albedo(l, 'europa_n.jpg', 6.0, 10)


def ganymede():
    a, m = read_map('Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m.tif', 4096)
    rgb = a.transpose(1, 2, 0) / 255
    ok = m.all(0) & (rgb.max(-1) > 0.05)
    ok = erode(ok, 4)
    rgb = fill_missing(rgb, ok, feather=40)
    l = lum(rgb)[..., None]
    hue = blur(rgb / (l + 0.04), 24)
    hue = 1 + (hue / hue.mean((0, 1)) - 1) * 0.6
    ll = np.clip(0.47 + (l - blur(l, 200)) * 1.45 + (blur(l, 200) - l.mean()) * 0.6, 0, 1)
    tone = grade(ll[..., 0], [(0, (0.10, 0.085, 0.07)), (0.4, (0.41, 0.365, 0.315)), (0.7, (0.72, 0.685, 0.63)), (1, (1, 0.99, 0.97))])
    save_webp(np.clip(tone * hue, 0, 1), 'ganymede.webp', 81)
    bump_from_albedo(l[..., 0], 'ganymede_n.jpg', 5.5, 12)


def callisto():
    a, m = read_map('Callisto_Voyager_GalileoSSI_global_mosaic_1km.tif', 4096)
    l = a[0] / 255
    ok = m[0] & (l > 0.03)
    ok = erode(ok, 4)
    low = masked_blur(l, ok, 150)
    dev = np.sqrt(masked_blur((l - low) ** 2, ok, 170)) + 0.02
    l = np.where(ok, (l - low) / dev, 0)
    l = fill_missing(l, ok, feather=40)
    v = np.clip(0.36 + l * 0.105, 0, 1)
    rgb = grade(v, [(0, (0.06, 0.05, 0.042)), (0.35, (0.34, 0.29, 0.245)), (0.6, (0.62, 0.565, 0.50)), (1, (1, 0.98, 0.95))])
    save_webp(rgb, 'callisto.webp', 81)
    bump_from_albedo(v, 'callisto_n.jpg', 7.0, 12)


def enceladus():
    a, m = read_map('Enceladus_Cassini_ISS_Global_Mosaic_100m_HPF.tif', 4096)
    l = a[0] / 255
    ok = erode(m[0] & (l > 0.01), 2)
    l = fill_missing(l, ok, feather=20)
    d = l - blur(l, 30)
    h, w = l.shape
    lat, lon = lat_lon(h, w)
    v = np.clip(0.84 + d * 1.15, 0, 1)
    south = smoothstep(-64, -76, lat)
    crack = np.clip(-(d) * 6.5 - 0.12, 0, 1) * south
    rgb = grade(v, [(0, (0.30, 0.33, 0.37)), (0.6, (0.70, 0.735, 0.765)), (0.85, (0.915, 0.93, 0.94)), (1, (1, 1, 1))])
    rgb = rgb * (1 - crack[..., None] * np.array([0.55, 0.30, 0.18]))
    save_webp(rgb, 'enceladus.webp', 81)
    bump_from_albedo(l, 'enceladus_n.jpg', 9.0, 12)


def poisson(gx, gy):
    """The picture whose slopes best match gx and gy. Wraps in longitude, mirrored at the poles."""
    h, w = gx.shape
    gy = gy.copy()
    gy[-1] = 0
    div = gx - np.roll(gx, 1, 1) + gy - np.vstack([np.zeros((1, w), gy.dtype), gy[:-1]])
    f = sfft.rfft(sfft.dct(div.astype(np.float64), type=2, axis=0), axis=1)
    ky = 2 * np.cos(np.pi * np.arange(h) / h) - 2
    kx = 2 * np.cos(2 * np.pi * np.arange(w // 2 + 1) / w) - 2
    d = ky[:, None] + kx[None]
    d[0, 0] = 1
    f /= d
    f[0, 0] = 0
    return sfft.idct(sfft.irfft(f, n=w, axis=1), type=2, axis=0).astype(np.float32)


def seams(l):
    """Find the joins between mosaic frames: one-pixel steps in brightness that run on in a straight line."""
    H, W = l.shape
    lat, _ = lat_lon(H, W)

    def step(ax):
        r = lambda k: np.roll(l, -k, ax)
        jump = np.abs((r(1) + r(2) + r(3)) / 3 - (l + r(-1) + r(-2)) / 3)
        side = (np.abs(l - r(-2)) + np.abs(r(3) - r(1))) / 2
        return np.clip(jump - 1.4 * side, 0, 1)

    s = np.hypot(step(1), step(0))
    c = np.clip(s, 0, 0.035)
    c = np.clip(c - blur(c, 24), 0, None)
    pad = 80
    c = np.pad(np.pad(c, ((0, 0), (pad, pad)), 'wrap'), ((pad, pad), (0, 0)), 'reflect')
    f, best = sfft.rfft2(c, workers=4), np.zeros_like(c)

    def line(angle, off, half=26):
        k, t = np.zeros_like(c), np.linspace(-half, half, half * 6 + 1)
        x, y = t * np.cos(angle) - off * np.sin(angle), t * np.sin(angle) + off * np.cos(angle)
        np.add.at(k, (np.rint(y).astype(int) % c.shape[0], np.rint(x).astype(int) % c.shape[1]), 1.0)
        return k / k.sum()

    for i in range(40):
        a = np.pi * i / 40
        k = sum(line(a, o) for o in (-1, 0, 1)) / 3 - 1.25 * sum(line(a, o) for o in (-9, -6, 6, 9)) / 4
        best = np.maximum(best, sfft.irfft2(f * sfft.rfft2(k, workers=4), s=c.shape, workers=4))
    best = best[pad:-pad, pad:-pad]
    lab = label(apply_hysteresis_threshold(np.where(np.abs(lat) < 72, best, 0), 0.0042, 0.0085), connectivity=2)
    keep = np.zeros(lab.max() + 1, bool)
    for r in regionprops(lab):
        y0, x0, y1, x1 = r.bbox
        size = np.hypot(y1 - y0, x1 - x0)
        keep[r.label] = size > 64 and (r.area / size < 7.5 or size > 190)
    m = keep[lab]
    # Frames also meet along exact meridians, which are faint but very long.
    v = ndi.uniform_filter1d(np.clip(s, 0, 0.03), 121, axis=0)
    v = v - 0.5 * (np.roll(v, 5, 1) + np.roll(v, -5, 1))
    v = np.maximum(v, np.maximum(np.roll(v, 1, 1), np.roll(v, -1, 1)))
    lab = label(apply_hysteresis_threshold(np.where(np.abs(lat) < 60, v, 0), 0.0035, 0.0055))
    keep = np.zeros(lab.max() + 1, bool)
    for r in regionprops(lab):
        keep[r.label] = r.bbox[2] - r.bbox[0] > 110
    return ndi.binary_dilation(m | ndi.binary_dilation(keep[lab], np.ones((61, 1))), iterations=2)


def titan():
    """Cassini's infrared mosaic, with the brightness steps between its frames taken out. No feature is painted in:
    the slopes are set to zero along each join and the picture is rebuilt from the rest."""
    a, _ = read_map('Titan_ISS_P19658_Mosaic_Global_4km.tif', 4096)
    l = a[0] / 255
    H, W = l.shape
    join = seams(l)
    empty = ndi.binary_opening((ndi.maximum_filter(l, 5) - ndi.minimum_filter(l, 5)) < 0.004, iterations=9)
    empty = ndi.binary_dilation(empty, iterations=12)
    # One frame far north was taken through thick haze and is mostly noise.
    grain = Image.new('L', (1600, 800))
    ImageDraw.Draw(grain).polygon([(925, 98), (1000, 108), (1066, 134), (1098, 162), (1060, 186), (1035, 187), (930, 181), (836, 176)], fill=255)
    n = blur(np.asarray(grain.resize((W, H), Image.BILINEAR)).astype(np.float32) / 255, 5)
    soft = l * (1 - n) + blur(l, 7) * n
    k = 1 - 0.62 * n
    gx, gy = (np.roll(soft, -1, 1) - soft) * k, np.vstack([soft[1:] - soft[:-1], np.zeros((1, W), np.float32)]) * k
    gx[join | empty] = 0
    gy[join | empty] = 0
    p = poisson(gx, gy)
    out = p - blur(p, 260) + blur(l, 260)
    out = np.where(out < 0.10, 0.02 + 0.08 * np.exp((out - 0.10) / 0.08), out)
    out = np.where(out > 0.90, 1 - 0.10 * np.exp(-(out - 0.90) / 0.10), out)
    out = np.asarray(Image.fromarray(out.astype(np.float32)).resize((2048, 1024), Image.BOX))
    save_webp(grade(out, [(0, (0.05, 0.035, 0.02)), (0.5, (0.55, 0.42, 0.26)), (1, (0.98, 0.90, 0.72))]), 'titan_ir.webp', 82)


def triton():
    a, m = read_map('Triton_Voyager2_ClrMosaic_GlobalFill_600m.tif', 4096)
    rgb = a.transpose(1, 2, 0) / 255
    ok = m.all(0) & (rgb.max(-1) > 0.05)
    ok = erode(ok, 6)
    l = lum(rgb)
    lf = fill_missing(l, ok, feather=60, shift=0.45)
    h, w = l.shape
    lat, lon = lat_lon(h, w)
    n = fbm3(sphere_dirs(h // 4, w // 4) * 3.1, 5, 41)
    n = np.asarray(Image.fromarray(n.astype(np.float32)).resize((w, h), Image.BICUBIC))
    v = np.clip(0.56 + (lf - blur(lf, 220)) * 1.25 + (blur(lf, 220) - blur(lf, 220).mean()) * 0.8, 0, 1)
    # Southern cap: faintly pink nitrogen-methane ice. North: grey-tan "cantaloupe" terrain.
    cap = smoothstep(12, -14, lat + n * 22)
    fringe = np.exp(-((lat + n * 22 - 2) / 9.0) ** 2)
    pink = grade(v, [(0, (0.20, 0.15, 0.14)), (0.5, (0.73, 0.635, 0.605)), (1, (1, 0.965, 0.945))])
    tan = grade(v, [(0, (0.17, 0.15, 0.135)), (0.5, (0.60, 0.565, 0.525)), (1, (0.98, 0.955, 0.92))])
    blue = grade(v, [(0, (0.2, 0.22, 0.25)), (0.5, (0.71, 0.745, 0.785)), (1, (0.97, 0.99, 1))])
    out = pink * cap[..., None] + tan * (1 - cap[..., None])
    out = out * (1 - 0.65 * fringe[..., None]) + blue * 0.65 * fringe[..., None]
    save_webp(np.clip(out, 0, 1), 'triton.webp', 81)
    bump_from_albedo(lf, 'triton_n.jpg', 6.5, 10)


def pluto():
    W = 4096
    a, m = read_map('Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif', W)
    l = a[0] / 255
    ok = m[0] & (l > 0.012)
    ok = erode(close(ok, 8), 10)
    lf = fill_missing(l, ok, feather=70, shift=0.42)
    h, w = l.shape
    lat, lon = lat_lon(h, w)
    n = fbm3(sphere_dirs(h // 4, w // 4) * 2.6, 6, 77)
    n = np.asarray(Image.fromarray(n.astype(np.float32)).resize((w, h), Image.BICUBIC))
    unknown = 1 - smoothstep(0, 60, edge_distance(ok, 120))
    lf = lf * (1 - 0.0 * unknown) + unknown * n * 0.16
    v = np.clip(lf, 0, 1)
    # Natural colour after New Horizons MVIC: dark red tholin belt, cream nitrogen ice, ochre north.
    rgb = grade(v, [(0, (0.115, 0.075, 0.06)), (0.14, (0.27, 0.185, 0.145)), (0.34, (0.53, 0.435, 0.365)),
                    (0.55, (0.775, 0.70, 0.615)), (0.72, (0.915, 0.875, 0.81)), (1, (1.0, 0.985, 0.955))])
    north = smoothstep(48, 80, lat + n * 14)[..., None]
    rgb = rgb * (1 - north) + north * rgb * np.array([1.01, 0.965, 0.86])
    save_webp(np.clip(rgb, 0, 1), 'pluto.webp', 82)
    z, zm = read_map('Pluto_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif', 2048)
    zm = erode(zm[0], 4)
    zf = fill_missing(z[0], zm, feather=40, shift=0.42)
    lb = np.asarray(Image.fromarray((lf - blur(lf, 12)).astype(np.float32)).resize((2048, 1024), Image.LANCZOS))
    save_jpg(normal_from_height(zf + lb * 1500, 1188300, 2.2), 'pluto_n.jpg', 85)


def charon():
    a, m = read_map('Charon_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif', 4096)
    l = a[0] / 255
    ok = m[0] & (l > 0.03)
    ok = erode(close(ok, 8), 10)
    lf = fill_missing(l, ok, feather=70, shift=0.45)
    h, w = l.shape
    lat, lon = lat_lon(h, w)
    n = fbm3(sphere_dirs(h // 4, w // 4) * 2.6, 6, 78)
    n = np.asarray(Image.fromarray(n.astype(np.float32)).resize((w, h), Image.BICUBIC))
    v = np.clip(0.50 + (lf - blur(lf, 200)) * 1.05 + (blur(lf, 200) - 0.5) * 0.35, 0, 1)
    rgb = grade(v, [(0, (0.12, 0.11, 0.105)), (0.5, (0.555, 0.535, 0.515)), (1, (0.97, 0.955, 0.94))])
    # Mordor Macula: the dark red north polar stain.
    red = smoothstep(58, 80, lat + n * 16)[..., None]
    rgb = rgb * (1 - red) + red * rgb * np.array([0.80, 0.575, 0.47])
    save_webp(np.clip(rgb, 0, 1), 'charon.webp', 81)
    z, zm = read_map('Charon_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif', 2048)
    zm = erode(zm[0], 4)
    zf = fill_missing(z[0], zm, feather=40, shift=0.45)
    lb = np.asarray(Image.fromarray((lf - blur(lf, 12)).astype(np.float32)).resize((2048, 1024), Image.LANCZOS))
    save_jpg(normal_from_height(zf + lb * 1300, 606000, 1.8), 'charon_n.jpg', 85)


def earth():
    src = os.path.join(RAW, 'packages', 'three-globe', 'example')   # unpacked by download.sh
    day = Image.open(f'{src}/img/earth-blue-marble.jpg').convert('RGB')
    a = np.asarray(day).astype(np.float32) / 255
    water = np.asarray(Image.open(f'{src}/img/earth-water.png').convert('L').resize((4096, 2048), Image.BICUBIC)).astype(np.float32) / 255
    # Bathymetric tints read as "map", not photograph: compress the ocean to a natural deep blue.
    l = lum(a)
    ocean = np.stack([0.012 + l * 0.10, 0.042 + l * 0.30, 0.115 + l * 0.46], -1)
    ice = smoothstep(0.55, 0.8, a.min(-1))
    k = (smoothstep(0.35, 0.65, water) * (1 - ice))[..., None]
    land = a * np.array([1.04, 1.03, 1.0]) * 1.10
    out = land * (1 - k) + ocean * k
    save_webp(np.clip(out, 0, 1), 'earth.webp', 82)
    # Night lights: keep the warm city emission, drop the moonlit blue land.
    n = np.asarray(Image.open(f'{src}/img/earth-night.jpg').convert('RGB')).astype(np.float32) / 255
    glow = np.clip(n[..., 0] - n[..., 2] * 0.42 - 0.03, 0, 1) * 4.2
    lights = np.stack([glow, glow * 0.80, glow * 0.52], -1)
    lights = np.clip(lights + np.clip(glow - 0.55, 0, 1)[..., None] * 0.6, 0, 1)
    # Clouds and water mask travel together: R = cloud, G = water, B = city light.
    c = Image.open(f'{src}/clouds/clouds.png').convert('RGBA')
    ca = np.asarray(c).astype(np.float32) / 255
    cloud = ca[..., 3] * lum(ca[..., :3])
    save_webp(cloud, 'earth_clouds.webp', 80)
    save_webp(np.asarray(Image.fromarray(to8(lights)).resize((4096, 2048))), 'earth_night.webp', 78)
    wm = Image.fromarray(to8(water * (1 - ice))).resize((2048, 1024), Image.LANCZOS)
    wm.save(out_path('earth_water.webp'), 'WEBP', quality=70, method=6)
    t = np.asarray(Image.open(f'{src}/img/earth-topology.png').convert('L')).astype(np.float32) / 255 * 6400
    save_jpg(normal_from_height(t, 6371000, 6.0), 'earth_n.jpg', 85)


WORLDS = dict(mercury=mercury, venus=venus, earth=earth, moon=moon, mars=mars, phobos=phobos, deimos=deimos, jupiter=jupiter,
              io=io, europa=europa, ganymede=ganymede, callisto=callisto, enceladus=enceladus, titan=titan, triton=triton,
              pluto=pluto, charon=charon)

if __name__ == '__main__':
    for k in (sys.argv[1:] or WORLDS):
        print('--', k, flush=True)
        WORLDS[k]()
