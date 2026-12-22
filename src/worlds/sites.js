// What each landing site looks like: Sun, sky, air, ground colours, stones and what hangs in the sky.
// Colours are linear reflectances (0 to 1) or relative radiances. Distances are metres, angles degrees.
const D = Math.PI / 180;

const BASALT = { dark: [0.050, 0.046, 0.042], light: [0.13, 0.12, 0.11] };

export const SITES = {
  // ---------------------------------------------------------------- Moon
  taurus: {
    world: 'moon', recipe: 'taurus', seed: 17, dem: 'taurus', sun: [102, 23], sunlight: 10, sunColor: [1, 0.965, 0.915], ambient: [0.10, 0.10, 0.105], bounce: [0.26, 0.25, 0.235], exposure: 1.25,
    ground: {
      a: { tex: 'regolith', scale: 2.1, dark: [0.086, 0.081, 0.076], light: [0.215, 0.203, 0.188], bump: 0.85 }, b: { tex: 'rock', scale: 3.4, dark: [0.10, 0.096, 0.09], light: [0.27, 0.258, 0.24] }, c: { tex: 'regolith', scale: 1.7, dark: [0.16, 0.085, 0.045], light: [0.30, 0.17, 0.09] },
      micro: 1, pad: 16
    },
    rocks: { count: 16, slope: 2.5, tone: 0.6, dusty: 0.55, style: { cuts: 10, soft: 18, flat: 0.80, rough: 0.08 } }
  },
  jezero: {
    world: 'mars', recipe: 'jezero', seed: 5, dem: 'jezero', far: 40, sun: [262, 27], sunlight: 7.2, sunColor: [1, 0.86, 0.70], ambient: [0.62, 0.42, 0.27], bounce: [0.42, 0.23, 0.12], exposure: 0.92,
    sky: { zenith: [0.62, 0.42, 0.26], horizon: [1.42, 0.98, 0.62], low: [0.72, 0.44, 0.25], power: 3.2, glow: [1.9, 1.9, 2.0], glowPower: 90, halo: [1.10, 0.86, 0.62], haloPower: 7, discGain: 26 }, air: { density: 1 / 15000, height: 9000, most: 0.94 },
    ground: {
      a: { tex: 'gravel', scale: 2.2, dark: [0.170, 0.113, 0.076], light: [0.375, 0.272, 0.194], bump: 0.9 }, b: { tex: 'rock', scale: 3.2, dark: [0.105, 0.075, 0.055], light: [0.345, 0.250, 0.180] }, c: { tex: 'sand', scale: 1.6, dark: [0.080, 0.060, 0.047], light: [0.165, 0.122, 0.092], bump: 0.8 },
      micro: 0.8, pad: 18
    },
    rocks: { count: 34, slope: 2.35, dusty: 0.45, sink: 0.8, style: { cuts: 9, soft: 22, flat: 0.66, rough: 0.07 } }
  }
};

/** Everything a scene needs for one site, with facts from planets.json filled in. */
export function siteSetup(id, world) {
  const s = SITES[id], f = world.facts, au = f.au || 1; return { radius: f.radius, sunRadius: 0.2666 * D / au, ...s, id };
}

export { BASALT };
