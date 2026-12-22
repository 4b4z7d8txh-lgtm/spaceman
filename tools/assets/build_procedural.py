"""Procedural global maps for worlds whose published maps have unclear reuse terms or poor coverage.

Saturn, Uranus, Neptune  banded cloud decks following measured band latitudes and calibrated true colour
Titan                    visible-light haze
Titania, Miranda         airless icy moons: named basins, chasmata and coronae at their real coordinates,
                         with synthetic cratering elsewhere (Voyager 2 only imaged the southern halves)
"""
import sys

import numpy as np
from scipy import ndimage as ndi

from common import (blur, fbm3, grade, lat_lon, normal_from_height, save_jpg, save_webp, smoothstep, sphere_dirs,
                    sphere_noise, warp_field)

W, H = 4096, 2048


def warp_rows(profile_lat, profile_rgb, lat):
    return np.stack([np.interp(lat, profile_lat, profile_rgb[:, i]) for i in range(3)], -1)


def band_detail(d, seed, stretch, scale, octaves=5):
    """Cloud texture stretched along latitude circles, as zonal winds do."""
    q = d.copy()
    q[..., 1] *= stretch
    return fbm3(q * scale, octaves, seed)


def advect(lat, d, seed, amp, scale, stretch):
    """Latitude perturbed by turbulence, giving scalloped band edges."""
    return lat + amp * band_detail(d, seed, stretch, scale, 5)


def vortex(lat, lon, la0, lo0, rx, ry):
    dl = (lon - lo0 + 180) % 360 - 180
    x = dl * np.cos(np.radians(la0)) / rx
    y = (lat - la0) / ry
    return np.sqrt(x * x + y * y), np.arctan2(y, x)


def saturn():
    lat, lon = lat_lon(H, W)
    d = sphere_dirs(H, W)
    t1 = advect(lat, d, 11, 1.0, 5.0, 5.0)
    t2 = advect(t1, d, 12, 0.35, 18.0, 5.0)
    # Hexagon at 78 degrees north: a standing wave six sides round.
    hexr = 90 - 77.8
    ang = np.radians(lon + 12)
    k = np.pi / 3
    poly = np.cos(np.pi / 6) / np.cos((ang % k) - k / 2)
    amt = smoothstep(62, 74, lat) * smoothstep(88.5, 82, lat)
    hexlat = 90 - (90 - lat) / (1 + (poly / 0.935 - 1) * amt)
    la = np.where(lat > 60, hexlat + (t2 - lat) * 0.30, t2)
    stops = np.array([
        (-90, .66, .58, .46), (-83, .70, .62, .49), (-72, .76, .67, .51), (-64, .72, .63, .47), (-57, .80, .71, .53),
        (-50, .76, .665, .48), (-43, .83, .74, .55), (-36, .79, .69, .495), (-30, .85, .76, .56), (-23, .81, .71, .505),
        (-17, .87, .775, .57), (-12, .84, .74, .53), (-8, .90, .815, .62), (-3, .945, .875, .70), (0, .955, .89, .72),
        (4, .94, .87, .69), (8, .90, .81, .61), (12, .85, .75, .53), (17, .875, .78, .57), (23, .80, .70, .50),
        (29, .84, .75, .55), (34, .78, .68, .485), (40, .82, .725, .535), (46, .765, .67, .48), (52, .79, .70, .52),
        (58, .735, .65, .485), (63, .74, .665, .52), (68, .68, .625, .51), (73, .665, .625, .53), (76, .62, .595, .52),
        (78, .53, .53, .49), (80, .59, .575, .50), (84, .62, .60, .51), (87, .56, .56, .50), (88.6, .40, .42, .41), (90, .33, .36, .37)], np.float32)
    col = warp_rows(stops[:, 0], stops[:, 1:], la)
    rng = np.random.default_rng(4)
    fine = np.interp(la, np.linspace(-90, 90, 480), ndi.gaussian_filter1d(rng.normal(0, 1, 480), 1.1))
    col *= (1 + fine * 0.013)[..., None]
    streak = band_detail(d, 21, 9.0, 9.0, 6)
    curl = band_detail(d, 22, 3.0, 26.0, 5)
    active = np.exp(-((lat - 38) / 9) ** 2) * 0.9 + np.exp(-((lat + 37) / 7) ** 2) * 0.7 + 0.35
    col *= (1 + streak * 0.055 + curl * 0.035 * active)[..., None]
    for la0, lo0, rx, ry, s in [(36.5, -40, 3.4, 1.4, .10), (38.5, 95, 2.2, 1.0, .08), (-36, 60, 2.6, 1.1, .09), (42, 160, 1.6, .8, -.08), (-41, -120, 1.8, .8, -.07), (57, 20, 1.7, .9, .07), (47, -100, 1.4, .7, .08)]:
        r, a = vortex(lat, lon, la0, lo0, rx, ry)
        swirl = 0.7 + 0.3 * np.cos(a * 2 + r * 4)
        col *= (1 + s * np.exp(-r * r * 1.4) * swirl)[..., None]
    save_webp(np.clip(col, 0, 1), 'saturn.webp', 86)


