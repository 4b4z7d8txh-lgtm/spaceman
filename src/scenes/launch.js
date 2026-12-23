// Launch from the coast at dusk. The rocket climbs out of the Earth's shadow into sunlight, drops its first stage
// and reaches orbit, where the first sunrise shows the whole planet. About two minutes, skippable at any time.
import * as THREE from 'three';
import { Planet } from '../render/planet.js';
import { CloudShell } from '../render/cloudshell.js';
import { Stars } from '../render/stars.js';
import { Coast } from '../render/coast.js';
import { Smoke, rand } from '../render/smoke.js';
import { Plume } from '../render/plume.js';
import { LOOKS } from '../worlds/looks.js';
import { Rocket } from '../models/rocket.js';
import { Pad, DECK } from '../models/pad.js';
import { reducedMotion } from '../app/settings.js';
import { pick } from '../app/level.js';
import { save, persist } from '../app/store.js';
import { FlightStrip } from '../ui/flightstrip.js';

const RE = 6371000;
const SITE = { lat: 28.5, lon: -80.6 };

// Game seconds since lift-off, altitude m, downrange m, pitch from vertical deg, speed m/s, mission seconds.
// Time runs true for the first moments and is then compressed: a real ascent takes almost nine minutes.
const PATH = [
  [0, 0, 0, 0, 0, 0],
  [3, 12, 0, 0, 8, 3],
  [6, 52, 0, 0, 20, 6],
  [10, 170, 2, 1, 44, 10],
  [14, 430, 14, 3, 78, 15],
  [19, 1150, 90, 7, 150, 24],
  [25, 3300, 480, 14, 290, 40],
  [30, 6600, 1500, 21, 440, 56],
  [36, 13000, 4300, 29, 680, 76],
  [42, 23000, 10500, 37, 1020, 97],
  [48, 37000, 22500, 46, 1530, 124],
  [54, 56000, 45000, 54, 2140, 148],
  [58, 70000, 62000, 58, 2110, 156],
  [66, 100000, 110000, 66, 2420, 190],
  [76, 165000, 340000, 77, 3900, 300],
  [84, 240000, 800000, 85, 5700, 420],
  [92, 330000, 1500000, 90, 7300, 505],
  [97, 390000, 1800000, 90, 7670, 531],
  [130, 400000, 1900000, 90, 7670, 560]
];

const LINES = [
  [
    -10.0,
    { explorer: 'All teams say go. Ten seconds to lift-off.', scientist: 'All stations are go. Terminal count, T minus ten.' }
  ],
  [-6.2, { explorer: 'Water floods the pad to soak up the noise.', scientist: 'Sound suppression water is flowing.' }],
  [-3.4, { explorer: 'Engines start!', scientist: 'Ignition sequence start. Nine engines building thrust.' }],
  [0.2, { explorer: 'Lift-off! You are on your way.', scientist: 'Lift-off. Thrust to weight is 1.3.' }],
  [
    7.6,
    {
      explorer: 'The tower is behind you. The rocket now steers itself.',
      scientist: 'Tower clear. Pitch and roll programme started.'
    }
  ],
  [
    17,
    {
      explorer: 'The engines burn tonnes of fuel every second. So the rocket gets lighter and faster.',
      scientist: 'Burning about 2.7 tonnes of propellant a second. As mass falls, acceleration rises.'
    }
  ],
  [26.8, { explorer: 'You are flying faster than sound.', scientist: 'Vehicle is supersonic.' }],
  [30.6, { explorer: 'The air pushes hard on the rocket now.', scientist: 'Passing max Q, the peak of aerodynamic pressure.' }],
  [
    35.2,
    {
      explorer: 'It is night on the ground, but up here the Sun is still shining.',
      scientist: 'Leaving the Earth\u2019s shadow. Direct sunlight at [[12 km]].'
    }
  ],
  [
    41,
    {
      explorer: 'The sky turns black because there is hardly any air left.',
      scientist: 'Above [[20 km]] too little air remains to scatter blue light.'
    }
  ],
  [
    54.2,
    {
      explorer: 'The first stage is empty. Time to let it go.',
      scientist: 'Main engine cut-off. Stand by for stage separation.'
    }
  ],
  [
    60,
    { explorer: 'The second stage takes over.', scientist: 'Second-stage ignition. The plume spreads wide in near vacuum.' }
  ],
  [69, { explorer: 'We are past [[100 km]]. This is space.', scientist: 'Passing the Karman line at [[100 km]].' }],
  [
    80,
    {
      explorer: 'To stay in orbit you must go sideways, very fast.',
      scientist: 'Building horizontal velocity towards [[7.67 km/s]].'
    }
  ],
  [95.6, { explorer: 'Engine off. You are in orbit!', scientist: 'Engine cut-off. Orbit is [[400 km]] and circular.' }]
];

function curve(col, t) {
  const n = PATH.length;
  if (t <= PATH[0][0]) return PATH[0][col];
  if (t >= PATH[n - 1][0]) return PATH[n - 1][col];
  let i = 0;
  while (t > PATH[i + 1][0]) i++;
  const p = (k) => PATH[Math.max(0, Math.min(n - 1, k))];
  const a = p(i),
    b = p(i + 1),
    h = b[0] - a[0];
  const slope = (k) => {
    const l = p(k - 1),
      c = p(k),
      r = p(k + 1);
    const s0 = c[0] > l[0] ? (c[col] - l[col]) / (c[0] - l[0]) : 0,
      s1 = r[0] > c[0] ? (r[col] - c[col]) / (r[0] - c[0]) : 0;
    return s0 * s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1);
  };
  const u = (t - a[0]) / h,
    m0 = slope(i) * h,
    m1 = slope(i + 1) * h,
    u2 = u * u,
    u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a[col] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[col] + (u3 - u2) * m1;
}
const ss = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;
const X = new THREE.Vector3(1, 0, 0),
  UP = new THREE.Vector3(0, 1, 0);

