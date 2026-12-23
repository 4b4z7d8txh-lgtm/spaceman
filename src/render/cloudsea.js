// The skies of the giant planets: ray-marched cloud decks with haze, sunlight, shadows and lightning.
// Kilometres, Y up (0 is the level where the pressure is 1 bar), +X east, -Z north.
// The march runs at reduced resolution and is averaged over several frames. Sharp things in the sky
// (the Sun, Saturn's rings, moons) are drawn at full resolution behind it.
import * as THREE from 'three';
import { noiseVolume } from './noise3d.js';
import { BROKEN } from './glsl.js';

const DECKS = 3,
  BOLTS = 3,
  MOONS = 2;

const COMMON = /* glsl */ `
precision highp float; precision highp sampler3D;
uniform sampler3D tN;
uniform vec3 uEye, uSun, uSunC, uZen, uFogHi, uFogLo;
uniform vec4 uFog;                              // haze per km at 1 bar, its scale height, heights of dark and bright air
uniform vec4 uBox[${DECKS}], uWind[${DECKS}], uTile[${DECKS}];
uniform int uN;
uniform float uTime;

float hg(float mu, float g) { float g2 = g * g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * mu, 1.5)); }

/** Colour of thick haze seen along d at height y. */
vec3 haze(vec3 d, float y) {
  float mu = dot(d, uSun), k = smoothstep(uFog.z, uFog.w, y);
  return mix(uFogLo, uFogHi, k) * (0.74 + (2.4 * hg(mu, 0.62) + 0.9 * hg(mu, 0.86)) * mix(0.25, 1.0, k));
}

/** How far one can see through the haze at height y, in km. */
float reach(float y) { return 0.8 / (uFog.x * exp(-y / uFog.y)); }

/** How thick the cloud is likely to be at a place, 0 to 1, from two sizes of weather system and the bands. */
float weather(int i, vec2 xz) {
  vec4 W = uWind[i]; float f = float(i); vec2 q = vec2((xz.x + uTime * uTile[i].z) / W.x, xz.y);
  float a = textureLod(tN, vec3(q / W.y, 0.17 + f * 0.29), 0.0).a, b = textureLod(tN, vec3(q.yx / (W.y * 0.29), 0.61 + f * 0.23), 0.0).a;
  float band = sin(xz.y / 47.0 + (a - 0.5) * 9.0 + f * 1.9) * W.w;
  return clamp((a * 0.62 + b * 0.38 - 0.5) * W.z + uBox[i].z + band, 0.0, 1.0);
}

/** Cloud density per km. w is the weather here; fine adds the curls at the edges. */
float shape(int i, vec3 p, float w, float fine) {
  vec4 B = uBox[i]; float h = (p.y - B.x) / (B.y - B.x); if (h <= 0.0 || h >= 1.0 || w < 0.02) return 0.0;
  float k = h / mix(0.22, 1.0, w * w * (3.0 - 2.0 * w)); if (k >= 1.0) return 0.0;
  float prof = smoothstep(0.0, 0.16, k) * (1.0 - smoothstep(0.30, 1.0, k)), c = w * prof; if (c < 0.02) return 0.0;
  vec3 q = vec3((p.x + uTime * uTile[i].z) / mix(1.0, uWind[i].x, 0.45), p.y * 1.15, p.z) / uTile[i].x;
  vec4 n = textureLod(tN, q, 0.0); float d = clamp((n.r * 0.72 + n.g * 0.40 - (1.0 - c)) / max(c, 0.12), 0.0, 1.0);
  if (fine > 0.0 && d > 0.0) { vec4 m = textureLod(tN, q * 4.7 + vec3(0.0, -uTime * 0.0035, 0.0), 0.0); d = clamp((d - (1.0 - m.b) * uTile[i].y * fine) / (1.0 - uTile[i].y * fine * 0.55), 0.0, 1.0); }
  return d * B.w;
}

/** Optical depth from p towards the Sun inside one deck. */
float towardSun(int i, vec3 p, float w, int taps) {
  float tau = 0.0, a = 0.0, len = uTile[i].x * 0.011;
  for (int n = 0; n < taps; n++) { vec3 q = p + uSun * (a + len * 0.5); tau += shape(i, q, n < 2 ? w : weather(i, q.xz), 0.0) * len; a += len; len *= 2.15; }
  return tau;
}

/** Shade cast by the decks higher up. */
float overhead(int k, vec3 p) {
  float s = 1.0;
  for (int i = 0; i < k; i++) { float m = mix(uBox[i].x, uBox[i].y, 0.35), t = max(0.0, m - p.y) / max(uSun.y, 0.10); s *= 1.0 - uTile[i].w * smoothstep(0.12, 0.62, weather(i, p.xz + uSun.xz * t)); }
  return s;
}
`;

