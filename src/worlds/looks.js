// How each world looks from space. Atmosphere lengths are fractions of the planet's radius,
// scattering coefficients are per radius, so they come straight from published values
// (for example Earth's Rayleigh coefficient 5.8e-6 per metre x 6.371e6 m = 37).
import { saturnRings, uranusRings } from './rings.js';
import { phobosShape, deimosShape } from './shapes.js';

export const LOOKS = {
  sun: { avg: [1, 0.95, 0.85] },
  mercury: {
    maps: { map: 'mercury.webp', normal: 'mercury_n.jpg' },
    avg: [0.3, 0.28, 0.26],
    lunar: 0.85,
    relief: 1.0,
    gain: 1.05,
    sunE: 3.6
  },
  venus: {
    maps: { map: 'venus.webp' },
    alt: {
      map: 'venus_radar.webp',
      gain: 1.5,
      on: 'See through the clouds',
      off: 'Show the clouds',
      note: 'Radar waves pass straight through the clouds. The Magellan spacecraft mapped the ground this way. The colour is added.'
    },
    avg: [0.85, 0.78, 0.62],
    detail: false,
    sunE: 2.5,
    gain: 0.94,
    lunar: 0,
    atmosphere: {
      betaR: [2, 3, 4],
      hR: 0.0026,
      betaM: [60, 55, 44],
      betaMx: [61, 58, 50],
      hM: 0.0011,
      g: 0.72,
      top: 1.014,
      sun: 3.4
    }
  },
  earth: {
    maps: {
      map: 'earth.webp',
      normal: 'earth_n.jpg',
      night: 'earth_night.webp',
      water: 'earth_water.webp',
      clouds: 'earth_clouds.webp'
    },
    avg: [0.05, 0.09, 0.18],
    relief: 0.9,
    sunE: 3.1,
    gain: 1.0,
    atmosphere: {
      betaR: [36.97, 86.4, 210.9],
      hR: 0.001256,
      betaM: [25.5, 25.5, 25.5],
      betaMx: [28.3, 28.3, 28.3],
      hM: 0.000188,
      g: 0.78,
      betaA: [4.1, 8.6, 0.54],
      abs: [0.00392, 0.00235],
      top: 1.0157,
      sun: 3.9
    }
  },
  moon: {
    maps: { map: 'moon.webp', normal: 'moon_n.jpg' },
    avg: [0.24, 0.235, 0.225],
    lunar: 0.92,
    relief: 1.0,
    gain: 0.95,
    sunE: 3.6
  },
  mars: {
    maps: { map: 'mars.webp', normal: 'mars_n.jpg' },
    avg: [0.45, 0.24, 0.13],
    lunar: 0.25,
    relief: 0.62,
    gain: 1.05,
    sunE: 3.2,
    atmosphere: {
      betaR: [0.5, 1.1, 2.4],
      hR: 0.0034,
      betaM: [13, 11.6, 9.4],
      betaMx: [14, 13.6, 13],
      hM: 0.0031,
      g: 0.68,
      top: 1.024,
      sun: 3.4
    }
  },
  phobos: {
    maps: { map: 'phobos.webp' },
    avg: [0.13, 0.115, 0.105],
    lunar: 0.8,
    gain: 0.72,
    relief: 1,
    shape: phobosShape,
    sunE: 3.6
  },
  deimos: { maps: { map: 'deimos.webp' }, avg: [0.16, 0.14, 0.12], lunar: 0.8, gain: 0.74, shape: deimosShape, sunE: 3.6 },
  jupiter: {
    maps: { map: 'jupiter.webp' },
    avg: [0.58, 0.5, 0.42],
    gas: true,
    oblate: 0.9351,
    detail: false,
    edge: 0.72,
    gain: 1.06,
    sunE: 2.75,
    atmosphere: {
      betaR: [1.2, 2.2, 3.8],
      hR: 0.0012,
      betaM: [9, 8, 6],
      betaMx: [9, 9, 8.4],
      hM: 0.001,
      g: 0.6,
      top: 1.01,
      sun: 3.2
    }
  },
  io: { maps: { map: 'io.webp', normal: 'io_n.jpg' }, avg: [0.66, 0.56, 0.3], lunar: 0.45, relief: 0.8, gain: 1.0, sunE: 3.3 },
  europa: {
    maps: { map: 'europa.webp', normal: 'europa_n.jpg' },
    avg: [0.72, 0.66, 0.56],
    lunar: 0.35,
    relief: 0.75,
    gain: 0.98,
    sunE: 3.1
  },
  ganymede: {
    maps: { map: 'ganymede.webp', normal: 'ganymede_n.jpg' },
    avg: [0.36, 0.33, 0.29],
    lunar: 0.6,
    relief: 0.9,
    gain: 1.05,
    sunE: 3.4
  },
  callisto: {
    maps: { map: 'callisto.webp', normal: 'callisto_n.jpg' },
    avg: [0.17, 0.145, 0.12],
    lunar: 0.75,
    relief: 1.0,
    gain: 1.1,
    sunE: 3.6
  },
  saturn: {
    maps: { map: 'saturn.webp' },
    avg: [0.72, 0.62, 0.42],
    gas: true,
    oblate: 0.902,
    detail: false,
    edge: 0.75,
    gain: 1.0,
    sunE: 2.75,
    ring: { range: [1.105, 2.34], texture: saturnRings, gain: 0.62 },
    atmosphere: {
      betaR: [1.2, 1.8, 2.6],
      hR: 0.0014,
      betaM: [11, 9.6, 6.6],
      betaMx: [11, 10.6, 9],
      hM: 0.0014,
      g: 0.6,
      top: 1.012,
      sun: 3.2
    }
  },
  titan: {
    maps: { map: 'titan.webp' },
    alt: {
      map: 'titan_ir.webp',
      gain: 1.5,
      on: 'See through the haze',
      off: 'Show the haze',
      note: 'Infrared light slips through the haze. Cassini’s camera saw bright icy highlands and dark dunes.'
    },
    avg: [0.66, 0.42, 0.16],
    detail: false,
    sunE: 2.7,
    gain: 0.95,
    lunar: 0,
    atmosphere: {
      betaR: [0.1, 0.2, 0.55],
      hR: 0.022,
      betaM: [13, 7.6, 2.5],
      betaMx: [13.6, 10.4, 7.6],
      hM: 0.0135,
      g: 0.55,
      top: 1.125,
      sun: 3.4,
      layers: 0.1,
      steps: 22
    }
  },
  enceladus: {
    maps: { map: 'enceladus.webp', normal: 'enceladus_n.jpg' },
    avg: [0.88, 0.9, 0.92],
    lunar: 0.15,
    relief: 0.42,
    gain: 0.9,
    sunE: 2.9
  },
  uranus: {
    maps: { map: 'uranus.webp' },
    avg: [0.5, 0.71, 0.75],
    gas: true,
    oblate: 0.977,
    detail: false,
    edge: 0.7,
    sunE: 2.6,
    ring: { range: [1.62, 2.02], texture: uranusRings, gain: 0.5, shadow: false },
    atmosphere: { betaR: [2.5, 9, 13], hR: 0.003, betaM: [5, 7, 8], betaMx: [6, 7, 8], hM: 0.002, g: 0.5, top: 1.016, sun: 3.2 }
  },
  titania: {
    maps: { map: 'titania.webp', normal: 'titania_n.jpg' },
    avg: [0.35, 0.325, 0.31],
    lunar: 0.55,
    relief: 1,
    gain: 1.0,
    sunE: 3.5
  },
  miranda: {
    maps: { map: 'miranda.webp', normal: 'miranda_n.jpg' },
    avg: [0.38, 0.375, 0.37],
    lunar: 0.5,
    relief: 1,
    gain: 1.0,
    sunE: 3.5
  },
  neptune: {
    maps: { map: 'neptune.webp' },
    avg: [0.34, 0.55, 0.72],
    gas: true,
    oblate: 0.983,
    detail: false,
    edge: 0.72,
    sunE: 2.6,
    atmosphere: { betaR: [2.5, 8, 16], hR: 0.003, betaM: [4, 6, 8], betaMx: [6, 7, 8], hM: 0.002, g: 0.5, top: 1.016, sun: 3.2 }
  },
  triton: {
    maps: { map: 'triton.webp', normal: 'triton_n.jpg' },
    avg: [0.66, 0.6, 0.57],
    lunar: 0.3,
    relief: 0.8,
    gain: 0.95,
    sunE: 3.0,
    atmosphere: {
      betaR: [0.04, 0.07, 0.13],
      hR: 0.009,
      betaM: [0.1, 0.11, 0.13],
      hM: 0.006,
      g: 0.74,
      top: 1.05,
      sun: 3.6,
      layers: 0.4
    }
  },
  pluto: {
    maps: { map: 'pluto.webp', normal: 'pluto_n.jpg' },
    avg: [0.55, 0.45, 0.35],
    lunar: 0.35,
    relief: 0.95,
    gain: 1.0,
    sunE: 3.1,
    atmosphere: {
      betaR: [0.014, 0.032, 0.07],
      hR: 0.036,
      betaM: [0.17, 0.25, 0.37],
      hM: 0.026,
      g: 0.8,
      top: 1.17,
      sun: 3.6,
      layers: 0.9,
      steps: 18
    }
  },
  charon: {
    maps: { map: 'charon.webp', normal: 'charon_n.jpg' },
    avg: [0.36, 0.345, 0.33],
    lunar: 0.5,
    relief: 0.95,
    gain: 1.0,
    sunE: 3.4
  }
};
