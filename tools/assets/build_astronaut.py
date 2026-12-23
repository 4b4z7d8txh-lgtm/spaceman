"""The astronaut: an exploration suit modelled as a solid (signed distance field), then meshed, unwrapped and baked.

Output: models/astronaut.txt (skinned mesh, packed) and three textures. Facing +Z, Y up, metres, arms lowered at rest.
The design is our own: a bubble helmet with gold visor, rear-entry pack, chest controls and orange bands.
"""
import json
import os
import struct
import sys
import time

import numpy as np
import scipy.ndimage as ndi
from PIL import Image, ImageDraw, ImageFont

from common import write_packed

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
CACHE = os.environ.get('SPACEMAN_RAW', '.')
rng = np.random.default_rng(7)
V = lambda *a: np.array(a, np.float32)

# Joints, left side (x > 0). The right side is mirrored.
S, E, W = V(.222, 1.452, -.010), V(.418, 1.215, .000), V(.532, .985, .052)
HIP, KNEE, ANKLE = V(.112, .955, .0), V(.135, .530, .018), V(.150, .115, -.012)
HEAD = V(0, 1.745, .010)
FAB, GREY, HARD, METAL, DARK, BAND, PANEL, GRIP, SHELL, LAMP, BLUE, SOLE = range(12)

# --- smooth random field, wrapped every 64 cells -------------------------------------------------
_vol = ndi.gaussian_filter(rng.standard_normal((64, 64, 64)).astype(np.float32), 0.9, mode='wrap')
_vol /= _vol.std() * 1.6


def noise(p, f, o=0.0):
    return ndi.map_coordinates(_vol, [(p[:, i] * f + o * (i + 1) + 13.7 * i) % 64 for i in range(3)], order=1, mode='grid-wrap')


def ln(v):
    return np.sqrt((v * v).sum(-1))


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


