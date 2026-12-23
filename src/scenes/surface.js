// A landing site: touchdown, exploring on foot, discoveries, and the way back to orbit.
// Metres, Y up, +X east, -Z north. The ship stands at the origin.
import * as THREE from 'three';
import { Terrain, shapeGround } from '../render/terrain.js';
import { Daylight } from '../render/daylight.js';
import { Shadows, casts } from '../render/shadow.js';
import { Rocks } from '../render/rocks.js';
import { Prints, track } from '../render/prints.js';
import { Stars } from '../render/stars.js';
import { Planet } from '../render/planet.js';
import { Plume } from '../render/plume.js';
import { Smoke, Grains, rand } from '../render/smoke.js';
import { Blast } from '../render/blast.js';
import { makeEffects } from '../render/weather.js';
import { Ship } from '../models/ship.js';
import { Astronaut, loadAstronaut } from '../models/astronaut.js';
import { makeProp, cable } from '../models/props.js';
import { disposeTree } from '../models/kit.js';
import { siteSetup } from '../worlds/sites.js';
import { LOOKS } from '../worlds/looks.js';
import { Walker } from './walk.js';
import { Flight } from './descent.js';
import { data } from '../app/data.js';
import { loadJSON } from '../app/assets.js';
import { hasCard } from '../app/store.js';
import { bus } from '../app/events.js';
import { pick } from '../app/level.js';
import { figures, fmt, render } from '../app/units.js';
import { setSetting, reducedMotion } from '../app/settings.js';
import { Hud } from '../ui/hud.js';
import { Tutor } from '../ui/tutor.js';
import { TouchControls } from '../ui/touch.js';
import { h, clear, icon } from '../ui/dom.js';
import { panel } from '../ui/shell.js';
import { coords } from '../ui/words.js';
import { preload } from '../ui/card.js';

const V = () => new THREE.Vector3(),
  D = Math.PI / 180,
  Y = V().set(0, 1, 0),
  clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  ss = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  },
  damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const _a = V(),
  _b = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
/** Unit vector for an azimuth from north and a height above the horizon, in degrees. */
const toward = (az, el, out = V()) =>
  out.set(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D));

export default class SurfaceScene {
  constructor(app, params) {
    this.app = app;
    this.params = params;
    this.tier = app.director.tier;
    this.world = data.worlds[params.world];
    this.place = this.world.sites.find((s) => s.id === params.site) || this.world.sites[0];
    this.site = siteSetup(this.place.id, this.world);
    this.vacuum = !this.site.air;
    this.t = 0;
    this.phase = 'land';
    this.unbind = [];
    this.solids = [];
    this.extras = [];
    this.scan = 0;
    this.wantLock = false;
  }

