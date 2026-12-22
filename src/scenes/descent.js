// Landing and lift-off. One guidance law flies the ship. With landing help switched off the player steers the last few
// hundred metres and the autopilot only leans in when it must, so every landing ends well.
import * as THREE from 'three';
import { settings, reducedMotion } from '../app/settings.js';
import { fmt } from '../app/units.js';
import { h } from '../ui/dom.js';
import { rand } from '../render/smoke.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)),
  ss = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
const V = () => new THREE.Vector3(),
  Y = V().set(0, 1, 0),
  _a = V(),
  _b = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  D = Math.PI / 180;

const TOP = 1500,
  OUT = 2100,
  FREE = 380;

export class Flight {
  constructor(scene) {
    this.s = scene;
    const a = (scene.site.approach ?? scene.site.sun[0] + 128) * D;
    this.dir = V().set(Math.sin(a), 0, -Math.cos(a));
    this.right = V().set(Math.cos(a), 0, Math.sin(a));
    this.p = V();
    this.v = V();
    /* cameras on the ground stand on the sunlit side, away from the flight path */ this.side =
      Math.sin((a / D + 180 - scene.site.sun[0]) * D) > 0 ? -1 : 1;
    this.h = 0;
    this.vh = 0;
    this.throttle = 0;
    this.t = 0;
    this.tilt = V();
    this.yawL = 0;
    this.pitchL = 0;
    this.look = V();
    this.fov = 48;
    this.done = false;
    this.squat = 0;
    this.acc = 0;
    this.said = new Set();
    this.shot = '';
    this.box = {};
    const cell = (k, label) => h('div', null, h('dt', label), (this.box[k] = h('dd.num', '0')));
    this.el = h(
      'dl.descent',
      { hidden: true },
      cell('h', 'Height'),
      cell('v', 'Falling at'),
      cell('d', 'Off target'),
      cell('e', 'Engine')
    );
    scene.app.ui.layer.append(this.el);
  }

  get manual() {
    return !settings.descentAssist;
  }

  /** Begin the way down. Worlds with thick enough air start with the fiery part. */
  begin() {
    const { site } = this.s,
      calm = reducedMotion();
    this.mode = 'down';
    this.t = 0;
    this.down = 0;
    this.said.clear();
    if (site.entry && !calm) {
      this.phase = 'entry';
      this.shot = '';
      this.s.ship.setLegs(0);
    } else this._start(calm ? 210 : TOP);
  }

  _start(from) {
    if (this.phase === 'still') return;
    this.phase = 'fall';
    this.heat = 0;
    this.h = from;
    this.vh = -Math.min(105, 1.2 + from * 0.19);
    this.p.copy(this.dir).multiplyScalar(-OUT * Math.pow(from / TOP, 0.95));
    this.v.copy(this.dir).multiplyScalar(from * 0.15);
    this.shot = '';
    this.el.hidden = false;
    this.legs = from > 800 ? 0 : 1;
    this.s.ship.setLegs(this.legs);
  }

  /** Finish at once, for the skip button. */
  land() {
    this.phase = 'still';
    this.s.ship.setLegs(1);
    this.heat = 0;
    this.h = 0;
    this.vh = 0;
    this.p.set(0, 0, 0);
    this.v.set(0, 0, 0);
    this.throttle = 0;
    this.tilt.set(0, 0, 0);
    this.squat = 0;
    this.done = true;
    this.down = 1;
    this.el.hidden = true;
    this._pose(0);
    this._exhaust(0);
  }

  liftOff() {
    this.mode = 'up';
    this.phase = 'light';
    this.t = 0;
    this.h = 0;
    this.vh = 0;
    this.done = false;
    this.shot = '';
  }

  update(dt) {
    this.t += dt;
    const { app, site } = this.s,
      inp = app.input;
    this.yawL = clamp(this.yawL + inp.look.x, -2.6, 2.6);
    this.pitchL = clamp(this.pitchL - inp.look.y, -0.7, 0.6);
    if (this.mode === 'up') this._up(dt);
    else if (this.phase === 'entry' || this.phase === 'wait') this._entry(dt);
    else if (this.phase === 'fall') this._fall(dt);
    else this._settle(dt);
    this._pose(dt);
    this._camera(dt);
    this._exhaust(dt);
    const d = this.s.cam.position.distanceTo(this.s.ship.object.position);
    app.audio.engine(this.throttle, { distance: d, vacuum: this.s.vacuum ? 0.85 : 0, inside: this.s.vacuum });
    if (site.air && this.mode === 'down')
      app.audio.wind(
        this.phase === 'entry' ? 1 : clamp(Math.abs(this.vh) / 90, site.wind?.[0] || 0, 1),
        this.phase === 'entry' ? 'storm' : site.wind?.[1] || 'soft'
      );
  }