def seg(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return ln(p - (a + t[:, None] * ab)), t


def cone(p, a, b, ra, rb):
    d, t = seg(p, a, b)
    return d - (ra + (rb - ra) * t)


def box(p, c, h, r=.01, R=None):
    q = p - c
    if R is not None:
        q = q @ R
    q = np.abs(q) - (np.asarray(h, np.float32) - r)
    return ln(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r


def ell(p, c, r):
    q = p - c
    r = np.asarray(r, np.float32)
    k0, k1 = ln(q / r), ln(q / (r * r))
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def cyl(p, a, b, r, e=.003):
    ax = b - a
    L = np.sqrt(ax @ ax)
    ax = ax / L
    q = p - (a + b) / 2
    y = q @ ax
    rad = ln(q - y[:, None] * ax)
    dx, dy = rad - (r - e), np.abs(y) - (L / 2 - e)
    return np.minimum(np.maximum(dx, dy), 0) + np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) - e


def ring(p, c, ax, R, r):
    ax = ax / np.sqrt(ax @ ax)
    q = p - c
    y = q @ ax
    return np.hypot(ln(q - y[:, None] * ax) - R, y) - r


def frame(u, n):
    u = u / np.sqrt(u @ u)
    n = n - u * (u @ n)
    n = n / np.sqrt(n @ n)
    return u, np.cross(u, n), n


def groove(x, w, d):
    return d * np.exp(-(x / w) ** 2)


def suit(p, detail=True):
    """Distance to the suit and the material at the nearest part."""
    n = len(p)
    ax = np.abs(p[:, 0])
    m = p.copy()
    m[:, 0] = ax                                              # mirrored copy: both limbs at once
    side = np.sign(p[:, 0])
    parts = []

    # Pressure garment with its white cover.
    torso = box(p, V(0, 1.335, -.008), (.205, .205, .142), .115)
    torso = smin(torso, ell(p, V(0, 1.385, .022), (.212, .19, .158)), .07)
    waist = ell(p, V(0, 1.095, -.002), (.194, .155, .158))
    hips = ell(p, V(0, .968, -.006), (.206, .135, .164))
    body = smin(smin(torso, waist, .07), hips, .06)
    leg = smin(cone(m, HIP, KNEE, .124, .104), cone(m, KNEE, V(.149, .20, -.008), .104, .088), .03)
    arm = smin(cone(m, S, E, .100, .083), cone(m, E, W, .083, .066), .03)
    arm = smin(arm, ln(m - S) - .110, .05)
    soft = smin(smin(body, leg, .055), arm, .045)
    near = np.abs(soft) < .06
    if detail and near.any():
        q, mq = p[near], m[near]
        up, lo = E - S, W - E
        th, sh = KNEE - HIP, ANKLE - KNEE
        o = 11.0 * (side[near] > 0)
        a_near = arm[near] < .03
        l_near = leg[near] < .03
        d = np.zeros(len(q), np.float32)
        for sel, items in ((a_near, ((E, up + lo, .085, .0095, .034, 1), (S + up * .30, up, .06, .0046, .038, 2), (W - lo * .22, lo, .055, .0060, .026, 3), (E + lo * .42, lo, .05, .0045, .040, 7))),
                           (l_near, ((KNEE, th + sh, .100, .0105, .040, 4), (HIP + th * .20, th, .085, .0070, .048, 5), (V(.147, .255, -.005), sh, .075, .0085, .030, 6), (HIP + th * .62, th, .07, .0045, .05, 8)))):
            if sel.any():
                for c, ax_, w_, a_, l_, k_ in items:
                    s2 = np.zeros(len(q), np.float32)
                    pp = mq[sel].copy()
                    pp[:, 0] += o[sel] * .37                    # left and right creases differ
                    cc = c.copy()
                    s2[sel] = folds_at(pp, mq[sel], cc, ax_, w_, a_, l_, k_)
                    d += s2
        b_near = ~a_near & ~l_near | (body[near] < .02)
        d += np.where(b_near, folds_at(q, q, V(0, 1.115, 0), V(0, 1, 0), .075, .0095, .036, 21), 0)
        crease = 1 - np.abs(noise(q, 6.5, 31)) * 1.6
        d += .0034 * np.clip(crease, 0, 1) ** 4 - .0030 * noise(q, 4.2, 35) - .0011 * noise(q, 17, 40)
        # Sewn seams with a line of stitches.
        for t0 in (.36, .505):
            x = ((mq - S) @ up) / np.sqrt(up @ up) - t0 * np.sqrt(up @ up)
            d += np.where(a_near, groove(x, .0022, .0022), 0)
        for t0 in (.545, .625):
            x = ((mq - HIP) @ th) / np.sqrt(th @ th) - t0 * np.sqrt(th @ th)
            d += np.where(l_near, groove(x, .0024, .0024), 0)
        d += np.where(l_near & (np.abs(mq[:, 0] - (HIP[0] + (HIP[1] - mq[:, 1]) * .07) - .095) < .03), groove(mq[:, 2] - .004, .0022, .0018), 0)
        d += np.where(b_near & (q[:, 1] < 1.62), groove(np.abs(q[:, 0]) - .118, .0024, .0020), 0) * (q[:, 2] > 0)
        soft[near] += d
    parts.append((soft, FAB))
    # Reinforced knees, elbows and seat.
    k = ell(m, KNEE + V(0, .004, .075), (.078, .118, .062))
    parts.append((np.maximum(soft - .0045, k), GREY))
    e = ell(m, E + V(.045, .01, -.058), (.062, .100, .060))
    parts.append((np.maximum(soft - .0040, e), GREY))
    # Orange bands.
    up = E - S
    t = ((m - S) @ up) / (up @ up)
    parts.append((np.where(arm < .04, np.maximum(soft - .0018, np.abs(t - .432) * .307 - .021), 1), BAND))
    th = KNEE - HIP
    t = ((m - HIP) @ th) / (th @ th)
    parts.append((np.where(leg < .04, np.maximum(soft - .0018, np.abs(t - .585) * .426 - .013), 1), BAND))
    # Webbing belt.
    parts.append((np.maximum(np.minimum(body, 1) - .0075, np.abs(p[:, 1] - 1.168) - .014), GREY))

    # Boots: soft upper, stiff toe, lugged sole.
    A = V(.150, .0, .0)
    toe = np.radians(6)
    R = np.array([[np.cos(toe), 0, np.sin(toe)], [0, 1, 0], [-np.sin(toe), 0, np.cos(toe)]], np.float32)
    f = (m - A) @ R
    shaft = cone(f, V(0, .270, -.008), V(0, .105, -.006), .101, .092)
    foot = smin(box(f, V(0, .062, .040), (.058, .046, .140), .044), ell(f, V(0, .070, .120), (.057, .046, .072)), .03)
    boot = smin(shaft, foot, .05)
    boot = np.maximum(boot, f[:, 1] - .262)
    if detail:
        boot = boot + folds_at(f, f, V(0, .135, .02), V(0, 1, .35), .045, .006, .026, 51) * (np.abs(boot) < .05) + groove(f[:, 1] - .052, .003, .003) - .0010 * noise(p, 20, 55)
        strap = np.maximum(boot - .005, np.abs(f[:, 1] - .150 - f[:, 2] * .5) - .013)
        parts.append((strap, DARK))
        parts.append((np.maximum(boot - .004, np.abs(f[:, 1] - .252) - .009), GREY))
    parts.append((boot, GREY))
    sole = box(f, V(0, .019, .046), (.063, .024, .160), .018)
    lug = np.minimum(np.abs((f[:, 2] + .5) % .034 - .017) - .0045, 1)
    sole = np.maximum(sole, np.where(f[:, 1] < .011, -lug, -1))
    parts.append((sole, SOLE))

    # Gloves.
    u, v, w = frame(W - E, V(-.86, -.42, .05))
    v = v if v[2] > 0 else -v
    rows = np.stack([u, v, w])
    palm = box(m, W + u * .078, (.046, .045, .026), .022, rows.T)
    cuff = cone(m, W + u * .004, W + u * .052, .058, .044)
    g = smin(palm, cuff, .025)
    tips = np.full(n, 1, np.float32)
    for i, L in enumerate((.076, .084, .078, .062)):
        a = W + u * .112 + v * (.0335 - .0222 * i)
        d1 = u * .93 + w * (.30 + .05 * i)
        d1 = d1 / np.sqrt(d1 @ d1)
        d2 = u * .62 + w * (.72 + .05 * i)
        d2 = d2 / np.sqrt(d2 @ d2)
        b = a + d1 * L * .52
        c = b + d2 * L * .50
        g = smin(g, smin(cone(m, a - u * .012, b, .0152, .0142), cone(m, b, c, .0142, .0122), .008), .006)
        tips = np.minimum(tips, cone(m, b + d2 * L * .16, c, .0148, .0128))
    a = W + u * .050 + v * .034
    d1 = u * .62 + v * .66 + w * .42
    d1 = d1 / np.sqrt(d1 @ d1)
    b = a + d1 * .046
    d2 = u * .86 + v * .25 + w * .44
    c = b + d2 / np.sqrt(d2 @ d2) * .034
    g = smin(g, smin(cone(m, a, b, .0185, .0162), cone(m, b, c, .0162, .0135), .008), .012)
    tips = np.minimum(tips, cone(m, b + (c - b) * .3, c, .0168, .0141))
    if detail:
        g = g + (folds_at(m, m, W + u * .112, u, .014, .0030, .011, 61) + folds_at(m, m, W + u * .036, u, .016, .0042, .013, 63)) * (np.abs(g) < .03)
    parts.append((g, FAB))
    parts.append((tips, GRIP))
    inner = ((m - W) @ w) - .012
    parts.append((np.maximum(np.maximum(g - .0022, -inner), np.abs((m - W) @ u - .080) - .036), GRIP))
    parts.append((cyl(m, W - u * .017, W + u * .010, .0735, .004), METAL))
    parts.append((cyl(m, W - u * .010, W + u * .003, .0765, .002), BLUE))

    # Shoulder bearings under the cover, neck ring.
    parts.append((ring(m, S + (E - S) * .16, E - S, .1015, .0085), GREY))
    parts.append((cyl(p, V(0, 1.545, .004), V(0, 1.592, .008), .163, .008), METAL))
    parts.append((ring(p, V(0, 1.594, .008), V(0, 1, 0), .155, .010), DARK))

    # Helmet: a white shell round a clear bubble, open at the front.
    h = p - HEAD
    r0 = ln(h * V(1, .97, .97))
    shell = np.maximum(r0 - .1755, .1625 - r0)
    hole = ell(p, HEAD + V(0, -.004, .205), (.150, .118, .185))
    shell = np.maximum(shell, -hole)
    shell = np.maximum(shell, 1.606 - p[:, 1])
    parts.append((shell, SHELL))
    rim = np.maximum(np.abs(r0 - .171) - .0085, np.abs(hole + .002) - .0065)
    parts.append((rim, GREY))
    parts.append((box(p, HEAD + V(0, .172, -.012), (.030, .010, .055), .008), GREY))                      # camera on the crown
    parts.append((box(p, HEAD + V(0, .178, .046), (.017, .013, .010), .006), DARK))
    parts.append((box(m, HEAD + V(.166, .052, .040), (.017, .030, .046), .010), HARD))                    # lamps
    parts.append((box(m, HEAD + V(.166, .052, .084), (.0125, .024, .006), .004), LAMP))

    # Life-support pack.
    z = p[:, 2]
    pack = box(p, V(0, 1.350, -.282), (.238, .318, .128), .040)
    pack = smin(pack, box(p, V(0, 1.640, -.262), (.180, .062, .098), .030), .02)
    if detail:
        back = z < -.30
        for x0 in (.196,):
            pack = pack + np.where(back, groove(ax - x0, .0022, .0045), 0)
        for y0 in (1.108, 1.560):
            pack = pack + np.where(ax < .238, groove(p[:, 1] - y0, .0022, .0040), 0)
        pack = pack + groove(z + .235, .0022, .004)
        slot = (ax < .150) & (p[:, 1] > 1.046) & (p[:, 1] < 1.098) & back
        pack = pack + np.where(slot, .006 * (np.abs(((p[:, 1] - 1.046) / .013) % 1 - .5) < .27), 0)
    parts.append((pack, HARD))
    lid = box(p, V(0, 1.352, -.408), (.158, .178, .013), .009)
    if detail:
        for x0, y0 in ((.142, 1.196), (.142, 1.508)):
            lid = np.minimum(lid, box(m, V(x0, y0, -.420), (.008, .008, .004), .003))
    parts.append((lid, HARD))
    parts.append((np.minimum(np.minimum(cone(m, V(.216, 1.27, -.436), V(.216, 1.45, -.436), .0085, .0085), cone(m, V(.216, 1.27, -.436), V(.216, 1.262, -.395), .0085, .0085)), cone(m, V(.216, 1.45, -.436), V(.216, 1.458, -.395), .0085, .0085)), METAL))
    parts.append((box(p, V(0, 1.352, -.4225), (.060, .016, .004), .003), PANEL))                          # status strip
    for y0, s in ((1.615, 1), (1.075, -1)):                                                              # small gas jets
        parts.append((box(m, V(.248, y0, -.300), (.026, .040, .040), .010), GREY))
        parts.append((cyl(m, V(.268, y0, -.300), V(.292, y0, -.300), .0135, .003), METAL))
        parts.append((cyl(m, V(.250, y0 + s * .036, -.300), V(.250, y0 + s * .060, -.300), .0135, .003), METAL))
        parts.append((cyl(m, V(.250, y0, -.336), V(.250, y0, -.360), .0135, .003), METAL))
    parts.append((cone(p, V(.150, 1.690, -.300), V(.166, 1.985, -.335), .0062, .0042), DARK))             # antenna
    parts.append((cyl(p, V(.149, 1.675, -.298), V(.152, 1.715, -.303), .013, .003), METAL))
    # Straps over the shoulders.
    st = np.full(n, 1, np.float32)
    path = [V(.128, 1.300, .150), V(.132, 1.420, .172), V(.136, 1.530, .120), V(.140, 1.572, .02), V(.140, 1.560, -.10), V(.138, 1.520, -.19)]
    for a, b in zip(path, path[1:]):
        st = smin(st, cone(m, a, b, .020, .020), .02)
    parts.append((np.maximum(st, np.abs(ax - .134) - .0195), GREY))

    # Chest controls.
    c = np.cos(.26), np.sin(.26)
    Rx = np.array([[1, 0, 0], [0, c[0], -c[1]], [0, c[1], c[0]]], np.float32)
    C = V(0, 1.318, .190)
    parts.append((box(p, C, (.122, .078, .050), .018, Rx.T), HARD))
    q = (p - C) @ Rx.T
    parts.append((box(q, V(-.030, .012, .050), (.066, .040, .0035), .003), PANEL))
    for x0, y0, r, mat in ((.066, .034, .0145, METAL), (.066, -.008, .0145, BAND), (.098, .034, .0095, DARK), (.098, -.008, .0095, DARK)):
        parts.append((cyl(q, V(x0, y0, .046), V(x0, y0, .066), r, .003), mat))
    for x0 in (-.082, -.048, -.014, .020):
        parts.append((box(q, V(x0, -.046, .051), (.0115, .0085, .0060), .003), GREY))
    # Hoses from the chest to the pack, with coloured couplings.
    for a, mat in ((V(.088, 1.262, .196), BLUE), (V(.050, 1.246, .194), BAND)):
        k_ = 1 if mat == BLUE else .92
        path = [a, a + V(.045, -.040, .010), V(.196 * k_, 1.180, .120), V(.236 * k_, 1.190, .010), V(.232 * k_, 1.225, -.120), V(.205 * k_, 1.260, -.190)]
        fine = catmull(path, 5)
        hz = np.full(n, 1, np.float32)
        along = np.zeros(n, np.float32)
        s0 = 0.0
        for a_, b_ in zip(fine, fine[1:]):
            d_, t_ = seg(m, a_, b_)
            L = np.sqrt((b_ - a_) @ (b_ - a_))
            up_ = d_ < hz
            along = np.where(up_, s0 + t_ * L, along)
            hz = np.minimum(hz, d_)
            s0 += L
        hz = hz - .0155 - (.0016 * np.sin(along * 2 * np.pi / .0095) if detail else 0)
        parts.append((hz, DARK))
        parts.append((cyl(m, a + V(-.006, .006, -.006), a + V(.022, -.020, .006), .0215, .004), mat))

    best = np.full(n, 9, np.float32)
    mat = np.zeros(n, np.uint8)
    for d, k in parts:
        w_ = d < best
        best = np.where(w_, d, best)
        mat = np.where(w_, k, mat)
    return best.astype(np.float32), mat


def folds_at(pn, p, c, ax, width, amp, wave, o):
    """Cloth gathered at a joint: soft rolls with sharp creases between them, half regular and half wandering."""
    ax = ax / np.sqrt(ax @ ax)
    r = p - c
    s = r @ ax
    env = np.exp(-(s / width) ** 2)
    w = s / wave + noise(pn, 6, o) * 1.15 + noise(pn, 14, o + 3) * .30
    regular = np.abs(np.sin(w * np.pi)) ** .8
    across = pn - c - ((pn - c) @ ax)[:, None] * ax
    q = across * 7.5 + s[:, None] * ax * (.62 / wave)
    loose = np.clip(np.abs(noise(q, 1, o + 21)) * 1.5, 0, 1.15) ** .85
    f = regular * (.30 + .45 * np.clip(noise(pn, 4, o + 9) + .7, 0, 1.2)) + loose * .75
    return amp * env * (.55 - f)


def catmull(pts, k):
    P = [pts[0] * 2 - pts[1]] + list(pts) + [pts[-1] * 2 - pts[-2]]
    out = []
    for i in range(1, len(P) - 2):
        for j in range(k):
            t = j / k
            out.append(.5 * ((2 * P[i]) + (-P[i - 1] + P[i + 1]) * t + (2 * P[i - 1] - 5 * P[i] + 4 * P[i + 1] - P[i + 2]) * t * t + (-P[i - 1] + 3 * P[i] - 3 * P[i + 1] + P[i + 2]) * t ** 3))
    return out + [pts[-1]]


def chunks(fn, p, size=900000):
    r = [fn(p[i:i + size]) for i in range(0, len(p), size)]
    return tuple(np.concatenate(x) for x in zip(*r)) if isinstance(r[0], tuple) else np.concatenate(r)


def say(*a):
    print(f'{time.time() - T0:6.1f}s', *a, flush=True)


# --- mesh ------------------------------------------------------------------------------------------
def mesh(step, faces):
    from skimage.measure import marching_cubes
    import fast_simplification
    lo, hi = V(-.72, -.02, -.48), V(.72, 2.02, .34)
    n = np.ceil((hi - lo) / step).astype(int)
    f = np.full(tuple(n), .1, np.float32)
    ax = [lo[i] + np.arange(n[i]) * step for i in range(3)]
    # Coarse pass finds the cells near the surface, so the detailed field is only evaluated there.
    c = 4
    gx, gy, gz = np.meshgrid(ax[0][::c], ax[1][::c], ax[2][::c], indexing='ij')
    d, _ = chunks(lambda q: suit(q, False), np.stack([gx.ravel(), gy.ravel(), gz.ravel()], 1).astype(np.float32))
    d = d.reshape(gx.shape)
    near = np.abs(d) < step * c * 1.8 + .012
    near = near.repeat(c, 0).repeat(c, 1).repeat(c, 2)[:n[0], :n[1], :n[2]]
    f = np.where(d.repeat(c, 0).repeat(c, 1).repeat(c, 2)[:n[0], :n[1], :n[2]] > 0, .05, -.05).astype(np.float32)
    i, j, k = np.nonzero(near)
    say('grid', tuple(n), 'cells to evaluate', len(i))
    q = np.stack([ax[0][i], ax[1][j], ax[2][k]], 1).astype(np.float32)
    f[i, j, k] = chunks(lambda x: suit(x)[0], q)
    v, t, _, _ = marching_cubes(f, 0, spacing=(step,) * 3)
    v = v + lo
    if np.einsum('ij,ij->i', v[t[:, 0]], np.cross(v[t[:, 1]], v[t[:, 2]])).sum() < 0:
        t = t[:, ::-1]                                             # wind outwards
    # Keep the outer skin: drop loose inner shells.
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    m = len(v)
    g = coo_matrix((np.ones(len(t) * 2, bool), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (m, m))
    _, lab = connected_components(g, False)
    cnt = np.bincount(lab[t[:, 0]])
    keep = []
    for l in np.nonzero(cnt > 400)[0]:
        tt = t[lab[t[:, 0]] == l]
        vol = np.einsum('ij,ij->i', v[tt[:, 0]], np.cross(v[tt[:, 1]], v[tt[:, 2]])).sum()
        if vol > 0:
            keep.append(tt)
    t = np.concatenate(keep)
    say('surface', len(t), 'triangles in', len(keep), 'pieces')
    v, t = fast_simplification.simplify(v.astype(np.float32), t.astype(np.int32), target_count=faces, agg=4)
    return v.astype(np.float32), t.astype(np.int32)


def grad(p, e=.0009):
    k = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], np.float32)
    g = sum(k[i] * chunks(lambda q: suit(q)[0], p + k[i] * e)[:, None] for i in range(4))
    return g / np.maximum(ln(g), 1e-9)[:, None]


