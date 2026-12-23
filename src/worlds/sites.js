// What each landing site looks like: Sun, sky, air, ground colours, stones, hardware and what hangs in the sky.
// Colours are linear reflectances (0 to 1) or relative radiances. Distances are metres, angles degrees.
// Positions are [east, north] of the ship. `look` is the first view, `approach` the heading of the landing run.
const D = Math.PI / 180;

export const SITES = {
  // ---------------------------------------------------------------- Moon
  taurus: {
    world: 'moon',
    recipe: 'taurus',
    seed: 17,
    dem: 'taurus',
    sun: [102, 23],
    sunlight: 10,
    sunColor: [1, 0.965, 0.915],
    ambient: [0.1, 0.1, 0.105],
    bounce: [0.26, 0.25, 0.235],
    exposure: 1.25,
    look: 312,
    approach: 226,
    step: 'dust',
    temp: 70,
    sees: [{ id: 'earth', at: [240, 53.8], size: 1.9, lon: 25 }],
    ground: {
      a: { tex: 'regolith', scale: 2.1, dark: [0.122, 0.115, 0.107], light: [0.182, 0.172, 0.16], bump: 0.55 },
      b: { tex: 'rock', scale: 3.4, dark: [0.1, 0.096, 0.09], light: [0.27, 0.258, 0.24] },
      c: { tex: 'regolith', scale: 1.7, dark: [0.16, 0.085, 0.045], light: [0.3, 0.17, 0.09] },
      micro: 1,
      microShade: 0.62,
      pad: 16
    },
    rocks: { count: 16, slope: 2.5, tone: 0.6, dusty: 0.55, style: { cuts: 10, soft: 18, flat: 0.8, rough: 0.08 } },
    props: [{ name: 'flag', at: [-196, 153], turn: 200 }],
    tracks: [
      {
        kind: 'tyre',
        width: 0.34,
        gauge: 1.83,
        path: [
          [-84, 93],
          [-104, 101],
          [-138, 118],
          [-168, 124],
          [-194, 128],
          [-212, 118],
          [-236, 122],
          [-300, 150],
          [-384, 166]
        ]
      },
      {
        kind: 'tyre',
        width: 0.34,
        gauge: 1.83,
        path: [
          [-80, 91],
          [-62, 80],
          [-20, 76],
          [40, 96],
          [120, 140],
          [240, 170]
        ]
      }
    ]
  },
  tranquility: {
    world: 'moon',
    recipe: 'tranquility',
    seed: 11,
    dem: 'tranquility',
    sun: [88, 15],
    sunlight: 10,
    sunColor: [1, 0.96, 0.905],
    ambient: [0.095, 0.095, 0.1],
    bounce: [0.2, 0.19, 0.18],
    exposure: 1.5,
    look: 322,
    approach: 272,
    step: 'dust',
    temp: 25,
    sees: [{ id: 'earth', at: [268.5, 66.5], size: 1.9, lon: -130 }],
    ground: {
      a: { tex: 'regolith', scale: 2.0, dark: [0.09, 0.085, 0.079], light: [0.138, 0.13, 0.12], bump: 0.55 },
      b: { tex: 'rock', scale: 3.0, dark: [0.075, 0.071, 0.067], light: [0.215, 0.205, 0.19] },
      c: { tex: 'regolith', scale: 1.7, dark: [0.09, 0.085, 0.08], light: [0.2, 0.19, 0.175] },
      micro: 0.9,
      microShade: 0.6,
      pad: 16
    },
    rocks: { count: 7, slope: 2.6, tone: 0.8, dusty: 0.5, style: { cuts: 10, soft: 18, flat: 0.72, rough: 0.08 } },
    props: [{ name: 'flag', at: [-78, 98], turn: 60, options: { fallen: true } }]
  },
  // ---------------------------------------------------------------- Mars
  jezero: {
    world: 'mars',
    recipe: 'jezero',
    seed: 5,
    dem: 'jezero',
    far: 40,
    sun: [262, 27],
    sunlight: 7.2,
    sunColor: [1, 0.86, 0.7],
    ambient: [0.62, 0.42, 0.27],
    bounce: [0.42, 0.23, 0.12],
    exposure: 0.92,
    look: 342,
    approach: 30,
    step: 'sand',
    temp: -45,
    wind: [0.35, 'thin'],
    entry: 0.75,
    sky: {
      zenith: [0.62, 0.42, 0.26],
      horizon: [1.42, 0.98, 0.62],
      low: [0.72, 0.44, 0.25],
      power: 3.2,
      glow: [1.9, 1.9, 2.0],
      glowPower: 90,
      halo: [1.1, 0.86, 0.62],
      haloPower: 7,
      discGain: 26
    },
    air: { density: 1 / 15000, height: 9000, most: 0.94 },
    ground: {
      a: { tex: 'gravel', scale: 2.2, dark: [0.17, 0.113, 0.076], light: [0.375, 0.272, 0.194], bump: 0.9 },
      b: { tex: 'rock', scale: 3.2, dark: [0.105, 0.075, 0.055], light: [0.345, 0.25, 0.18] },
      c: { tex: 'sand', scale: 1.6, dark: [0.08, 0.06, 0.047], light: [0.165, 0.122, 0.092], bump: 0.8 },
      micro: 0.8,
      pad: 18
    },
    rocks: { count: 34, slope: 2.35, dusty: 0.45, sink: 0.8, style: { cuts: 9, soft: 22, flat: 0.66, rough: 0.07 } },
    tracks: [
      {
        kind: 'cleat',
        width: 0.48,
        gauge: 2.3,
        depth: 0.8,
        path: [
          [70, -60],
          [40, -18],
          [22, 10],
          [-4, 34],
          [-34, 46],
          [-58, 70],
          [-70, 110],
          [-60, 160]
        ]
      }
    ],
    fx: [{ kind: 'devils', count: 3, range: [230, 560], height: 130, wind: 82 }]
  },
  olympus: {
    world: 'mars',
    recipe: 'olympus',
    seed: 23,
    far: 64,
    sun: [236, 24],
    sunlight: 7.6,
    sunColor: [1, 0.93, 0.82],
    ambient: [0.2, 0.15, 0.12],
    bounce: [0.3, 0.17, 0.1],
    exposure: 1.12,
    look: 150,
    approach: 118,
    step: 'rock',
    temp: -75,
    pressure: 72, // the summit stands above most of the air
    wind: [0.12, 'thin'],
    entry: 0.45,
    sky: {
      zenith: [0.07, 0.055, 0.05],
      horizon: [0.62, 0.44, 0.31],
      low: [0.66, 0.44, 0.28],
      power: 6.5,
      glow: [1.2, 1.25, 1.4],
      glowPower: 120,
      halo: [0.45, 0.37, 0.3],
      haloPower: 8,
      discGain: 34
    },
    air: { density: 1 / 46000, height: 11000, most: 0.9, base: -2400 },
    ground: {
      a: { tex: 'gravel', scale: 2.4, dark: [0.185, 0.115, 0.072], light: [0.4, 0.275, 0.185], bump: 0.9 },
      b: { tex: 'lava', scale: 5.0, dark: [0.075, 0.052, 0.04], light: [0.235, 0.16, 0.112] },
      c: { tex: 'sand', scale: 1.7, dark: [0.26, 0.165, 0.105], light: [0.48, 0.34, 0.235], bump: 0.7 },
      micro: 0.7,
      pad: 18
    },
    rocks: { count: 24, slope: 2.4, dusty: 0.6, sink: 0.6, style: { cuts: 8, soft: 14, flat: 0.72, rough: 0.12 } }
  },
  stickney: {
    world: 'phobos',
    recipe: 'stickney',
    seed: 31,
    far: 16,
    sun: [206, 31],
    sunlight: 10,
    sunColor: [1, 0.965, 0.915],
    ambient: [0.115, 0.1, 0.088],
    bounce: [0.17, 0.145, 0.125],
    exposure: 1.7,
    look: 92,
    approach: 60,
    step: 'dust',
    temp: -40,
    mood: 'landing',
    sees: [{ id: 'mars', at: [92, 45], size: 42.4, lon: -70, pole: [2, 2] }],
    ground: {
      a: { tex: 'regolith', scale: 2.3, dark: [0.062, 0.052, 0.044], light: [0.112, 0.097, 0.083], bump: 0.65 },
      b: { tex: 'rock', scale: 3.4, dark: [0.06, 0.051, 0.044], light: [0.175, 0.153, 0.133] },
      c: { tex: 'regolith', scale: 1.8, dark: [0.1, 0.09, 0.08], light: [0.17, 0.155, 0.14] },
      micro: 1,
      microShade: 0.7,
      pad: 14
    },
    rocks: { count: 12, slope: 2.5, tone: 0.8, dusty: 0.5, style: { cuts: 11, soft: 16, flat: 0.85, rough: 0.1 } }
  },
  swift: {
    world: 'deimos',
    recipe: 'swift',
    seed: 37,
    far: 16,
    sun: [326, 15],
    sunlight: 10,
    sunColor: [1, 0.965, 0.915],
    ambient: [0.105, 0.095, 0.082],
    bounce: [0.15, 0.13, 0.11],
    exposure: 1.55,
    look: 250,
    approach: 210,
    step: 'dust',
    temp: -40,
    mood: 'landing',
    sees: [{ id: 'mars', at: [172, 77], size: 16.6, lon: 20 }],
    ground: {
      a: { tex: 'regolith', scale: 2.8, dark: [0.075, 0.064, 0.053], light: [0.15, 0.13, 0.107], bump: 0.42 },
      b: { tex: 'rock', scale: 3.4, dark: [0.075, 0.064, 0.054], light: [0.19, 0.165, 0.14] },
      c: { tex: 'regolith', scale: 1.8, dark: [0.12, 0.105, 0.09], light: [0.19, 0.17, 0.145] },
      micro: 0.55,
      microShade: 0.42,
      pad: 16
    },
    rocks: { count: 5, slope: 2.4, tone: 0.8, dusty: 0.75, sink: 0.7, style: { cuts: 9, soft: 14, flat: 0.8, rough: 0.09 } }
  },
  // ---------------------------------------------------------------- Mercury, Venus, Earth
  caloris: {
    world: 'mercury',
    recipe: 'caloris',
    seed: 41,
    sun: [112, 21],
    sunlight: 11,
    sunColor: [1, 0.975, 0.935],
    ambient: [0.105, 0.1, 0.096],
    bounce: [0.24, 0.215, 0.19],
    exposure: 1.02,
    look: 318,
    approach: 20,
    step: 'dust',
    temp: 330,
    ground: {
      a: { tex: 'regolith', scale: 2.1, dark: [0.118, 0.103, 0.088], light: [0.205, 0.182, 0.156], bump: 0.6 },
      b: { tex: 'rock', scale: 3.4, dark: [0.092, 0.082, 0.072], light: [0.275, 0.25, 0.22] },
      c: { tex: 'frost', scale: 2.6, dark: [0.195, 0.2, 0.203], light: [0.325, 0.335, 0.342], bump: 0.55 },
      micro: 1,
      microShade: 0.7,
      pad: 16
    },
    rocks: { count: 14, slope: 2.5, tone: 0.6, dusty: 0.45, style: { cuts: 10, soft: 18, flat: 0.78, rough: 0.09 } }
  },
  phoebe: {
    world: 'venus',
    recipe: 'phoebe',
    seed: 43,
    sun: [215, 52],
    sunlight: 1.5,
    sunColor: [1, 0.66, 0.32],
    ambient: [1.1, 0.66, 0.29],
    bounce: [0.34, 0.18, 0.075],
    exposure: 0.92,
    lunar: 0,
    look: 40,
    approach: 210,
    step: 'rock',
    temp: 464,
    wind: [0.22, 'dense'],
    entry: 0.6,
    flare: 0,
    bloom: 0.05,
    suit: 0.8,
    sky: {
      zenith: [1.02, 0.6, 0.225],
      horizon: [1.3, 0.7, 0.255],
      low: [0.75, 0.37, 0.125],
      power: 2.2,
      glow: [0, 0, 0],
      halo: [0.52, 0.3, 0.12],
      haloPower: 2.2,
      disc: false,
      wisps: [0.35, 0.5, 0.5, 0.42],
      wispColor: [0.86, 0.47, 0.165]
    },
    air: { density: 1 / 4200, height: 15900, most: 0.985 },
    ground: {
      a: { tex: 'gravel', scale: 2.0, dark: [0.06, 0.05, 0.043], light: [0.135, 0.116, 0.1], bump: 0.9 },
      b: { tex: 'rock', scale: 3.6, dark: [0.072, 0.062, 0.054], light: [0.245, 0.215, 0.185], bump: 1.1 },
      c: { tex: 'sand', scale: 1.8, dark: [0.05, 0.043, 0.038], light: [0.11, 0.097, 0.085] },
      micro: 1,
      pad: 10
    },
    rocks: { count: 20, slope: 2.55, dusty: 0.2, sink: 0.6, style: { cuts: 9, soft: 24, flat: 0.34, rough: 0.05 } }
  },
  namib: {
    world: 'earth',
    recipe: 'namib',
    seed: 47,
    sun: [276, 17],
    sunlight: 8.6,
    sunColor: [1, 0.8, 0.56],
    ambient: [0.4, 0.43, 0.5],
    bounce: [0.52, 0.31, 0.16],
    exposure: 0.84,
    look: 62,
    approach: 12,
    step: 'sand',
    temp: 19,
    wind: [0.45, 'sea'],
    entry: 1,
    sea: 0,
    dust: 1,
    dustColor: [0.66, 0.42, 0.24],
    seaNote: 'The Atlantic is very cold here. Your boots stay on the beach.',
    sky: {
      zenith: [0.145, 0.285, 0.56],
      horizon: [0.98, 0.8, 0.62],
      low: [0.62, 0.5, 0.4],
      power: 5.2,
      glow: [2.4, 1.9, 1.3],
      glowPower: 160,
      halo: [0.75, 0.47, 0.25],
      haloPower: 8,
      discGain: 30,
      wisps: [0.42, 0.55, 0.22, 0.5],
      wispColor: [1.02, 0.84, 0.7],
      bank: [0.85, -1, 0.0, 0],
      bankColor: [0.92, 0.74, 0.58]
    },
    air: { density: 1 / 26000, height: 900, most: 0.93 },
    ground: {
      a: { tex: 'sand', scale: 1.7, dark: [0.4, 0.185, 0.08], light: [0.68, 0.395, 0.205], bump: 0.75 },
      b: { tex: 'rock', scale: 3, dark: [0.2, 0.15, 0.12], light: [0.4, 0.33, 0.27] },
      c: {
        tex: 'sand',
        scale: 1.9,
        dark: [0.115, 0.08, 0.056],
        light: [0.215, 0.158, 0.112],
        bump: 0.35,
        gloss: 0.75,
        rough: 0.34
      },
      micro: 1,
      pad: 22
    },
    fx: [
      {
        kind: 'liquid',
        fluid: 'sea',
        deep: [0.01, 0.036, 0.048],
        shallow: [0.105, 0.135, 0.115],
        foam: [0.86, 0.85, 0.82],
        murk: 0.75,
        height: 0.85,
        rough: 0.12,
        speed: 1.1,
        angle: 20,
        surf: [1, 0.036, 34, 2.4]
      },
      {
        kind: 'drift',
        from: 235,
        speed: 8,
        rate: 9,
        size: [0.7, 4.2],
        alpha: 0.075,
        high: 0.18,
        reach: 40,
        tone: [0.86, 0.56, 0.33]
      }
    ]
  },
  // ---------------------------------------------------------------- moons of Jupiter
  loki: {
    world: 'io',
    recipe: 'loki',
    seed: 53,
    far: 40,
    sun: [118, 24],
    sunlight: 10,
    sunColor: [1, 0.965, 0.9],
    ambient: [0.16, 0.14, 0.095],
    bounce: [0.5, 0.4, 0.17],
    exposure: 0.74,
    look: 318,
    approach: 70,
    step: 'frost',
    temp: -143,
    sea: 0,
    dustColor: [0.7, 0.62, 0.34],
    bloom: 0.075,
    seaNote: 'Too hot to go any closer.',
    sees: [{ id: 'jupiter', at: [257, 38], size: 19.4, lon: 51 }],
    ground: {
      a: { tex: 'frost', scale: 2.4, dark: [0.46, 0.265, 0.085], light: [0.8, 0.665, 0.315], bump: 0.7 },
      b: { tex: 'lava', scale: 4.4, dark: [0.012, 0.011, 0.011], light: [0.085, 0.07, 0.054] },
      c: { tex: 'frost', scale: 2.2, dark: [0.66, 0.6, 0.46], light: [0.9, 0.87, 0.76], bump: 0.6 },
      micro: 0.75,
      pad: 14,
      emit: [22, 3.6, 0.3]
    },
    rocks: { count: 12, slope: 2.4, dusty: 0.6, sink: 0.7, style: { cuts: 9, soft: 14, flat: 0.75, rough: 0.12 } },
    fx: [
      { kind: 'liquid', fluid: 'lava', deep: [0.013, 0.012, 0.012], shallow: [0.055, 0.047, 0.042] },
      { kind: 'fountain', az: 338, tall: 17, wide: 44, low: 2, tone: [0.7, 0.84, 1.0], gain: 0.3 }
    ]
  },
  conamara: {
    world: 'europa',
    recipe: 'conamara',
    seed: 59,
    sun: [122, 22],
    sunlight: 10,
    sunColor: [1, 0.97, 0.93],
    ambient: [0.14, 0.15, 0.17],
    bounce: [0.36, 0.38, 0.41],
    exposure: 0.66,
    look: 268,
    approach: 250,
    step: 'ice',
    temp: -170,
    dustColor: [0.8, 0.82, 0.85],
    sees: [{ id: 'jupiter', at: [270.5, 2.9], size: 11.9, lon: 87 }],
    ground: {
      a: { tex: 'frost', scale: 2.4, dark: [0.52, 0.545, 0.57], light: [0.8, 0.815, 0.83], bump: 0.6 },
      b: { tex: 'ice', scale: 5.5, dark: [0.3, 0.42, 0.5], light: [0.78, 0.85, 0.89], gloss: 0.5, rough: 0.3, bump: 0.7 },
      c: { tex: 'frost', scale: 2.0, dark: [0.205, 0.125, 0.082], light: [0.43, 0.315, 0.235], bump: 0.7 },
      micro: 0.8,
      pad: 12
    },
    rocks: { count: 22, slope: 2.45, tone: 1.1, dusty: 0.35, style: { cuts: 11, soft: 26, flat: 0.8, rough: 0.05 } }
  },
  uruk: {
    world: 'ganymede',
    recipe: 'uruk',
    seed: 61,
    sun: [208, 18],
    sunlight: 10,
    sunColor: [1, 0.97, 0.93],
    ambient: [0.12, 0.122, 0.128],
    bounce: [0.27, 0.262, 0.255],
    exposure: 0.88,
    look: 122,
    approach: 95,
    step: 'ice',
    temp: -150,
    dustColor: [0.5, 0.49, 0.47],
    ground: {
      a: { tex: 'regolith', scale: 2.3, dark: [0.34, 0.325, 0.31], light: [0.135, 0.118, 0.1], bump: 0.6 },
      b: { tex: 'ice', scale: 5, dark: [0.22, 0.225, 0.23], light: [0.6, 0.61, 0.62], gloss: 0.25, rough: 0.4, bump: 0.7 },
      c: { tex: 'frost', scale: 2.2, dark: [0.52, 0.535, 0.55], light: [0.78, 0.79, 0.8], bump: 0.6 },
      micro: 0.85,
      pad: 14
    },
    rocks: { count: 16, slope: 2.45, tone: 0.9, dusty: 0.5, style: { cuts: 10, soft: 20, flat: 0.78, rough: 0.07 } }
  },
  valhalla: {
    world: 'callisto',
    recipe: 'valhalla',
    seed: 67,
    sun: [252, 20],
    sunlight: 10,
    sunColor: [1, 0.97, 0.93],
    ambient: [0.1, 0.1, 0.1],
    bounce: [0.17, 0.155, 0.14],
    exposure: 1.26,
    look: 100,
    approach: 160,
    step: 'dust',
    temp: -139,
    dustColor: [0.2, 0.18, 0.155],
    sees: [{ id: 'jupiter', at: [102, 32.5], size: 4.35, lon: -56 }],
    ground: {
      a: { tex: 'regolith', scale: 2.2, dark: [0.08, 0.068, 0.056], light: [0.158, 0.138, 0.117], bump: 0.55 },
      b: { tex: 'rock', scale: 3.6, dark: [0.11, 0.1, 0.09], light: [0.33, 0.315, 0.295] },
      c: { tex: 'frost', scale: 2.0, dark: [0.5, 0.51, 0.52], light: [0.7, 0.71, 0.72], bump: 0.7 },
      micro: 0.8,
      microShade: 0.6,
      pad: 16
    },
    rocks: { count: 9, slope: 2.5, tone: 1.2, dusty: 0.6, style: { cuts: 9, soft: 14, flat: 0.8, rough: 0.09 } }
  },
  // ---------------------------------------------------------------- moons of Saturn
  ligeia: {
    world: 'titan',
    recipe: 'ligeia',
    seed: 71,
    sun: [205, 24],
    sunlight: 0.85,
    sunColor: [1, 0.6, 0.24],
    ambient: [0.72, 0.45, 0.195],
    bounce: [0.15, 0.088, 0.036],
    exposure: 1.08,
    lunar: 0,
    look: 352,
    approach: 330,
    step: 'sand',
    temp: -179,
    wind: [0.25, 'dense'],
    entry: 0.7,
    flare: 0,
    sea: 0,
    dust: 0.6,
    dustColor: [0.26, 0.17, 0.09],
    suit: 0.8,
    bloom: 0.05,
    seaNote: 'Liquid methane, 179 degrees below zero. Your boots stay on the shore.',
    sky: {
      zenith: [0.6, 0.315, 0.09],
      horizon: [0.98, 0.555, 0.18],
      low: [0.5, 0.27, 0.085],
      power: 2.4,
      glow: [0, 0, 0],
      halo: [0.6, 0.33, 0.11],
      haloPower: 3.2,
      disc: false,
      wisps: [0.42, 0.45, 0.35, 0.4],
      wispColor: [0.5, 0.255, 0.07]
    },
    air: { density: 1 / 7800, height: 20000, most: 0.985 },
    ground: {
      a: { tex: 'gravel', scale: 1.9, dark: [0.1, 0.074, 0.049], light: [0.245, 0.188, 0.128], bump: 0.8 },
      b: { tex: 'ice', scale: 4.0, dark: [0.13, 0.096, 0.062], light: [0.4, 0.315, 0.225], bump: 0.8 },
      c: {
        tex: 'sand',
        scale: 1.7,
        dark: [0.032, 0.022, 0.014],
        light: [0.086, 0.062, 0.04],
        bump: 0.4,
        gloss: 0.8,
        rough: 0.32
      },
      micro: 0.8,
      pad: 12
    },
    rocks: {
      count: 13,
      slope: 2.75,
      dusty: 0.15,
      sink: 0.7,
      dark: [0.17, 0.125, 0.08],
      light: [0.47, 0.37, 0.265],
      style: { cuts: 6, soft: 8, flat: 0.66, rough: 0.05, round: 0.75 }
    },
    fx: [
      {
        kind: 'liquid',
        fluid: 'sea',
        deep: [0.014, 0.009, 0.004],
        shallow: [0.06, 0.04, 0.02],
        murk: 0.45,
        height: 0.055,
        rough: 0.05,
        speed: 0.3,
        angle: 80
      },
      {
        kind: 'fall',
        count: 460,
        box: [22, 12, 22],
        vel: [0.25, -1.6, 0.1],
        size: 0.006,
        stretch: 2.6,
        tone: [1.7, 1.2, 0.7],
        alpha: 0.55,
        sun: 0.3
      }
    ]
  },
  baghdad: {
    world: 'enceladus',
    recipe: 'baghdad',
    seed: 73,
    sun: [292, 17],
    sunlight: 10,
    sunColor: [1, 0.975, 0.94],
    ambient: [0.17, 0.185, 0.21],
    bounce: [0.46, 0.49, 0.53],
    exposure: 0.6,
    look: 6,
    approach: 40,
    step: 'frost',
    temp: -201,
    dustColor: [0.9, 0.94, 0.97],
    stars: 0.36,
    sees: [{ id: 'saturn', at: [35, 6.8], size: 29.3, lon: 35 }],
    ground: {
      a: { tex: 'frost', scale: 2.6, dark: [0.66, 0.7, 0.735], light: [0.875, 0.895, 0.91], bump: 0.55 },
      b: { tex: 'ice', scale: 5.0, dark: [0.32, 0.5, 0.58], light: [0.8, 0.88, 0.92], gloss: 0.5, rough: 0.3, bump: 0.7 },
      c: { tex: 'frost', scale: 2.2, dark: [0.34, 0.54, 0.62], light: [0.7, 0.83, 0.88], bump: 0.7 },
      micro: 0.9,
      pad: 14
    },
    rocks: { count: 20, slope: 2.4, tone: 1.1, dusty: 0.4, style: { cuts: 10, soft: 20, flat: 0.82, rough: 0.06 } },
    fx: [
      { kind: 'jets', from: -1500, to: 1700, count: 15, band: [-900, -120] },
      {
        kind: 'fall',
        count: 900,
        box: [24, 14, 24],
        vel: [0.03, -0.24, 0.02],
        size: 0.0055,
        stretch: 1,
        sway: 0.1,
        tone: [1.4, 1.4, 1.4],
        alpha: 0.8
      }
    ]
  },
  // ---------------------------------------------------------------- moons of Uranus and Neptune, Pluto and Charon
  messina: {
    world: 'titania',
    recipe: 'messina',
    seed: 79,
    far: 64,
    sun: [96, 21],
    sunlight: 10,
    sunColor: [1, 0.975, 0.945],
    ambient: [0.105, 0.105, 0.108],
    bounce: [0.23, 0.222, 0.215],
    exposure: 1.06,
    look: 28,
    approach: 60,
    step: 'ice',
    temp: -203,
    dustColor: [0.42, 0.4, 0.385],
    sees: [{ id: 'uranus', at: [40.6, 49.5], size: 6.7, lon: 25, pole: [60, 10] }],
    ground: {
      a: { tex: 'regolith', scale: 2.2, dark: [0.175, 0.16, 0.148], light: [0.335, 0.312, 0.292], bump: 0.55 },
      b: { tex: 'rock', scale: 4.0, dark: [0.19, 0.178, 0.168], light: [0.5, 0.48, 0.46] },
      c: { tex: 'frost', scale: 2.2, dark: [0.42, 0.41, 0.4], light: [0.66, 0.65, 0.64], bump: 0.6 },
      micro: 0.9,
      microShade: 0.7,
      pad: 16
    },
    rocks: { count: 15, slope: 2.5, tone: 0.9, dusty: 0.5, style: { cuts: 10, soft: 20, flat: 0.8, rough: 0.07 } }
  },
  verona: {
    world: 'miranda',
    recipe: 'verona',
    seed: 83,
    far: 64,
    sun: [212, 23],
    sunlight: 10,
    sunColor: [1, 0.975, 0.945],
    ambient: [0.115, 0.118, 0.125],
    bounce: [0.27, 0.268, 0.265],
    exposure: 0.96,
    look: 262,
    approach: 220,
    step: 'ice',
    temp: -213,
    dustColor: [0.5, 0.5, 0.5],
    sees: [{ id: 'uranus', at: [34.5, 68], size: 22.6, lon: 12, pole: [70, 5] }],
    ground: {
      a: { tex: 'regolith', scale: 2.2, dark: [0.235, 0.228, 0.222], light: [0.405, 0.398, 0.392], bump: 0.55 },
      b: { tex: 'ice', scale: 6.0, dark: [0.22, 0.235, 0.25], light: [0.62, 0.635, 0.65], bump: 0.9 },
      c: { tex: 'frost', scale: 2.4, dark: [0.58, 0.6, 0.62], light: [0.84, 0.85, 0.86], bump: 0.6 },
      micro: 0.9,
      microShade: 0.7,
      pad: 14
    },
    rocks: { count: 14, slope: 2.45, tone: 0.9, dusty: 0.45, style: { cuts: 11, soft: 24, flat: 0.8, rough: 0.06 } }
  },
  cap: {
    world: 'triton',
    recipe: 'cap',
    seed: 89,
    sun: [58, 17],
    sunlight: 10,
    sunColor: [1, 0.975, 0.945],
    ambient: [0.165, 0.155, 0.158],
    bounce: [0.42, 0.36, 0.34],
    exposure: 0.72,
    look: 20,
    approach: 30,
    step: 'frost',
    temp: -235,
    dustColor: [0.84, 0.75, 0.71],
    sky: {
      zenith: [0, 0, 0],
      horizon: [0.018, 0.02, 0.026],
      low: [0.018, 0.02, 0.026],
      power: 26,
      halo: [0.02, 0.02, 0.024],
      haloPower: 10
    },
    sees: [{ id: 'neptune', at: [0, 40], size: 8, lon: 0, pole: [28, 24] }],
    ground: {
      a: { tex: 'frost', scale: 2.5, dark: [0.585, 0.475, 0.435], light: [0.85, 0.775, 0.735], bump: 0.6 },
      b: { tex: 'ice', scale: 4.6, dark: [0.42, 0.38, 0.37], light: [0.84, 0.81, 0.79], gloss: 0.4, rough: 0.32, bump: 0.7 },
      c: { tex: 'regolith', scale: 2.0, dark: [0.155, 0.115, 0.098], light: [0.36, 0.285, 0.25], bump: 0.5 },
      micro: 0.75,
      pad: 14
    },
    rocks: { count: 5, slope: 2.4, tone: 1.0, dusty: 0.55, style: { cuts: 9, soft: 16, flat: 0.7, rough: 0.08 } },
    fx: [
      {
        kind: 'plumes',
        vents: [
          [1650, 900, 1.2],
          [-2300, -700, 1.1],
          [3900, 3300, 1.6],
          [-4600, 4200, 1.8]
        ]
      }
    ]
  },
  sputnik: {
    world: 'pluto',
    recipe: 'sputnik',
    seed: 97,
    far: 40,
    sun: [148, 14],
    sunlight: 10,
    sunColor: [1, 0.965, 0.92],
    ambient: [0.145, 0.158, 0.185],
    bounce: [0.4, 0.36, 0.32],
    exposure: 0.72,
    look: 268,
    approach: 285,
    step: 'frost',
    temp: -233,
    dustColor: [0.84, 0.79, 0.72],
    sky: {
      zenith: [0.0015, 0.003, 0.008],
      horizon: [0.04, 0.066, 0.115],
      low: [0.04, 0.066, 0.115],
      power: 15,
      glow: [0.36, 0.42, 0.52],
      glowPower: 70,
      halo: [0.055, 0.092, 0.165],
      haloPower: 5,
      bands: [10, 95, 0, 0.42],
      wispColor: [0.2, 0.34, 0.6],
      discGain: 90
    },
    air: { density: 1 / 160000, height: 30000, most: 0.6 },
    stars: 0.34,
    flare: 0.5,
    lunar: 0.4,
    ground: {
      a: { tex: 'frost', scale: 2.7, dark: [0.6, 0.535, 0.455], light: [0.865, 0.825, 0.765], bump: 0.55 },
      b: { tex: 'rock', scale: 5.0, dark: [0.215, 0.165, 0.13], light: [0.62, 0.565, 0.5], bump: 0.95 },
      c: { tex: 'frost', scale: 2.3, dark: [0.72, 0.72, 0.71], light: [0.93, 0.93, 0.92], bump: 0.6 },
      micro: 0.75,
      pad: 14
    },
    rocks: { count: 4, slope: 2.4, tone: 0.8, dusty: 0.5, style: { cuts: 9, soft: 18, flat: 0.75, rough: 0.08 } }
  },
  serenity: {
    world: 'charon',
    recipe: 'serenity',
    seed: 101,
    far: 64,
    sun: [106, 19],
    sunlight: 10,
    sunColor: [1, 0.97, 0.93],
    ambient: [0.105, 0.105, 0.107],
    bounce: [0.24, 0.232, 0.222],
    exposure: 1.04,
    look: 200,
    approach: 150,
    step: 'ice',
    temp: -220,
    dustColor: [0.42, 0.405, 0.39],
    sees: [{ id: 'pluto', at: [180, 63], size: 6.95, lon: 0 }],
    ground: {
      a: { tex: 'regolith', scale: 2.2, dark: [0.185, 0.172, 0.16], light: [0.345, 0.328, 0.31], bump: 0.55 },
      b: { tex: 'rock', scale: 4.0, dark: [0.18, 0.165, 0.152], light: [0.5, 0.478, 0.452] },
      c: { tex: 'frost', scale: 2.2, dark: [0.42, 0.41, 0.4], light: [0.64, 0.63, 0.62], bump: 0.6 },
      micro: 0.9,
      microShade: 0.7,
      pad: 16
    },
    rocks: { count: 14, slope: 2.5, tone: 0.9, dusty: 0.5, style: { cuts: 10, soft: 20, flat: 0.8, rough: 0.07 } }
  }
};

/** Everything a scene needs for one site, with facts from planets.json filled in. */
export function siteSetup(id, world) {
  const s = SITES[id],
    f = world.facts,
    au = f.au || 1;
  return { radius: f.radius, sunRadius: (0.2666 * D) / au, ...s, id };
}