  _say(k, line, when = true) {
    if (!when || this.said.has(k)) return;
    this.said.add(k);
    this.s.app.game.say(line);
  }

  // --- way down -------------------------------------------------------------------------------

  _entry(dt) {
    const L = 6.2,
      q = Math.min(1, this.t / L);
    this.heat = Math.sin(Math.min(1, q) * Math.PI) ** 0.6 * this.s.site.entry;
    this._say(
      'air',
      {
        explorer: 'Here comes the air. It squashes and glows as we hit it.',
        scientist: 'Entry interface. The compressed gas ahead of the hull is glowing.'
      },
      this.t > 0.6
    );
    this.h = 60000 * (1 - q) + 9000;
    this.vh = -5200 * (1 - 0.6 * q);
    this.p.set(0, 0, 0);
    this.tilt.copy(this.dir).multiplyScalar(-0.5);
    this.throttle = 0;
    if (this.t > L && this.phase === 'entry') {
      this.phase = 'wait';
      this.s.cutTo(() => this._start(TOP));
    }
  }

  _fall(dt) {
    const { app } = this.s,
      inp = app.input,
      h = this.h,
      hands = this.manual && h < FREE,
      up = hands && inp.held('jump'),
      dn = hands && inp.held('down');
    if (hands && !this._free) {
      this._free = true;
      this.v.addScaledVector(this.right, 9);
      this.p.addScaledVector(this.right, -34);
      app.game.say(
        inp.isTouch
          ? {
              explorer: 'You have control. Use the left pad to steer. Hold Thrust to slow the fall.',
              scientist: 'You have control. Null the drift with the left pad. Thrust cuts the descent rate.'
            }
          : {
              explorer: 'You have control. Use W, A, S and D to steer. Hold Space to slow the fall.',
              scientist: 'You have control. Null the drift with W, A, S and D. Space cuts the descent rate.'
            },
        { now: true }
      );
      app.audio.play('latch');
    }
    const want = -Math.min(105, 1.15 + h * 0.19) * (up ? 0.32 : dn ? 1.35 : 1),
      v0 = this.vh;
    this.vh = damp(this.vh, want, hands ? 1.6 : 2.4, dt);
    this.h = Math.max(0, h + this.vh * dt);
    const ax = _a.copy(this.v);
    if (hands) {
      const f = (this._f ||= V()),
        r = (this._r ||= V());
      const yaw = this._camYaw();
      f.set(Math.sin(yaw), 0, -Math.cos(yaw));
      r.set(Math.cos(yaw), 0, Math.sin(yaw));
      const m = Math.min(11, 2.5 + h * 0.06),
        lean = h < 16 ? 0.35 : 0.055;
      _b.copy(f)
        .multiplyScalar(inp.move.y * m)
        .addScaledVector(r, inp.move.x * m)
        .addScaledVector(this.p, -lean);
      this.v.lerp(_b, 1 - Math.exp(-1.1 * dt));
    } else {
      _b.copy(this.p).multiplyScalar(-0.2 - 0.42 * ss(170, 15, h));
      if (_b.length() > 115) _b.setLength(115);
      this.v.lerp(_b, 1 - Math.exp(-2.2 * dt));
    }
    this.p.addScaledVector(this.v, dt);
    const rim = 9 + h * 0.5;
    if (hands && this.p.length() > rim) this.p.setLength(rim);
    ax.subVectors(this.v, ax).multiplyScalar(1 / Math.max(dt, 1e-3));
    const brake = clamp((this.vh - v0) / Math.max(dt, 1e-3) + this.s.world.facts.gravity, 0, 40);
    this.throttle = damp(
      this.throttle,
      clamp(0.28 + brake / 34 + (up ? 0.3 : 0) - (dn ? 0.18 : 0), 0.15, 1) * ss(TOP + 1, TOP - 60, h),
      4,
      dt
    );
    const lean = _b
      .copy(this.v)
      .multiplyScalar(hands ? -0.012 : -0.0075)
      .addScaledVector(ax, 0.02);
    if (hands) lean.addScaledVector(this._f, inp.move.y * 0.16).addScaledVector(this._r, inp.move.x * 0.16);
    if (lean.length() > 0.62) lean.setLength(0.62);
    this.tilt.lerp(lean.multiplyScalar(ss(2, 26, h)), 1 - Math.exp(-3 * dt));
    if (this.legs < 1 && h < 760) {
      if (!this.legs) app.audio.play('latch');
      this.legs = Math.min(1, this.legs + dt / 1.7);
      this.s.ship.setLegs(this.legs);
    }
    this._say('go', this.s.line('approach'), h < TOP - 60);
    this._say(
      '100',
      { explorer: '[[100 m]] to go. Nice and slow.', scientist: '[[100 m]]. Descent rate nominal.' },
      h < 105 && !hands
    );
    this._say(
      'dust',
      this.s.site.entry || this.s.site.dust === 0
        ? null
        : { explorer: 'We are blowing up some dust.', scientist: 'Picking up some dust.' },
      h < 24
    );
    if (this.h <= 0.02) this._touch();
    this._readout();
  }