const MARCH = /* glsl */ `${BROKEN}
layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oDist;
uniform vec3 uR, uU, uF, uTintA[${DECKS}], uTintB[${DECKS}], uAmbHi, uAmbLo, uDeep, uBoltC; uniform vec4 uBolt[${BOLTS}];
uniform vec2 uRes, uPix; uniform float uFar, uFrame; uniform vec2 uStep; uniform int uSteps, uTaps;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec2 uv = (gl_FragCoord.xy + uPix) / uRes * 2.0 - 1.0; vec3 d = normalize(uR * uv.x + uU * uv.y + uF);
  float mu = dot(d, uSun), j = fract(ign(gl_FragCoord.xy) + uFrame * 0.61803399), t = 0.0, T = 1.0, zs = 0.0, zw = 0.0; vec3 L = vec3(0.0); bool out_ = false;
  float p1 = mix(hg(mu, 0.74), hg(mu, -0.20), 0.30), p2 = mix(hg(mu, 0.40), hg(mu, -0.12), 0.35), p3 = 0.0796;
  for (int n = 0; n < uSteps; n++) {
    float y = uEye.y + d.y * t, gap = 1e9; int k = -1;
    for (int i = 0; i < uN; i++) { vec4 B = uBox[i]; if (y > B.x && y < B.y) { k = i; break; } float g = y >= B.y ? (d.y < -1e-5 ? (B.y - y) / d.y : 1e9) : (d.y > 1e-5 ? (B.x - y) / d.y : 1e9); gap = min(gap, g); }
    if (k < 0) {
      // Clear air between decks is crossed in one stride; its haze has an exact answer.
      if (gap > 1e8) { out_ = true; break; } float s = min(gap, uFar - t) + 0.004, y1 = y + d.y * s, od = abs(d.y) < 1e-3 ? uFog.x * exp(-y / uFog.y) * s : uFog.x * uFog.y * (exp(-y / uFog.y) - exp(-y1 / uFog.y)) / d.y, f = exp(-od);
      L += T * (1.0 - f) * haze(d, y + d.y * min(s * 0.4, reach(y))); zs += T * (1.0 - f) * (t + s * 0.6); zw += T * (1.0 - f); T *= f; t += s; if (t >= uFar || T < 0.01) break; continue;
    }
    vec4 B = uBox[k]; float ds = max(uStep.x, t * uStep.y), ex = d.y > 1e-5 ? (B.y - y) / d.y : d.y < -1e-5 ? (B.x - y) / d.y : 1e9; ds = min(ds, ex + 0.004);
    vec3 p = uEye + d * (t + ds * j); float w = weather(k, p.xz), q = shape(k, p, w, 1.0 - smoothstep(60.0, 170.0, t)), fog = uFog.x * exp(-p.y / uFog.y), kh = clamp((p.y - B.x) / (B.y - B.x), 0.0, 1.0); vec3 S = haze(d, p.y) * fog;
    if (q > 0.002) {
      float tau = towardSun(k, p, w, uTaps), sh = overhead(k, p), v = textureLod(tN, vec3(p.xz / vec2(uWind[k].x, 1.0) / (uTile[k].x * 5.3), 0.37 + kh * 0.05), 0.0).a; vec3 c = mix(uTintA[k], uTintB[k], smoothstep(0.34, 0.66, v + (1.0 - kh) * 0.12));
      vec3 sun = c * (p1 * exp(-tau) * mix(1.0, 1.0 - exp(-(tau + q) * 1.6), 0.55) + c * p2 * 0.95 * exp(-tau * 0.30) + c * c * p3 * 1.15 * exp(-tau * 0.075));
      float open = mix(0.30, 1.0, sh); vec3 amb = c * (uAmbHi * (0.22 + 0.78 * kh * kh) * open + uAmbLo * (1.0 - kh * 0.6) * open), bolt = vec3(0.0);
      for (int i = 0; i < ${BOLTS}; i++) if (uBolt[i].w > 0.0) { vec3 e = p - uBolt[i].xyz; float r2 = dot(e, e); bolt += uBolt[i].w * exp(-sqrt(r2) * 0.055) / (1.0 + r2 * 0.012); }
      S += (sun * uSunC * sh + amb + bolt * uBoltC * c) * q; }
    float sig = q + fog, f = exp(-sig * ds), a = T * (1.0 - f); L += S / max(sig, 1e-6) * a; zs += a * (t + ds * 0.5); zw += a; T *= f;
    t += q > 0.002 ? ds : ds * 1.5; if (T < 0.01 || t >= uFar) break;
  }
  float yE = uEye.y + d.y * t;
  if (d.y <= 0.0) { L += T * mix(haze(d, yE + d.y * reach(yE)), uDeep, smoothstep(0.15, 0.95, -d.y) * 0.85); T = 0.0; }
  else if (!out_ && T > 0.0) { float top = uBox[0].y, od = uFog.x * uFog.y * max(0.0, exp(-yE / uFog.y) - exp(-top / uFog.y)) / max(d.y, 0.0045), f = exp(-od); if (yE < top) { L += T * (1.0 - f) * haze(d, yE + d.y * reach(yE)); T *= f; } }
  // Each frame is mixed into the ones after it, so nothing broken may ever get in.
  oCol = broken(L) || broken(vec3(T)) ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(L, T); oDist = vec4(zw > 1e-3 ? zs / zw : uFar);
}`;