  async load(progress) {
    const { app, site, tier } = this,
      { renderer, pipeline } = app.director;
    this.far = new THREE.Scene();
    this.near = new THREE.Scene();
    this.farCam = new THREE.PerspectiveCamera(56, 1, 0.1, 4000);
    this.cam = new THREE.PerspectiveCamera(56, 1, 0.15, 90000);
    this.shadows = new Shadows(renderer, { size: Math.min(2048, tier.shadow) });
    this.day = new Daylight(site, this.shadows);
    this.near.add(this.day.dome, this.day.group);
    this.stars = new Stars();
    this.far.add(this.stars.object);
    progress.add(this.stars.ready, 0.6);
    this.stars.object.rotation.set(0.5, (site.sun[0] + 30) * D, 0.3);
    this.smoke = new Smoke(Math.round(360 * tier.smoke), pipeline.depth);
    this.near.add(this.smoke.object);
    progress.add(this.smoke.load(), 0.4);
    const tone = site.dustColor || site.ground.a.light.map((c, i) => (c + site.ground.a.dark[i]) * 0.62);
    this.dustTone = tone;
    this.grains = new Grains(Math.round(2600 * tier.smoke), { color: tone, size: 0.035 });
    this.near.add(this.grains.object);
    this.grains.u.uG.value = this.world.facts.gravity;
    const sc = this.day.sunCol,
      am = site.ambient || [0.1, 0.1, 0.1];
    this.grains.u.uLight.value.setRGB(sc.r * 0.24 + am[0], sc.g * 0.24 + am[1], sc.b * 0.24 + am[2]);
    const su = this.smoke.u;
    su.uSunDir.value.copy(this.day.sun);
    su.uSunCol.value.copy(sc).multiplyScalar(0.3);
    su.uSkyCol.value.setRGB(...am);
    su.uGroundCol.value.setRGB(...(site.bounce || am));
    // Shape the land while everything else downloads.
    const waits = Array.from({ length: 7 }, () => {
      let go;
      const p = new Promise((r) => {
        go = r;
      });
      progress.add(p, 1.2);
      return go;
    });
    const dem = site.dem ? (await loadJSON('terrain/dems.json'))[site.dem] : null;
    const setup = { ...site, dem: dem ? [dem.near, dem.mid, dem.far].filter(Boolean) : [] };
    const land = shapeGround(setup, this.day.sun.toArray(), () => waits.shift()?.())
      .then((d) => new Terrain(d, site.ground, this.day, tier).load())
      .finally(() => waits.forEach((go) => go()));
    const suit = loadAstronaut(tier.aniso);
    progress.add(land, 1);
    progress.add(suit, 1.5);
    this._sky(progress);
    [this.terrain] = await Promise.all([land, suit]);
    this.near.add(this.terrain.object);
    this.base = this.stand(0, 0);
    this.body = new Astronaut(await suit, tone);
    this._dress(this.body);
    this.near.add(this.body.object);
    this.body.object.visible = false;
    this.ship = new Ship();
    this.ship.setLegs(1);
    this.ship.setWings(0);
    this.ship.setLamps(1.4);
    this.day.adopt(this.ship.object);
    casts(this.ship.object);
    this.near.add(this.ship.object);
    this.plume = new Plume(renderer, {
      r0: 0.62,
      length: 14,
      spread: 1.7,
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
    this.plume.set({ throttle: 0 });
    if (site.dust !== 0) {
      this.blast = new Blast(this.terrain, this.day, tone, pipeline.depth, { air: !this.vacuum });
      this.near.add(this.blast.object);
    }
    if (site.entry) {
      this.blaze = new Plume(renderer, {
        r0: 2.9,
        length: 34,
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
      this.blaze.set({ throttle: 0 });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      this.solids.push({ x: Math.cos(a) * 3.1, z: Math.sin(a) * 3.1, r: 0.55, top: this.base + 1.6 });
    }
    this.solids.push({ x: 0, z: 0, r: 2.0, top: this.base + 9, under: this.base + 1.2 });
    this.prints = site.prints === false ? null : new Prints(this.day);
    if (this.prints) this.near.add(this.prints.object);
    this._furnish();
    if (site.rocks) {
      this.rocks = new Rocks(this.terrain, site.rocks, this.day, tier, {
        seed: site.seed || 1,
        clear: [{ x: 0, z: 0, r: 9 }, ...this.keep]
      });
      this.near.add(this.rocks.object);
      this.rocks.update(0, 0, true);
    }
    this.fx = makeEffects(this);
    this.walker = new Walker(this);
    this.walker.solids = this.solids;
    this.flight = new Flight(this);
    this.flight.begin();
    const hide = [
      this.ship.object,
      this.body.object,
      this.smoke.object,
      this.grains.object,
      ...(this.blast ? [this.blast.object] : []),
      ...(this.prints ? [this.prints.object] : []),
      ...this.extras
    ];
    this.terrain.aim(null, 0, 0);
    this.shadows.update(this.near, _b.set(0, this.base, 0), this.day.sun);
    this.near.environment = this.day.capture(renderer, this.near, _a.set(0, this.base + 2.2, 14), hide);
    this.near.environmentIntensity = 1;
    this.flight._pose(0);
    this.flight._camera(0);
    this._view();
  }

  /** What hangs in the sky: the parent planet or a neighbour, at its true size and place. */
  _sky(progress) {
    this.bodies = (this.site.sees || []).map((o) => {
      const p = new Planet(LOOKS[o.id], { segments: this.tier.segments }),
        r = (o.size * D) / 2,
        dist = 200;
      toward(o.at[0], o.at[1], p.object.position).multiplyScalar(dist);
      p.object.scale.setScalar(Math.sin(r) * dist);
      // North of the globe points at the local celestial pole; then it is spun until the right side faces us.
      const pole = toward(o.pole?.[0] ?? 0, o.pole?.[1] ?? this.place.lat),
        to = _a.copy(p.object.position).normalize().negate(),
        z = V().copy(to).addScaledVector(pole, -to.dot(pole)).normalize(),
        x = V().crossVectors(pole, z);
      p.object.quaternion.setFromRotationMatrix(_m.makeBasis(x, pole, z));
      p.spin.rotation.y = -Math.PI / 2 - (o.lon ?? 0) * D;
      p.object.visible = true;
      this.far.add(p.object);
      progress.add(p.load({ detail: 0.4, max: Math.min(this.tier.tex, o.size > 6 ? 4096 : 2048) }), 1.6);
      return { p, ...o };
    });
  }

  _dress(body) {
    body.mat.color.setScalar(this.site.suit ?? (this.vacuum ? 0.56 : 0.85));
    this.day.lit(body.mat);
    const f = body.mat.onBeforeCompile;
    body.mat.onBeforeCompile = (s) => {
      f(s);
      body.dress(s);
    };
    body.mat.customProgramCacheKey = () => 'daylight-suit';
    this.day.lit(body.visorMat);
    body.object.traverse((o) => {
      if (o.isMesh && o !== body.mesh && o.material !== body.lampMat) o.layers.enable(2);
    });
  }

  /** Height at which the ship's feet stand. */
  stand(x, z) {
    let hgt = -1e9;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      hgt = Math.max(hgt, this.terrain.level(x + Math.cos(a) * 3.1, z + Math.sin(a) * 3.1, 0.3));
    }
    return hgt - 0.04;
  }

  // --- things to find ---------------------------------------------------------------------------

  _furnish() {
    this.keep = [];
    const { site, terrain, day } = this,
      put = (name, at, turn = 0, options = {}, tiltBy = 0.7) => {
        const p = makeProp(name, day, options);
        if (!p) return null;
        const x = at[0],
          z = -at[1],
          th = Math.PI - turn * D,
          c = Math.cos(th),
          s = Math.sin(th),
          o = new THREE.Group();
        let R = 0.4;
        for (const q of p.solids) R = Math.max(R, Math.hypot(q.x, q.z) + q.r);
        const y = terrain.level(x, z, Math.min(3, R * 0.7));
        o.position.set(x, y, z);
        terrain.normal(x, z, Math.max(0.6, R * 0.8), _a);
        _a.lerp(Y, 1 - tiltBy).normalize();
        o.quaternion.setFromUnitVectors(Y, _a).multiply(_q.setFromAxisAngle(Y, th));
        o.add(p.object);
        casts(o);
        this.near.add(o);
        this.extras.push(o);
        for (const q of p.solids)
          this.solids.push({ x: x + q.x * c + q.z * s, z: z - q.x * s + q.z * c, r: q.r, top: y + q.top });
        this.keep.push({ x, z, r: R + 0.6 });
        for (const path of p.cables || []) {
          const m = cable(
            path,
            (px, pz) => [x + px * c + pz * s, z - px * s + pz * c],
            (px, pz) => terrain.height(px, pz),
            day
          );
          this.near.add(m);
          this.extras.push(m);
        }
        return { o, lamp: p.lamp, r: R, top: Math.max(0.9, ...p.solids.map((q) => q.top)), y };
      };
    for (const p of site.props || []) put(p.name, p.at, p.turn, p.options, p.tilt);
    for (const t of site.tracks || [])
      for (const off of t.gauge ? [-t.gauge / 2, t.gauge / 2] : [0]) {
        const m = track(
          terrain,
          day,
          t.path.map(([x, n]) => [x, -n]),
          { ...t, off }
        );
        this.near.add(m);
        this.extras.push(m);
      }
    this.points = data.byWorld[this.world.id]
      .filter((c) => c.find?.in === 'surface' && c.find.site === this.place.id)
      .map((card) => {
        const f = card.find,
          x = f.at[0],
          z = -f.at[1],
          prop = f.prop === 'none' ? null : put(f.prop || 'beacon', f.at, f.turn ?? Math.atan2(-x, z) / D, f.options),
          y = prop ? prop.y : terrain.height(x, z);
        return {
          card,
          x,
          z,
          y,
          up: f.up ?? (prop ? prop.top + 0.55 : 1.5),
          lamp: prop?.lamp,
          reach: (f.reach ?? 0) + Math.max(3.4, (prop?.r || 0) + 2.3),
          done: hasCard(card.id),
          seen: !f.hidden || hasCard(card.id),
          name: f.name || card.title,
          born: 0
        };
      });
  }

  line(kind) {
    return this.place[kind] || null;
  }

  // --- life cycle -------------------------------------------------------------------------------

  enter() {
    const { app, world, place, site } = this,
      { ui, input, audio, game } = app;
    game.where = world.id;
    this.hud = new Hud(app, { mode: 'surface', compass: true });
    this.hud.accent(world.accent);
    this.hud.place(place.name, this._where(), coords(place.lat, place.lon));
    this.hud.discoveries(world.id);
    this.hud.quiet(true);
    this.hud.mind(this.flight.el);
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
    audio.mood(site.mood || 'landing');
    game.log(`Descending to ${place.name}.`, 'Navigation');
    this.skipBtn = h(
      'button.btn',
      { type: 'button', onclick: () => this.skip() },
      h('span.key', { hidden: input.isTouch }, 'X'),
      'Skip landing'
    );
    this.solo = h('div.solo', null, this.skipBtn);
    ui.layer.append(this.solo);
    if (this.flight.manual) {
      input.wantLock = false;
      if (input.isTouch)
        this.touch = new TouchControls(app, [
          { action: 'jump', icon: 'up', label: 'Thrust', big: true },
          { action: 'down', icon: 'down', label: 'Sink' }
        ]);
    }
  }

  _where() {
    const w = this.world,
      p = w.parent && data.worlds[w.parent];
    return w.id === 'moon' ? 'The Moon' : p ? `${w.name}, moon of ${p.name}` : w.name;
  }

  skip() {
    if (this.phase !== 'land' || this._skipped) return;
    this._skipped = true;
    this.app.audio.play('click');
    this.cutTo(() => {
      this.flight.land();
      this._explore();
    });
  }

  /** Quick dip to black around a change of place. */
  async cutTo(fn) {
    const d = this.app.director;
    await d.fadeTo(1, 0.28);
    if (this.gone) return;
    fn();
    d.fadeTo(0, 0.5);
  }

  settled() {
    if (this._skipped) return;
    this.cutTo(() => this._explore());
  }

  /** Boots on the ground. */
  _explore() {
    const { app, site, world, place, walker } = this,
      { ui, input, audio, game } = app;
    if (this.phase !== 'land') return;
    this.phase = 'walk';
    this.solo.remove();
    this.touch?.dispose();
    this.touch = null;
    this.flight.el.hidden = true;
    ui.hush();
    this.hud.quiet(false);
    audio.engine(0);
    audio.wind(site.wind?.[0] || 0, site.wind?.[1] || 'soft');
    this.shadows.reset();
    const out = site.door ?? site.look ?? 0,
      d = site.start?.[0] ?? 9.5,
      x = this.ship.object.position.x + Math.sin(out * D) * d,
      z = this.ship.object.position.z - Math.cos(out * D) * d;
    const dx = this.ship.object.position.x,
      dz = this.ship.object.position.z;
    for (let i = 0; i < 5; i++) {
      const s = this.solids[i];
      s.x += dx;
      s.z += dz;
    }
    walker.place(x, z, site.look ?? out);
    this.body.object.visible = true;
    this.hud.show(true);
    this.intro = reducedMotion() ? 0 : 4.2;
    this._acts();
    audio.mood(world.mood);
    game.arrived(world.id, 'surface');
    ui.title(place.name, render(pick(place.note)));
    game.log(`Outside on ${world.id === 'moon' ? 'the Moon' : world.name}. All suit systems are good.`, 'Suit');
    setTimeout(() => {
      if (!this.gone && this.phase === 'walk') game.say(this.line('arrive'));
    }, 6800);
    this.wantLock = true;
    input.wantLock = true;
    if (input.isTouch)
      this.touch = new TouchControls(app, [
        { action: 'view', icon: 'eye', label: 'View' },
        { action: 'pulse', icon: 'pulse', label: 'Survey' },
        { action: 'interact', icon: 'hand', label: 'Examine' },
        { action: 'jump', icon: 'up', label: world.mode === 'hover' ? 'Rise' : 'Jump', big: true },
        ...(world.mode === 'hover' ? [{ action: 'down', icon: 'down', label: 'Sink' }] : [])
      ]);
    const hover = world.mode === 'hover',
      sfc = () => this.phase === 'walk' && !this.intro && !this.gaze;
    this.tutor = new Tutor(app, [
      {
        id: 'surface.look',
        icon: 'eye',
        text: 'Move the mouse to look around. Click the view once so that it follows your mouse.',
        drag: 'Hold the mouse button and drag to look around.',
        touch: 'Drag on the right side of the screen to look around.',
        when: sfc,
        done: () => walker.looked > 1.6
      },
      {
        id: 'surface.walk',
        icon: 'run',
        text: hover
          ? 'Fly with W, A, S and D. Space takes you up and C takes you down.'
          : 'Walk with W, A, S and D. Hold Shift to go faster.',
        touch: hover
          ? 'Use the left pad to fly. Rise and Sink change your height.'
          : 'Use the left pad to walk. Push it all the way to go faster.',
        when: sfc,
        done: () => walker.walked > 7
      },
      ...(hover
        ? []
        : [
            {
              id: 'surface.jump',
              icon: 'up',
              text: 'Press Space to jump. Keep it held and your suit’s jets will lift you.',
              touch: 'Tap Jump. Keep it held and your suit’s jets will lift you.',
              when: sfc,
              done: () => walker.jumped
            }
          ]),
      {
        id: 'surface.point',
        icon: 'hand',
        text: 'Diamonds on the compass are discoveries. Go to one and press E.',
        touch: 'Diamonds on the compass are discoveries. Go to one and tap Examine.',
        when: () => sfc() && this.points.some((p) => p.seen && !p.done),
        done: () => this.points.some((p) => p.done)
      },
      {
        id: 'surface.pulse',
        icon: 'pulse',
        text: 'Some discoveries are hidden. Press F to send out a survey pulse.',
        touch: 'Some discoveries are hidden. Tap Survey to send out a pulse.',
        when: () => sfc() && this.points.some((p) => p.done),
        done: () => this._pulsed
      },
      {
        id: 'surface.view',
        icon: 'eye',
        text: 'Press V to look out through your own visor.',
        touch: 'Tap View to look out through your own visor.',
        when: () => sfc() && this._pulsed,
        done: () => this._viewed
      },
      {
        id: 'surface.home',
        icon: 'ship',
        text: 'When you have finished here, walk back to the ship and climb aboard. You can also open the map with M.',
        touch: 'When you have finished here, walk back to the ship and climb aboard. You can also open the map.',
        when: () => sfc() && this.points.filter((p) => p.done).length > 2,
        done: () => this._boarded,
        least: 6
      }
    ]);
  }

  _acts() {
    const box = clear(this.hud.actions),
      far =
        this.phase === 'walk' &&
        Math.hypot(this.walker.pos.x - this.ship.object.position.x, this.walker.pos.z - this.ship.object.position.z) > 90;
    this._farShown = far;
    if (far)
      box.append(
        h(
          'button.btn',
          { type: 'button', onclick: () => this._home() },
          h('span.key', { hidden: this.app.input.isTouch }, 'H'),
          'Back to the ship'
        )
      );
  }

  _home() {
    if (this._homing || this.phase !== 'walk') return;
    if (this.home < 14) {
      this.app.ui.toast('The ship is right here.');
      return;
    }
    this._homing = true;
    this.cutTo(() => {
      this._homing = false;
      const out = this.site.door ?? this.site.look ?? 0,
        s = this.ship.object.position;
      this.walker.place(s.x + Math.sin(out * D) * 5.9, s.z - Math.cos(out * D) * 5.9, out + 180); // close enough to climb aboard
      this.shadows.reset();
      this._acts();
    });
  }

  // --- input ------------------------------------------------------------------------------------

  _press(a) {
    if (this.app.director.switching) return;
    if (this.phase === 'land') {
      if (a === 'skip') this.skip();
      return;
    }
    // Once a card is closed every key works again, even while the view still swings back.
    if (this.phase !== 'walk' || (this.gaze && !this.gaze.back)) return;
    if (this.intro) this.intro = Math.min(this.intro, 0.6);
    if (a === 'jump') this.walker.jump();
    else if (a === 'view') {
      this.walker.setView(!this.walker.first);
      this._viewed = true;
      setSetting('view', this.walker.first ? 'first' : 'third');
      this.app.audio.play('lamp');
    } else if (a === 'pulse') this._pulse();
    else if (a === 'home') this._home();
    else if (a === 'interact') {
      if (this.hot) this._examine(this.hot);
      else if (this.atShip) this._board();
    }
  }

  _pulse() {
    if (this.scan > 0) return;
    this.scan = 0.001;
    this._pulsed = true;
    this.app.audio.play('pulse');
    const p = this.walker.pos;
    this.terrain.u.uScan.value.set(p.x, p.z, 0, 1);
    let n = 0;
    for (const q of this.points)
      if (!q.seen && Math.hypot(q.x - p.x, q.z - p.z) < 130) {
        n++;
        q.wait = Math.hypot(q.x - p.x, q.z - p.z) / 62;
      }
    if (!n) {
      const left = this.points.some((q) => !q.seen);
      setTimeout(() => {
        if (!this.gone)
          this.app.ui.toast(left ? 'Nothing hidden near here. Try somewhere else.' : 'No hidden points are left here.');
      }, 2100);
    }
  }

  _examine(p) {
    const { app, walker } = this;
    this.hot = null;
    app.ui.prompt(null);
    app.audio.play('scan');
    p.seen = true;
    preload(p.card);
    const f = p.card.find;
    walker.frozen = true;
    const g = { p, t: 0, q0: this.cam.quaternion.clone(), f0: this.cam.fov, p0: this.cam.position.clone(), hold: 1.15 };
    if (f.view) {
      g.hold = reducedMotion() ? 1.2 : 3.0;
      const d = f.view.length > 3 ? null : toward(f.view[0], f.view[1], V());
      g.dir = d;
      g.f1 = f.view[2] || 34;
    } else {
      g.f1 = this.cam.fov * 0.86;
    }
    this.gaze = g;
  }

  _lookAt(dt) {
    const g = this.gaze,
      w = this.walker,
      c = this.cam;
    g.t += dt;
    if (g.back) {
      const k = ss(0, 0.7, g.t);
      c.quaternion.copy(g.q1).slerp(_q.copy(c.quaternion), k);
      c.position.lerpVectors(g.p1, _a.copy(c.position), k);
      const f = c.fov;
      c.fov = g.fEnd + (f - g.fEnd) * k;
      c.updateProjectionMatrix();
      if (g.t > 0.7) {
        this.gaze = null;
        c.fov = f;
        c.updateProjectionMatrix();
        this.body.firstPerson(w.first);
      }
      return;
    }
    const k = ss(0, g.dir ? 1.5 : 0.8, g.t);
    w.reach = g.dir ? 0 : Math.min(1, g.t * 3);
    const face = Math.atan2(g.p.x - w.pos.x, -(g.p.z - w.pos.z));
    w.face += Math.atan2(Math.sin(face - w.face), Math.cos(face - w.face)) * (1 - Math.exp(-6 * dt));
    if (g.dir) {
      this.body.eyes(_a);
      _a.addScaledVector(g.dir, 0.25);
      _a.y += 0.05;
      c.position.lerpVectors(g.p0, _a, k);
      if (k > 0.55 && !w.first) this.body.firstPerson(true);
      _q.setFromRotationMatrix(_m.lookAt(_b.set(0, 0, 0), g.dir, Y));
    } else {
      _b.set(g.p.x, g.p.y + Math.min(1.2, g.p.up * 0.6), g.p.z);
      c.position.copy(g.p0);
      _q.setFromRotationMatrix(_m.lookAt(c.position, _b, Y));
    }
    c.quaternion.copy(g.q0).slerp(_q, g.dir ? k : k * 0.55);
    c.fov = g.f0 + (g.f1 - g.f0) * k;
    c.updateProjectionMatrix();
    if (g.t < g.hold || g.shown) return;
    g.shown = true;
    g.q1 = c.quaternion.clone();
    g.p1 = c.position.clone();
    g.fEnd = c.fov;
    g.p.done = true;
    this.app.game.collect(g.p.card.id);
    g.back = true;
    g.t = 0;
    w.frozen = false;
    w.reach = 0;
  }

  _board() {
    const { app } = this,
      { ui, game } = app;
    app.audio.play('latch');
    this._boarded = true;
    const w = this.world,
      n = game.found(w.id);
    let entry;
    const act = (fn) => () => {
      entry.close();
      fn();
    };
    const left = this.points.filter((p) => !p.done).length;
    const body = h(
      'div.board',
      null,
      h(
        'p',
        left
          ? `You have ${n.got} of ${n.all} cards from ${w.id === 'moon' ? 'the Moon' : w.name}. ${left === 1 ? 'One discovery is' : `${left} discoveries are`} still waiting here.`
          : 'You have found everything at this landing site.'
      ),
      h(
        'div.row',
        null,
        h('button.btn.primary', { type: 'button', onclick: act(() => this._leave()) }, icon('up'), 'Lift off'),
        data.quizzes[w.id]
          ? h('button.btn', { type: 'button', onclick: act(() => game.openQuiz(w.id)) }, icon('quiz'), 'Take the quiz')
          : null,
        h('button.btn', { type: 'button', onclick: () => entry.close() }, 'Stay longer')
      )
    );
    entry = ui.open(panel('Aboard the Meridian', body, { cls: 'small', onclose: () => entry.close() }), {
      label: 'Aboard the Meridian',
      cls: 'centre'
    });
  }

  _leave() {
    if (this.phase !== 'walk') return;
    const { input, ui, audio, game } = this.app;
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
    audio.breath(null);
    audio.thruster(0);
    game.log(`Lifting off from ${this.place.name}.`, 'Navigation');
    this.phase = 'wait';
    this.cutTo(() => {
      this.phase = 'leave';
      this.body.object.visible = false;
      this.body.firstPerson(false);
      this.app.director.pipeline.u.uVisor.value = 0;
      audio.mood('landing');
      this.shadows.reset();
      this.flight.liftOff();
    });
  }

  away() {
    this.app.game.toOrbit(this.world.id, { from: 'surface' });
  }

  // --- small effects ----------------------------------------------------------------------------

  /** A little dust thrown up at a point. */
  puff(x, y, z, k = 1) {
    if (this.site.dust === 0) return;
    const n = Math.round(16 * k * this.tier.smoke);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283,
        v = rand(0.3, 1.5) * k;
      this.grains.spawn(
        x + Math.cos(a) * 0.16,
        y + 0.03,
        z + Math.sin(a) * 0.16,
        Math.cos(a) * v,
        rand(0.3, 1.3) * k * (this.vacuum ? 1 : 0.8),
        Math.sin(a) * v,
        rand(0.5, this.vacuum ? 1.7 : 0.7),
        rand(0.25, 0.8)
      );
    }
    if (!this.vacuum && k > 0.7)
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * 6.283;
        this.smoke.emit({
          x: x + Math.cos(a) * 0.3,
          y: y + 0.15,
          z: z + Math.sin(a) * 0.3,
          vx: Math.cos(a) * 0.9,
          vy: 0.25,
          vz: Math.sin(a) * 0.9,
          s0: 0.25,
          s1: rand(0.9, 1.6) * k,
          life: rand(1.2, 2.4),
          alpha: 0.28,
          drag: 1.4,
          rise: 0.05,
          turb: 0.1,
          tone: this.dustTone,
          wind: 0.5
        });
      }
  }

  footfall(x, z, yaw, strength) {
    const y = this.terrain.height(x, z);
    if (this.site.sea != null && y < this.site.sea + 0.02) {
      this.app.audio.step('water', 0.6, false);
      return;
    }
    this.terrain.normal(x, z, 0.16, _a);
    if (this.prints && this.terrain.mask(x, z).rock < 0.62 && this.walker.pos.y < y + 0.12) this.prints.add(x, y, z, yaw, _a);
    this.puff(x, y, z, 0.28 + 0.32 * strength);
    this.body.dirt.value = Math.min(0.9, this.body.dirt.value + 0.0035 * (this.site.dust ?? 1));
  }

  /** Suit jets: faint vapour, and dust when close to the ground. */
  jets(w, dt) {
    this._ja = (this._ja || 0) + dt * 30 * this.tier.smoke * w.jet;
    let g = 0;
    while (this._ja > 1 && g++ < 4) {
      this._ja--;
      const side = Math.random() < 0.5 ? -1 : 1,
        bx = Math.cos(w.face) * side * 0.27 - Math.sin(w.face) * 0.3,
        bz = Math.sin(w.face) * side * 0.27 + Math.cos(w.face) * 0.3;
      this.smoke.emit({
        x: w.pos.x + bx,
        y: w.pos.y + 1.05,
        z: w.pos.z + bz,
        vx: w.vel.x + bx * 0.8,
        vy: w.vel.y - 4.5,
        vz: w.vel.z + bz * 0.8,
        s0: 0.04,
        s1: 0.5,
        life: 0.35,
        alpha: 0.1,
        drag: 0.4,
        turb: 0,
        tone: [1, 1, 1],
        wind: 0,
        fadeIn: 0.04
      });
      if (w.above < 3 && !(this.site.dust === 0)) {
        const a = Math.random() * 6.283,
          v = rand(1.5, 5),
          x = w.pos.x + Math.cos(a) * 0.3,
          z = w.pos.z + Math.sin(a) * 0.3;
        for (let i = 0; i < 3; i++)
          this.grains.spawn(
            x,
            this.terrain.height(x, z) + 0.03,
            z,
            Math.cos(a) * v,
            rand(0.1, 0.9),
            Math.sin(a) * v,
            rand(0.4, 1.1),
            rand(0.3, 0.8)
          );
      }
    }
  }

  shore() {
    this.app.ui.toast(this.site.seaNote || 'Your boots stay on dry land here.');
  }

  // --- every frame ------------------------------------------------------------------------------

  update(dt, time) {
    this.t += dt;
    const { cam, walker, flight, app } = this;
    if (this.phase === 'land' || this.phase === 'leave' || (this.phase === 'wait' && flight.mode === 'up')) flight.update(dt);
    else if (this.phase === 'walk') {
      if (this.intro) {
        this.intro = Math.max(0, this.intro - dt);
        if (app.input.steer || app.input.move.y || Math.abs(app.input.look.x) + Math.abs(app.input.look.y) > 0.02)
          this.intro = Math.min(this.intro, 0.9);
        walker.frozen = this.intro > 0.9;
        walker.update(dt);
        this._introShot();
        if (!this.intro) walker.frozen = false;
      } else walker.update(dt);
      if (this.gaze) this._lookAt(dt);
      this._discover(dt);
    }
    if (this.phase === 'land' && flight.manual && flight.phase === 'fall') {
      this._mark('target', 0, this.base, 0, 'Landing spot', '', 'home', 1);
      this.hud.sweep();
    }
    this._view();
    const f = this._focus(_b);
    this.rocks?.update(this.phase === 'walk' ? walker.pos.x : 0, this.phase === 'walk' ? walker.pos.z : 0);
    this.shadows.update(this.near, f, this.day.sun);
    this.smoke.update(dt, cam);
    this.grains.update(dt, app.director.height * app.director.pipeline.scale);
    this.blast?.update(dt);
    this.prints?.update(dt);
    this.plume.update(cam, time);
    this.blaze?.update(cam, time);
    this.fx.update(dt, this.t);
    this.tutor?.update(dt);
    this._lights(dt);
    if (this.phase === 'walk') this._panel(dt);
  }

  _introShot() {
    const k = ss(0, 1, 1 - this.intro / 4.2),
      w = this.walker,
      c = this.cam;
    if (w.first || k >= 1) return;
    const a = w.yaw + (1 - k) * 2.55,
      d = 3.0 + 1.4 * k,
      e = -0.02 + (1 - k) * 0.06;
    _a.set(w.pos.x - Math.sin(a) * d, w.pos.y + 1.52 + e * d, w.pos.z + Math.cos(a) * d);
    _a.y = Math.max(_a.y, this.terrain.height(_a.x, _a.z) + 0.35);
    const p = c.position.clone(),
      q = c.quaternion.clone(),
      j = ss(0.72, 1, k);
    c.position.copy(_a).lerp(p, j);
    _q.setFromRotationMatrix(
      _m.lookAt(
        _a,
        _b.set(
          w.pos.x - Math.cos(a) * 0.9 * (c.aspect > 1.2 ? 1 - k : 0),
          w.pos.y + 1.42,
          w.pos.z - Math.sin(a) * 0.9 * (c.aspect > 1.2 ? 1 - k : 0)
        ),
        Y
      )
    );
    c.quaternion.copy(_q).slerp(q, j);
  }

  _focus(out) {
    const c = this.cam;
    if (this.phase === 'walk') {
      c.getWorldDirection(out);
      out.y = 0;
      out.normalize().multiplyScalar(5.5).add(this.walker.pos);
      return out;
    }
    const s = this.ship.object.position,
      k = this.flight.h,
      sun = this.day.sun;
    return out.set(
      s.x - ((sun.x * k) / Math.max(0.15, sun.y)) * 0.5,
      Math.min(s.y, this.base + 45),
      s.z - ((sun.z * k) / Math.max(0.15, sun.y)) * 0.5
    );
  }

  _view() {
    const c = this.cam;
    c.near = this.phase === 'walk' ? 0.12 : 0.5;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.day.update(c, this.t);
    this.terrain.aim(c);
    const f = this.farCam;
    f.fov = c.fov;
    f.aspect = c.aspect;
    f.updateProjectionMatrix();
    f.quaternion.copy(c.quaternion);
    f.position.set(0, 0, 0);
    f.updateMatrixWorld();
    for (const b of this.bodies) b.p.update(f.position, this.day.sun, this.t);
    this.stars.update(this.app.director.pipeline.scale, this.t);
  }

  _lights(dt) {
    const pipe = this.app.director.pipeline,
      s = this.site,
      w = this.walker,
      first = this.phase === 'walk' && (w.first || (this.gaze?.dir && !this.gaze.back));
    this._vz = damp(this._vz || 0, first ? 1 : 0, 7, dt);
    pipe.u.uVisor.value = this._vz;
    pipe.u.uFrost.value = s.frost ? this._vz * s.frost : 0;
    pipe.u.uExposure.value = s.exposure ?? 1;
    pipe.u.uVignette.value = 0.42;
    pipe.u.uBloom.value = s.bloom ?? 0.055;
    pipe.setSun(
      this.cam,
      this.day.sun,
      this.day.discRadius,
      s.flare ?? (this.day.airless ? 0.62 : 0.34),
      24,
      (this._sc ||= new THREE.Color(...(s.sunColor || [1, 0.96, 0.9])))
    );
    const st = s.stars ?? (this.day.airless ? 0.42 : 0);
    this.stars.object.visible = st > 0;
    this.stars.set(st, st * 0.42, 0);
    this.body.visorMat.envMapIntensity = 1.15;
  }

  // --- discoveries and read-outs -----------------------------------------------------------------

  _mark(id, x, y, z, label, note, kind, near, onpick) {
    _a.set(x, y - this.day.drop(x, z), z).project(this.cam);
    const W = innerWidth,
      H = innerHeight,
      vis = _a.z < 1 && _a.z > -1 && Math.abs(_a.x) < 1.02 && Math.abs(_a.y) < 1.02;
    this.hud.mark(id, { x: (_a.x * 0.5 + 0.5) * W, y: (-_a.y * 0.5 + 0.5) * H, label, note, kind, visible: vis, near, onpick });
  }

  _discover(dt) {
    const w = this.walker,
      p = w.pos,
      hud = this.hud,
      ui = this.app.ui,
      lamp = 0.35 + 0.65 * Math.max(0, Math.sin(this.t * 2.6)) ** 6;
    let hot = null,
      best = 1e9;
    const pins = (this._pins ||= []);
    pins.length = 0;
    const S = this.ship.object.position;
    if (this.scan > 0) {
      this.scan += dt;
      const r = this.scan * 62,
        u = this.terrain.u.uScan.value;
      u.z = r;
      u.w = 0.9 * (1 - ss(70, 140, r));
      if (r > 145) {
        this.scan = 0;
        u.w = 0;
      }
    }
    for (const q of this.points) {
      if (q.wait != null) {
        q.wait -= dt;
        if (q.wait <= 0) {
          q.wait = null;
          q.seen = true;
          q.born = this.t;
          this.app.audio.play('ping');
        }
      }
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      q.d = d;
      if (q.lamp) q.lamp.color.setRGB(...(q.done ? [0.1, 0.12, 0.13] : [30 * lamp, 15 * lamp, 4 * lamp]));
      if (!q.seen) {
        if (d < 7) {
          q.seen = true;
          q.born = this.t;
          this.app.audio.play('ping');
        } else continue;
      }
      const dy = Math.abs(q.y - p.y);
      if (d < q.reach && dy < 5 && d < best) {
        best = d;
        hot = q;
      }
      const b = Math.atan2(q.x - p.x, -(q.z - p.z)) / D;
      pins.push({ bearing: (b + 360) % 360, dist: fmt.length(Math.round(d)), done: q.done, always: !q.done });
      if (!this.gaze && !this.intro && (!q.done || d < 40))
        this._mark(
          q.card.id,
          q.x,
          q.y + q.up,
          q.z,
          q.name,
          fmt.length(Math.round(d)),
          q.done ? 'done' : q.born && this.t - q.born < 5 ? 'ping' : '',
          q.done ? 0.75 : d < 2 ? 0.4 : 1
        );
    }
    const hs = Math.hypot(S.x - p.x, S.z - p.z);
    this.atShip = hs < 6.2 && w.above < 3;
    if (hs > 26 && !this.gaze && !this.intro)
      this._mark('home', S.x, S.y + 10.5, S.z, 'Ship', fmt.length(Math.round(hs)), 'home', 0.9);
    pins.push({ bearing: (Math.atan2(S.x - p.x, -(S.z - p.z)) / D + 360) % 360, dist: 'Ship', done: true, always: hs > 26 });
    hud.sweep();
    if (hot !== this.hot) this.hot = this.gaze ? null : hot;
    if (this.gaze || this.intro > 0.5) ui.prompt(null);
    else if (this.hot) ui.prompt(this.hot.done ? `Read again: ${this.hot.card.title}` : `Examine: ${this.hot.name}`);
    else if (this.atShip) ui.prompt('Climb aboard');
    else ui.prompt(null);
    hud.aim(w.first ? (this.hot ? 'on hot' : 'on') : '');
    this._ct = (this._ct || 0) - dt;
    if (this._ct <= 0) {
      this._ct = 0.033;
      hud.drawCompass(w.heading(), pins);
    }
    if (hs > 90 !== this._farShown) this._acts();
    if (hs < 9) w.o2 = Math.min(1, w.o2 + dt * 0.1);
    this.home = hs;
  }

  _panel(dt) {
    const w = this.walker,
      f = this.world.facts,
      hud = this.hud;
    this._slow = (this._slow || 0) - dt;
    this.app.audio.breath((w.first ? 0.22 : 0.05) + 0.5 * w.effort);
    if (this._slow <= 0) {
      this._slow = 0.4;
      const low = w.o2 < 0.22,
        warm = 21 + w.effort * 1.6 + (f.temp?.mean > 100 ? 1.2 : 0);
      hud.gauge('o2', 'Oxygen', `${Math.round(w.o2 * 100)}%`, w.o2, low);
      hud.gauge('suit', 'Suit temperature', fmt.temp(warm));
      hud.gauge('g', 'Gravity', fmt.accel(f.gravity));
      hud.gauge('out', 'Outside', fmt.temp(this.site.temp ?? f.temp.mean ?? f.temp.min));
      if (low && !this._lowSaid) {
        this._lowSaid = true;
        this.app.game.say({
          explorer: 'Your oxygen is getting low. Walk near the ship and it will fill up again.',
          scientist: 'Oxygen reserve at 22 per cent. The ship will top you up within a few metres.'
        });
      }
      if (!low) this._lowSaid = false;
    }
    hud.telemetry(() => {
      const n = this.terrain.normal(w.pos.x, w.pos.z, 1.2, _a),
        slope = Math.acos(clamp(n.y, -1, 1)) / D,
        m = 75 + 95,
        g = f.gravity,
        jump = w.jumpV ** 2 / (2 * w.gEff),
        sun = this.site.sun;
      return [
        'Position',
        ['East of ship', fmt.length(w.pos.x - this.ship.object.position.x)],
        ['North of ship', fmt.length(-(w.pos.z - this.ship.object.position.z))],
        ['Height above ship', fmt.length(w.pos.y - this.base)],
        ['Heading', `${Math.round(w.heading())}°`],
        ['Slope underfoot', `${slope.toFixed(0)}°`],
        ['Speed', fmt.speed(w.speed)],
        'Gravity',
        ['Local', fmt.accel(g)],
        ['Of Earth’s', `${figures((g / 9.81) * 100)}%`],
        ['You and suit weigh', fmt.force(m * g)],
        w.floaty ? ['Hover height', fmt.length(w.lift)] : ['Jump height', fmt.length(jump)],
        ...(w.leap > jump * 1.05 ? [['Full-strength jump', fmt.length(w.leap)]] : []),
        [`Fall from ${fmt.length(10)}`, fmt.duration(Math.sqrt(20 / g))],
        ['Escape velocity', fmt.speed((f.escape || Math.sqrt(2 * g * f.radius * 1000) / 1000) * 1000)],
        'Surroundings',
        ['Pressure', fmt.pressure(this.site.pressure ?? f.pressure ?? 0)],
        ['Sun height', `${sun[1].toFixed(0)}°`],
        ['Sun direction', `${sun[0].toFixed(0)}°`],
        ['Horizon', fmt.length(Math.sqrt(2 * f.radius * 1000 * 1.7))]
      ];
    });
  }

  resize(w, hgt) {
    this.cam.aspect = this.farCam.aspect = w / hgt;
    this.cam.updateProjectionMatrix();
    this.farCam.updateProjectionMatrix();
  }

  layers() {
    return [
      { scene: this.far, camera: this.farCam },
      { scene: this.near, camera: this.cam, clearDepth: true, soft: true }
    ];
  }

  exit() {
    this.gone = true;
    this.unbind.forEach((f) => f());
    const { input, director, audio } = this.app;
    input.wantLock = false;
    input.unlock();
    this.touch?.dispose();
    this.hud?.dispose();
    this.tutor?.dispose();
    this.solo?.remove();
    this.flight?.dispose();
    this.fx?.dispose();
    this.prints?.dispose();
    this.rocks?.dispose();
    this.extras.forEach((o) => disposeTree(o));
    this.bodies?.forEach((b) => b.p.dispose());
    this.stars.dispose();
    this.plume?.dispose();
    this.blaze?.dispose();
    this.blast?.dispose();
    this.smoke.dispose();
    this.grains.dispose();
    this.ship?.dispose();
    this.body?.dispose();
    this.terrain?.dispose();
    this.day.dispose();
    this.shadows.dispose();
    director.pipeline.setSun(null, null, 0, 0);
    audio.engine(0);
    audio.thruster(0);
    audio.breath(null);
  }
}