  _touch() {
    this.phase = 'settle';
    this.t = 0;
    this.h = 0;
    this.hit = Math.min(3, -this.vh);
    this.vh = 0;
    const off = Math.hypot(this.p.x, this.p.z);
    this.v.set(0, 0, 0);
    this.cutoff = this.throttle;
    const { app } = this.s;
    app.audio.play('touchdown');
    this.shake = 0.8;
    app.game.say(
      this.s.line('contact') || { explorer: 'Contact! Engine off. We are down.', scientist: 'Contact light. Engine stop.' },
      { now: true }
    );
    if (this.manual)
      app.game.log(`Landed ${fmt.length(off)} from the target${off < 4 ? '. Superb flying.' : '.'}`, 'Navigation');
  }

  _settle(dt) {
    this.throttle = Math.max(0, this.cutoff * (1 - this.t / 0.35));
    this.squat = 0.16 * (1 - Math.exp(-this.t * 5) * Math.cos(this.t * 9));
    this.tilt.multiplyScalar(Math.exp(-6 * dt));
    this._readout();
    if (this.t > 1.4) this.el.hidden = true;
    if (this.t > (reducedMotion() ? 1.6 : 3.4) && !this.done) {
      this.done = true;
      this.s.settled();
    }
  }

  // --- way up ---------------------------------------------------------------------------------

  _up(dt) {
    const t = this.t;
    if (this.phase === 'light') {
      this.throttle = ss(0.2, 1.2, t);
      if (t > 1.0) {
        this.phase = 'climb';
        this.s.app.audio.play('ignite');
      }
    } else {
      this.throttle = 1;
      const a = 3.2 + 7 * ss(1, 4.5, t);
      this.vh += a * dt;
      this.h += this.vh * dt;
      this.squat = 0.16 * (1 - ss(1.0, 1.35, t));
      this.tilt.copy(this.dir).multiplyScalar(0.3 * ss(4.5, 8, t));
      this.p.addScaledVector(this.dir, 26 * ss(4.5, 8, t) * dt);
    }
    this.shake = Math.max(this.shake || 0, 0.3 * this.throttle);
    if (t > (reducedMotion() ? 3.4 : 6.6) && !this.done) {
      this.done = true;
      this.s.away();
    }
  }

  // --- pictures -------------------------------------------------------------------------------

  _pose(dt) {
    const { ship, base } = this.s,
      o = ship.object;
    o.position.set(this.p.x, base + this.h - this.squat, this.p.z);
    if (this.phase !== 'fall' && this.phase !== 'entry' && this.mode !== 'up') {
      o.position.y = this.s.stand(this.p.x, this.p.z) - this.squat;
    }
    const a = Math.PI - (this.s.site.door ?? this.s.site.look ?? 0) * D;
    _q.setFromAxisAngle(Y, a);
    _a.copy(Y).add(this.tilt).normalize();
    o.quaternion.setFromUnitVectors(Y, _a).multiply(_q);
    this.shake = Math.max(0, (this.shake || 0) - dt * 0.6);
  }

