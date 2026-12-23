// A giant planet has no ground, so the ship flies through its air: entry, free flight between the cloud
// decks, discoveries, and the climb back to orbit. The sky is measured in kilometres; the ship, drawn close
// to the camera, has its own scene in metres.
import * as THREE from 'three';
import { CloudSea } from '../render/cloudsea.js';
import { Mist, Vapour } from '../render/mist.js';
import { Plume } from '../render/plume.js';
import { Ship } from '../models/ship.js';
import { SKIES, airAt } from '../worlds/skies.js';
import { LOOKS } from '../worlds/looks.js';
import { data } from '../app/data.js';
import { hasCard } from '../app/store.js';
import { bus } from '../app/events.js';
import { pick } from '../app/level.js';
import { fmt, render } from '../app/units.js';
import { setSetting, settings, reducedMotion } from '../app/settings.js';
import { skyLevel, skyBusy } from '../app/sky.js';
import { Hud } from '../ui/hud.js';
import { Tutor } from '../ui/tutor.js';
import { TouchControls } from '../ui/touch.js';
import { h, clear, icon } from '../ui/dom.js';
import { coords } from '../ui/words.js';
import { showInside } from '../ui/inside.js';
import { preload } from '../ui/card.js';

const V = () => new THREE.Vector3(),
  D = Math.PI / 180,
  UP = V().set(0, 1, 0);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _a = V(),
  _b = V(),
  _c = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ');

const ENTRY = 7.2; // seconds of fiery entry
const REACH = 7.5; // km from which something can be examined
const AUTO = 3.2; // km at which the ship's scanners do it by themselves

export default class CloudScene {
  constructor(app, params) {
    this.app = app;
    this.tier = app.director.tier;
    this.world = data.worlds[params.world];
    this.place = this.world.sites[0];
    this.look = SKIES[this.world.id];
    this.t = 0;
    this.phase = 'entry';
    this.pt = 0;
    this.unbind = [];
    // Flight state: place in km, heading and pitch in radians, and how hard the ship is turning.
    this.pos = V().set(0, this.look.start + 150, 0);
    this.yaw = this.look.look * D;
    this.pitch = -0.5;
    this.gPitch = 0;
    this.turn = 0;
    this.bank = 0;
    this.speed = this.look.pace * 5;
    this.boost = 0;
    this.first = false;
    this.shake = 0;
  }

