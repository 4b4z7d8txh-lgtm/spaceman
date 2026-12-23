// Shared GLSL building blocks.

/**
 * Did a calculation go wrong at this pixel? One "not a number" would spread over the whole picture through bloom.
 * It is read from the bits themselves, because graphics compilers may assume that such values never occur.
 */
export const BROKEN = /* glsl */ `
bool broken(vec3 c) { return any(greaterThan(floatBitsToUint(c) & 0x7FFFFFFFu, uvec3(0x7F800000u))); }
`;

export const NOISE = /* glsl */ `
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 hash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s; }
float fbm3(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise3(p); p = p.yzx * 2.03 + 5.7; a *= 0.5; } return s; }
`;

// Single scattering through an exponential atmosphere around a unit sphere.
// Lengths are in planet radii. Optical depth towards the Sun uses Schueler's Chapman approximation.
export const ATMOSPHERE = /* glsl */ `
uniform vec3 uBetaR; uniform float uHR;
uniform vec3 uBetaM; uniform vec3 uBetaMx; uniform float uHM; uniform float uG;
uniform vec3 uBetaA; uniform vec2 uAbs;      // absorbing layer: centre height, half width
uniform float uAtmTop; uniform float uAtmSun;
uniform vec3 uMs; uniform float uMsH;        // light scattered more than once: colour, and how far it reaches into shadow

vec2 sphereHit(vec3 o, vec3 d, float r) {
  float b = dot(o, d);
  // Numerically robust far from the planet: work with the closest approach vector.
  vec3 q = o - b * d; float h = r * r - dot(q, q);
  if (h < 0.0) return vec2(1e9, -1e9);
  h = sqrt(h); return vec2(-b - h, -b + h);
}
float chapman(float X, float h, float c) {
  float k = sqrt(X + h);
  if (c >= 0.0) return k / (k * c + 1.0) * exp(-h);
  float x0 = sqrt(max(0.0, 1.0 - c * c)) * (X + h);
  return 2.0 * sqrt(x0) * exp(min(X - x0, 40.0)) - k / (1.0 - k * c) * exp(-h);
}
vec3 sunTransmittance(vec3 p, vec3 l) {
  float r = length(p), h = max(r - 1.0, 0.0), c = dot(p, l) / r;
  float dR = chapman(1.0 / uHR, h / uHR, c) * uHR;
  float dM = chapman(1.0 / uHM, h / uHM, c) * uHM;
  vec3 tau = uBetaR * dR + uBetaMx * dM;
  // Absorbing layer (ozone): slant path through a thin shell. It keeps the twilight zenith blue.
  float q = r / (1.0 + uAbs.x), cs = sqrt(max(0.0, 1.0 - q * q * (1.0 - c * c)));
  float above = smoothstep(1.0 + uAbs.x - uAbs.y, 1.0 + uAbs.x + uAbs.y, r);
  tau += uBetaA * uAbs.y / max(cs, 0.045) * (c > 0.0 ? 1.0 - above : 1.0 + above);
  return exp(-min(tau, vec3(60.0)));
}
// Returns in-scattered light; T receives the transmittance along the segment.
vec3 scatter(vec3 o, vec3 d, float t0, float t1, vec3 l, int steps, float jitter, out vec3 T) {
  float mu = dot(d, l);
  float pR = 0.0596831 * (1.0 + mu * mu);
  float g2 = uG * uG;
  float pM = 0.1193662 * ((1.0 - g2) * (1.0 + mu * mu)) / ((2.0 + g2) * pow(max(1e-4, 1.0 + g2 - 2.0 * uG * mu), 1.5));
  vec3 tau = vec3(0.0), sumR = vec3(0.0), sumM = vec3(0.0), sumS = vec3(0.0);
  float dt = (t1 - t0) / float(steps);
  for (int i = 0; i < 24; i++) {
    if (i >= steps) break;
    vec3 p = o + d * (t0 + (float(i) + jitter) * dt);
    float h = max(length(p) - 1.0, 0.0);
    float dR = exp(-h / uHR) * dt, dM = exp(-h / uHM) * dt;
    float dA = max(0.0, 1.0 - abs(h - uAbs.x) / uAbs.y) * dt;
    vec3 dTau = uBetaR * dR + uBetaMx * dM + uBetaA * dA;
    vec3 view = exp(-min(tau + dTau * 0.5, vec3(60.0))), a = view * sunTransmittance(p, l);
    sumR += a * dR; sumM += a * dM; tau += dTau;
    if (uMs.z > 0.0) {
      // Height of the planet's shadow above this point: twilight fades with it.
      float c = dot(p, l) / (1.0 + h), sh = c < 0.0 ? 1.0 / sqrt(max(1e-3, 1.0 - c * c)) - 1.0 : 0.0;
      sumS += view * (uBetaR * dR + uBetaM * dM * 0.7) * exp(-max(0.0, sh - h) / uMsH) * (0.35 + 0.65 * smoothstep(-0.02, 0.25, c));
    }
  }
  T = exp(-min(tau, vec3(60.0)));
  return uAtmSun * (sumR * uBetaR * pR + sumM * uBetaM * pM + sumS * uMs);
}
`;

/** Default "no atmosphere" uniforms, overwritten by a world's recipe. */
export const atmosphereUniforms = (a = {}) => ({
  uBetaR: { value: a.betaR || [0, 0, 0] },
  uHR: { value: a.hR || 0.0013 },
  uBetaM: { value: a.betaM || [0, 0, 0] },
  uBetaMx: { value: a.betaMx || a.betaM || [0, 0, 0] },
  uHM: { value: a.hM || 0.0002 },
  uG: { value: a.g ?? 0.76 },
  uBetaA: { value: a.betaA || [0, 0, 0] },
  uAbs: { value: a.abs || [0.004, 0.0024] },
  uAtmTop: { value: a.top || 1.0001 },
  uAtmSun: { value: a.sun ?? 20 },
  uMs: { value: a.ms || [0, 0, 0] },
  uMsH: { value: a.msH || 0.003 }
});
export const ATMOSPHERE_KEYS = Object.keys(atmosphereUniforms());