export default class LaunchScene {
  constructor(app, params = {}) {
    this.app = app;
    this.params = params;
    this.phase = 'idle'; // idle -> count -> fly -> orbit -> done
    this.T = -11;
    this.t = 0;
    this.near = new THREE.Scene();
    this.far = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(13, 16 / 9, 0.3, 90000);
    this.farCam = new THREE.PerspectiveCamera(13, 16 / 9, 1e-5, 40);
    this.off = { x: 0, y: 0, vx: 0, vy: 0 };
    this.unbind = [];
    this.said = new Set();
    this.frame = 'pad';
    this.sepT = null;
  }

  async load(progress) {
    const { renderer, tier, pipeline, quality } = this.app.director,
      depth = pipeline.depth;
    this.tier = tier;
    this.earth = new Planet(
      { ...LOOKS.earth, atmosphere: { ...LOOKS.earth.atmosphere, ms: [0.0007, 0.00148, 0.00285], msH: 0.0034 } },
      { segments: 64 }
    );
    this.earth.setClose(true);
    this.rig = new THREE.Group();
    this.rig.add(this.earth.object);
    this.far.add(this.rig);
    this.stars = new Stars();
    this.far.add(this.stars.object);
    this.clouds = [
      new CloudShell(this.earth, { height: 0.00142, cover: 0.47, scale: 620, stretch: 3.2, opacity: 0.8, seed: 11 }),
      new CloudShell(this.earth, { height: 0.00052, cover: 0.4, scale: 1700, stretch: 1.6, opacity: 0.75, seed: 3 })
    ];
    progress.add(this.earth.load({ detail: 0.6 }), 3);
    progress.add(this.stars.ready, 1);
    this.smoke = new Smoke(Math.round(1100 * tier.smoke), depth);
    progress.add(this.smoke.load(), 1);
    await document.fonts.load('600 40px Archivo').catch(() => {});
    this.rocket = new Rocket();
    this.pad = new Pad(DECK + this.rocket.hatchY);
    this.coast = new Coast(renderer, this.earth, {
      mirror: tier.name !== 'low',
      size: tier.name === 'medium' ? 512 : 768,
      samples: Math.min(2, quality.samples)
    });
    this.coast.u.uFloods.value = this.pad.floods;
    this.near.add(this.coast.object, this.pad.object, this.rocket.object, this.smoke.object);
    this.plume1 = new Plume(renderer, {
      r0: 2.45,
      length: 62,
      spread: 1.15,
      nozzles: 8,
      ring: 1.72,
      gain: 6.5,
      steps: 24 * tier.steps,
      depth,
      halo: 95
    });
    this.rocket.stage1.add(this.plume1.object);
    this.plume2 = new Plume(renderer, {
      r0: 1.3,
      length: 60,
      spread: 9,
      gain: 3.4,
      steps: 20 * tier.steps,
      core: [1, 0.93, 0.8],
      mid: [1, 0.66, 0.36],
      edge: [0.55, 0.42, 0.62],
      flow: 1.6,
      depth
    });
    this.plume2.object.position.y = this.rocket.y2 - 4.2;
    this.plume2.set({ vacuum: 1, throttle: 0 });
    this.rocket.stage2.add(this.plume2.object);
    this.plumeL = new Plume(renderer, { r0: 0.55, length: 22, spread: 2.2, gain: 6, steps: 14 * tier.steps, depth });
    this.plumeL.object.position.y = this.rocket.height - 6.2;
    this.plumeL.set({ vacuum: 0.55, throttle: 0 });
    this.rocket.les.add(this.plumeL.object);
    this._lights();
    this.sky = new THREE.WebGLCubeRenderTarget(128, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter
    });
    this.skyCam = new THREE.CubeCamera(1e-5, 40, this.sky);
    this.far.add(this.skyCam);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.coast.u.tSky.value = this.sky.texture;
    this._townLights();
    this._place(0);
  }

  _lights() {
    this.floods = [];
    for (const [i, y] of [
      [0, 34],
      [1, 46],
      [2, 40],
      [4, 60]
    ]) {
      const p = this.pad.floods[i],
        l = new THREE.SpotLight(0xffe6c4, 15500, 260, 0.62, 0.7, 2);
      l.position.copy(p);
      l.target.position.set(0, y, 0);
      this.near.add(l, l.target);
      this.floods.push(l);
    }
    this.glow = new THREE.PointLight(0xffa04a, 0, 0, 2);
    this.near.add(this.glow);
    this.sun = new THREE.DirectionalLight(0xffffff, 0);
    this.near.add(this.sun, this.sun.target);
    this.fill = new THREE.HemisphereLight(0x9fb4d8, 0x2a2420, 0.16);
    this.near.add(this.fill);
    this.near.environmentIntensity = 1;
  }

  /** Lights on the dark land: a row of older launch pads up and down the coast, and towns inland with streets. */
  _townLights() {
    const pos = [],
      col = [];
    const gauss = () => Math.random() + Math.random() + Math.random() - 1.5;
    const light = (x, z, k, w = Math.random()) => {
      pos.push(x, 4 + Math.random() * 12 - (x * x + z * z) / (2 * RE), z);
      col.push(k, k * (0.62 + w * 0.3), k * (0.28 + w * 0.5));
    };
    // [distance east, distance south, shape]
    for (const [x, z, kind] of [
      [-60, -5300, 1],
      [-90, -3700, 0],
      [-40, -1900, 2],
      [-120, 2150, 0],
      [-30, 3350, 1],
      [-100, 5200, 2]
    ]) {
      const turn = Math.random() * 3,
        c = Math.cos(turn),
        s = Math.sin(turn);
      for (let i = 0; i < 15; i++) {
        // A ring road, rows of sheds, or two clusters of masts.
        const a = (i / 15) * Math.PI * 2,
          u = [Math.cos(a) * 125, ((i % 5) - 2) * 52, (i % 2 ? 90 : -70) + gauss() * 46][kind] + gauss() * 9,
          v = [Math.sin(a) * 125, (Math.floor(i / 5) - 1) * 74, gauss() * 60][kind] + gauss() * 9;
        light(x + u * c - v * s, z + u * s + v * c, 0.45 + Math.random() * 0.8);
      }
      for (let i = 0; i < 3; i++) light(x + gauss() * 30, z + gauss() * 30, 2.2, 1);
    }
    // [distance west, distance south, size, lights, turn of the street grid]
    for (const [x, z, size, n, turn] of [
      [-4300, -1500, 520, 130, 0.12],
      [-6900, 2900, 900, 260, 0.5],
      [-8200, -1000, 1000, 220, 0.3],
      [-9800, -5200, 1300, 330, -0.35],
      [-12500, 900, 1500, 300, 0.2],
      [-15500, 8200, 1900, 260, 0.75],
      [-17500, -9000, 2100, 240, -0.1],
      [-5200, 9600, 800, 150, 1.1],
      [-4800, -10800, 900, 150, -0.6]
    ]) {
      const c = Math.cos(turn),
        s = Math.sin(turn);
      for (let i = 0; i < n; i++) {
        // Most lights stand along streets, which thin out towards the edge of the town.
        let u = gauss() * size * 1.25,
          v = gauss() * size * 0.8;
        const street = Math.random();
        if (street < 0.4) v = Math.round(v / 170) * 170 + gauss() * 14;
        else if (street < 0.75) u = Math.round(u / 240) * 240 + gauss() * 14;
        else if (street < 0.85) v = gauss() * 12 + u * u * 0.00004;
        light(x + u * c - v * s, z + u * s + v * c, 0.3 + Math.random() * Math.random() * 1.7);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.towns = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        size: 2,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.towns.frustumCulled = false;
    this.near.add(this.towns);
  }

  enter() {
    const { app } = this;
    this._place(0);
    this._sky(true);
    app.input.wantLock = false;
    this.unbind.push(
      app.input.on('press', (a) => {
        if (a === 'skip' && this.phase !== 'idle') this.skip();
        if (a === 'jump' && this.waiting) this._separate();
      })
    );
    app.audio.mood('launch');
    app.audio.wind(0.25, 'sea');
    if (this.params.begin) this.begin();
  }

  /** Title screen hands over: start the count. */
  begin() {
    if (this.phase !== 'idle') return;
    this.phase = 'count';
    this.T = -11.4;
    this.t = 0;
    this.strip = new FlightStrip(this.app, { onskip: () => this.skip() });
    this.app.ui.layer.append(this.strip.el);
  }

  skip() {
    if (this.phase === 'done') return;
    this.finish(true);
  }

  finish(skipped = false) {
    this.phase = 'done';
    this.app.ui.prompt(null);
    save.launched = true;
    persist();
    this.app.game.toOrbit('earth', { from: skipped ? 'skip' : 'launch' });
  }

  _say(T) {
    LINES.forEach(([at, line], i) => {
      if (T >= at && T < at + 6 && !this.said.has(i)) {
        this.said.add(i);
        this.app.game.say(pick(line));
      }
    });
  }

  /** Put the Earth where it belongs for an altitude, a downrange angle and a site. */
  _place(alt, angle = 0, site = SITE, sun = { az: 265, el: -3.6 }) {
    const la = (site.lat * Math.PI) / 180,
      lo = (site.lon * Math.PI) / 180;
    const up = new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
    const east = new THREE.Vector3(-Math.sin(lo), 0, -Math.cos(lo));
    const south = new THREE.Vector3().crossVectors(east, up);
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const u2 = up.clone().multiplyScalar(c).addScaledVector(east, s),
      e2 = east.clone().multiplyScalar(c).addScaledVector(up, -s);
    const m = new THREE.Matrix4().makeBasis(e2, u2, south);
    this.rig.quaternion.setFromRotationMatrix(m).invert();
    this.rig.position.set(0, -(1 + alt / RE), 0);
    const az = (sun.az * Math.PI) / 180,
      el = (sun.el * Math.PI) / 180;
    const E = Math.cos(el) * Math.sin(az),
      U = Math.sin(el),
      S = -Math.cos(el) * Math.cos(az);
    this.sunDir = (this.sunDir || new THREE.Vector3()).set(E * c - U * s, E * s + U * c, S).normalize();
    this.stars.object.rotation.set(0.5, 1.1, angle + 0.35);
  }

  _sky(env = false) {
    const { renderer } = this.app.director;
    this.earth.update(this.farCam.position, this.sunDir, this.t);
    const vis = this.stars.object.visible;
    this.stars.object.visible = false;
    this.skyCam.position.copy(this.farCam.position);
    this.skyCam.update(renderer, this.far);
    this.stars.object.visible = vis;
    if (env) {
      const old = this.env;
      this.env = this.pmrem.fromCubemap(this.sky.texture);
      this.near.environment = this.env.texture;
      old?.dispose();
    }
  }

  update(dt) {
    this.t += dt;
    const { app, rocket } = this,
      ui = app.ui;
    if (this.phase === 'count' || this.phase === 'fly' || this.phase === 'orbit') {
      let rate = 1;
      if (this.T > 55.2 && this.sepT == null) {
        rate = 0;
        this.waitFor = (this.waitFor || 0) + dt;
        if (!this.waiting) {
          this.waiting = true;
          ui.prompt('Separate the first stage', 'jump', 'Space');
        }
        if (this.waitFor > 4.5) this._separate();
      }
      this.T += dt * rate;
      this._say(this.T);
      if (this.phase === 'count' && this.T >= 0) this.phase = 'fly';
      if (this.T > 98.2 && this.phase === 'fly') this._toOrbit();
      if (this.T > 124 && this.phase === 'orbit') {
        this.finish();
        return;
      }
    }
    const T = this.phase === 'idle' ? -30 : this.T;
    const h = (this.h = curve(1, T)),
      dr = (this.dr = curve(2, T)),
      pitch = (curve(3, T) * Math.PI) / 180;
    // Rebase at a cut: from here on the rocket stays at the origin and the Earth moves.
    if (this.frame === 'pad' && T > 36) this._rebase();
    const y = this.frame === 'pad' ? DECK + h : 0,
      x = this.frame === 'pad' ? dr : 0;
    if (this.phase !== 'orbit') {
      rocket.object.position.set(x, y, 0);
      rocket.object.rotation.z = -pitch;
    }
    this._events(T, dt);
    this._camera(T, dt);
    // Far scene follows the near camera at true scale.
    this.farCam.quaternion.copy(this.cam.quaternion);
    this.farCam.fov = this.cam.fov;
    this.farCam.aspect = this.cam.aspect;
    this.farCam.updateProjectionMatrix();
    this.farCam.position.set(0, 0, 0);
    if (this.phase === 'orbit') {
      const k = Math.min(1, Math.max(0, (T - 98.2) / 22));
      this._place(408000, -0.02 + (T - 98.2) * 0.0055, { lat: 22, lon: 26 }, { az: 97, el: lerp(-19.0, 40, ss(0, 1, k)) });
      this.farCam.position.y = this.cam.position.y / RE;
    } else if (this.frame === 'pad') {
      this._place(0, 0);
      this.farCam.position.set(this.cam.position.x / RE, Math.max(2, this.cam.position.y) / RE, this.cam.position.z / RE);
    } else {
      this._place(h, dr / RE);
      this.farCam.position.y = this.cam.position.y / RE;
    }
    this.farCam.updateMatrixWorld();
    this._light(T, h);
    this.earth.update(this.farCam.position, this.sunDir, this.t);
    this.stars.update(app.director.pipeline.scale, this.t);
    // The sky changes slowly: refresh its map a few times a second at most.
    this._skyT = (this._skyT || 0) - dt;
    if (this._skyT <= 0) {
      this._skyT = this.frame === 'pad' && T < 10 ? 2.0 : 0.6;
      this._sky(this.frame !== 'pad' || T > 14);
    }
    this.smoke.update(dt, this.cam);
    for (const p of [this.plume1, this.plume2, this.plumeL]) p.update(this.cam, this.t);
    this.coast.u.uTime.value = this.t;
    if (this.frame === 'pad' && this.coast.object.visible)
      this.coast.reflect(this.near, this.cam, (c) => {
        for (const p of [this.plume1]) p.update(c, this.t);
      });
    this.strip?.set({ T, met: curve(5, Math.max(0, T)), alt: h, speed: curve(4, Math.max(0, T)), phase: this.phase });
  }

  _light(T, h) {
    const pipe = this.app.director.pipeline;
    // Brightness of the twilight sky rises towards normal daylight levels as the camera's exposure settles in sunlight.
    const g =
      this.phase === 'orbit'
        ? lerp(6, 0.9, ss(98.5, 107, T))
        : lerp(46, 5, ss(6000, 60000, h)) * lerp(1, 0.62, ss(90000, 300000, h));
    const e = this.earth.u;
    e.uSunE.value = 3.1 * g;
    // Exposed for the rocket, the shadowed air low over the horizon turns slate blue, not neon.
    if (this.phase !== 'orbit') {
      this.ms ??= [...e.uMs.value];
      const calm = ss(900, 9000, h);
      e.uMs.value = this.ms.map((v, i) => v * lerp(1, [3.4, 1.0, 0.72][i], calm));
    }
    this.stars.set(
      lerp(0.1, 0.55, ss(9000, 45000, h)) * (this.phase === 'orbit' ? 0.6 : 1),
      lerp(0.02, 0.28, ss(15000, 60000, h)) * (this.phase === 'orbit' ? 0.5 : 1),
      this.frame === 'pad' ? 0.8 : 0
    );
    e.uDetail.value = this.phase === 'orbit' ? 0.6 : 0.3;
    // City lights are drawn for normal exposure: keep them in proportion.
    // The Sun is up for the rocket when it stands above the horizon as seen from this height.
    const dip = Math.acos(1 / (1 + Math.max(0, this.phase === 'orbit' ? 408000 : h) / RE)) * 57.3,
      over = Math.asin(this.sunDir.y) * 57.3 + dip;
    const lit = ss(-0.45, 0.9, over),
      w = ss(0.2, 7.5, over);
    const cr = 1,
      cg = lerp(0.42, 0.93, w),
      cb = lerp(0.15, 0.84, w),
      k = lit * lerp(3.0, 3.8, w);
    this.sun.position.copy(this.sunDir).multiplyScalar(100);
    this.sun.color.setRGB(cr, cg, cb);
    this.sun.intensity = k * 1.15;
    const su = this.smoke.u;
    su.uSunDir.value.copy(this.sunDir);
    su.uSunCol.value.setRGB(cr * 2.6, cg * 2.6, cb * 2.6).multiplyScalar(this.frame === 'pad' ? 1 : lit);
    su.uShadowTop.value = this.frame === 'pad' ? 11500 : -1e6;
    su.uShadowSoft.value = 1600;
    const near = 1 - ss(150, 900, this.cam.position.y);
    su.uSkyCol.value.setRGB(0.1 + 0.2 * near, 0.115 + 0.17 * near, 0.16 + 0.12 * near);
    su.uGroundCol.value.setRGB(0.05 + 0.1 * near, 0.045 + 0.08 * near, 0.045 + 0.05 * near);
    const cu = this.coast.u;
    // While the camera on the rocket looks straight down, its exposure is set for the coast below.
    cu.uAmb.value.setRGB(0.4, 0.46, 0.7).multiplyScalar(ss(700, 2400, h) * (1 - ss(5600, 9000, h)));
    cu.uSunDir.value.copy(this.sunDir);
    cu.uFade.value = 1 - ss(9000, 26000, this.cam.position.y);
    this.coast.object.visible = this.frame === 'pad' && cu.uFade.value > 0.01;
    this.fill.intensity = this.frame === 'pad' ? 0.16 : 0.1;
    this.near.environmentIntensity = this.frame === 'pad' ? 1.0 : 0.8;
    // Engine glow on everything nearby.
    const th = this.throttle || 0,
      fl = 0.86 + 0.14 * Math.sin(this.t * 47) * Math.sin(this.t * 31.7);
    const p = this.rocket.stage1.localToWorld(new THREE.Vector3(0, -16, 0));
    if (this.frame === 'pad') p.y = Math.max(p.y, 11);
    this.glow.position.copy(p);
    this.glow.intensity = th * fl * 26000 * (this.frame === 'pad' ? 1 : 0.25);
    su.uGlowPos.value.copy(p);
    su.uGlowCol.value.setRGB(16, 7.6, 2.3).multiplyScalar(th * fl);
    su.uGlowR.value = 34;
    cu.uGlowPos.value.copy(p);
    cu.uGlowCol.value.setRGB(1, 0.55, 0.22).multiplyScalar(th * fl * 9000);
    pipe.setSun(
      this.farCam,
      this.sunDir,
      0.00465,
      lit * (this.phase === 'orbit' || h > 14000 ? 0.75 : 0),
      60 * 0.2,
      this.sun.color
    );
    pipe.u.uExposure.value = T > 98.2 ? lerp(1.75, 1.05, ss(98.2, 112, T)) : T > 53.4 ? 1.7 : T > 20.5 && T < 29 ? 2.1 : 1;
    pipe.u.uVignette.value = 0.45;
    pipe.u.uBloom.value = 0.07;
  }

  _events(T, dt) {
    const { rocket, pad, smoke, app } = this,
      still = reducedMotion();
    if (this.frame === 'pad') {
      pad.setCrewArm(ss(-10.6, -6.4, T));
      pad.setArms(ss(-0.3, 1.9, T));
    }
    const th = T < -3 ? 0 : T < 54.4 ? ss(-3, -1.3, T) * (T > 30 && T < 34 ? 0.92 : 1) : 1 - ss(54.4, 55.1, T);
    this.throttle = T > 56 ? 0 : th;
    const vac = ss(9000, 45000, this.h);
    this.plume1.set({
      throttle: this.throttle,
      vacuum: vac * 0.94,
      length: lerp(58, 210, vac),
      spread: lerp(1.1, 9.5, vac),
      sunlit: ss(11000, 16000, this.h) * 1.6,
      sunColor: this.sun.color
    });
    const dist = this.cam.position.distanceTo(rocket.object.position);
    app.audio.engine(this.throttle || this.th2 || 0, {
      distance: dist,
      vacuum: this.frame === 'flight' ? 0.9 : ss(15000, 50000, this.h),
      inside: this.frame === 'flight'
    });
    if (T < 0 && T > -10.05) {
      const n = Math.ceil(-T);
      if (n !== this._beep && n <= 10) {
        this._beep = n;
        app.audio.play(n > 3 ? 'count' : 'countLow');
      }
    }
    // --- pad vapour and exhaust ---
    this.acc = (this.acc || 0) + dt;
    const s = smoke.wind;
    s.set(2.4, 0, 1.0);
    if (this.frame === 'pad') {
      if (T < 1)
        while (this.acc > 0.11) {
          this.acc -= 0.11;
          const a = Math.random() * 6.28,
            yv = Math.random() < 0.6 ? DECK + rand(19, 23) : DECK + rand(49, 52);
          smoke.emit({
            x: Math.cos(a) * 2.8,
            y: yv,
            z: Math.sin(a) * 2.8,
            vx: Math.cos(a) * 2.2,
            vy: -0.4,
            vz: Math.sin(a) * 2.2,
            s0: 0.5,
            s1: rand(3.5, 6),
            life: rand(4, 7),
            alpha: 0.34,
            drag: 0.8,
            rise: -0.25,
            turb: 0.5
          });
          if (Math.random() < 0.5)
            smoke.emit({
              x: rand(-7, 7),
              y: rand(7, 9),
              z: rand(-6, 6),
              vx: rand(-2, 2),
              vy: 0.3,
              vz: rand(-1, 1),
              s0: 1.5,
              s1: rand(7, 11),
              life: rand(5, 8),
              alpha: 0.24,
              drag: 0.6,
              rise: 0.05,
              turb: 0.4
            });
        }
      if (T > -5.2 && T < -2.6) {
        this.dl = (this.dl || 0) + dt * 26;
        while (this.dl > 1) {
          this.dl--;
          const sgn = Math.random() < 0.5 ? -1 : 1;
          smoke.emit({
            x: sgn * rand(6, 40),
            y: rand(0.5, 3),
            z: rand(-5, 5),
            vx: sgn * rand(4, 11),
            vy: rand(0.5, 2),
            vz: 0,
            s0: 2,
            s1: rand(8, 13),
            life: rand(3, 5),
            alpha: 0.35,
            drag: 0.7,
            rise: 0.4
          });
        }
      }
      if (T > -3 && T < 9) {
        const k = ss(-3, -1.8, T) * (1 - ss(140, 420, this.h));
        this.ig = (this.ig || 0) + dt * 78 * k * this.tier.smoke;
        let guard = 0;
        while (this.ig > 1 && guard++ < 12) {
          this.ig--;
          const sgn = Math.random() < 0.5 ? -1 : 1,
            v = rand(30, 64);
          smoke.emit({
            x: sgn * rand(24, 50),
            y: rand(1.5, 7),
            z: rand(-6, 6),
            vx: sgn * v,
            vy: rand(2, 10),
            vz: rand(-9, 9),
            s0: rand(4, 8),
            s1: rand(30, 50),
            life: rand(9, 17),
            alpha: 0.92,
            drag: rand(0.55, 0.95),
            rise: rand(0.5, 1.5),
            heat: rand(0.3, 1.5),
            cool: 2.6,
            turb: 2.4,
            tone: [0.92, 0.9, 0.87],
            wind: 0.6,
            grow: 0.42,
            floor: 1,
            force: true
          });
          if (T > -0.6 && Math.random() < 0.6) {
            const a = Math.random() * 6.28,
              q = rand(18, 44);
            smoke.emit({
              x: Math.cos(a) * 7,
              y: 9.5,
              z: Math.sin(a) * 7,
              vx: Math.cos(a) * q,
              vy: rand(-3, 6),
              vz: Math.sin(a) * q,
              s0: 5,
              s1: rand(24, 38),
              life: rand(7, 13),
              alpha: 0.85,
              drag: 0.8,
              rise: 0.8,
              heat: 1.2,
              turb: 2,
              tone: [0.92, 0.9, 0.87],
              grow: 0.42,
              floor: 2,
              force: true
            });
          }
        }
      }
      // Smoke column along the flight path.
      if (T > 0 && this.throttle > 0) {
        const tail = rocket.stage1.localToWorld(new THREE.Vector3(0, -30, 0));
        this.lastTail = this.lastTail || tail.clone();
        const step = Math.min(120, 4 + this.h * 0.0075),
          d = tail.distanceTo(this.lastTail);
        let q = step,
          guard = 0;
        while (q < d && guard++ < 18) {
          const a = q / d;
          smoke.emit({
            x: lerp(this.lastTail.x, tail.x, a) + rand(-1.5, 1.5),
            y: lerp(this.lastTail.y, tail.y, a),
            z: rand(-1.5, 1.5),
            vx: rand(-3, 3),
            vy: -rand(8, 22),
            vz: rand(-3, 3),
            s0: 6.5 + this.h * 0.004,
            s1: rand(19, 28) + this.h * 0.009,
            life: rand(9, 16),
            alpha: 0.42 * (1 - ss(9000, 15000, this.h) * 0.6),
            drag: 0.7,
            rise: 0.1,
            heat: 0.8,
            cool: 3.0,
            turb: 1.8,
            tone: [0.8, 0.79, 0.78],
            grow: 0.6,
            fadeIn: 0.4 + this.h * 0.0004,
            force: true
          });
          q += step;
        }
        if (d > step) this.lastTail.copy(tail);
      }
      // Ice shaken off the tanks.
      if (!still && T > -1.5 && T < 7 && Math.random() < 0.5) {
        const a = Math.random() * 6.28;
        smoke.emit({
          x: rocket.object.position.x + Math.cos(a) * 2.8,
          y: rocket.object.position.y + rand(10, 58),
          z: Math.sin(a) * 2.8,
          vx: Math.cos(a) * 2,
          vy: -4,
          vz: Math.sin(a) * 2,
          s0: rand(0.05, 0.13),
          s1: rand(0.1, 0.26),
          life: 2.2,
          alpha: 0.85,
          drag: 0.05,
          rise: -9,
          turb: 0
        });
      }
    } else this.acc = 0;
    // --- staging ---
    if (this.sepT != null) {
      const q = T - this.sepT;
      rocket.stage1.position.y = -(q * 2.6 + q * q * 1.15);
      rocket.stage1.rotation.x = Math.max(0, q - 2.5) * 0.045;
      rocket.stage1.rotation.z = Math.max(0, q - 3) * 0.02;
      this.th2 = ss(2.0, 3.2, q) * (1 - ss(95.4, 96.0, T));
      this.plume2.set({ throttle: this.th2, sunlit: 0.5, sunColor: this.sun.color });
      if (q > 14) rocket.stage1.visible = false;
      if (q > 2 && !this._s2) {
        this._s2 = true;
        app.audio.play('ignite');
      }
    }
    // --- escape tower jettison ---
    if (T > 67.6 && this.phase === 'fly') {
      const q = T - 67.6;
      if (!this._les) {
        this._les = true;
        app.audio.play('ignite');
        app.game.say(
          pick({
            explorer: 'We are safe without the escape tower now, so it flies away.',
            scientist: 'Launch escape system jettisoned.'
          })
        );
      }
      this.plumeL.set({ throttle: q < 1.7 ? 1 : 0 });
      rocket.les.position.set(q * q * 5.0, q * 4 + q * q * 13, 0);
      rocket.les.rotation.z = -q * 0.12;
      if (q > 7) rocket.les.visible = false;
    }
  }

  _separate() {
    if (this.sepT != null) return;
    this.waiting = false;
    this.sepT = this.T;
    this.app.ui.prompt(null);
    this.app.audio.play('separate');
    const yI = this.rocket.y2,
      p = new THREE.Vector3();
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * 6.28;
      p.set(Math.cos(a) * 2.6, yI - rand(0, 0.6), Math.sin(a) * 2.6);
      this.rocket.object.localToWorld(p);
      const d = new THREE.Vector3(Math.cos(a), rand(-0.5, 0.1), Math.sin(a))
        .applyQuaternion(this.rocket.object.quaternion)
        .multiplyScalar(rand(6, 16));
      this.smoke.emit({
        x: p.x,
        y: p.y,
        z: p.z,
        vx: d.x,
        vy: d.y,
        vz: d.z,
        s0: 0.3,
        s1: rand(4, 8),
        life: rand(0.8, 1.6),
        alpha: 0.3,
        drag: 0.1,
        wind: 0,
        turb: 0
      });
    }
  }

  _rebase() {
    this.frame = 'flight';
    this.smoke.clear();
    this.pad.object.visible = false;
    this.coast.object.visible = false;
    this.towns.visible = false;
    this.coast.u.uHasMirror.value = 0;
    for (const l of this.floods) l.visible = false;
    this.cam.near = 0.2;
    this.cam.far = 20000;
    this.rocket.object.position.set(0, 0, 0);
    this._skyT = 0;
  }

  _toOrbit() {
    this.phase = 'orbit';
    const { rocket, app } = this;
    app.director.fade = 1;
    app.director.fadeTo(0, 2.4);
    rocket.stage1.visible = false;
    rocket.les.visible = false;
    this.th2 = 0;
    this.plume2.set({ throttle: 0 });
    rocket.object.rotation.set(0, 0, -Math.PI / 2);
    rocket.object.position.set(0, 0, 0);
    this.smoke.clear();
    app.audio.mood('orbit');
    app.audio.engine(0);
    app.game.say(
      pick({
        explorer: 'Up here the Sun rises every ninety minutes. Look!',
        scientist: 'One orbit takes 92 minutes, so there are about 16 sunrises a day.'
      })
    );
    this.clouds.forEach((c) => {
      c.object.visible = false;
    });
    const e = this.earth.u;
    e.uMs.value = [0, 0, 0];
    // Blue haze over orange desert turns mauve. A yellower map keeps Arabia the colour of sand.
    e.uTint.value.setRGB(0.96, 0.96, 0.64);
    e.uMapGain.value = 1.2;
  }

  // --- cameras -------------------------------------------------------------------------------

  _camera(T, dt) {
    const { cam, rocket, app } = this,
      a = cam.aspect,
      still = reducedMotion();
    const look = app.input.look,
      o = this.off;
    // The player may look around; the view eases back when they let go.
    o.x += -look.x * 0.6 - o.x * dt * 0.9;
    o.y += -look.y * 0.6 - o.y * dt * 0.9;
    o.x = Math.max(-0.5, Math.min(0.5, o.x));
    o.y = Math.max(-0.35, Math.min(0.35, o.y));
    const P = new THREE.Vector3(),
      L = new THREE.Vector3();
    let fov = 30,
      shake = 0,
      shift = 0,
      lift = 0,
      up = UP;
    const top = rocket.object.position,
      loc = (x, y, z) => rocket.object.localToWorld(new THREE.Vector3(x, y, z));
    const tall = a < 1 ? 1.55 : a < 1.4 ? 1.2 : 1;
    if (T < -11) {
      const w = this.t * 0.02;
      P.set(860 + Math.sin(w) * 26, 5.2, 300 - Math.cos(w * 0.8) * 40);
      L.set(0, 47, -6);
      fov = 14 * tall;
      shift = a > 1.2 ? 0.4 : 0;
      lift = a < 1 && app.game?.titleUp ? 0.27 : 0;
    } else if (T < -7.2) {
      const u = (T + 11.4) / 4.2;
      P.set(lerp(58, 50, u), lerp(34, 44, u), lerp(56, 50, u));
      L.set(0, DECK + 52, -5);
      fov = 42 * (tall > 1 ? 1.15 : 1);
      shift = a > 1.2 ? 0.1 : 0;
    } else if (T < -3.7) {
      const u = (T + 7.2) / 3.5;
      P.set(lerp(19, 15.5, u), 11.4, lerp(15, 13, u));
      L.set(0, DECK + 2.6, 0);
      fov = 36;
    } else if (T < 0.0) {
      P.set(168, 5.5, 58);
      L.set(6, 26, 0);
      fov = 25 * tall;
      shake = 0.35 * this.throttle;
    } else if (T < 3.2) {
      P.set(640, 4.2, 230);
      L.set(0, 48 + this.h * 0.6, 0);
      fov = 17 * tall;
      shake = 0.1;
    } else if (T < 7.6) {
      P.set(-24, 66, 40);
      L.set(0, DECK + this.h + lerp(30, 6, (T - 3.2) / 4.4), 0);
      fov = 50;
      shake = 0.9;
    } else if (T < 14) {
      P.set(560, 3.6, 260);
      L.set(top.x, DECK + this.h + 16, 0);
      fov = lerp(26, 20, ss(7.6, 14, T)) * tall;
      shake = 0.12;
    } else if (T < 20.5) {
      P.set(1500, 60, 900);
      L.copy(top).y += 10;
      fov = lerp(8.5, 7, ss(14, 20, T)) * tall;
      shake = 0.1;
    } else if (T < 29) {
      P.copy(loc(4.4, 33, 2.2));
      L.copy(loc(3.2, 0, 1.2));
      fov = 66;
      shake = 0.55;
      up = X.clone().applyQuaternion(rocket.object.quaternion);
    } else if (T < 36) {
      const u = (T - 29) / 7;
      P.copy(top).add(new THREE.Vector3(lerp(-70, -44, u), lerp(-26, 34, u), lerp(120, 96, u)));
      L.copy(loc(0, 30, 0));
      fov = 40 * tall;
      shake = 0.25;
    } else if (T < 46) {
      const u = (T - 36) / 10;
      P.set(lerp(150, 118, u), lerp(6, 42, u), lerp(128, 96, u));
      L.copy(loc(0, lerp(6, 18, u), 0));
      fov = 46 * (tall > 1 ? 1.2 : 1);
      shake = 0.18;
    } else if (T < 53.4) {
      const u = (T - 46) / 7.4;
      P.copy(loc(-7, 74, 13));
      L.copy(loc(1.5, 20 - u * 8, 0));
      fov = 58;
      shake = 0.28;
    } else if (T < 66) {
      const u = ss(53.4, 66, T);
      P.copy(loc(lerp(-19, -25, u), lerp(32, 40, u), lerp(17, 23, u)));
      L.copy(loc(0, lerp(43, 47, u), 0));
      fov = 46 * (tall > 1 ? 1.2 : 1);
      shake = this.sepT == null ? 0.02 : 0.1 * (this.th2 || 0);
    } else if (T < 74) {
      const u = ss(66, 74, T);
      P.copy(loc(lerp(-15, -21, u), lerp(52, 50, u), lerp(14, 22, u)));
      L.copy(loc(lerp(0, 5, u), lerp(70, 77, u), 0));
      fov = 52;
      shake = 0.06;
    } else if (this.phase !== 'orbit') {
      const u = ss(74, 98, T);
      P.copy(loc(lerp(-30, -17, u), lerp(30, 26, u), lerp(30, 40, u)));
      L.copy(loc(lerp(0, 3, u), lerp(55, 52, u), 0));
      fov = lerp(48, 40, u) * (tall > 1 ? 1.2 : 1);
      shake = 0.05 * (this.th2 || 0);
    } else {
      // Orbital sunrise: ship and second stage part, then the camera turns to the planet.
      const q = T - 98.2,
        r = rocket;
      r.openPanels(ss(3.2, 5.4, q));
      const go = Math.max(0, q - 5.2);
      r.ship.object.position.y = r.shipY + go * 0.55 + go * go * 0.06;
      r.ship.setWings(ss(8.5, 13.5, q));
      const c = loc(0, r.ship.object.position.y + 4.5, 0),
        u = ss(0, 24, q);
      P.copy(c).add(new THREE.Vector3(lerp(-15, -26, u), lerp(3.4, 10.5, u), lerp(17, 25, u)));
      L.copy(c).add(new THREE.Vector3(lerp(2, 12, ss(12, 24, q)), lerp(-0.6, -9, ss(11, 24, q)), 0));
      fov = lerp(40, 52, u) * (tall > 1 ? 1.25 : 1);
      shift = 0;
    }
    cam.up.copy(up);
    cam.position.copy(P);
    cam.lookAt(L);
    if (shift) cam.rotateY(shift * Math.atan(Math.tan((fov * Math.PI) / 360) * a));
    this.lift = (this.lift ?? lift) + (lift - (this.lift ?? lift)) * Math.min(1, dt * 1.8);
    if (this.lift > 0.001) cam.rotateX((-this.lift * fov * Math.PI) / 180);
    cam.rotateY(o.x);
    cam.rotateX(o.y);
    if (shake && !still) {
      const s = shake * (0.35 + (this.throttle || this.th2 || 0)) * fov * 0.00032,
        t = this.t;
      cam.rotateX(s * (Math.sin(t * 61) + Math.sin(t * 87.3 + 1) * 0.7 + Math.sin(t * 23.1) * 0.8));
      cam.rotateY(s * (Math.sin(t * 53.7 + 2) + Math.sin(t * 97.1) * 0.7 + Math.sin(t * 19.7) * 0.8));
      cam.rotateZ(s * 0.6 * Math.sin(t * 41));
    }
    cam.fov = fov;
    cam.near = this.frame === 'pad' ? (P.distanceTo(top) > 300 ? 4 : 0.4) : 0.2;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  resize(w, h) {
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }

  layers() {
    return [
      { scene: this.far, camera: this.farCam },
      { scene: this.near, camera: this.cam, clearDepth: true, soft: true }
    ];
  }

  exit() {
    this.unbind.forEach((f) => f());
    this.strip?.dispose();
    this.app.audio.engine(0);
    this.app.audio.wind(0);
    this.rocket.dispose();
    this.pad.dispose();
    this.coast.dispose();
    this.smoke.dispose();
    this.earth.dispose();
    this.clouds.forEach((c) => c.dispose());
    this.stars.dispose();
    for (const p of [this.plume1, this.plume2, this.plumeL]) p.dispose();
    this.towns.geometry.dispose();
    this.towns.material.dispose();
    this.sky.dispose();
    this.env?.dispose();
    this.pmrem.dispose();
    this.app.director.pipeline.setSun(null, null, 0, 0);
  }
}