// The same clouds for phones: two samples close by and three in each deck, at heights that change from frame to frame.
// The frames are averaged like those of the full march, which fills the gaps. It draws into one picture only, and nothing
// is read back from the chip.
const SHEETS = 3;
const LIGHT = /* glsl */ `${BROKEN}
layout(location = 0) out vec4 oCol;
uniform vec3 uR, uU, uF, uTintA[${DECKS}], uTintB[${DECKS}], uAmbHi, uAmbLo, uDeep, uBoltC; uniform vec4 uBolt[${BOLTS}];
uniform vec2 uRes, uPix; uniform float uFar, uFrame;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec2 uv = (gl_FragCoord.xy + uPix) / uRes * 2.0 - 1.0; vec3 d = normalize(uR * uv.x + uU * uv.y + uF); if (abs(d.y) < 2e-3) d.y = d.y < 0.0 ? -2e-3 : 2e-3;
  float mu = dot(d, uSun), j = fract(ign(gl_FragCoord.xy) + uFrame * 0.61803399), t = 0.0, T = 1.0; vec3 L = vec3(0.0);
  float p1 = mix(hg(mu, 0.74), hg(mu, -0.20), 0.30), p2 = mix(hg(mu, 0.40), hg(mu, -0.12), 0.35), p3 = 0.0796;
  for (int n = 0; n < ${2 + DECKS * SHEETS}; n++) {
    int k = 0; float at, len;
    if (n < 2) {
      at = n == 0 ? j * 4.0 : 4.0 + j * 14.0; len = n == 0 ? 4.0 : 14.0; float y = uEye.y + d.y * at; k = -1;
      for (int i = 0; i < ${DECKS}; i++) if (i < uN && y > uBox[i].x && y < uBox[i].y) k = i;
      if (k < 0) continue;
    } else {
      int m = n - 2, i = m / ${SHEETS}, s = m - i * ${SHEETS}; k = d.y < 0.0 ? i : uN - 1 - i; if (k < 0 || k >= uN) continue;
      float thick = (uBox[k].y - uBox[k].x) / ${SHEETS}.0, h = (float(s) + fract(j + float(m) * 0.382)) * thick;
      at = ((d.y < 0.0 ? uBox[k].y - h : uBox[k].x + h) - uEye.y) / d.y; len = min(thick / abs(d.y), thick * 5.0);
      if (at < 18.0 || at > uFar) continue;
    }
    // Haze on the way there has an exact answer.
    float y0 = uEye.y + d.y * t, y1 = uEye.y + d.y * at, od = max(0.0, uFog.x * uFog.y * (exp(-y0 / uFog.y) - exp(-y1 / uFog.y)) / d.y), f = exp(-od), a = T * (1.0 - f);
    L += a * haze(d, y0 + d.y * min((at - t) * 0.4, reach(y0))); T *= f; t = max(t, at);
    vec3 p = uEye + d * at; float w = weather(k, p.xz), q = shape(k, p, w, 1.0 - smoothstep(60.0, 170.0, at)); if (q < 0.002) continue;
    float size = uTile[k].x, kh = clamp((p.y - uBox[k].x) / (uBox[k].y - uBox[k].x), 0.0, 1.0), sh = 1.0;
    float tau = (q * 0.03 + shape(k, p + uSun * size * 0.05, w, 0.0) * 0.12) * size;
    if (k > 0) { int o = k - 1; float up = max(0.0, mix(uBox[o].x, uBox[o].y, 0.35) - p.y) / max(uSun.y, 0.10); sh = 1.0 - uTile[o].w * smoothstep(0.12, 0.62, weather(o, p.xz + uSun.xz * up)); }
    float v = textureLod(tN, vec3(p.xz / vec2(uWind[k].x, 1.0) / (size * 5.3), 0.37 + kh * 0.05), 0.0).a; vec3 c = mix(uTintA[k], uTintB[k], smoothstep(0.34, 0.66, v + (1.0 - kh) * 0.12));
    vec3 sun = c * (p1 * exp(-tau) * mix(1.0, 1.0 - exp(-(tau + q) * 1.6), 0.55) + c * p2 * 0.95 * exp(-tau * 0.30) + c * c * p3 * 1.15 * exp(-tau * 0.075));
    float open = mix(0.30, 1.0, sh); vec3 amb = c * (uAmbHi * (0.22 + 0.78 * kh * kh) * open + uAmbLo * (1.0 - kh * 0.6) * open), bolt = vec3(0.0);
    for (int i = 0; i < ${BOLTS}; i++) if (uBolt[i].w > 0.0) { vec3 e = p - uBolt[i].xyz; float r2 = dot(e, e); bolt += uBolt[i].w * exp(-sqrt(r2) * 0.055) / (1.0 + r2 * 0.012); }
    f = exp(-q * len); a = T * (1.0 - f); L += (sun * uSunC * sh + amb + bolt * uBoltC * c) * a; T *= f; if (T < 0.01) break;
  }
  float yE = uEye.y + d.y * t;
  if (d.y < 0.0) { L += T * mix(haze(d, yE + d.y * reach(yE)), uDeep, smoothstep(0.15, 0.95, -d.y) * 0.85); T = 0.0; }
  else { float top = uBox[0].y, od = uFog.x * uFog.y * max(0.0, exp(-yE / uFog.y) - exp(-top / uFog.y)) / max(d.y, 0.0045), f = exp(-od); if (yE < top) { L += T * (1.0 - f) * haze(d, yE + d.y * reach(yE)); T *= f; } }
  oCol = broken(L) || broken(vec3(T)) ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(L, T);
}`;