def uranus():
    lat, lon = lat_lon(H // 2, W // 2)
    d = sphere_dirs(H // 2, W // 2)
    t = advect(lat, d, 31, 1.2, 3.0, 3.0)
    stops = np.array([
        (-90, .575, .755, .785), (-60, .56, .75, .785), (-45, .555, .75, .79), (-20, .56, .755, .795), (0, .575, .77, .805),
        (18, .59, .785, .815), (34, .615, .80, .82), (42, .665, .835, .84), (48, .70, .855, .85), (62, .73, .87, .86), (78, .75, .88, .865), (90, .755, .885, .87)], np.float32)
    col = warp_rows(stops[:, 0], stops[:, 1:], t)
    rng = np.random.default_rng(8)
    fine = np.interp(t, np.linspace(-90, 90, 120), ndi.gaussian_filter1d(rng.normal(0, 1, 120), 2.0))
    col *= (1 + fine * 0.012 + band_detail(d, 33, 7.0, 7.0, 5) * 0.022)[..., None]
    for la0, lo0, rx, ry, s in [(33, 40, 6, 1.0, .10), (30, 58, 3, .7, .08), (45, -110, 4, .9, .06), (-28, 130, 3, .7, .05)]:
        r, a = vortex(lat + band_detail(d, 35, 3, 22, 4) * 1.6, lon, la0, lo0, rx, ry)
        col = col + (s * np.exp(-r * r))[..., None]
    save_webp(np.clip(col, 0, 1), 'uranus.webp', 90)


def neptune():
    lat, lon = lat_lon(H, W)
    d = sphere_dirs(H, W)
    t = advect(lat, d, 41, 2.6, 2.6, 3.0) + band_detail(d, 42, 4.0, 12.0, 5) * 0.8
    stops = np.array([
        (-90, .47, .66, .80), (-75, .41, .61, .78), (-66, .46, .65, .80), (-55, .38, .58, .76), (-42, .42, .62, .785), (-28, .40, .605, .78),
        (-15, .43, .635, .795), (0, .45, .655, .81), (18, .42, .63, .795), (32, .455, .655, .805), (48, .40, .605, .78), (65, .43, .625, .785), (90, .41, .605, .775)], np.float32)
    col = warp_rows(stops[:, 0], stops[:, 1:], t)
    rng = np.random.default_rng(9)
    fine = np.interp(t, np.linspace(-90, 90, 200), ndi.gaussian_filter1d(rng.normal(0, 1, 200), 1.6))
    col *= (1 + fine * 0.018 + band_detail(d, 43, 8.0, 6.0, 6) * 0.055)[..., None]
    # Dark anticyclone with a bright methane-ice companion, like those tracked by Voyager 2 and Hubble.
    r, a = vortex(lat + band_detail(d, 46, 2, 9, 4) * 2.2, lon, -21, -30, 13.5, 6.2)
    col *= (1 - 0.30 * smoothstep(1.15, 0.45, r) + 0.06 * np.exp(-((r - 1.25) / 0.16) ** 2))[..., None]
    r, a = vortex(lat, lon, 31, 110, 6, 3)
    col *= (1 - 0.18 * smoothstep(1.2, 0.4, r))[..., None]
    wisps = band_detail(d, 44, 14.0, 11.0, 6)
    cover = np.zeros_like(lat)
    for la0, lo0, rx, ry, s in [(-29.5, -28, 17, 1.9, 1.0), (-42, 20, 9, 1.4, .8), (-44, -90, 12, 1.2, .7), (27, 60, 13, 1.7, .8), (30, -140, 9, 1.4, .7), (-70, 120, 9, 1.0, .6), (-26, 150, 10, 1.2, .5), (24, 100, 7, .9, .6)]:
        r, a = vortex(lat + wisps * 2.4, lon, la0, lo0, rx, ry)
        cover += s * np.exp(-r * r) * smoothstep(-0.10, 0.34, band_detail(d, 45, 18.0, 20.0, 5) + 0.12)
    cover = np.clip(cover, 0, 1)[..., None]
    col = col * (1 - cover * 0.8) + cover * 0.8 * np.array([.93, .97, 1.0])
    save_webp(np.clip(col, 0, 1), 'neptune.webp', 88)


def titan():
    lat, lon = lat_lon(512, 1024)
    d = sphere_dirs(512, 1024)
    t = advect(lat, d, 51, 3, 1.6, 2.4)
    stops = np.array([(-90, .80, .52, .215), (-50, .825, .55, .235), (-10, .86, .59, .265), (0, .85, .575, .25), (12, .80, .525, .22), (45, .785, .505, .21), (62, .74, .475, .205), (76, .66, .43, .20), (90, .63, .41, .20)], np.float32)
    col = warp_rows(stops[:, 0], stops[:, 1:], t) * (1 + band_detail(d, 52, 3, 3.0, 4) * 0.03)[..., None]
    save_webp(np.clip(col, 0, 1), 'titan.webp', 92)


# --- cratered icy moons ----------------------------------------------------------------------

def lat_lon_dir(la, lo):
    la, lo = np.radians(la), np.radians(lo)
    return np.array([np.cos(la) * np.cos(lo), np.sin(la), -np.cos(la) * np.sin(lo)], np.float32)


def add_craters(z, alb, d, radius_m, n, rmin, rmax, seed, power=2.0, fresh=0.08, depth_ratio=0.17):
    """Stamp craters with raised rims, ejecta and central peaks. Radii in metres."""
    rng = np.random.default_rng(seed)
    u = rng.random(n)
    rad = (rmin ** -power + u * (rmax ** -power - rmin ** -power)) ** (-1 / power)
    rad = np.sort(rad)[::-1]
    y = rng.uniform(-1, 1, n)
    lo = rng.uniform(-np.pi, np.pi, n)
    h, w = z.shape
    for i in range(n):
        r = rad[i]
        la = np.arcsin(y[i])
        c = np.array([np.cos(la) * np.cos(lo[i]), np.sin(la), -np.cos(la) * np.sin(lo[i])], np.float32)
        ext = 2.6 * r / radius_m
        row0 = int(np.clip((0.5 - (la + ext) / np.pi) * h, 0, h - 1))
        row1 = int(np.clip((0.5 - (la - ext) / np.pi) * h + 1, 1, h))
        cl = max(np.cos(min(np.pi / 2, abs(la) + ext)), 1e-3)
        half = int(min(w // 2, ext / cl / (2 * np.pi) * w + 1))
        c0 = int((lo[i] + np.pi) / (2 * np.pi) * w)
        cols = np.arange(c0 - half, c0 + half) % w
        sub = np.ix_(np.arange(row0, row1), cols)
        dd = d[sub]
        dist = np.sqrt(np.maximum(0, 2 - 2 * (dd @ c))) * radius_m / r
        e = np.array([-c[2], 0, c[0]], np.float32)
        e /= np.linalg.norm(e) + 1e-6
        az = np.arctan2(dd @ np.cross(e, c), dd @ e)
        wob = 1 + 0.035 * np.sin(az * rng.integers(2, 5) + i) + 0.022 * np.sin(az * rng.integers(6, 11) + 2 * i)
        dist = dist / wob
        deg = rng.random() ** 1.7                        # 0 = worn down, 1 = crisp
        depth = 2 * r * depth_ratio * (0.12 + 0.88 * deg) * min(1.0, (9000 / r) ** 0.5)
        bowl = np.where(dist < 1, np.maximum((dist ** 2.6 - 1) * depth, -depth * 0.86), 0)
        rim = depth * 0.20 * np.exp(-((dist - 1) / 0.12) ** 2) + depth * 0.10 * np.exp(-np.maximum(dist - 1, 0) * 3.2) * (dist >= 1)
        peak = depth * 0.42 * np.exp(-(dist / 0.17) ** 2) if r > 14000 else 0
        z[sub] += bowl + rim * smoothstep(2.6, 1.6, dist) + peak
        if rng.random() < fresh:
            ray = np.clip(np.sin(az * rng.integers(5, 9) + i) * np.sin(az * rng.integers(9, 17) + 3 * i) + 0.35, 0, 1)
            alb[sub] += (0.13 * np.exp(-dist * 1.6) + 0.10 * ray * np.exp(-dist * 0.9)) * smoothstep(2.6, 1.2, dist)


def canyon(d, pts, width_m, radius_m, warp):
    """Distance field to a polyline given as (lat, lon) points, in units of its half width."""
    q = d + warp
    q = q / np.linalg.norm(q, axis=-1, keepdims=True)
    best = np.full(d.shape[:2], 9e9, np.float32)
    for a, b in zip(pts[:-1], pts[1:]):
        pa, pb = lat_lon_dir(*a), lat_lon_dir(*b)
        ab = pb - pa
        t = np.clip(((q - pa) @ ab) / (ab @ ab), 0, 1)
        dist = np.linalg.norm(q - (pa + t[..., None] * ab), axis=-1) * radius_m
        best = np.minimum(best, dist)
    return best / width_m


def titania():
    R = 788900
    d = sphere_dirs(H, W)
    z = sphere_noise(H, W, 3.0, 10, 61, gain=0.56) * 5200
    alb = 0.50 + sphere_noise(H, W, 2.2, 6, 63) * 0.16 + sphere_noise(H, W, 34, 5, 64, gain=0.62) * 0.13
    add_craters(z, alb, d, R, 26000, 2300, 55000, 65, 2.2, 0.012)
    wob = warp_field(H, W, 4.0, 8, 66, 0.085)
    var = sphere_noise(H, W, 9, 5, 69)
    # Messina Chasmata: a 1,500 km rift system from the equator towards the south pole, made of parallel faults.
    for pts, wd, dp in [([(10, -16), (-8, -25), (-26, -30), (-45, -28), (-62, -10)], 26000, 5200), ([(6, -4), (-14, -18), (-32, -40), (-44, -64)], 15000, 3600),
                        ([(-18, 30), (-26, 14), (-30, -2), (-38, -16)], 12000, 3000), ([(22, 58), (6, 75), (-14, 84)], 15000, 3300), ([(42, -120), (22, -135), (2, -140), (-22, -130)], 17000, 3500)]:
        r = canyon(d, pts, wd, R, wob) * (1 + var * 1.3)
        steps = smoothstep(1.35, 1.12, r) * 0.45 + smoothstep(0.92, 0.74, r) * 0.40 + smoothstep(0.45, 0.30, r) * 0.15
        z += -dp * steps + dp * 0.10 * np.exp(-((r - 1.5) / 0.22) ** 2)
        alb += 0.05 * np.exp(-((r - 1.15) / 0.20) ** 2) + 0.03 * np.exp(-((r - 0.8) / 0.12) ** 2)
    # Gertrude, the largest basin (326 km), and Ursula (135 km).
    for (la, lo), rr in [((-15.8, -72.9), 163000), ((-12.4, 45.2), 67500)]:
        dist = np.sqrt(np.maximum(0, 2 - 2 * (d @ lat_lon_dir(la, lo)))) * R / rr * (1 + var * 0.12)
        z += np.where(dist < 1, np.maximum((dist ** 3 - 1) * 4200, -3000), 0) + 1500 * np.exp(-((dist - 1) / 0.07) ** 2) + 700 * np.exp(-((dist - 0.45) / 0.05) ** 2)
    add_craters(z, alb, d, R, 30000, 1500, 11000, 67, 2.4, 0.012)
    col = grade(np.clip(alb, 0, 1), [(0, (.20, .175, .16)), (.35, (.42, .385, .36)), (.55, (.60, .565, .54)), (.8, (.82, .80, .785)), (1, (.95, .94, .93))])
    gx = np.roll(z, -1, 1) - np.roll(z, 1, 1)
    col *= (1 + np.clip(gx / 2200, -1, 1) * 0.10)[..., None]
    save_webp(np.clip(col, 0, 1), 'titania.webp', 80)
    save_jpg(normal_from_height(z, R, 2.2)[::2, ::2], 'titania_n.jpg', 85)


def miranda():
    R = 235800
    d = sphere_dirs(H, W)
    z = sphere_noise(H, W, 2.4, 10, 71, gain=0.55) * 6200
    alb = 0.55 + sphere_noise(H, W, 3, 7, 73) * 0.14 + sphere_noise(H, W, 40, 5, 70, gain=0.62) * 0.12
    add_craters(z, alb, d, R, 17000, 700, 15000, 74, 2.15, 0.008)
    warp = warp_field(H, W, 3.2, 8, 76, 1.0)
    mott = sphere_noise(H, W, 16, 6, 80, gain=0.6)
    ang_noise = sphere_noise(H, W, 5, 4, 84)
    # Three coronae: Arden (oval racetrack), Elsinore, and Inverness with its bright chevron.
    for (la, lo), a, b, rot, kind in [((-29.1, 73.7), 0.70, 0.52, 25, 'arden'), ((-24.8, -102.9), 0.74, 0.56, -10, 'elsinore'), ((-66.9, -34.3), 0.48, 0.46, 40, 'inverness')]:
        c = lat_lon_dir(la, lo)
        e = np.cross(np.array([0, 1, 0], np.float32), c); e /= np.linalg.norm(e)
        n = np.cross(c, e)
        q = d + warp * 0.075
        x, y = q @ e, q @ n
        r0 = np.radians(rot)
        xr, yr = x * np.cos(r0) + y * np.sin(r0), -x * np.sin(r0) + y * np.cos(r0)
        p = 2.8 if kind != 'inverness' else 5.0
        rr = (np.abs(xr / a) ** p + np.abs(yr / b) ** p) ** (1 / p)
        front = (d @ c) > 0.2
        inside = smoothstep(1.02, 0.965, rr) * front
        belt = smoothstep(0.30, 0.52, rr + ang_noise * 0.35)
        s1 = rr * 46 + mott * 1.1
        s2 = rr * 21 + mott * 0.8 + 3
        ridges = (1 - np.abs((s1 % 1.0) * 2 - 1)) * 0.55 + (1 - np.abs((s2 % 1.0) * 2 - 1)) * 0.75
        amp = 0.45 + 0.75 * np.interp(rr, np.linspace(0, 1.05, 14), np.random.default_rng(int(a * 1000)).uniform(0.2, 1, 14))
        core = mott * 2300
        z = z * (1 - inside * 0.80) + inside * (-1500 + belt * ridges * amp * 1500 + (1 - belt) * core)
        z += -2000 * np.exp(-((rr - 1.0) / 0.035) ** 2) * front
        tone_curve = np.interp(rr, np.linspace(0, 1.02, 30), np.random.default_rng(int(b * 1000) + 3).uniform(-1, 1, 30))
        k = {'arden': 0.085, 'elsinore': 0.035, 'inverness': 0.075}[kind]
        tone = 0.50 + belt * tone_curve * k + mott * 0.26 + (ridges - 0.6) * 0.05 * belt
        if kind == 'inverness':
            chev = np.abs(np.abs(xr) * 0.95 + yr - 0.02)
            tone = tone - 0.03 + 0.24 * smoothstep(0.075, 0.035, chev + np.abs(mott) * 0.05) * smoothstep(0.80, 0.60, rr)
        alb = alb * (1 - inside) + inside * tone
    # Verona Rupes: a fault scarp up to 20 km high, dying out at both ends.
    pa, pb = lat_lon_dir(-4, -16), lat_lon_dir(-40, 2)
    q = d + warp * 0.05
    nrm = np.cross(pa, pb)
    nrm /= np.linalg.norm(nrm)
    off = -(q @ nrm) * R                                 # signed metres from the fault line, ground falls to the west
    t = np.clip(((q - pa) @ (pb - pa)) / ((pb - pa) @ (pb - pa)), 0, 1)
    ends = np.maximum(np.sin(np.pi * t), 0) ** 0.7 * ((d @ (pa + pb)) > 0)
    z += -9000 * ends * smoothstep(-1500, 2600, off) * np.exp(-np.maximum(off, 0) / 60000)
    alb += 0.15 * ends * np.exp(-((off - 700) / 2300) ** 2)
    add_craters(z, alb, d, R, 16000, 450, 2600, 79, 2.4, 0.008)
    col = grade(np.clip(alb, 0, 1), [(0, (.17, .165, .165)), (.35, (.40, .395, .39)), (.55, (.60, .595, .59)), (.8, (.84, .84, .835)), (1, (.97, .97, .97))])
    gx = np.roll(z, -1, 1) - np.roll(z, 1, 1)
    col *= (1 + np.clip(gx / 1500, -1, 1) * 0.10)[..., None]
    save_webp(np.clip(col, 0, 1), 'miranda.webp', 80)
    save_jpg(normal_from_height(z, R, 1.0)[::2, ::2], 'miranda_n.jpg', 85)


ALL = dict(saturn=saturn, uranus=uranus, neptune=neptune, titan=titan, titania=titania, miranda=miranda)
if __name__ == '__main__':
    for name in (sys.argv[1:] or ALL):
        ALL[name]()
