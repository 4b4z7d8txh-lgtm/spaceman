// What each landing site looks like: Sun, sky, air, ground colours, stones, hardware and what hangs in the sky.
// Colours are linear reflectances (0 to 1) or relative radiances. Distances are metres, angles degrees.
// Positions are [east, north] of the ship. `look` is the first view, `approach` the heading of the landing run.
const D = Math.PI / 180;

export const SITES = {
  // ---------------------------------------------------------------- Moon
  taurus: {
    world: 'moon', recipe: 'taurus', seed: 17, dem: 'taurus', sun: [102, 23], sunlight: 10, sunColor: [1, 0.965, 0.915], ambient: [0.10, 0.10, 0.105], bounce: [0.26, 0.25, 0.235], exposure: 1.25, look: 312, approach: 226, step: 'dust', temp: 70,
    sees: [{ id: 'earth', at: [240, 53.8], size: 1.9, lon: 25 }],
    ground: {
      a: { tex: 'regolith', scale: 2.1, dark: [0.122, 0.115, 0.107], light: [0.182, 0.172, 0.160], bump: 0.55 }, b: { tex: 'rock', scale: 3.4, dark: [0.10, 0.096, 0.09], light: [0.27, 0.258, 0.24] }, c: { tex: 'regolith', scale: 1.7, dark: [0.16, 0.085, 0.045], light: [0.30, 0.17, 0.09] },
      micro: 1, microShade: 0.62, pad: 16
    },
    rocks: { count: 16, slope: 2.5, tone: 0.6, dusty: 0.55, style: { cuts: 10, soft: 18, flat: 0.80, rough: 0.08 } },
    props: [{ name: 'flag', at: [-196, 153], turn: 200 }],
    tracks: [{ kind: 'tyre', width: 0.34, gauge: 1.83, path: [[-84, 93], [-104, 101], [-138, 118], [-168, 124], [-194, 128], [-212, 118], [-236, 122], [-300, 150], [-384, 166]] }, { kind: 'tyre', width: 0.34, gauge: 1.83, path: [[-80, 91], [-62, 80], [-20, 76], [40, 96], [120, 140], [240, 170]] }]
  },
  tranquility: {
    world: 'moon', recipe: 'tranquility', seed: 11, dem: 'tranquility', sun: [88, 15], sunlight: 10, sunColor: [1, 0.96, 0.905], ambient: [0.095, 0.095, 0.10], bounce: [0.20, 0.19, 0.18], exposure: 1.5, look: 322, approach: 272, step: 'dust', temp: 25,
    sees: [{ id: 'earth', at: [268.5, 66.5], size: 1.9, lon: -130 }],
    ground: {
      a: { tex: 'regolith', scale: 2.0, dark: [0.090, 0.085, 0.079], light: [0.138, 0.130, 0.120], bump: 0.55 }, b: { tex: 'rock', scale: 3.0, dark: [0.075, 0.071, 0.067], light: [0.215, 0.205, 0.19] }, c: { tex: 'regolith', scale: 1.7, dark: [0.09, 0.085, 0.08], light: [0.20, 0.19, 0.175] },
      micro: 0.9, microShade: 0.6, pad: 16
    },
    rocks: { count: 7, slope: 2.6, tone: 0.8, dusty: 0.5, style: { cuts: 10, soft: 18, flat: 0.72, rough: 0.08 } },
    props: [{ name: 'flag', at: [-78, 98], turn: 60, options: { fallen: true } }]
  },
  // ---------------------------------------------------------------- Mars
  jezero: {
    world: 'mars', recipe: 'jezero', seed: 5, dem: 'jezero', far: 40, sun: [262, 27], sunlight: 7.2, sunColor: [1, 0.86, 0.70], ambient: [0.62, 0.42, 0.27], bounce: [0.42, 0.23, 0.12], exposure: 0.92, look: 342, approach: 30, step: 'sand', temp: -45, wind: [0.35, 'thin'], entry: 0.75,
    sky: { zenith: [0.62, 0.42, 0.26], horizon: [1.42, 0.98, 0.62], low: [0.72, 0.44, 0.25], power: 3.2, glow: [1.9, 1.9, 2.0], glowPower: 90, halo: [1.10, 0.86, 0.62], haloPower: 7, discGain: 26 }, air: { density: 1 / 15000, height: 9000, most: 0.94 },
    ground: {
      a: { tex: 'gravel', scale: 2.2, dark: [0.170, 0.113, 0.076], light: [0.375, 0.272, 0.194], bump: 0.9 }, b: { tex: 'rock', scale: 3.2, dark: [0.105, 0.075, 0.055], light: [0.345, 0.250, 0.180] }, c: { tex: 'sand', scale: 1.6, dark: [0.080, 0.060, 0.047], light: [0.165, 0.122, 0.092], bump: 0.8 },
      micro: 0.8, pad: 18
    },
    rocks: { count: 34, slope: 2.35, dusty: 0.45, sink: 0.8, style: { cuts: 9, soft: 22, flat: 0.66, rough: 0.07 } },
    tracks: [{ kind: 'cleat', width: 0.48, gauge: 2.3, depth: 0.8, path: [[70, -60], [40, -18], [22, 10], [-4, 34], [-34, 46], [-58, 70], [-70, 110], [-60, 160]] }],
    fx: [{ kind: 'devils', count: 2, range: [330, 620], height: 85 }]
  },
  olympus: {
    world: 'mars', recipe: 'olympus', seed: 23, far: 64, sun: [236, 24], sunlight: 7.6, sunColor: [1, 0.93, 0.82], ambient: [0.20, 0.15, 0.12], bounce: [0.30, 0.17, 0.10], exposure: 1.12, look: 150, approach: 118, step: 'rock', temp: -75, wind: [0.12, 'thin'], entry: 0.45,
    sky: { zenith: [0.070, 0.055, 0.050], horizon: [0.62, 0.44, 0.31], low: [0.66, 0.44, 0.28], power: 6.5, glow: [1.2, 1.25, 1.4], glowPower: 120, halo: [0.45, 0.37, 0.30], haloPower: 8, discGain: 34 }, air: { density: 1 / 46000, height: 11000, most: 0.9, base: -2400 },
    ground: {
      a: { tex: 'gravel', scale: 2.4, dark: [0.185, 0.115, 0.072], light: [0.40, 0.275, 0.185], bump: 0.9 }, b: { tex: 'lava', scale: 5.0, dark: [0.075, 0.052, 0.040], light: [0.235, 0.160, 0.112] }, c: { tex: 'sand', scale: 1.7, dark: [0.26, 0.165, 0.105], light: [0.48, 0.34, 0.235], bump: 0.7 },
      micro: 0.7, pad: 18
    },
    rocks: { count: 24, slope: 2.4, dusty: 0.6, sink: 0.6, style: { cuts: 8, soft: 14, flat: 0.72, rough: 0.12 } }
  }
};

/** Everything a scene needs for one site, with facts from planets.json filled in. */
export function siteSetup(id, world) {
  const s = SITES[id], f = world.facts, au = f.au || 1; return { radius: f.radius, sunRadius: 0.2666 * D / au, ...s, id };
}