const BLEND = /* glsl */ `
precision highp float; layout(location = 0) out vec4 oCol; uniform sampler2D tCur, tDist, tOld; uniform vec3 uEye; uniform vec4 uBox[${DECKS}]; uniform int uN; uniform vec3 uR, uU, uF, uMove; uniform mat4 uLast; uniform vec2 uRes; uniform float uKeep; in vec2 vUv;
/** Without a measured distance, take that of the nearest deck along the line of sight. */
float guess(vec3 d) { float z = 300.0; for (int i = 0; i < ${DECKS}; i++) if (i < uN) { float t = (mix(uBox[i].x, uBox[i].y, 0.6) - uEye.y) / (abs(d.y) < 1e-3 ? 1e-3 : d.y); if (t > 0.0) z = min(z, t); } return max(z, 8.0); }
void main() {
  vec2 uv = vUv * 2.0 - 1.0; vec3 d = normalize(uR * uv.x + uU * uv.y + uF);
  ivec2 I = ivec2(gl_FragCoord.xy), M = ivec2(uRes) - 1; vec4 c = texelFetch(tCur, I, 0), lo = c, hi = c, m1 = c; 
#ifdef GUESS
  float z = guess(d);
#else
  float z = texelFetch(tDist, I, 0).r;
#endif
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { if (x == 0 && y == 0) continue; vec4 s = texelFetch(tCur, clamp(I + ivec2(x, y), ivec2(0), M), 0); lo = min(lo, s); hi = max(hi, s); m1 += s; } m1 /= 9.0;
  // The march's jitter covers its whole range in every 3 x 3 block, so far clouds, sampled coarsely, are averaged over one.
  c = mix(c, m1, 0.12 + 0.80 * smoothstep(45.0, 190.0, z));
  vec4 h = uLast * vec4(d * z + uMove, 1.0); vec2 q = h.xy / h.w * 0.5 + 0.5; float ok = h.w > 0.0 && q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ? uKeep : 0.0;
  vec4 o = texture(tOld, q), e = (hi - lo) * 0.25; o = clamp(o, lo - e, hi + e); oCol = mix(c, o, ok);
}`;