  _camYaw() {
    return Math.atan2(this.dir.x, -this.dir.z) + this.yawL;
  }

  _camera(dt) {
    const { cam, terrain } = this.s,
      o = this.s.ship.object.position,
      h = this.h,
      up = this.mode === 'up';
    let shot = 'chase';
    if (this.phase === 'entry' || this.phase === 'wait') shot = 'entry';
    else if (up) shot = 'low';
    else if (!this.manual || h <= 0) shot = h > 215 ? 'chase' : h > 24 ? 'ground' : 'low';
    if (this.manual && this.phase !== 'fall' && !up) shot = 'chase';
    const cut = shot !== this.shot;
    this.shot = shot;
    const spot = (off, d) => {
      const a = (this.s.site.sun[0] + this.side * off) * D;
      return _a.set(Math.sin(a) * d, 0, -Math.cos(a) * d);
    };
    let fov = 48;
    if (shot === 'entry') {
      const q = this.t * 0.1 + 0.5;
      cam.position.set(o.x + Math.cos(q + this.yawL) * 15, o.y - 3 + this.pitchL * 10, o.z + Math.sin(q + this.yawL) * 15);
      this.look.set(o.x, o.y + 5.5, o.z);
      fov = 46;
    } else if (shot === 'chase') {
      const y = this._camYaw(),
        k = this.manual ? ss(FREE + 60, FREE - 60, h) : 0,
        far = 33 - 8 * k;
      cam.position.set(
        o.x - Math.sin(y) * far + Math.cos(y) * 7 * (1 - k),
        o.y + 8 + 9 * k - this.pitchL * 20,
        o.z + Math.cos(y) * far + Math.sin(y) * 7 * (1 - k)
      );
      this.look.set(o.x + Math.sin(y) * (26 - 22 * k), o.y - 1.5 - 2.5 * k, o.z - Math.cos(y) * (26 - 22 * k));
      fov = 52;
    } else if (shot === 'ground') {
      const p = spot(58 + this.yawL * 30, 74);
      cam.position.set(p.x, terrain.height(p.x, p.z) + 1.9, p.z);
      const d = cam.position.distanceTo(o);
      fov = clamp((2 * Math.atan(22 / d)) / D, 9, 44);
      if (cut) this.look.copy(o).setY(o.y + 3);
      this.look.lerp(_b.copy(o).setY(o.y + 3 - Math.min(9, h * 0.05)), 1 - Math.exp(-7 * dt));
    } else {
      const p = spot(76 + this.yawL * 40, up ? 21 : 19.5);
      cam.position.set(p.x, terrain.height(p.x, p.z) + 1.35 + Math.max(0, this.pitchL) * 8, p.z);
      fov = 52;
      const y = up ? o.y + 4.6 + Math.min(16, h * 0.1) : o.y + 4.2;
      if (cut) this.look.set(o.x, y, o.z);
      this.look.lerp(_b.set(o.x, y, o.z), 1 - Math.exp(-6 * dt));
    }
    const low = terrain.height(cam.position.x, cam.position.z) + 1.0;
    if (shot !== 'entry') cam.position.y = Math.max(cam.position.y, low);
    const a = cam.aspect;
    if (a < 1) fov = Math.min(74, fov * (1.0 + 0.45 * (1 - a) + 0.12));
    if (cut) this.fov = fov;
    this.fov = damp(this.fov, fov, 3, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
    cam.up.set(0, 1, 0);
    cam.quaternion.setFromRotationMatrix(_m.lookAt(cam.position, this.look, Y));
    const near = shot === 'low' ? 1 : 0.4,
      sh = reducedMotion()
        ? 0
        : (this.shake || 0) * 0.01 +
          this.throttle * near * 0.0016 * ss(60, 5, h) +
          (shot === 'entry' ? 0.004 * (this.heat || 0) : 0);
    if (sh)
      cam.quaternion.multiply(
        _q.setFromAxisAngle(_a.set(rand(-1, 1), rand(-1, 1), rand(-0.6, 0.6)).normalize(), rand(-1, 1) * sh)
      );
  }

  /** Flame, and what it does to the ground. */
  _exhaust(dt) {
    const s = this.s,
      k = this.throttle,
      ground =
        this.phase === 'entry' || this.phase === 'wait'
          ? 1e5
          : Math.max(0, s.ship.object.position.y - s.terrain.height(this.p.x, this.p.z));
    s.plume.set({ throttle: k, vacuum: s.vacuum ? 0.8 : 0.12, length: s.vacuum ? 17 : 13, spread: s.vacuum ? 2.6 : 0.8 });
    s.blaze?.set({ throttle: this.heat || 0 });
    if (s.day.domeU)
      s.day.domeU.uHigh.value =
        this.phase === 'entry' || this.phase === 'wait' ? 0.96 : s.site.air ? ss(1500, 9000, this.h) * 0.5 : 0;
    const blow = k * ss(48, 5, ground) * (s.site.dust ?? 1);
    this.down = Math.max(this.down || 0, k * ss(20, 1, ground));
    s.terrain.sweep(this.p.x, this.p.z, this.mode === 'up' ? 1 : this.down);
    s.blast?.set(this.p.x, this.p.z, clamp(blow * (s.vacuum ? 2.4 : 1.5), 0, 1.4));
    if (blow <= 0.02) {
      this.acc = 0;
      return;
    }
    const q = s.tier.smoke,
      x0 = this.p.x,
      z0 = this.p.z;
    this.acc += dt * blow;
    const spread = 1.2 + ground * 0.1;
    if (s.vacuum) {
      // No air: every grain flies in its own low arc and nothing billows.
      let n = Math.floor(this.acc * 1500 * q);
      this.acc -= n / (1500 * q);
      n = Math.min(n, 90);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283,
          r = spread + Math.random() * 2.4,
          v = rand(16, 62) * (0.4 + 0.6 * blow),
          up = rand(0.2, 5.2) * Math.random(),
          x = x0 + Math.cos(a) * r,
          z = z0 + Math.sin(a) * r;
        s.grains.spawn(
          x,
          s.terrain.height(x, z) + 0.05,
          z,
          Math.cos(a) * v,
          up,
          Math.sin(a) * v,
          rand(0.5, 1.9),
          rand(0.5, 1.7)
        );
      }
    } else {
      this.sheet = (this.sheet || 0) + dt * 46 * q * blow;
      let g = 0;
      while (this.sheet > 1 && g++ < 6) {
        this.sheet--;
        const a = Math.random() * 6.283,
          v = rand(13, 27),
          x = x0 + Math.cos(a) * 3,
          z = z0 + Math.sin(a) * 3;
        s.smoke.emit({
          x,
          y: s.terrain.height(x, z) + 0.8,
          z,
          vx: Math.cos(a) * v,
          vy: rand(0.4, 2.6),
          vz: Math.sin(a) * v,
          s0: 1.4,
          s1: rand(9, 17),
          life: rand(3.5, 7.5),
          alpha: s.site.steam ? 0.45 : 0.55,
          drag: rand(0.6, 1.1),
          rise: rand(0.1, 0.5),
          turb: 1.2,
          tone: s.dustTone,
          wind: 0.8,
          grow: 0.5,
          force: true
        });
      }
      let n = Math.floor(this.acc * 260 * q);
      this.acc -= n / (260 * q);
      n = Math.min(n, 30);
      if (!s.site.steam)
        for (let i = 0; i < n; i++) {
          const a = Math.random() * 6.283,
            r = spread + Math.random() * 2,
            v = rand(6, 20),
            x = x0 + Math.cos(a) * r,
            z = z0 + Math.sin(a) * r;
          s.grains.spawn(
            x,
            s.terrain.height(x, z) + 0.05,
            z,
            Math.cos(a) * v,
            rand(0.4, 4),
            Math.sin(a) * v,
            rand(0.4, 1.0),
            rand(0.5, 1.6)
          );
        }
    }
  }

  _readout() {
    const b = this.box,
      set = (k, t) => {
        if (b[k].textContent !== t) b[k].textContent = t;
      },
      n = performance.now();
    if (n - (this._rt || 0) < 90) return;
    this._rt = n;
    set('h', fmt.length(Math.round(this.h * (this.h < 30 ? 10 : 1)) / (this.h < 30 ? 10 : 1)));
    set('v', fmt.rate(Math.max(0, -this.vh)));
    set('d', fmt.length(Math.round(Math.hypot(this.p.x, this.p.z))));
    set('e', `${Math.round(this.throttle * 100)}%`);
  }

  dispose() {
    this.el.remove();
  }
}