# --- skinning ----------------------------------------------------------------------------------------
BONES = [('hips', -1, V(0, .98, 0)), ('spine', 0, V(0, 1.10, 0)), ('chest', 1, V(0, 1.24, 0)),
         ('upperL', 2, S), ('foreL', 3, E), ('handL', 4, W), ('upperR', 2, S), ('foreR', 6, E), ('handR', 7, W),
         ('thighL', 0, HIP), ('shinL', 9, KNEE), ('footL', 10, ANKLE), ('thighR', 0, HIP), ('shinR', 12, KNEE), ('footR', 13, ANKLE)]
MIRROR = V(-1, 1, 1)


def weights(v, mat):
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    n = len(v)
    w = np.zeros((n, len(BONES)), np.float32)
    m = np.abs(v * V(1, 0, 0)) + v * V(0, 1, 1)
    y = v[:, 1]
    up, lo, th, sh = [x / np.sqrt(x @ x) for x in (E - S, W - E, KNEE - HIP, ANKLE - KNEE)]
    torso = box(v, V(0, 1.335, -.008), (.205, .205, .142), .115)
    hips = ell(v, V(0, .968, -.006), (.206, .135, .164))
    arm = np.minimum(np.minimum(cone(m, S, E, .100, .083), cone(m, E, W, .083, .066)), seg(m, W, W + lo * .2)[0] - .05)
    rigid = np.isin(mat, [HARD, PANEL, SHELL, LAMP]) & (y > 1) | (y > 1.60) | (v[:, 2] < -.165) & (y > 1.0) & (np.abs(v[:, 0]) < .30)
    legs = np.minimum(cone(m, HIP, KNEE, .124, .104), cone(m, KNEE, ANKLE, .104, .09))
    a = ss(-.055, .075, (m - S) @ up) * ss(.035, -.030, arm - np.minimum(np.minimum(torso, hips), legs)) * ~rigid
    f = ss(-.055, .055, (m - E) @ (up + lo) / np.sqrt((up + lo) @ (up + lo)))
    h = ss(-.018, .018, (m - W) @ lo)
    l = ss(-.070, .095, (m - HIP) @ th) * ss(1.03, .93, y) * ~rigid * (1 - a)
    k = ss(-.070, .070, (m - KNEE) @ (th + sh) / np.sqrt((th + sh) @ (th + sh)))
    fo = ss(.045, -.045, y - .150)
    left = ss(-.022, .022, v[:, 0])
    rest = 1 - a - l
    c = np.where(rigid, 1, ss(1.13, 1.27, y))
    s = (1 - c) * ss(1.00, 1.12, y)
    w[:, 2], w[:, 1], w[:, 0] = rest * c, rest * s, rest * (1 - c - s)
    for i, g in ((3, left), (6, 1 - left)):
        g = (g > .5).astype(np.float32)
        w[:, i], w[:, i + 1], w[:, i + 2] = a * g * (1 - f), a * g * f * (1 - h), a * g * f * h
    for i, g in ((9, left), (12, 1 - left)):
        w[:, i], w[:, i + 1], w[:, i + 2] = l * g * (1 - k), l * g * k * (1 - fo), l * g * k * fo
    ix = np.argsort(-w, 1)[:, :4]
    ww = np.take_along_axis(w, ix, 1)
    ww /= ww.sum(1, keepdims=True)
    return ix.astype(np.uint8), ww