const SKY = /* glsl */ `
uniform sampler2D tCloud, tRing; uniform vec3 uR, uU, uF; uniform vec2 uTexel; uniform float uTopY, uDisc, uGlow; uniform vec4 uRingR; uniform vec3 uRingO, uRingS; uniform mat3 uToPole; uniform vec4 uMoon[${MOONS}]; uniform vec3 uMoonC[${MOONS}]; varying vec2 vUv;
/** Catmull-Rom enlargement in five taps keeps cloud edges crisp. */
vec4 enlarge(vec2 uv) {
  vec2 p = uv / uTexel, i = floor(p - 0.5) + 0.5, f = p - i, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2, a = (i - 1.0) * uTexel, b = (i + w2 / w12) * uTexel, c = (i + 2.0) * uTexel;
  vec4 s = texture2D(tCloud, vec2(b.x, a.y)) * w12.x * w0.y + texture2D(tCloud, vec2(a.x, b.y)) * w0.x * w12.y + texture2D(tCloud, b) * w12.x * w12.y + texture2D(tCloud, vec2(c.x, b.y)) * w3.x * w12.y + texture2D(tCloud, vec2(b.x, c.y)) * w12.x * w3.y;
  float k = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y; return max(s / k, 0.0);
}
void main() {
  vec4 c = enlarge(vUv); vec3 o = c.rgb;
  if (c.a > 0.002) {
    vec2 uv = vUv * 2.0 - 1.0; vec3 d = normalize(uR * uv.x + uU * uv.y + uF); float y = max(uEye.y, uTopY), mu = dot(d, uSun), thin = exp(-max(y, 0.0) / (uFog.y * 1.7));
    float od = uFog.x * exp(-y / uFog.y) * uFog.y / (max(d.y, 0.0) + 0.0045), f = 1.0 - exp(-od); vec3 back = uZen * thin * (0.8 + 0.4 * mu * mu) * (0.45 + 0.55 * exp(-max(d.y, 0.0) * 1.6));
    // Moons, lit from the same side as everything else.
    for (int i = 0; i < ${MOONS}; i++) if (uMoon[i].w > 0.0) { vec3 m = uMoon[i].xyz; float a = dot(d, m); if (a > 0.0) { vec3 v = (d - m * a) / uMoon[i].w; float r2 = dot(v, v); if (r2 < 1.0) { vec3 nn = normalize(v - m * sqrt(1.0 - r2)); float e = smoothstep(1.0, 0.86, r2); back += uMoonC[i] * 0.55 * smoothstep(-0.05, 0.7, dot(nn, uSun)) * e; } } }
    // The rings: where this line of sight crosses the plane of the equator.
    if (uRingR.w > 0.0) { vec3 D = uToPole * d; float t = -uRingO.z / D.z; if (t > 0.0) { vec3 P = uRingO + D * t; float r = length(P.xy), u = (r - uRingR.x) / (uRingR.y - uRingR.x), gu = (abs(dFdx(u)) + abs(dFdy(u))) * 0.5; if (u > 0.0 && u < 1.0) { vec4 R = textureGrad(tRing, vec2(u, 0.5), vec2(gu, 0.0), vec2(0.0)); float s = dot(P, uRingS), q = length(P - uRingS * s), lit = s < 0.0 ? smoothstep(0.985, 1.012, q) : 1.0; back = back * (1.0 - R.a * 0.72) + R.rgb * R.a * uRingR.z * lit * uSunC; } } }
    float disc = smoothstep(cos(uDisc * 1.25), cos(uDisc * 0.85), mu); back += uSunC * (disc * 26.0 + uGlow * (0.022 * pow(max(mu, 0.0), 14.0) + 0.0075 / (max(1.0 - mu, 0.0) * 60.0 + 0.012)));
    o += c.a * (back * (1.0 - f * 0.92) + haze(d, y) * f);
  }
  gl_FragColor = vec4(o, 1.0);
}`;

