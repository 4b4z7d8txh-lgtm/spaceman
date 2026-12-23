// The player on foot: movement under the local gravity, suit jets, collisions and the camera.
// Headings are radians clockwise from north. North is -Z and east is +X.
import * as THREE from 'three';
import { settings, reducedMotion } from '../app/settings.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)),
  turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const _n = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _t = new THREE.Vector3(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ');

const EYE = 1.42,
  STEP = 0.46,
  RANGE = 900;
/** Below this gravity a single jump would last minutes, so the suit's jets push back down. */
const HELP = 0.34;
/** Take-off speed of a strong jump in a spacesuit, in metres a second. */
const PUSH = 2.6;

export class Walker {
  constructor(scene) {
    this.s = scene;
    this.t = scene.terrain;
    this.body = scene.body;
    this.g = scene.world.facts.gravity;
    this.floaty = scene.world.mode === 'hover';
    this.gEff = Math.max(this.g, HELP);
    this.jumpV = Math.min(PUSH, Math.sqrt(2 * this.gEff * 3.2));
    // Where a strong jump would end without the jets. Far up, gravity gets weaker, so small moons need the full sum.
    const r = scene.world.facts.radius * 1000,
      x = PUSH ** 2 / (2 * this.g * r);
    this.leap = (r * x) / (1 - x);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = -0.1;
    this.face = 0;
    this.dist = this.goal = 4.4;
    this._d = 4.4;
    this.first = settings.view === 'first';
    this.solids = [];
    this.grounded = true;
    this.jet = 0;
    this.jetT = 0;
    this.airT = 0;
    this.crouch = 0;
    this.reach = 0;
    this.o2 = 1;
    this.effort = 0;
    this.lift = 1.0;
    this.camY = 0;
    this.walked = 0;
    this.looked = 0;
    this.still = 0;
    this.speed = 0;
    this.shake = 0;
    this.follow = 0;
    this.steer = 0;
    this.above = 0;
    this.frozen = false;
    this.gaze = null;
    this.body.onStep = (k, p) => this._step(k, p);
    this.setView(this.first);
  }

  setView(first) {
    this.first = first;
    this.body.firstPerson(first);
  }
  heading() {
    return ((((this.yaw * 180) / Math.PI) % 360) + 360) % 360;
  }

  /** Put the player somewhere, looking along a heading in degrees. */
  place(x, z, heading) {
    this.pos.set(x, this.floor(x, z, 1e9), z);
    if (this.floaty) this.pos.y += this.lift;
    this.vel.set(0, 0, 0);
    this.yaw = this.face = (heading * Math.PI) / 180;
    this.pitch = -0.1;
    this.camY = this.pos.y;
    this.grounded = !this.floaty;
    this.speed = 0;
    this._sync(0);
  }

  /** Height of whatever could be stood on here, for feet at height y. */
  floor(x, z, y) {
    let h = this.t.height(x, z);
    const top = this.s.rocks ? this.s.rocks.top(x, z) : -Infinity;
    if (top > h && top < y + STEP) h = top;
    for (const s of this.solids) if (s.top > h && s.top < y + STEP && (x - s.x) ** 2 + (z - s.z) ** 2 < s.r * s.r) h = s.top;
    return h;
  }

  _block(p, v) {
    const each = (s) => {
      if (s.top < p.y + STEP || (s.under ?? -1e9) > p.y + 2.0) return;
      const R = s.r + 0.27,
        dx = p.x - s.x,
        dz = p.z - s.z,
        d2 = dx * dx + dz * dz;
      if (d2 >= R * R) return;
      const d = Math.sqrt(d2) || 1e-3,
        nx = dx / d,
        nz = dz / d;
      p.x = s.x + nx * R;
      p.z = s.z + nz * R;
      const into = v.x * nx + v.z * nz;
      if (into < 0) {
        v.x -= into * nx;
        v.z -= into * nz;
      }
    };
    if (this.s.rocks) for (const s of this.s.rocks.solid) each(s);
    for (const s of this.solids) each(s);
  }

  update(dt) {
    const { input, audio } = this.s.app,
      p = this.pos,
      v = this.vel,
      held = (a) => !this.frozen && input.held(a);
    // Looking.
    const lx = this.frozen ? 0 : input.look.x + input.turn * dt * 1.9,
      ly = this.frozen ? 0 : input.look.y;
    this.yaw += lx;
    this.pitch = clamp(this.pitch - ly, -1.25, 1.35);
    this.looked += Math.abs(lx) + Math.abs(ly);
    this.still = lx || ly ? 0 : this.still + dt;
    if (input.zoom && !this.first) this.goal = clamp(this.goal * (1 + input.zoom * 0.1), 2.3, 10);
    const mx = this.frozen ? 0 : input.move.x,
      my = this.frozen ? 0 : input.move.y,
      push = Math.min(1, Math.hypot(mx, my)),
      sy = Math.sin(this.yaw),
      cy = Math.cos(this.yaw);
    _d.set(sy * my + cy * mx, 0, -cy * my + sy * mx);
    const ground = this.floor(p.x, p.z, p.y);
    this.above = p.y - ground;
    const run = held('run'),
      flying = this.floaty || !this.grounded,
      lo = clamp(1 - this.g / 7.5, 0, 1);
    // Speed over the ground. Slopes slow the climb and steep ones shed the climber.
    this.t.normal(p.x, p.z, 0.7, _n);
    const steep = Math.sqrt(1 - _n.y * _n.y) / _n.y;
    let top = this.floaty
      ? run
        ? 9
        : 5
      : this.grounded
        ? run
          ? 4.3 + 0.5 * lo
          : 2.1 + 0.4 * lo
        : this.jet > 0.1
          ? run
            ? 9.5
            : 6.5
          : Math.max(2.4, this._launch || 0);
    if (this.grounded && push > 0) {
      const up = -(_n.x * _d.x + _n.z * _d.z) / (_n.y * push);
      top *= up > 0 ? 1 - 0.75 * ss(0.12, 0.95, up) : 1 + 0.12 * ss(0, -0.5, up);
    }
    if (this.crouch > 0.5 && this.grounded) top *= 0.45;
    const grip = this.floaty ? 1.7 : this.grounded ? 9 * clamp(this.g / 3, 0.5, 1) : this.jet > 0.1 ? 1.6 : 0.35,
      k = 1 - Math.exp(-grip * dt);
    if (this.grounded || push > 0 || this.floaty) {
      v.x += (_d.x * top - v.x) * k;
      v.z += (_d.z * top - v.z) * k;
    }
    if (this.grounded && steep > 0.95) {
      const q = this.gEff * ss(0.95, 1.7, steep) * dt * 1.6;
      v.x += (_n.x * q) / Math.max(0.2, 1 - _n.y);
      v.z += (_n.z * q) / Math.max(0.2, 1 - _n.y);
    }
    this._limits(dt);
    p.x += v.x * dt;
    p.z += v.z * dt;
    this._block(p, v);
    const floor = this.floor(p.x, p.z, p.y),
      sea = this.s.site.sea;
    const hs = Math.hypot(v.x, v.z);
    this.walked += hs * dt;
    // Up and down.
    const space = held('jump'),
      down = held('down');
    let jet = 0;
    if (this.floaty) {
      this.lift = clamp(this.lift + ((space ? 1 : 0) - (down ? 1 : 0)) * dt * (3 + this.lift * 0.5), 0.12, 60);
      const want = floor + this.lift;
      v.y += ((want - p.y) * 2.2 - v.y) * (1 - Math.exp(-3.2 * dt));
      p.y += v.y * dt;
      if (p.y < floor + 0.05) {
        p.y = floor + 0.05;
        v.y = Math.max(0, v.y);
      }
      jet = clamp(push * 0.5 + (space || down ? 0.7 : 0), 0, 1);
      this.grounded = false;
    } else if (this.grounded) {
      const rate = (floor - p.y) / Math.max(dt, 1e-3);
      this.follow = damp(this.follow, clamp(rate, -4, 1.5), 10, dt);
      this.crouch = damp(this.crouch, down ? 0.85 : 0, 9, dt);
      if (p.y - floor > 0.32) {
        this.grounded = false;
        v.y = Math.min(0.6, this.follow);
        this.airT = 0;
        this._launch = hs;
      } else p.y = damp(p.y, floor, floor > p.y ? 16 : 12, dt);
      if (this._jump && !this.frozen) {
        this.grounded = false;
        v.y = this.jumpV * (sea != null && p.y < sea ? 0.6 : 1);
        this.airT = 0;
        this._launch = hs;
        this.jumped = true;
        this.crouch = 0;
        audio.play('hop');
        this.s.puff(p.x, p.y, p.z, 0.8);
      }
    } else {
      this.airT += dt;
      if (space && this.airT > 0.26) {
        jet = 1;
        this.jetted = true;
        v.y = Math.min(v.y + (3.2 + 1.2 * ss(30, 0, this.above)) * dt, 3.6 * ss(46, 26, this.above));
      } else v.y -= (this.gEff + (down ? 3.5 : 0)) * dt;
      p.y += v.y * dt;
      if (p.y <= floor && v.y <= 0.5) {
        const hit = -v.y;
        p.y = floor;
        v.y = 0;
        this.grounded = true;
        this.follow = 0;
        this.crouch = clamp(hit * 0.22, 0.15, 0.95);
        audio.step(this.s.site.step || 'dust', clamp(hit / 2.4, 0.5, 1.6), this.s.vacuum);
        if (hit > 1.2) this.s.puff(p.x, p.y, p.z, clamp(hit / 2.2, 0.6, 1.8));
      }
    }
    this._jump = false;
    this.jet = damp(this.jet, jet, 9, dt);
    audio.thruster(this.jet > 0.03 ? this.jet * (this.s.vacuum ? 0.45 : 0.8) : 0);
    if (this.jet > 0.15) this.s.jets(this, dt);
    // Suit.
    this.effort = damp(this.effort, clamp((hs / 5) * (this.grounded ? 1 : 0.3) + (this.crouch > 0.2 ? 0.1 : 0), 0, 1), 0.5, dt);
    this.o2 = clamp(this.o2 - dt * (0.0005 + 0.00045 * this.effort), 0.06, 1);
    // The body turns to face where it is going, or where the visor points.
    this.speed = hs;
    const want = this.first ? this.yaw : hs > 0.25 && push > 0.05 ? Math.atan2(v.x, -v.z) : this.face,
      dyaw = turn(this.face, want);
    const q = dyaw * (1 - Math.exp(-(this.first ? 16 : flying ? 5 : 8) * dt));
    this.face += q;
    this.steer = damp(this.steer, q / Math.max(dt, 1e-3), 8, dt);
    if (!this.first && this.still > 1.1 && push > 0.1 && (input.isTouch || !input.locked))
      this.yaw += clamp(turn(this.yaw, this.face), -1.2, 1.2) * Math.abs(Math.sin(turn(this.yaw, this.face))) * 1.1 * dt;
    this._sync(dt);
    this._camera(dt);
  }

  jump() {
    this._jump = this.grounded;
  }

  /** Edges of the area the suit radio covers, and deep liquid. */
  _limits(dt) {
    const p = this.pos,
      v = this.vel,
      d = Math.hypot(p.x, p.z),
      sea = this.s.site.sea;
    if (d > RANGE) {
      const k = (d - RANGE) * 0.05 + 0.3;
      v.x -= (p.x / d) * k * dt * 30;
      v.z -= (p.z / d) * k * dt * 30;
      if (!this._edge) {
        this._edge = true;
        this.s.app.ui.toast('That is as far as your suit radio reaches.');
      }
    } else if (d < RANGE - 40) this._edge = false;
    if (sea != null) {
      const deep = sea - this.t.height(p.x, p.z);
      if (deep > 0.28) {
        this.t.normal(p.x, p.z, 2.5, _n);
        const l = Math.hypot(_n.x, _n.z) || 1,
          nx = -_n.x / l,
          nz = -_n.z / l,
          into = -(v.x * nx + v.z * nz);
        if (into > 0 && this.above < 1.2) {
          const k = ss(0.28, 0.7, deep);
          v.x += nx * into * k;
          v.z += nz * into * k;
        }
        if (!this._wet) {
          this._wet = true;
          this.s.shore?.();
        }
      }
    }
  }

  _sync(dt) {
    const b = this.body,
      th = Math.PI - this.face,
      c = Math.cos(th),
      s = Math.sin(th),
      v = this.vel,
      p = this.pos,
      fx = Math.sin(this.face),
      fz = -Math.cos(this.face);
    b.object.position.copy(p);
    b.object.rotation.y = th;
    const m = (this._m ||= {
      ground: (dx, dz) =>
        this.t.height(this.pos.x + dx * this._c + dz * this._s, this.pos.z - dx * this._s + dz * this._c) - this.pos.y
    });
    this._c = c;
    this._s = s;
    const onRock = this.grounded && p.y > this.t.height(p.x, p.z) + 0.12;
    Object.assign(m, {
      speed: v.x * fx + v.z * fz,
      side: -(v.x * -fz + v.z * fx),
      g: this.g,
      grounded: this.grounded,
      vy: v.y,
      hover: this.floaty || this.jet > 0.3,
      crouch: this.crouch,
      reach: this.reach,
      turn: this.steer,
      look: clamp(turn(this.face, this.yaw) * -0.5, -0.7, 0.7)
    });
    if (!this._gnd) this._gnd = m.ground;
    m.ground = onRock ? null : this._gnd;
    b.update(dt, m);
    b.object.updateMatrixWorld(true);
  }

  _step(k, strength) {
    const f = this.body.plant[k],
      x = this.pos.x + f.x * this._c + f.z * this._s,
      z = this.pos.z - f.x * this._s + f.z * this._c,
      { site, app } = this.s;
    app.audio.step(site.step || 'dust', 0.35 + 0.6 * strength, this.s.vacuum);
    this.s.footfall(x, z, Math.PI - this.face, strength);
  }

  _camera(dt) {
    const cam = this.cam || this.s.cam,
      p = this.pos,
      sy = Math.sin(this.yaw),
      cy = Math.cos(this.yaw),
      sp = Math.sin(this.pitch),
      cp = Math.cos(this.pitch);
    this.camY = this.first ? p.y : damp(this.camY, p.y, this.grounded ? 9 : 16, dt);
    if (Math.abs(this.camY - p.y) > 1.5) this.camY = p.y + Math.sign(this.camY - p.y) * 1.5;
    if (this.first) {
      this.body.eyes(_t);
      cam.position.set(_t.x + sy * 0.07, _t.y + 0.01, _t.z - cy * 0.07);
      if (reducedMotion()) cam.position.y = p.y + 1.72 - this.crouch * 0.26;
    } else {
      this._d = damp(this._d, this.goal, 4, dt);
      const side = 0.42 * ss(1.2, 3, this._d);
      _t.set(p.x + cy * side, this.camY + EYE + 0.18, p.z + sy * side);
      let d = this._d;
      for (let i = 1; i <= 6; i++) {
        const q = (this._d * i) / 6,
          x = _t.x - sy * cp * q,
          z = _t.z + cy * cp * q,
          y = _t.y - sp * q,
          h = this.t.height(x, z);
        if (h > y + 0.7) {
          d = Math.max(0.9, q - this._d / 6);
          break;
        }
      }
      if (d < this._d) this._d = damp(this._d, d, 12, dt);
      _w.set(_t.x - sy * cp * this._d, _t.y - sp * this._d, _t.z + cy * cp * this._d);
      const low = this.t.height(_w.x, _w.z) + 0.3,
        top = this.s.rocks ? this.s.rocks.top(_w.x, _w.z) + 0.25 : -Infinity;
      _w.y = Math.max(_w.y, low, top < _t.y ? top : -Infinity);
      cam.position.copy(_w);
    }
    this.shake = Math.max(0, this.shake - dt * 1.4);
    const q = reducedMotion() ? 0 : this.shake * 0.012;
    cam.quaternion.setFromEuler(_e.set(this.pitch + (Math.random() - 0.5) * q, -this.yaw + (Math.random() - 0.5) * q, 0));
    const a = cam.aspect,
      fov = (this.first ? 66 : 56) * (a < 1 ? 1.18 : 1);
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = dt ? damp(cam.fov, fov, 6, dt) : fov;
      cam.updateProjectionMatrix();
    }
  }
}