# --- paint -------------------------------------------------------------------------------------------
def fonts(size, bold=True):
    from fontTools.ttLib import TTFont
    p = os.path.join(CACHE, 'archivo.ttf')
    if not os.path.exists(p):
        src = [f for f in os.listdir(os.path.join(ROOT, 'public/fonts')) if f.lower().startswith('archivo')][0]
        t = TTFont(os.path.join(ROOT, 'public/fonts', src))
        t.flavor = None
        t.save(p)
    f = ImageFont.truetype(p, size)
    try:
        f.set_variation_by_axes([700 if a[b'name' if b'name' in a else 'name'] in (b'Weight', 'Weight') else a['default'] for a in f.get_variation_axes()])
    except Exception:
        pass
    return f


def patch_image(n=512):
    s = n * 2
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    R = s / 2
    d.ellipse([R * .03, R * .03, s - R * .03, s - R * .03], fill=(15, 23, 32, 255))
    d.ellipse([R * .06, R * .06, s - R * .06, s - R * .06], outline=(217, 211, 198, 255), width=int(R * .05))
    disc = Image.new('L', (s, s), 0)
    ImageDraw.Draw(disc).ellipse([R * .13, R * .13, s - R * .13, s - R * .13], fill=255)
    inner = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    e = ImageDraw.Draw(inner)
    e.ellipse([R - R * 1.5, R + R * 1.75 - R * 1.5, R + R * 1.5, R + R * 1.75 + R * 1.5], fill=(70, 118, 160, 255))
    for i in range(3):
        o = Image.new('RGBA', (s, s), (0, 0, 0, 0))
        a, b = R * (.34 + i * .2), R * (.13 + i * .085)
        ImageDraw.Draw(o).ellipse([R * 1.1 - a, R * .88 - b, R * 1.1 + a, R * .88 + b], outline=(217, 211, 198, 255), width=int(R * .03))
        inner.alpha_composite(o.rotate(26, center=(R * 1.1, R * .88), resample=Image.BICUBIC))
    e = ImageDraw.Draw(inner)
    e.ellipse([R * .98, R * .76, R * 1.22, R], fill=(224, 160, 112, 255))
    e.arc([R * .30, R * .30, R * 2.4, R * 2.6], 185, 262, fill=(243, 237, 226, 255), width=int(R * .055))
    im.paste(Image.alpha_composite(im, inner), (0, 0), disc)
    return im.resize((n, n), Image.LANCZOS)