const PROBE = /* glsl */ `
layout(location = 0) out vec4 oCol; uniform vec3 uAhead;
void main() {
  int k = -1; for (int i = 0; i < uN; i++) if (uEye.y > uBox[i].x && uEye.y < uBox[i].y) k = i;
  float tau = 0.0, q = 0.0, near = 0.0; int above = 0; for (int i = 0; i < uN; i++) if (uEye.y < uBox[i].x) above = i + 1;
  if (k >= 0) { above = k; float w = weather(k, uEye.xz); q = shape(k, uEye, w, 1.0); tau = towardSun(k, uEye, w, 5); for (int i = 1; i < 6; i++) { vec3 p = uEye + uAhead * float(i) * 0.7; near = max(near, shape(k, p, weather(k, p.xz), 0.0)); } }
  float s = overhead(above, uEye); oCol = vec4(exp(-tau * 0.55) * s, clamp(q / 3.0, 0.0, 1.0), s, clamp(near / 3.0, 0.0, 1.0));
}`;

const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const VERT3 = 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const V3 = (a) => new THREE.Vector3(...a);

export class CloudSea {
  /** look: see src/worlds/skies.js. ring: { texture, range } for Saturn. level: see src/app/sky.js. */
  constructor(renderer, look, tier, { ring = null, lat = 0, level = 0 } = {}) {
    this.level = level;
    this.renderer = renderer;
    this.look = look;
    this.tier = tier;
    this.frame = 0;
    this.eye = V3([0, look.start, 0]);
    this.at = { sun: 1, fog: 0, open: 1, near: 0 };
    this.bolts = Array.from({ length: BOLTS }, () => new THREE.Vector4(0, 0, 0, 0)); // place in km, and brightness
    const D = Math.PI / 180,
      [az, el] = look.sun,
      sun = V3([Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D)]),
      pad = (list, make) => Array.from({ length: DECKS }, (_, i) => make(list[Math.min(i, list.length - 1)]));
    this.sun = sun;
    const k = look.decks;
    this.u = {
      tN: { value: noiseVolume(renderer) },
      uEye: { value: this.eye },
      uSun: { value: sun },
      uSunC: { value: V3(look.sunlight) },
      uZen: { value: V3(look.zenith) },
      uFogHi: { value: V3(look.haze) },
      uFogLo: { value: V3(look.murk) },
      uFog: { value: new THREE.Vector4(...look.fog) },
      uTime: { value: 0 },
      uN: { value: k.length },
      uBox: { value: pad(k, (d) => new THREE.Vector4(d.base, d.top, d.cover, d.dense)) },
      uWind: { value: pad(k, (d) => new THREE.Vector4(d.stretch, d.systems, d.contrast, d.bands || 0)) },
      uTile: { value: pad(k, (d) => new THREE.Vector4(d.size, d.curl, d.drift || 0, d.shade ?? 0.6)) },
      uR: { value: V3([1, 0, 0]) },
      uU: { value: V3([0, 1, 0]) },
      uF: { value: V3([0, 0, -1]) }
    };
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    quad.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.quad = quad;
    this.march = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT3,
      fragmentShader: COMMON + (level ? LIGHT : MARCH),
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...this.u,
        uTintA: { value: pad(k, (d) => V3(d.light)) },
        uTintB: { value: pad(k, (d) => V3(d.dark)) },
        uAmbHi: { value: V3(look.ambient) },
        uAmbLo: { value: V3(look.below) },
        uDeep: { value: V3(look.deep) },
        uBolt: { value: this.bolts },
        uBoltC: { value: V3(look.bolt || [0.72, 0.82, 1.0]) },
        uRes: { value: new THREE.Vector2() },
        uPix: { value: new THREE.Vector2() },
        uFar: { value: look.far },
        uFrame: { value: 0 },
        uStep: { value: new THREE.Vector2(0.1, 0.05) },
        uSteps: { value: 56 },
        uTaps: { value: 5 }
      }
    });
    this.blend = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT3,
      fragmentShader: BLEND,
      defines: level ? { GUESS: 1 } : {},
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tCur: { value: null },
        tDist: { value: null },
        tOld: { value: null },
        uEye: this.u.uEye,
        uBox: this.u.uBox,
        uN: this.u.uN,
        uR: this.u.uR,
        uU: this.u.uU,
        uF: this.u.uF,
        uMove: { value: new THREE.Vector3() },
        uLast: { value: new THREE.Matrix4() },
        uRes: this.march.uniforms.uRes,
        uKeep: { value: 0 }
      }
    });
    this.probe = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT3,
      fragmentShader: COMMON + PROBE,
      depthTest: false,
      depthWrite: false,
      uniforms: { ...this.u, uAhead: { value: V3([0, 0, -1]) } }
    });
    const la = lat * D,
      blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    blank.needsUpdate = true;
    this.blank = blank;
    this.clear = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); // no cloud anywhere
    this.clear.needsUpdate = true;
    this.ring = ring?.texture || null;
    const moons = look.moons || [];
    // Local east, up and south expressed along: outward at the equator, east, and the pole.
    const pole = new THREE.Matrix3().set(0, Math.cos(la), Math.sin(la), 1, 0, 0, 0, Math.sin(la), -Math.cos(la));
    this.dome = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: COMMON + SKY,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...this.u,
        tCloud: { value: this.clear },
        tRing: { value: this.ring || blank },
        uTexel: { value: new THREE.Vector2(1, 1) },
        uTopY: { value: k[0].top },
        uDisc: { value: look.disc * D },
        uGlow: { value: look.glow ?? 1 },
        uRingR: { value: new THREE.Vector4(...(ring?.range || [1, 2]), ring?.gain ?? 0.09, ring ? 1 : 0) },
        uRingO: { value: V3([Math.cos(la), 0, Math.sin(la)]) },
        uRingS: { value: sun.clone().applyMatrix3(pole) },
        uToPole: { value: pole },
        uMoon: {
          value: Array.from({ length: MOONS }, (_, i) => {
            const m = moons[i];
            if (!m) return new THREE.Vector4(0, 1, 0, 0);
            const [a, e] = m.at;
            return new THREE.Vector4(
              Math.sin(a * D) * Math.cos(e * D),
              Math.sin(e * D),
              -Math.cos(a * D) * Math.cos(e * D),
              Math.tan((m.size * D) / 2)
            );
          })
        },
        uMoonC: { value: Array.from({ length: MOONS }, (_, i) => V3(moons[i]?.color || [0, 0, 0])) }
      }
    });
    this.object = new THREE.Mesh(quad, this.dome);
    this.object.frustumCulled = false;
    this.object.renderOrder = -1000;
    this.stage = new THREE.Scene();
    this.tool = new THREE.Mesh(quad, this.march);
    this.tool.frustumCulled = false;
    this.stage.add(this.tool);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.dot = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    this.pixel = new Uint8Array(4);
    this.last = { vp: new THREE.Matrix4(), eye: new THREE.Vector3() };
    this.setDetail(tier.steps);
  }

  setDetail(k) {
    const m = this.march.uniforms;
    m.uSteps.value = Math.round(26 + 34 * k);
    m.uStep.value.set(0.13 / k, 0.066 / Math.sqrt(k));
    m.uTaps.value = k < 0.7 ? 4 : 5;
  }

  resize(w, h) {
    const k = this.scale ?? Math.max(0.34, this.tier.soft),
      W = Math.max(8, Math.round(w * k)),
      H = Math.max(8, Math.round(h * k));
    if (this.w === W && this.h === H) return;
    this.w = W;
    this.h = H;
    if (this.level > 1) return;
    this._drop();
    const base = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false };
    this.now = new THREE.WebGLRenderTarget(W, H, {
      ...base,
      count: this.level ? 1 : 2,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter
    });
    if (!this.level) this.now.textures[1].format = THREE.RedFormat;
    this.keep = [0, 1].map(
      () => new THREE.WebGLRenderTarget(W, H, { ...base, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
    );
    this.march.uniforms.uRes.value.set(W, H);
    this.dome.uniforms.uTexel.value.set(1 / W, 1 / H);
    this.fresh = true;
  }

  _drop() {
    this.now?.dispose();
    this.keep?.forEach((t) => t.dispose());
  }

  _run(material, target) {
    this.tool.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.stage, this.cam);
  }

  /** The picture so far, for laying it thinly over the hull. */
  get picture() {
    return this.level > 1 ? this.clear : this.keep[0].texture;
  }

  /** What the ship feels, worked out without asking the graphics chip: thicker and thinner patches inside each deck. */
  _feel(eye, time) {
    const k = this.look.decks,
      patch = 0.5 + 0.5 * Math.sin(eye.x * 0.31 + time * 0.2) * Math.sin(eye.z * 0.27 + 1.3);
    let fog = 0,
      open = 1;
    k.forEach((d) => {
      const h = (eye.y - d.base) / (d.top - d.base);
      if (h <= 0) open *= 1 - d.shade * d.cover;
      else if (h < 1) fog = d.cover * d.dense * patch * Math.min(1, 5 * h, 3 * (1 - h));
    });
    this.at = { sun: open * Math.exp(-fog * 0.9), fog, open, near: fog / 3 };
  }

  /** camera: a camera whose rotation and lens are used; eye: its place in kilometres. */
  render(camera, eye, time, ahead) {
    const r = this.renderer,
      u = this.u,
      m = this.march.uniforms,
      b = this.blend.uniforms,
      t = Math.tan((camera.fov * Math.PI) / 360),
      e = camera.matrixWorld.elements,
      old = r.getRenderTarget(),
      auto = r.autoClear;
    r.autoClear = false;
    this.eye.copy(eye);
    u.uTime.value = time;
    u.uR.value.set(e[0], e[1], e[2]).multiplyScalar(t * camera.aspect);
    u.uU.value.set(e[4], e[5], e[6]).multiplyScalar(t);
    u.uF.value.set(-e[8], -e[9], -e[10]);
    this.frame++;
    if (this.level) this._feel(eye, time);
    if (this.level > 1) {
      r.autoClear = auto;
      return;
    }
    const f = this.frame % 16,
      hal = (i, n) => {
        let x = 0,
          k = 1 / n;
        for (; i > 0; i = Math.floor(i / n), k /= n) x += (i % n) * k;
        return x;
      };
    m.uFrame.value = this.frame % 64;
    m.uPix.value.set(hal(f + 1, 2) - 0.5, hal(f + 1, 3) - 0.5);
    this._run(this.march, this.now);
    // Lay the new frame over where the old one would now be seen.
    const vp = (this._vp ||= new THREE.Matrix4()),
      view = (this._view ||= new THREE.Matrix4()).copy(camera.matrixWorld).setPosition(0, 0, 0).invert();
    vp.multiplyMatrices(
      (this._proj ||= new THREE.Matrix4()).makePerspective(
        -0.01 * t * camera.aspect,
        0.01 * t * camera.aspect,
        0.01 * t,
        -0.01 * t,
        0.01,
        2000
      ),
      view
    );
    b.tCur.value = this.now.textures[0];
    b.tDist.value = this.now.textures[1] || null;
    b.tOld.value = this.keep[0].texture;
    b.uMove.value.copy(eye).sub(this.last.eye);
    b.uLast.value.copy(this.last.vp);
    b.uKeep.value = this.fresh || b.uMove.value.length() > 30 ? 0 : 0.9;
    this._run(this.blend, this.keep[1]);
    this.keep.reverse();
    this.dome.uniforms.tCloud.value = this.keep[0].texture;
    this.last.vp.copy(vp);
    this.last.eye.copy(eye);
    this.fresh = false;
    if (!this.level && this.frame % 5 === 1 && !this.asking) {
      this.probe.uniforms.uAhead.value.copy(ahead || u.uF.value);
      this._run(this.probe, this.dot);
      this.asking = true;
      r.readRenderTargetPixelsAsync(this.dot, 0, 0, 1, 1, this.pixel)
        .then((p) => {
          this.at = { sun: p[0] / 255, fog: (p[1] / 255) * 3, open: p[2] / 255, near: p[3] / 255 };
        })
        .catch(() => {
          this.at = { sun: 0.8, fog: 0, open: 1, near: 0 };
        })
        .finally(() => {
          this.asking = false;
        });
    }
    r.setRenderTarget(old);
    r.autoClear = auto;
  }

  /** Materials that no scene layer shows, for compiling ahead. */
  tools() {
    const scene = new THREE.Scene();
    for (const m of this.level > 1 ? [] : this.level ? [this.march, this.blend] : [this.march, this.blend, this.probe]) scene.add(new THREE.Mesh(this.quad, m));
    return { scene, camera: this.cam };
  }

  dispose() {
    this._drop();
    this.dot.dispose();
    this.quad.dispose();
    this.blank.dispose();
    this.clear.dispose();
    this.ring?.dispose();
    for (const m of [this.march, this.blend, this.dome, this.probe]) m.dispose();
  }
}