  async load(progress) {
    const { app, tier, look } = this,
      { renderer, pipeline } = app.director;
    this.far = new THREE.Scene();
    this.near = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(58, 1, 0.3, 600);
    this.rose = new THREE.PerspectiveCamera(58, 1, 0.1, 10);
    const ring = LOOKS[this.world.id].ring;
    this.sea = new CloudSea(renderer, look, tier, {
      lat: this.place.lat,
      level: skyLevel(app.input.isTouch),
      ring: this.world.id === 'saturn' ? { texture: ring.texture(), range: ring.range, gain: 0.06 } : null
    });
    this.far.add(this.sea.object);
    this.ship = new Ship();
    this.ship.setLegs(0);
    this.ship.setWings(0);
    this.ship.setLamps(0.8);
    this.near.add(this.ship.object);
    this.hull = 5.2;
    this.plume = new Plume(renderer, {
      r0: 0.62,
      length: 13,
      spread: 0.7,
      gain: 4.4,
      steps: Math.round(16 * tier.steps),
      core: [0.85, 0.92, 1.0],
      mid: [0.45, 0.62, 1.0],
      edge: [0.22, 0.34, 0.9],
      flow: 2.6,
      depth: pipeline.depth,
      halo: 8
    });
    this.ship.engine.add(this.plume.object);
    this.plume.set({ throttle: 0, vacuum: 0.12 });
    this.blaze = new Plume(renderer, {
      r0: 2.9,
      length: 40,
      spread: 0.42,
      gain: 4.6,
      steps: Math.round(18 * tier.steps),
      core: [1.0, 0.72, 0.55],
      mid: [1.0, 0.4, 0.22],
      edge: [0.85, 0.2, 0.32],
      flow: 3.4,
      depth: pipeline.depth,
      halo: 20
    });
    const g = new THREE.Group();
    g.rotation.x = Math.PI;
    g.position.y = 0.4;
    g.add(this.blaze.object);
    this.ship.object.add(g);
    const n = tier.smoke;
    this.wisps = new Mist(pipeline.depth, { count: Math.round(64 * n), box: 110, size: 9, stretch: 2.4, near: 5 });
    this.streaks = new Mist(pipeline.depth, {
      kind: 'streaks',
      count: Math.round(420 * n),
      box: 60,
      size: 0.035,
      stretch: 34,
      near: 2.5
    });
    this.near.add(this.wisps.object, this.streaks.object);
    this.vapour = new Vapour(this.ship.tips, pipeline.depth);
    // Light on the hull: the Sun, dimmed by whatever cloud is in the way, and the glow of the sky all around.
    this.light = new THREE.DirectionalLight(
      new THREE.Color(...look.sunlight).multiplyScalar(1 / Math.max(...look.sunlight)),
      3.4
    );
    this.light.castShadow = tier.name !== 'low';
    const sc = this.light.shadow;
    sc.mapSize.setScalar(1024);
    Object.assign(sc.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 });
    sc.bias = -0.0006;
    sc.normalBias = 0.03;
    this.near.add(this.light, this.light.target);
    renderer.shadowMap.enabled = this.light.castShadow;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this._skyLight(renderer);
    this._veil();
    this.points = data.byWorld[this.world.id]
      .filter((c) => c.find?.in === 'clouds')
      .map((card) => {
        const f = card.find,
          at = f.at || [0, 0];
        return {
          card,
          pos: V().set(at[0], f.alt ?? 0, -at[1]),
          deep: !!f.deep,
          done: hasCard(card.id),
          seen: !f.hidden || hasCard(card.id),
          name: f.name || card.title,
          born: 0
        };
      });
    this.bolts = this.sea.bolts.map(() => ({ t: 9, life: 0, power: 0 }));
    this.nextBolt = 2;
    progress.add(Promise.resolve(), 1);
    this._entry(0);
    this._frame(0);
  }

  /** A small painted sky that lights the hull from every side. */
  _skyLight(renderer) {
    const l = this.look,
      s = new THREE.Scene(),
      g = new THREE.SphereGeometry(10, 32, 16),
      col = (c, k) => new THREE.Vector3(...c).multiplyScalar(k),
      m = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          a: { value: col(l.zenith, 1.5) },
          b: { value: col(l.haze, 0.85) },
          c: { value: col(l.decks[0].light, 0.5) },
          d: { value: this.sea.sun }
        },
        vertexShader:
          'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'varying vec3 v; uniform vec3 a, b, c, d; void main() { vec3 n = normalize(v); vec3 o = n.y > 0.0 ? mix(b, a, smoothstep(0.0, 0.7, n.y)) : mix(b, c, smoothstep(0.0, -0.4, n.y)); gl_FragColor = vec4(o * (0.8 + 0.5 * max(dot(n, d), 0.0)), 1.0); }'
      });
    s.add(new THREE.Mesh(g, m));
    const p = new THREE.PMREMGenerator(renderer);
    this.env = p.fromScene(s, 0.02);
    p.dispose();
    g.dispose();
    m.dispose();
    this.near.environment = this.env.texture;
  }

  /** Cloud between the camera and the ship: the background laid thinly over the hull. */
  _veil() {
    this.veilU = { tCloud: { value: null }, uA: { value: 0 } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.veilU,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader:
        'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader:
        'uniform sampler2D tCloud; uniform float uA; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tCloud, vUv).rgb, uA); }'
    });
    this.veil = new THREE.Mesh(this.sea.quad, m);
    this.veil.frustumCulled = false;
    this.veil.renderOrder = 900;
    this.near.add(this.veil);
  }

  // --- life cycle -------------------------------------------------------------------------------

  enter() {
    const { app, world, place } = this,
      { ui, input, audio, game } = app;
    game.where = world.id;
    this.hud = new Hud(app, { mode: 'clouds', compass: true });
    this.hud.accent(world.accent);
    this.hud.place(place.name, world.name, coords(place.lat, place.lon));
    this.hud.discoveries(world.id);
    this.hud.quiet(true);
    this.unbind.push(
      input.on('press', (a) => this._press(a)),
      bus.on('card', () => {
        for (const p of this.points) p.done = hasCard(p.card.id);
      }),
      bus.on('setting:units', () => {
        this._slow = 0;
      }),
      bus.on('dialog', (n) => {
        if (!n && this.wantLock && this._held && !input.isTouch) input.lock();
        if (n) this._held = true;
      })
    );
    audio.mood('landing');
    game.log(`Entering the air of ${world.name}.`, 'Navigation');
    this.skipBtn = h(
      'button.btn',
      { type: 'button', onclick: () => this.skip() },
      h('span.key', { hidden: input.isTouch }, 'X'),
      'Skip entry'
    );
    this.solo = h('div.solo', null, this.skipBtn);
    ui.layer.append(this.solo);
    setTimeout(() => {
      if (!this.gone && this.phase === 'entry') game.say(place.approach);
    }, 900);
  }

  skip() {
    if (this.phase === 'fly' || this._skipped) return;
    this._skipped = true;
    this.app.audio.play('click');
    this.cutTo(() => {
      this._level();
      this._begin();
    });
  }

  async cutTo(fn) {
    const d = this.app.director;
    await d.fadeTo(1, 0.28);
    if (this.gone) return;
    fn();
    d.fadeTo(0, 0.5);
  }

  /** Wings out, level and steady: the end of the entry, however it was reached. */
  _level() {
    this.pos.set(this.pos.x, this.look.start, this.pos.z);
    this.pitch = 0;
    this.gPitch = 0;
    this.bank = 0;
    this.speed = this.look.pace;
    this.ship.setFins(1);
    this.heat = 0;
    this.blaze.set({ throttle: 0 });
    this.sea.fresh = true;
    this._cy = this.yaw;
    this._cp = 0;
  }

  /** Hand the controls to the player. */
  _begin() {
    const { app, world, place } = this,
      { ui, input, audio, game } = app;
    if (this.phase === 'fly') return;
    this.phase = 'fly';
    this.pt = 0;
    this.solo.remove();
    this.hud.quiet(false);
    this.hud.show(true);
    this.first = settings.view === 'first';
    audio.mood(world.mood);
    game.arrived(world.id, 'surface');
    ui.title(place.name, render(pick(place.note)));
    game.log(`Flying level in the clouds of ${world.name}. Wings are out.`, 'Flight');
    setTimeout(() => {
      if (!this.gone && this.phase === 'fly') game.say(place.arrive);
    }, 6200);
    this.wantLock = true;
    input.wantLock = true;
    if (input.isTouch)
      this.touch = new TouchControls(app, [
        { action: 'view', icon: 'eye', label: 'View' },
        { action: 'pulse', icon: 'pulse', label: 'Survey' },
        { action: 'interact', icon: 'hand', label: 'Examine' },
        { action: 'run', icon: 'run', label: 'Boost', big: true }
      ]);
    clear(this.hud.actions).append(
      h(
        'button.btn',
        { type: 'button', onclick: () => showInside(app, world.id) },
        input.isTouch ? icon('info') : h('span.key', 'I'),
        'Why no landing?'
      ),
      h(
        'button.btn',
        { type: 'button', onclick: () => this._leave() },
        input.isTouch ? icon('up') : h('span.key', 'H'),
        'Climb to orbit'
      )
    );
    const fly = () => this.phase === 'fly' && !this.gaze;
    this.tutor = new Tutor(app, [
      {
        id: 'clouds.steer',
        icon: 'ship',
        text: 'Steer with W, A, S and D, or with the mouse. W climbs and S dives.',
        drag: 'Steer with W, A, S and D, or drag with the mouse. W climbs and S dives.',
        touch: 'Steer with the left pad. Push up to climb and down to dive.',
        when: fly,
        done: () => this._steered > 2.2
      },
      {
        id: 'clouds.dive',
        icon: 'down',
        text: 'Dive below the white clouds. The air gets thicker, warmer and darker.',
        touch: 'Dive below the bright clouds. The air gets thicker, warmer and darker.',
        when: fly,
        done: () => this._dived
      },
      {
        id: 'clouds.boost',
        icon: 'run',
        text: 'Hold Shift to fly faster.',
        touch: 'Hold Boost to fly faster.',
        when: fly,
        done: () => this._boosted
      },
      {
        id: 'clouds.point',
        icon: 'hand',
        text: 'Diamonds are discoveries. Fly up close and the ship will scan them.',
        when: () => fly() && this.points.some((p) => p.seen && !p.done),
        done: () => this.points.some((p) => p.done)
      },
      {
        id: 'clouds.pulse',
        icon: 'pulse',
        text: 'Some discoveries are hidden in the cloud. Press F to send out a survey pulse.',
        touch: 'Some discoveries are hidden in the cloud. Tap Survey to send out a pulse.',
        when: () => fly() && this.points.some((p) => p.done),
        done: () => this._pulsed
      }
    ]);
  }

  // --- input ------------------------------------------------------------------------------------

  /** The view is turning to a discovery. Once its card is closed the player is free, even while the view swings back. */
  get looking() {
    return !!this.gaze && !this.gaze.back;
  }

  _press(a) {
    if (this.app.director.switching) return;
    if (this.phase !== 'fly') {
      if (a === 'skip') this.skip();
      return;
    }
    if (this.looking) return;
    if (a === 'view') {
      this.first = !this.first;
      setSetting('view', this.first ? 'first' : 'third');
      this.app.audio.play('lamp');
    } else if (a === 'pulse') this._pulse();
    else if (a === 'home') this._leave();
    else if (a === 'info') showInside(this.app, this.world.id);
    else if (a === 'interact' && this.hot) this._examine(this.hot);
  }

  _pulse() {
    if (this.scan > 0) return;
    this.scan = 2.4;
    this._pulsed = true;
    this.app.audio.play('pulse');
    let n = 0;
    for (const p of this.points) {
      const d = p.pos.distanceTo(this.pos);
      if (!p.seen && !p.deep && d < 90) {
        n++;
        p.wait = d / 55;
      }
    }
    if (!n) {
      const left = this.points.some((p) => !p.seen);
      setTimeout(() => {
        if (!this.gone)
          this.app.ui.toast(left ? 'Nothing hidden near here. Try another height.' : 'No hidden points are left here.');
      }, 1700);
    }
  }

  // --- entry ------------------------------------------------------------------------------------

  _entry(dt) {
    this.pt += dt;
    const q = clamp(this.pt / ENTRY, 0, 1),
      { look, app } = this,
      top = look.start + 150;
    this.heat = Math.sin(clamp(q * 1.12, 0, 1) * Math.PI) ** 0.6;
    // Fall steeply at first, then trade height for distance and pull out level.
    const out = ss(ENTRY, ENTRY + 3.4, this.pt);
    this.pos.y = look.start + (top - look.start) * (1 - q) ** 1.7;
    const v = look.pace * (5 - 4 * ss(0.2, 1, q));
    this.speed = v;
    this.pos.x += Math.sin(this.yaw) * v * dt;
    this.pos.z -= Math.cos(this.yaw) * v * dt;
    this.pitch = -0.62 * (1 - ss(0.35, 1, q));
    this.fold = out;
    this.ship.setFins(ss(ENTRY - 0.2, ENTRY + 2.2, this.pt));
    this.blaze.set({ throttle: this.heat });
    if (this.pt > ENTRY && !this._open) {
      this._open = true;
      app.audio.play('latch');
      app.game.say(this.place.contact);
    }
    if (this.pt > ENTRY + 3.6 && !this._skipped) {
      this._skipped = true;
      this._level();
      this._begin();
    }
  }

  // --- flying -----------------------------------------------------------------------------------

  _fly(dt) {
    const { app, look, pos } = this,
      { input } = app,
      free = !this.looking && this.phase === 'fly';
    let tx = free ? input.steer : 0,
      ty = free ? input.move.y * (settings.invertY ? -1 : 1) : 0;
    if (free && input.held('jump')) ty += 1;
    if (free && input.held('down')) ty -= 1;
    ty = clamp(ty, -1, 1);
    const mx = free ? input.look.x * 0.62 : 0,
      my = free ? -input.look.y * 0.62 : 0;
    this._steered = (this._steered || 0) + (Math.abs(tx) + Math.abs(ty)) * dt + (Math.abs(mx) + Math.abs(my)) * 1.2;
    const rate = tx * 0.62 + clamp(mx / Math.max(dt, 1e-3), -1.6, 1.6);
    this.turn = damp(this.turn, rate, 3.2, dt);
    this.yaw = wrap(this.yaw + this.turn * dt);
    this.bank = damp(this.bank, clamp(this.turn * 1.45, -1.0, 1.0), 3.0, dt);
    this.gPitch = clamp(this.gPitch + ty * dt * 0.75 + my, -0.95, 0.8);
    if (!ty && Math.abs(my) < 1e-4) {
      this._idle = (this._idle || 0) + dt;
      if (this._idle > 0.7) this.gPitch *= Math.exp(-0.45 * dt);
    } else this._idle = 0;
    // The hull's limits: too much pressure below, too little air above.
    const low = look.floor,
      high = look.ceil,
      down = ss(low + 16, low + 2, pos.y),
      up = ss(high - 16, high - 2, pos.y);
    if (down > 0) this.gPitch = Math.max(this.gPitch, -0.95 + down * 1.02);
    if (up > 0) this.gPitch = Math.min(this.gPitch, 0.8 - up * 0.86);
    this.pitch = damp(this.pitch, this.gPitch, 3.4, dt);
    if (down > 0.55) this._deepest();
    if (up > 0.6 && !this._high) {
      this._high = true;
      app.game.say({
        explorer: 'The air is too thin for our wings up here. Choose “Climb to orbit” when you want to leave.',
        scientist: 'Too little density for the wings. Use the climb command to burn for orbit.'
      });
    }
    this.boost = damp(this.boost, free && input.held('run') ? 1 : 0, 1.8, dt);
    const want = look.pace * (1 + 1.7 * this.boost) * (this.looking ? 0.35 : 1) * (this.phase === 'leave' ? 3.4 : 1);
    this.speed = damp(this.speed, want, 1.6, dt);
    const c = Math.cos(this.pitch);
    pos.x += Math.sin(this.yaw) * c * this.speed * dt;
    pos.z -= Math.cos(this.yaw) * c * this.speed * dt;
    pos.y =
      this.phase === 'leave'
        ? pos.y + Math.sin(this.pitch) * this.speed * dt
        : clamp(pos.y + Math.sin(this.pitch) * this.speed * dt, low, high);
    // What the lessons need not explain any more.
    if (this.boost > 0.6) this._boosted = true;
    if (pos.y < look.decks[0].base) this._dived = true;
  }

  /** The player has gone as deep as the ship can. That is a discovery in itself. */
  _deepest() {
    if (!this._low) {
      this._low = true;
      const w = this.world.name;
      this.app.audio.play('scan');
      this.app.game.say(
        {
          explorer: `This is as deep as our ship can go. The air here squeezes as hard as the sea does ${render('[[100 m]]', 'long')} down. ${w} has no ground below us, just thicker and hotter gas.`,
          scientist: `Hull limit, about ${render(`[[${Math.round(airAt(this.look, this.look.floor).bar)} bar]]`)}. There is no surface below: the fluid grows denser and hotter without a boundary.`
        },
        { now: true }
      );
      this.app.game.log(`Reached the hull’s pressure limit on ${w}.`, 'Flight');
    }
    const p = this.points.find((q) => q.deep && !q.done);
    if (p && !p.seen) {
      p.seen = true;
      p.born = this.t;
      _a.set(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      p.pos.copy(this.pos).addScaledVector(_a, 16 * this.look.pace);
      p.pos.y = this.look.floor + 3;
      this.app.audio.play('ping');
    }
  }

  _leave() {
    if (this.phase !== 'fly') return;
    const { input, ui, audio, game } = this.app;
    this.phase = 'leave';
    this.pt = 0;
    if (this.looking) this.gaze = null;
    ui.prompt(null);
    ui.hideTitle();
    this.wantLock = false;
    input.wantLock = false;
    input.unlock();
    this.hud.show(false);
    this.touch?.dispose();
    this.touch = null;
    this.tutor?.dispose();
    this.tutor = null;
    audio.mood('landing');
    audio.play('ignite');
    game.log(`Climbing away from ${this.world.name}.`, 'Navigation');
    game.say({ explorer: 'Nose up and full power. Back to space we go.', scientist: 'Pitching up. Full thrust for orbit.' });
  }

  // --- camera and ship --------------------------------------------------------------------------

  _frame(dt) {
    const { cam, ship } = this,
      wide = this.app.director.aspect || 1.6,
      k = this.fold ?? 1,
      entry = this.phase === 'entry',
      still = reducedMotion();
    // Attitude: nose along the flight path, or heat shield first during entry.
    const p = this.pitch,
      dir = _a.set(Math.sin(this.yaw) * Math.cos(p), Math.sin(p), -Math.cos(this.yaw) * Math.cos(p)),
      nose = V().copy(dir),
      side = _b.crossVectors(dir, UP).normalize(),
      top = _c.crossVectors(side, dir);
    const roll = this.bank;
    const upR = V().copy(top).multiplyScalar(Math.cos(roll)).addScaledVector(side, Math.sin(roll)),
      right = V().crossVectors(nose, upR);
    const fly = _q.setFromRotationMatrix(_m.makeBasis(right, nose, upR)).clone();
    if (entry && k < 1) {
      const back = nose.clone().negate(),
        r = V().crossVectors(back, upR),
        base = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(r, back, upR));
      fly.slerp(base, 1 - ss(0.1, 0.75, k));
    }
    ship.object.quaternion.copy(fly);
    ship.object.position.set(0, -this.hull, 0).applyQuaternion(fly);
    this.nose = nose;
    // The camera trails the turn, so the ship swings out ahead of it.
    this._cy =
      this._cy == null ? this.yaw : this._cy + wrap(this.yaw - this._cy) * (1 - Math.exp(-(this.first ? 12 : 2.6) * dt));
    this._cp = this._cp == null ? p : damp(this._cp, p, this.first ? 12 : 3.0, dt);
    const seat = this.first && this.phase === 'fly' && !this.gaze;
    this._fv = damp(this._fv ?? (seat ? 1 : 0), seat ? 1 : 0, 9, dt);
    ship.object.visible = this._fv < 0.6;
    const swing = entry ? 1 - k : 0,
      a = this._cy + swing * 2.15,
      e = this._cp * (1 - swing) + swing * -0.1,
      dist = (wide < 1 ? 33 : 24) * (1 + 0.16 * this.boost) + swing * 6,
      off = _a.set(-Math.sin(a) * Math.cos(e), -Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(dist);
    off.y += (wide < 1 ? 15 : 12.5) * (1 - swing * 0.72);
    cam.position.copy(off).multiplyScalar(1 - this._fv);
    if (this._fv > 0.99) cam.position.set(0, 0, 0);
    if (swing > 0.001) {
      _m.lookAt(cam.position, _b.set(0, 1.5 * swing, 0), UP);
      cam.quaternion.setFromRotationMatrix(_m);
      const chase = _q.setFromEuler(_e.set(this._cp - 0.27, -this._cy, 0));
      cam.quaternion.slerp(chase, ss(0.45, 1, k));
    } else cam.quaternion.setFromEuler(_e.set(this._cp - 0.27 * (1 - this._fv), -this._cy, -this.bank * (seat ? 0.75 : 0.22)));
    // Bumps in cloud and at speed, gentle and never when the player prefers stillness.
    const at = this.sea.at,
      rough = still ? 0 : clamp(at.fog * 0.35 + this.boost * 0.25 + (this.heat || 0) * 1.6, 0, 2);
    this.shake = damp(this.shake, rough, 3, dt);
    const t = this.t,
      s = this.shake * 0.0042;
    cam.quaternion.multiply(
      _q.setFromEuler(
        _e.set(
          (Math.sin(t * 17.3) + Math.sin(t * 29.1 + 1)) * s,
          (Math.sin(t * 13.7 + 2) + Math.sin(t * 23.9)) * s * 0.7,
          Math.sin(t * 9.1) * s * 1.2
        )
      )
    );
    if (this.gaze) this._lookAt(dt);
    cam.fov = (wide < 1 ? 66 : 56) + (still ? 0 : 9 * this.boost) - (this.gaze ? 14 * this.gaze.k : 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  _examine(p) {
    if (this.gaze) return;
    this.hot = null;
    preload(p.card);
    this.app.ui.prompt(null);
    this.app.audio.play('scan');
    p.seen = true;
    this.gaze = { p, t: 0, k: 0 };
  }

  _lookAt(dt) {
    const g = this.gaze,
      view = g.p.card.find.view;
    g.t += dt;
    g.k = g.back ? 1 - ss(0, 0.9, g.t) : ss(0, 1.1, g.t);
    if (view)
      _b.set(
        Math.sin(view[0] * D) * Math.cos(view[1] * D),
        Math.sin(view[1] * D),
        -Math.cos(view[0] * D) * Math.cos(view[1] * D)
      );
    else {
      _b.copy(g.p.pos).sub(this.pos);
      if (_b.lengthSq() < 0.5) _b.copy(this.nose);
      _b.normalize();
      if (_b.y < -0.8) _b.set(this.nose.x, -0.8, this.nose.z).normalize();
    }
    _q.setFromRotationMatrix(_m.lookAt(_a.set(0, 0, 0), _b, UP));
    this.cam.quaternion.slerp(_q, g.k * (g.p.deep ? 0.5 : 0.85));
    if (g.back) {
      if (g.t > 0.9) this.gaze = null;
      return;
    }
    if (g.t > (reducedMotion() ? 1.0 : 1.9)) {
      g.p.done = true;
      this.app.game.collect(g.p.card.id);
      g.back = true;
      g.t = 0;
    }
  }

  // --- weather ----------------------------------------------------------------------------------

  /** Lightning, deep in the water clouds. */
  _storm(dt) {
    const s = this.look.storms,
      list = this.sea.bolts;
    if (!s) return;
    this.nextBolt -= dt;
    if (this.nextBolt <= 0) {
      this.nextBolt = s.every * (0.35 + 1.4 * Math.random());
      const i = this.bolts.findIndex((b) => b.t > b.life),
        deck = this.look.decks[s.deck];
      if (i >= 0) {
        const a = this.yaw + (Math.random() - 0.5) * 2.2,
          d = 28 + Math.random() * 110;
        list[i].set(
          this.pos.x + Math.sin(a) * d,
          deck.base + (0.2 + 0.5 * Math.random()) * (deck.top - deck.base),
          this.pos.z - Math.cos(a) * d,
          0
        );
        this.bolts[i] = { t: 0, life: 0.35 + Math.random() * 0.5, power: 14 + 26 * Math.random(), seed: Math.random() * 40 };
        if (this.pos.y < s.from && d < 95) this.app.audio.play('thunder');
      }
    }
    const calm = reducedMotion();
    this.bolts.forEach((b, i) => {
      b.t += dt;
      const k =
        b.t < b.life
          ? calm
            ? Math.sin((b.t / b.life) * Math.PI) * 0.35
            : Math.max(0, Math.sin(b.t * 41 + b.seed) * Math.sin(b.t * 17 + b.seed)) * (1 - b.t / b.life)
          : 0;
      list[i].w = k * b.power;
    });
  }

  // --- every frame ------------------------------------------------------------------------------

  update(dt) {
    if (!this.t) skyBusy(true);
    if (this.t < 8 && this.t + dt >= 8) skyBusy(false); // the graphics have coped
    this.t += dt;
    const { app, look } = this,
      pipe = app.director.pipeline,
      at = this.sea.at;
    if (this.phase === 'entry') this._entry(dt);
    else {
      this._fly(dt);
      if (this.phase === 'leave') this._climb(dt);
    }
    this._storm(dt);
    this._frame(dt);
    const { cam, pos } = this,
      depth = ss(look.start * 0.4, look.floor, pos.y);
    this.sea.render(cam, _a.copy(cam.position).multiplyScalar(0.001).add(pos), this.t, this.nose);
    this.veilU.tCloud.value = this.sea.picture;
    this.veilU.uA.value = 1 - Math.exp(-(at.fog * 0.1 + look.fog[0] * Math.exp(-pos.y / look.fog[1]) * 0.08));
    this.veil.visible = this.veilU.uA.value > 0.01 && this.ship.object.visible;
    // Hull light follows the cloud overhead; lightning throws a blue flash.
    this.sunK = damp(this.sunK ?? 1, at.sun, 3, dt);
    this.openK = damp(this.openK ?? 1, at.open, 2, dt);
    let flash = 0;
    for (const b of this.sea.bolts) if (b.w > 0) flash += (b.w / (900 + _b.set(b.x, b.y, b.z).distanceToSquared(pos))) * 9;
    this.light.position.copy(this.sea.sun).multiplyScalar(26);
    this.light.intensity = 3.3 * this.sunK;
    this.near.environmentIntensity = (0.3 + 0.7 * this.openK) * (1 - 0.45 * depth) + Math.min(1.2, flash);
    // Vapour, engine and heat.
    const speed = 34 + 60 * this.boost + (this.speed / look.pace - 1) * 14,
      move = _b.copy(this.nose).multiplyScalar(-speed * dt),
      fog = clamp(at.fog, 0, 1.6),
      tint = _c.set(...look.haze).multiplyScalar((0.55 + 0.6 * this.sunK) * (1 - 0.55 * depth));
    this.wisps.u.uCol.value.setRGB(tint.x, tint.y, tint.z);
    this.wisps.update(move, reducedMotion() ? 0 : this.heat > 0.05 ? 0 : 0.02 + 0.17 * fog);
    this.streaks.u.uCol.value.setRGB(tint.x * 1.5, tint.y * 1.5, tint.z * 1.5);
    this.streaks.update(move, reducedMotion() ? 0 : 0.1 + 0.3 * fog + 0.16 * this.boost);
    this.vapour.u.uCol.value.setRGB(tint.x * 1.3, tint.y * 1.3, tint.z * 1.3);
    this.vapour.update(
      this.phase === 'entry'
        ? 0
        : clamp(Math.abs(this.bank) * 0.5 + Math.abs(this.gPitch - this.pitch) * 1.2 + fog * 0.35 + this.boost * 0.25, 0, 0.8) *
            (this.ship.object.visible ? 1 : 0),
      this.t
    );
    const thrust = this.phase === 'entry' ? 0.5 * ss(0.3, 1, this.fold) : this.phase === 'leave' ? 1 : 0.32 + 0.5 * this.boost;
    this.thr = damp(this.thr || 0, thrust, 3, dt);
    this.plume.set({ throttle: this.thr * 0.8, length: 5 + 9 * this.thr });
    this.plume.update(cam, this.t);
    this.blaze.update(cam, this.t);
    app.audio.engine(0.22 + 0.5 * this.thr, { distance: this.first ? 6 : 22, vacuum: 0, inside: this.first });
    app.audio.wind(
      clamp(0.3 + 0.25 * this.boost + 0.25 * fog + 0.8 * (this.heat || 0), 0, 1),
      this.heat > 0.2 ? 'storm' : pos.y < look.floor * 0.45 ? 'dense' : look.wind
    );
    pipe.u.uExposure.value = 1 + 1.0 * depth;
    pipe.u.uVignette.value = 0.42;
    pipe.u.uBloom.value = 0.055;
    pipe.u.uVisor.value = 0;
    pipe.setSun(
      cam,
      this.sea.sun,
      look.disc * D,
      0.42 * ss(0.35, 0.95, this.sunK),
      20,
      (this._sc ||= new THREE.Color(1, 0.96, 0.9))
    );
    this.tutor?.update(dt);
    if (this.phase === 'fly') {
      this._discover(dt);
      this._panel(dt);
    } else this.hud?.sweep();
  }

  _climb(dt) {
    this.pt += dt;
    this.gPitch = Math.min(1.05, this.gPitch + dt * 0.7);
    this.pitch = damp(this.pitch, this.gPitch, 2, dt);
    if (this.pt > 5.2 && !this._gone) {
      this._gone = true;
      this.app.game.toOrbit(this.world.id, { from: 'surface' });
    }
  }

  // --- discoveries and read-outs -----------------------------------------------------------------

  _discover(dt) {
    const { pos, hud } = this,
      { ui, audio } = this.app,
      W = innerWidth,
      H = innerHeight,
      k = this.look.pace,
      pins = (this._pins ||= []);
    pins.length = 0;
    let hot = null,
      best = 1e9;
    if (this.scan > 0) this.scan -= dt;
    for (const p of this.points) {
      if (p.wait != null) {
        p.wait -= dt;
        if (p.wait <= 0) {
          p.wait = null;
          p.seen = true;
          p.born = this.t;
          audio.play('ping');
        }
      }
      const v = _a.copy(p.pos).sub(pos),
        flat = Math.hypot(v.x, v.z),
        d = v.length();
      // The winds carry everything along together. Anything left far behind turns up ahead again.
      if (!p.done && !p.deep && flat > 190 * k) {
        const a = this.yaw + (Math.random() - 0.5) * 1.3,
          r = (55 + 60 * Math.random()) * k;
        p.pos.x = pos.x + Math.sin(a) * r;
        p.pos.z = pos.z - Math.cos(a) * r;
        continue;
      }
      // The deepest find waits at the hull's limit: diving again brings it back.
      if (p.deep && p.seen && !p.done && flat > 120 * k) p.seen = false;
      if (!p.seen) {
        if (d < AUTO * k && !p.deep) {
          p.seen = true;
          p.born = this.t;
          audio.play('ping');
        } else continue;
      }
      if (p.done && flat > 60) continue;
      if (!this.gaze && !p.done) {
        if (d < AUTO * k) {
          this._examine(p);
          return;
        }
        if (d < REACH * k && d < best) {
          best = d;
          hot = p;
        }
      }
      const hgt = p.pos.y - pos.y,
        note = `${fmt.km(d)}${Math.abs(hgt) > 2.5 ? ` · ${fmt.km(Math.abs(hgt))} ${hgt > 0 ? 'higher' : 'lower'}` : ''}`;
      pins.push({ bearing: (Math.atan2(v.x, -v.z) / D + 360) % 360, dist: fmt.km(d), done: p.done, always: !p.done });
      _b.copy(v).normalize().multiplyScalar(100).add(this.cam.position).project(this.cam);
      const vis = _b.z < 1 && Math.abs(_b.x) < 1.02 && Math.abs(_b.y) < 1.02;
      if (!this.gaze)
        hud.mark(p.card.id, {
          x: (_b.x * 0.5 + 0.5) * W,
          y: (0.5 - _b.y * 0.5) * H,
          label: p.name,
          note: p.done ? 'Collected' : note,
          kind: p.done ? 'done' : p.born && this.t - p.born < 5 ? 'ping' : '',
          visible: vis,
          near: p.done ? 0.6 : 1,
          onpick: d < REACH * k * 1.6 ? () => this._examine(p) : undefined
        });
    }
    hud.sweep();
    this.hot = this.gaze ? null : hot;
    ui.prompt(this.hot && !ui.titled ? `Examine: ${this.hot.name}` : null, 'interact', 'E');
    hud.aim(this.first ? (this.hot ? 'on hot' : 'on') : '');
    this._ct = (this._ct || 0) - dt;
    if (this._ct <= 0) {
      this._ct = 0.033;
      hud.drawCompass((((this.yaw / D) % 360) + 360) % 360, pins);
    }
  }

  /** Which layer of the sky the ship is in, in words. */
  _layer() {
    const y = this.pos.y,
      d = this.look.decks,
      i = d.findIndex((k) => y > k.base && y < k.top);
    if (i >= 0) return `In the ${d[i].name.charAt(0).toLowerCase()}${d[i].name.slice(1)}`;
    if (y >= d[0].top) return 'Above the clouds';
    if (y <= d[d.length - 1].base) return 'Below the clouds';
    return 'Between the cloud layers';
  }

  _panel(dt) {
    this._slow = (this._slow || 0) - dt;
    const { hud, world, look, pos } = this,
      f = world.facts;
    if (this._slow <= 0) {
      this._slow = 0.25;
      const a = airAt(look, pos.y),
        c = a.kelvin - 273.15;
      hud.subtitle(`${world.name} · ${this._layer()}`);
      hud.gauge('o2', 'Oxygen', '100%', 1);
      hud.gauge('suit', 'Suit temperature', fmt.temp(21.4));
      hud.gauge('g', 'Gravity', fmt.accel(f.gravity));
      hud.gauge(
        'h',
        pick(pos.y >= 0 ? { explorer: 'Height', scientist: 'Above 1 bar' } : { explorer: 'Depth', scientist: 'Below 1 bar' }),
        fmt.km(Math.abs(pos.y))
      );
      hud.gauge('p', 'Pressure', fmt.pressure(a.bar * 1e5), clamp(a.bar / 11, 0, 1), a.bar > 9);
      hud.gauge('out', 'Outside', fmt.temp(c));
    }
    hud.telemetry(() => {
      const a = airAt(look, pos.y),
        mu = look.air.mu,
        rho = (a.bar * 1e5 * mu) / 1000 / (8.314 * a.kelvin),
        sound = Math.sqrt((1.42 * 8.314 * a.kelvin) / (mu / 1000));
      return [
        'Flight',
        ['Speed', fmt.speed(this.speed * 1000)],
        ['Mach number', ((this.speed * 1000) / sound).toFixed(2)],
        ['Heading', `${Math.round((((this.yaw / D) % 360) + 360) % 360)}°`],
        ['Climb rate', fmt.speed(Math.sin(this.pitch) * this.speed * 1000)],
        ['Pitch', `${(this.pitch / D).toFixed(0)}°`],
        ['Bank', `${(this.bank / D).toFixed(0)}°`],
        'Air',
        ['Pressure', fmt.pressure(a.bar * 1e5)],
        ['Temperature', fmt.temp(a.kelvin - 273.15)],
        ['Density', fmt.density(rho)],
        ['Speed of sound', fmt.speed(sound)],
        ['Warms with depth', fmt.lapse(look.air.lapse)],
        'Planet',
        ['Gravity', fmt.accel(f.gravity)],
        ['Escape velocity', fmt.speed(f.escape * 1000)],
        ['Radius', fmt.km(f.radius)]
      ];
    });
  }

  resize(w, hgt) {
    this.cam.aspect = w / hgt;
    this.cam.updateProjectionMatrix();
    const p = this.app.director.pipeline;
    this.sea.resize(p.width, p.height);
  }

  layers() {
    return [
      { scene: this.far, camera: this.rose },
      { scene: this.near, camera: this.cam, clearDepth: true, soft: true }
    ];
  }

  /** Drawn outside the layers, but it must be compiled with them. */
  tools() {
    return [this.sea.tools()];
  }

  exit() {
    this.gone = true;
    skyBusy(false);
    this.unbind.forEach((f) => f());
    const { input, director, audio } = this.app;
    input.wantLock = false;
    input.unlock();
    this.touch?.dispose();
    this.hud?.dispose();
    this.tutor?.dispose();
    this.solo?.remove();
    director.renderer.shadowMap.enabled = false;
    this.plume.dispose();
    this.blaze.dispose();
    this.vapour.dispose();
    this.wisps.dispose();
    this.streaks.dispose();
    this.veil.material.dispose();
    this.sea.dispose();
    this.env.dispose();
    this.ship.dispose();
    this.light.shadow.dispose?.();
    director.pipeline.setSun(null, null, 0, 0);
    audio.engine(0);
    audio.wind(0);
  }
}