def back_image():
    """Labels on the pack, seen from behind: 2 px per mm over 0.48 x 0.70 m, top left at x = +0.24 (their left)."""
    im = Image.new('RGBA', (960, 1400), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    X, Y = lambda x: (.24 - x) * 2000, lambda y: (1.70 - y) * 2000
    d.text((X(0), Y(1.445)), 'MERIDIAN', font=fonts(74), fill=(30, 34, 40, 255), anchor='mm')
    d.rectangle([X(.118), Y(1.413), X(-.118), Y(1.409)], fill=(196, 92, 44, 255))
    d.text((X(0), Y(1.300)), '01', font=fonts(118), fill=(30, 34, 40, 235), anchor='mm')
    f = fonts(17)
    for x, y, t in ((.150, 1.232, 'O2 / CO2 SCRUBBER'), (-.040, 1.232, 'COOLANT LOOP A'), (.150, 1.215, 'SERVICE AFTER 8 H'), (-.040, 1.215, 'DO NOT OPEN IN VACUUM')):
        d.text((X(x), Y(y)), t, font=f, fill=(52, 57, 64, 255), anchor='lm')
    for x in (.232, -.204):                                         # caution edges beside the handles
        for k in range(9):
            y0 = 1.545 - k * .012
            d.polygon([(X(x), Y(y0)), (X(x - .028), Y(y0 - .006)), (X(x - .028), Y(y0 - .012)), (X(x), Y(y0 - .006))], fill=(196, 92, 44, 235))
    d.text((X(0), Y(1.640)), 'COMM', font=fonts(34), fill=(52, 57, 64, 255), anchor='mm')
    return im


COLORS = {FAB: (.800, .790, .765), GREY: (.300, .305, .315), HARD: (.735, .735, .725), METAL: (.50, .51, .53), DARK: (.060, .062, .068), BAND: (.560, .150, .045), PANEL: (.018, .022, .028),
          GRIP: (.180, .200, .230), SHELL: (.810, .810, .800), LAMP: (.90, .88, .82), BLUE: (.045, .110, .300), SOLE: (.105, .105, .110)}
ROUGH = {FAB: .86, GREY: .82, HARD: .42, METAL: .34, DARK: .62, BAND: .80, PANEL: .16, GRIP: .70, SHELL: .26, LAMP: .20, BLUE: .36, SOLE: .85}
METALLIC = {METAL: .92, BLUE: .65}


def bake(v, t, uv, size):
    """Rasterise the unwrapped triangles; at every texel look up the full-detail solid."""
    px = uv * size - .5
    nv = np.zeros_like(v)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for i in range(3):
        np.add.at(nv, t[:, i], fn)
    # Vertices split by the unwrap share one normal.
    key = np.unique(np.round(v * 1e5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    acc = np.zeros((key.max() + 1, 3), np.float64)
    np.add.at(acc, key, nv)
    nv = acc[key]
    nv = (nv / np.maximum(ln(nv), 1e-12)[:, None]).astype(np.float32)
    tri = np.full((size, size), -1, np.int32)
    bar = np.zeros((size, size, 2), np.float32)
    for k in range(len(t)):
        a, b, c = px[t[k]]
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9:
            continue
        w0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / den
        w1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / den
        ok = (w0 >= -.002) & (w1 >= -.002) & (w0 + w1 <= 1.002)
        ys, xs = gy[ok], gx[ok]
        tri[ys, xs] = k
        bar[ys, xs, 0], bar[ys, xs, 1] = w0[ok], w1[ok]
    ys, xs = np.nonzero(tri >= 0)
    say('texels', len(ys), f'{len(ys) / size / size:.0%} of the sheet')
    T = t[tri[ys, xs]]
    w = np.c_[bar[ys, xs], 1 - bar[ys, xs].sum(1)][:, :, None].astype(np.float32)
    P = (v[T] * w).sum(1).astype(np.float32)
    N = (nv[T] * w).sum(1)
    N = (N / np.maximum(ln(N), 1e-9)[:, None]).astype(np.float32)
    for _ in range(4):                                             # slide to the true surface along the normal
        d, _m = chunks(suit, P)
        P = P - N * np.clip(d, -.008, .008)[:, None] * .9
    d, mat = chunks(suit, P - N * .0012)
    G = grad(P)
    G = np.where((np.abs(d)[:, None] < .02) & ((G * N).sum(1) > .1)[:, None], G, N)
    say('normals')
    # Tangent frame exactly as three.js derives it from screen derivatives.
    e1, e2 = v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]
    u1, u2 = uv[t[:, 1]] - uv[t[:, 0]], uv[t[:, 2]] - uv[t[:, 0]]
    f = tri[ys, xs]
    q0p, q1p = np.cross(N, e1[f]), np.cross(e2[f], N)
    Ta, Bi = q1p * u1[f, :1] + q0p * u2[f, :1], q1p * u1[f, 1:] + q0p * u2[f, 1:]
    s = 1 / np.sqrt(np.maximum(np.maximum((Ta * Ta).sum(1), (Bi * Bi).sum(1)), 1e-20))[:, None]
    M = np.stack([Ta * s, Bi * s, N], 2)
    det = np.abs(np.linalg.det(M)) > 1e-4
    local = np.zeros_like(N)
    local[:, 2] = 1
    local[det] = np.linalg.solve(M[det].astype(np.float64), G[det][..., None].astype(np.float64))[..., 0]
    local /= np.maximum(ln(local), 1e-9)[:, None]
    # Soft light that reaches a point: how quickly the solid gets out of the way.
    ao = np.zeros(len(P), np.float32)
    for r_, k_ in ((.008, .30), (.02, .30), (.05, .26), (.11, .22), (.20, .16)):
        ao += k_ * np.clip(1 - chunks(lambda q: suit(q, False)[0], P + G * r_) / r_, 0, 1.2)
    ao = np.clip(1 - ao * .95, .08, 1)
    say('occlusion')
    # Paint.
    col = np.array([COLORS[i] for i in range(12)], np.float32)[mat]
    rough = np.array([ROUGH[i] for i in range(12)], np.float32)[mat]
    metal = np.array([METALLIC.get(i, 0) for i in range(12)], np.float32)[mat]
    cloth = np.isin(mat, [FAB, GREY, BAND])
    col = col * (1 + np.where(cloth, noise(P, 38, 3) * .035 + noise(P, 6, 5) * .035, noise(P, 9, 8) * .02))[:, None]
    col = col * (.80 + .20 * ao[:, None])
    scuff = np.clip(noise(P, 11, 71) * .8 + noise(P, 29, 72) * .5 - .55, 0, 1) * np.where(P[:, 1] < .62, 1, .35)
    col = col * (1 - scuff[:, None] * .22 * cloth[:, None])
    rough = np.clip(rough + noise(P, 14, 74) * .05, .05, 1)

    def lay(img, sel, x, y, a=1.0):                                 # x, y: image coordinates 0..1
        w_, h_ = img.size
        im = np.asarray(img).astype(np.float32) / 255
        inside = sel & (x >= 0) & (x < 1) & (y >= 0) & (y < 1)
        i, j = (y[inside] * h_).astype(int), (x[inside] * w_).astype(int)
        c = im[i, j]
        k = c[:, 3:] * a
        lin = np.where(c[:, :3] <= .04045, c[:, :3] / 12.92, ((c[:, :3] + .055) / 1.055) ** 2.4)
        col[inside] = col[inside] * (1 - k) + lin * k
        rough[inside] = rough[inside] * (1 - k[:, 0]) + .6 * k[:, 0]
    lay(back_image(), (P[:, 2] < -.30) & (N[:, 2] < -.6) & (mat == HARD), (.24 - P[:, 0]) / .48, (1.70 - P[:, 1]) / .70)
    pim = patch_image()
    up = (E - S) / np.sqrt((E - S) @ (E - S))
    ctr = S + (E - S) * .215
    out = np.cross(V(0, 0, 1), up)
    out = out / np.sqrt(out @ out) * (1 if out[0] > 0 else -1)
    rel = P - ctr
    lay(pim, (P[:, 0] > 0) & (rel @ out > .05) & (N @ out > .3) & np.isin(mat, [FAB]), .5 + (rel @ V(0, 0, -1)) / .094, .5 + (rel @ up) / .094)
    lay(pim, (P[:, 2] > .08) & (mat == FAB), .5 + (P[:, 0] + .078) / .082, .5 - (P[:, 1] - 1.462) / .082)
    name = Image.new('RGBA', (400, 90), (22, 27, 34, 255))
    ImageDraw.Draw(name).text((200, 46), 'EXPLORER', font=fonts(52), fill=(217, 211, 198, 255), anchor='mm')
    lay(name, (P[:, 2] > .08) & (mat == FAB), .5 + (P[:, 0] - .076) / .092, .5 - (P[:, 1] - 1.462) / .0207)
    # Numbers and bars on the chest display.
    c = np.cos(.26), np.sin(.26)
    Rx = np.array([[1, 0, 0], [0, c[0], -c[1]], [0, c[1], c[0]]], np.float32)
    q = (P - V(0, 1.318, .190)) @ Rx.T
    scr = Image.new('RGBA', (528, 320), (4, 9, 12, 255))
    sd = ImageDraw.Draw(scr)
    for i, (a, b) in enumerate((('O2', '98'), ('SUIT', '21'), ('PWR', '96'))):
        sd.text((26, 34 + i * 94), a, font=fonts(40), fill=(120, 170, 180, 255), anchor='lt')
        sd.text((250, 26 + i * 94), b, font=fonts(62), fill=(235, 225, 200, 255), anchor='rt')
        sd.rectangle([290, 44 + i * 94, 500, 62 + i * 94], outline=(90, 120, 126, 255))
        sd.rectangle([290, 44 + i * 94, 290 + (204, 140, 200)[i], 62 + i * 94], fill=(214, 150, 90, 255))
    lay(scr, (mat == PANEL) & (P[:, 2] > 0), .5 + (q[:, 0] + .030) / .132, .5 - (q[:, 1] - .012) / .080)

    def sheet(a, fillv):
        im = np.zeros((size, size, a.shape[1]), np.float32) + np.array(fillv, np.float32)
        im[ys, xs] = a
        i = ndi.distance_transform_edt(tri < 0, return_distances=False, return_indices=True)
        return im[tuple(i)]
    srgb = np.where(col <= .0031308, col * 12.92, 1.055 * np.clip(col, 0, 1) ** (1 / 2.4) - .055)
    return sheet(srgb, (.5,) * 3), sheet(local * .5 + .5, (.5, .5, 1)), sheet(np.c_[ao, rough, metal], (1, .8, 0)), nv, mat


def main():
    import xatlas
    size, step, faces = 2048, float(os.environ.get('STEP', .005)), int(os.environ.get('FACES', 24000))
    v, t = mesh(step, faces)
    say('simplified to', len(v), 'vertices', len(t), 'triangles')
    atlas = xatlas.Atlas()
    atlas.add_mesh(v, t.astype(np.uint32))
    co, po = xatlas.ChartOptions(), xatlas.PackOptions()
    co.max_iterations = 2
    po.resolution, po.padding, po.bruteForce = size, 5, True
    atlas.generate(co, po)
    vm, t, uv = atlas[0]
    v, t = v[vm], t.astype(np.int32)
    say('unwrapped:', len(v), 'vertices', atlas.chart_count, 'charts, sheet use', f'{atlas.utilization:.0%}' if hasattr(atlas, 'utilization') else '')
    if uv.max() > 1.5:
        uv = uv / [atlas.width, atlas.height]
    uv = uv.astype(np.float32)
    c, n, orm, nv, _ = bake(v, t, uv, size)
    save = lambda a, name, q, s=size: (lambda im: im.save(os.path.join(ROOT, 'public/textures', name), 'WEBP', quality=q, method=6))(Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8)).resize((s, s), Image.LANCZOS))
    save(c, 'suit_color.webp', 88)
    save(n, 'suit_normal.webp', 90)
    save(orm, 'suit_orm.webp', 86, 1024)
    mat = chunks(suit, v - nv * .002)[1]
    ix, w = weights(v, mat)
    wb = np.round(w * 255).astype(int)
    wb[:, 0] += 255 - wb.sum(1)
    os.makedirs(os.path.join(ROOT, 'public/models'), exist_ok=True)
    bones = [dict(name=a, parent=b, at=[round(float(x), 4) for x in (c * MIRROR if a.endswith('R') else c)]) for a, b, c in BONES]
    head = json.dumps(dict(vertices=len(v), triangles=len(t), bones=bones, helmet=[float(x) for x in HEAD], visor=.1605)).encode()
    head += b' ' * (-(len(head) + 4) % 4)
    lo, hi = v.min(0), v.max(0)
    body = [struct.pack('<I', len(head)), head, v.astype('<f4').tobytes(), uv.astype('<f4').tobytes(), (np.c_[np.round(nv * 127), np.zeros(len(v))]).astype(np.int8).tobytes(), ix.tobytes(), wb.astype(np.uint8).tobytes(), t.astype('<u2' if len(v) < 65536 else '<u4').tobytes()]
    write_packed(os.path.join(ROOT, 'public/models/astronaut.txt'), b''.join(body))
    say('height', lo[1], hi[1], 'file', os.path.getsize(os.path.join(ROOT, 'public/models/astronaut.txt')) // 1024, 'KB', [os.path.getsize(os.path.join(ROOT, 'public/textures', f'suit_{k}.webp')) // 1024 for k in ('color', 'normal', 'orm')])


T0 = time.time()
if __name__ == '__main__':
    main()
