// How the air of each giant planet looks and behaves at the height where the ship can fly.
// Heights are kilometres from the level where the pressure is 1 bar. Cloud heights follow the usual
// condensation models; colours are chosen by eye. Lights are [azimuth, elevation] in degrees.
// air: temperature at 1 bar in kelvin, kelvin gained per km of depth, the power that links pressure to
// temperature, the temperature of the cold level near 0.1 bar, and grams per mole of gas. The first three
// reproduce the Galileo probe's readings on Jupiter and Voyager 2's radio soundings of Uranus and Neptune.

export const SKIES = {
  jupiter: {
    floor: -90, ceil: 78, pace: 1.15, wind: 'storm', air: { t: 166, lapse: 1.98, n: 3.27, top: 112, mu: 2.3 }, storms: { deck: 2, every: 3.2, from: -20 },
    start: 42, look: 250, sun: [292, 17], sunlight: [10.5, 9.7, 8.6], disc: 0.11, glow: 1, zenith: [0.040, 0.080, 0.165], haze: [0.66, 0.51, 0.365], murk: [0.115, 0.066, 0.040], fog: [0.0021, 31, -66, 14], ambient: [0.50, 0.50, 0.54], below: [0.16, 0.115, 0.085], deep: [0.030, 0.016, 0.010], far: 900,
    decks: [
      { name: 'Ammonia ice clouds', base: 3, top: 25, cover: 0.42, dense: 1.9, stretch: 2.6, systems: 520, contrast: 2.6, bands: 0.26, size: 58, curl: 0.42, drift: 0.05, shade: 0.55, light: [0.97, 0.94, 0.88], dark: [0.93, 0.83, 0.70] },
      { name: 'Ammonium hydrosulphide clouds', base: -36, top: -14, cover: 0.62, dense: 1.6, stretch: 2.2, systems: 430, contrast: 2.0, bands: 0.10, size: 66, curl: 0.38, drift: 0.03, shade: 0.72, light: [0.82, 0.63, 0.44], dark: [0.52, 0.315, 0.190] },
      { name: 'Water clouds', base: -80, top: -52, cover: 0.66, dense: 1.5, stretch: 1.4, systems: 380, contrast: 2.2, bands: 0, size: 74, curl: 0.40, drift: 0.02, shade: 0.8, light: [0.66, 0.66, 0.68], dark: [0.40, 0.38, 0.38] }
    ],
    moons: [{ at: [222, 15], size: 0.62, color: [0.85, 0.75, 0.42] }, { at: [206, 27], size: 0.30, color: [0.78, 0.74, 0.66] }]
  },
  saturn: {
    floor: -150, ceil: 110, pace: 1.9, wind: 'storm', air: { t: 134, lapse: 0.90, n: 3.4, top: 85, mu: 2.14 }, storms: { deck: 2, every: 6, from: -60 },
    start: 60, look: 348, sun: [286, 18], sunlight: [8.8, 7.9, 6.5], disc: 0.075, glow: 1.2, zenith: [0.090, 0.105, 0.120], haze: [0.64, 0.52, 0.335], murk: [0.150, 0.098, 0.048], fog: [0.0014, 66, -160, 40], ambient: [0.52, 0.47, 0.38], below: [0.20, 0.155, 0.095], deep: [0.045, 0.028, 0.012], far: 1100,
    decks: [
      { name: 'Ammonia ice haze', base: -14, top: 28, cover: 0.58, dense: 1.1, stretch: 4.2, systems: 760, contrast: 2.1, bands: 0.22, size: 92, curl: 0.34, drift: 0.10, shade: 0.5, light: [0.97, 0.88, 0.69], dark: [0.90, 0.76, 0.52] },
      { name: 'Ammonium hydrosulphide clouds', base: -112, top: -72, cover: 0.62, dense: 1.0, stretch: 3.4, systems: 640, contrast: 1.8, bands: 0.10, size: 110, curl: 0.34, drift: 0.06, shade: 0.72, light: [0.82, 0.64, 0.40], dark: [0.58, 0.40, 0.22] },
      { name: 'Water clouds', base: -215, top: -165, cover: 0.68, dense: 0.9, stretch: 2, systems: 560, contrast: 2.0, bands: 0, size: 120, curl: 0.36, drift: 0.03, shade: 0.8, light: [0.60, 0.56, 0.48], dark: [0.38, 0.34, 0.28] }
    ]
  },
  uranus: {
    floor: -92, ceil: 70, pace: 1.1, wind: 'soft', air: { t: 76, lapse: 0.90, n: 2.93, top: 53, mu: 2.64 },
    start: 34, look: 60, sun: [28, 21], sunlight: [6.4, 7.4, 7.6], disc: 0.042, glow: 1.4, zenith: [0.050, 0.155, 0.200], haze: [0.36, 0.62, 0.66], murk: [0.035, 0.120, 0.155], fog: [0.0024, 26, -80, 20], ambient: [0.34, 0.54, 0.58], below: [0.10, 0.22, 0.25], deep: [0.008, 0.040, 0.058], far: 700,
    decks: [
      { name: 'Methane ice clouds', base: -20, top: 2, cover: 0.40, dense: 0.9, stretch: 3.6, systems: 520, contrast: 2.4, bands: 0.16, size: 64, curl: 0.36, drift: 0.12, shade: 0.4, light: [0.90, 0.985, 0.985], dark: [0.72, 0.90, 0.92] },
      { name: 'Hydrogen sulphide clouds', base: -78, top: -44, cover: 0.74, dense: 1.2, stretch: 2.6, systems: 460, contrast: 1.6, bands: 0.06, size: 82, curl: 0.34, drift: 0.05, shade: 0.75, light: [0.56, 0.76, 0.74], dark: [0.36, 0.58, 0.58] }
    ]
  },
  neptune: {
    floor: -76, ceil: 74, pace: 1.05, wind: 'storm', air: { t: 72, lapse: 1.15, n: 2.93, top: 52, mu: 2.66 }, storms: { deck: 1, every: 9, from: -30 },
    start: 40, look: 118, sun: [84, 16], sunlight: [6.2, 7.0, 7.8], disc: 0.03, glow: 1.4, zenith: [0.022, 0.085, 0.215], haze: [0.20, 0.41, 0.66], murk: [0.012, 0.050, 0.125], fog: [0.0014, 21, -64, 18], ambient: [0.24, 0.38, 0.58], below: [0.05, 0.12, 0.22], deep: [0.003, 0.016, 0.046], far: 800,
    decks: [
      { name: 'Methane ice clouds', base: 8, top: 27, cover: 0.30, dense: 1.2, stretch: 4.6, systems: 420, contrast: 2.9, bands: 0.20, size: 54, curl: 0.46, drift: 0.34, shade: 0.5, light: [0.96, 0.98, 1.0], dark: [0.84, 0.91, 0.98] },
      { name: 'Hydrogen sulphide clouds', base: -58, top: -26, cover: 0.70, dense: 1.3, stretch: 2.8, systems: 430, contrast: 1.9, bands: 0.10, size: 76, curl: 0.36, drift: 0.12, shade: 0.75, light: [0.30, 0.48, 0.70], dark: [0.15, 0.28, 0.48] }
    ]
  }
};

/** Pressure in bar and temperature in kelvin at a height in km. */
export function airAt(look, km) {
  const a = look.air, warm = a.t - a.lapse * km, k = Math.max(a.top, warm);
  if (warm >= a.top) return { bar: (warm / a.t) ** a.n, kelvin: k };
  // Above the cold level the temperature is steady, so pressure falls by the same factor every scale height.
  const z0 = (a.t - a.top) / a.lapse, height = a.top / (a.n * a.lapse);
  return { bar: (a.top / a.t) ** a.n * Math.exp(-(km - z0) / height), kelvin: k };
}
