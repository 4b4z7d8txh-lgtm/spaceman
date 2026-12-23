// Orbit, travel between worlds and free flight. Two scales share one view: planets in display units
// (Earth's radius = 1) and the ship in metres, drawn over them.
import * as THREE from 'three';
import { Planet } from '../render/planet.js';
import { Sun } from '../render/sun.js';
import { Stars } from '../render/stars.js';
import { Streaks } from '../render/streaks.js';
import { Wanderers } from '../render/wanderers.js';
import { Plume } from '../render/plume.js';
import { SpaceGlow, GLOWS } from '../render/spaceglow.js';
import { Ship } from '../models/ship.js';
import { LOOKS } from '../worlds/looks.js';
import { layout, realDistance, D0 } from '../worlds/orbits.js';
import { data, moonsOf, collected } from '../app/data.js';
import { save, hasCard } from '../app/store.js';
import { bus } from '../app/events.js';
import { figures, fmt, render } from '../app/units.js';
import { pick } from '../app/level.js';
import { reducedMotion } from '../app/settings.js';
import { Hud } from '../ui/hud.js';
import { Tutor } from '../ui/tutor.js';
import { TouchControls } from '../ui/touch.js';
import { h, clear, icon } from '../ui/dom.js';
import { coords, signalDelay, trip } from '../ui/words.js';
import { preload } from '../ui/card.js';

const V = () => new THREE.Vector3(),
  Y = new THREE.Vector3(0, 1, 0),
  RAD = Math.PI / 180,
  C = 299792.458,
  AU = 149597870.7;
const ss = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  lerp = (a, b, t) => a + (b - a) * t,
  clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (k, dt) => 1 - Math.exp(-k * dt);
const _m = new THREE.Matrix4(),
  _a = V(),
  _b = V(),
  _c = V(),
  _q = new THREE.Quaternion();
const lookQ = (from, to, up, out = new THREE.Quaternion()) => out.setFromRotationMatrix(_m.lookAt(from, to, up));

// Which side of each world greets the player, and how close.
const VIEW = {
  earth: [18, 14, 3.5],
  mercury: [150, 12, 3.5],
  venus: [-60, 6, 3.5],
  mars: [-78, 4, 3.4],
  jupiter: [-30, -8, 3.5],
  saturn: [40, 17, 4.6],
  uranus: [20, 22, 3.8],
  neptune: [20, -14, 3.5],
  pluto: [168, 12, 3.5],
  sun: [0, 6, 4.3]
};
const EXPOSE = {
  sun: 0.92,
  moon: 1.12,
  venus: 0.76,
  enceladus: 0.74,
  europa: 0.82,
  earth: 1.06,
  saturn: 0.95,
  callisto: 1.15,
  phobos: 1.25,
  deimos: 1.2
};
const SITE_VIEW = {
  moon: [16, 12, 3.4],
  phobos: [-40, 8, 3.8],
  deimos: [93, 5, 3.8],
  io: [51, 8, 3.4],
  europa: [87, 8, 3.4],
  ganymede: [-160, 5, 3.4],
  callisto: [-56, 10, 3.4],
  titan: [105, 24, 3.6],
  enceladus: [0, -52, 3.4],
  titania: [-25, -12, 3.4],
  miranda: [0, -34, 3.4],
  triton: [10, -28, 3.4],
  charon: [0, 14, 3.4]
};

export default class SpaceScene {
  constructor(app, params) {
    this.app = app;
    this.params = params;
    this.tier = app.director.tier;
    this.focus = data.worlds[params.world] ? params.world : 'earth';
    this.sys = layout();
    this.drawn = new Map();
    this.t = 0;
    this.mode = 'orbit';
    this.unbind = [];
    this.vYaw = 0;
    this.examining = 0;
    this.pulse = 0;
    this.boost = 0;
  }

  async load(progress) {
    const { renderer, pipeline } = this.app.director;
    this.far = new THREE.Scene();
    this.near = new THREE.Scene();
    this.farCam = new THREE.PerspectiveCamera(40, 1, 0.02, 24000);
    this.cam = new THREE.PerspectiveCamera(40, 1, 0.5, 4000);
    this.stars = new Stars();
    this.far.add(this.stars.object);
    progress.add(this.stars.ready, 1);
    this.sun = new Sun();
    this.sun.object.scale.setScalar(this.sys.sun.radius);
    this.far.add(this.sun.object);
    this.dots = new Wanderers(this.sys);
    this.far.add(this.dots.object);
    this.ship = new Ship();
    this.ship.setLegs(0);
    this.ship.setWings(1);
    this.near.add(this.ship.object);
    this.ship.object.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.plume = new Plume(renderer, {
      r0: 0.62,
      length: 15,
      spread: 1.7,
      gain: 5,
      steps: Math.round(16 * this.tier.steps),
      core: [0.85, 0.92, 1.0],
      mid: [0.45, 0.62, 1.0],
      edge: [0.22, 0.34, 0.9],
      flow: 2.6,
      depth: pipeline.depth,
      halo: 11
    });
    this.ship.engine.add(this.plume.object);
    this.plume.set({ throttle: 0, vacuum: 0.55 });
    this.light = new THREE.DirectionalLight(0xffffff, 3.4);
    this.light.castShadow = this.tier.name !== 'low';
    const sc = this.light.shadow;
    sc.mapSize.setScalar(1024);
    Object.assign(sc.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 });
    sc.bias = -0.0006;
    sc.normalBias = 0.03;
    this.shine = new THREE.DirectionalLight(0xffffff, 0);
    this.near.add(this.light, this.light.target, this.shine);
    this.streaks = new Streaks(Math.round(420 * this.tier.smoke));
    this.near.add(this.streaks.object);
    this._environment(renderer);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const root = data.worlds[this.focus].parent || this.focus;
    progress.add(this._system(root, this.focus), 6);
    this._aimAt(this.focus);
  }

  /** Soft light from a planet filling half the sky, for reflections on foil and glass. Rotated to match every frame. */
  _environment(renderer) {
    const s = new THREE.Scene(),
      g = new THREE.SphereGeometry(10, 48, 24);
    this.envU = { uCol: { value: new THREE.Color(0.25, 0.3, 0.4) } };
    s.add(
      new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: this.envU,
          vertexShader:
            'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader:
            'uniform vec3 uCol; varying vec3 v; void main(){ float y = normalize(v).y; gl_FragColor = vec4(uCol * smoothstep(-0.52, -0.70, y) + vec3(0.012, 0.013, 0.016), 1.0); }'
        })
      )
    );
    const p = new THREE.PMREMGenerator(renderer);
    this.env = p.fromScene(s, 0.01);
    p.dispose();
    g.dispose();
    this.near.environment = this.env.texture;
  }

  /** Make sure a planet and its moons exist as globes. The one being visited gets full-size maps. */
  _system(root, main = root) {
    if (root === 'sun') {
      this._dots();
      return Promise.resolve();
    }
    const jobs = [root, ...moonsOf(root)].map((id) => {
      const big = id === main || id === root,
        max = big ? undefined : Math.min(1024, this.tier.tex),
        had = this.drawn.get(id),
        newest = had?.next || had;
      if (newest && (!big || newest.big)) return newest.ready;
      const b = this.sys[id],
        planet = new Planet(LOOKS[id], { segments: big ? this.tier.segments : 96 });
      planet.object.position.copy(b.pos);
      planet.object.scale.setScalar(b.radius);
      planet.object.quaternion.copy(b.axis);
      planet.object.visible = false;
      if (b.parent)
        planet.spin.rotation.y = b.angle + Math.PI; // locked: longitude 0 faces the parent
      else planet.spin.rotation.y = this._spin0(id);
      const entry = { planet, big, root, body: b, parent: b.parent };
      if (big && GLOWS[id]) {
        entry.glow = new SpaceGlow(id);
        entry.glow.object.scale.copy(planet.mesh.scale);
        planet.spin.add(entry.glow.object);
      }
      if (had) had.next = entry;
      else this.drawn.set(id, entry);
      this.far.add(planet.object);
      entry.ready = planet.load({ detail: big ? 0.8 : 0.4, max }).then(
        async () => {
          const r = this.app.director.renderer;
          if (!planet.disposed && this.running && r.compileAsync) await r.compileAsync(planet.object, this.farCam, this.far);
          if (planet.disposed) return;
          if (had) {
            had.next = null;
            this._scrap(had);
            this.drawn.set(id, entry);
          }
          planet.object.visible = true;
          this._dots();
        },
        (err) => {
          // Forget it, so that a second try starts afresh.
          if (had) had.next = null;
          else if (this.drawn.get(id) === entry) this.drawn.delete(id);
          this._scrap(entry);
          throw err;
        }
      );
      return entry.ready;
    });
    return Promise.all(jobs);
  }

  /** Free a globe, and the larger one on its way to replace it. */
  _scrap(e) {
    e.glow?.dispose();
    e.planet.dispose();
    if (e.next) this._scrap(e.next);
  }
  _drop(keep) {
    for (const [id, e] of this.drawn)
      if (e.root !== keep) {
        this._scrap(e);
        this.drawn.delete(id);
      }
    this._dots();
  }
  /** Load a world again after its files could not be fetched. */
  _again(root, id) {
    this._system(root, id).catch((err) => {
      console.error(err);
      if (!this.gone) this.app.game.loadFailed(err, () => this._again(root, id));
    });
  }
  _dots() {
    this.dots.setDrawn(new Set([...this.drawn].filter(([, e]) => e.planet.object.visible).map(([id]) => id)));
  }

  _spin0(id) {
    const [lon] = VIEW[id] || [0],
      yaw = this._sunLon(id) - 46 * RAD;
    return yaw - lon * RAD;
  }
  /** Longitude of the Sun in a body's own frame, before spin. */
  _sunLon(id) {
    const b = this.sys[id],
      s = _a.copy(b.pos).negate().normalize().applyQuaternion(_q.copy(b.axis).invert());
    return Math.atan2(-s.z, s.x);
  }

  // --- camera poses ---------------------------------------------------------------------------

  /** Settle the orbit camera on a world. */
  _aimAt(id) {
    this.focus = id;
    const b = this.sys[id],
      v = VIEW[id] || SITE_VIEW[id] || [0, 10, 3];
    this.yaw = b.parent && SITE_VIEW[id] ? b.angle + Math.PI + v[0] * RAD : this._sunLon(id) - 46 * RAD;
    this.pitch = v[1] * RAD;
    this.dist = v[2] * this._fit();
    // Rings are far brighter on the side the Sun is shining on this year.
    if (LOOKS[id].ring)
      this.pitch = Math.abs(this.pitch) * Math.sign(_a.copy(b.pos).negate().dot(_b.copy(Y).applyQuaternion(b.axis)));
    this.gYaw = this.yaw;
    this.gPitch = this.pitch;
    this.gDist = this.dist;
    const moons = moonsOf(id);
    this.maxDist = Math.max(9, ...moons.map((m) => (this.sys[m].orbitR / b.radius) * 1.5));
    this.minDist = id === 'sun' ? 3.3 : 1.32;
  }
  _fit() {
    const a = this.app.director.aspect || 1.6;
    return a < 1 ? Math.min(1.9, (1 / Math.sqrt(a)) * 1.12) : 1;
  }

  _pose(id, yaw, pitch, dist, pos, quat) {
    const b = this.sys[id],
      up = _b.copy(Y).applyQuaternion(b.axis);
    _a.set(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.sin(yaw)).applyQuaternion(b.axis);
    pos.copy(b.pos).addScaledVector(_a, dist * b.radius);
    lookQ(pos, b.pos, up, quat);
    const tilt = ss(2.3, 1.32, dist) * 0.4;
    if (tilt) quat.multiply(_q.setFromAxisAngle(_c.set(1, 0, 0), tilt));
    return pos;
  }

  // --- life cycle -----------------------------------------------------------------------------

  enter() {
    const { app } = this,
      { input } = app;
    this.running = true;
    input.wantLock = false;
    this.hud = new Hud(app, { mode: 'space' });
    this.tutor = new Tutor(app, [
      {
        id: 'orbit.drag',
        icon: 'hand',
        text: 'Drag to fly around the planet. Scroll to move closer.',
        touch: 'Drag to fly around the planet. Pinch to move closer.',
        when: () => this.mode === 'orbit',
        done: () => this._dragged > 0.6
      },
      {
        id: 'orbit.point',
        icon: 'eye',
        text: 'The diamonds mark discoveries. Click one to collect its card.',
        touch: 'The diamonds mark discoveries. Tap one to collect its card.',
        when: () => this.mode === 'orbit' && this.points.length > 0,
        done: () => this.points.some((p) => hasCard(p.card.id))
      },
      {
        id: 'orbit.pulse',
        icon: 'pulse',
        text: 'Some discoveries are hidden. Press F to send out a survey pulse.',
        touch: 'Some discoveries are hidden. Tap Survey to send out a pulse.',
        when: () => this.mode === 'orbit' && collected() > 0 && this.points.some((p) => !p.seen),
        done: () => this._pulsed
      },
      {
        id: 'orbit.map',
        icon: 'map',
        text: 'Open the map to choose your next world. Press M or use the button, top right.',
        touch: 'Open the map to choose your next world. The button is at the top right.',
        when: () => this.mode === 'orbit' && collected() > 0,
        done: () => !!save.tutorial['map.open']
      }
    ]);
    this.unbind.push(
      input.on('press', (a) => this._press(a)),
      bus.on('card', () => this._points()),
      bus.on('setting:units', () => {
        this._st = 0;
      }),
      bus.on('level', () => this._actions())
    );
    const { from, to } = this.params;
    this._arrive(from !== 'surface');
    if (to && to !== this.focus)
      setTimeout(() => {
        if (!this.gone) this.travel(to);
      }, 700);
    this._place(0);
  }

  _arrive(title = true) {
    const { app } = this,
      w = data.worlds[this.focus];
    this.mode = 'orbit';
    app.game.where = this.focus;
    Object.assign(this.params, { world: this.focus, to: null, from: 'surface' }); // where to resume if the graphics restart
    this._points();
    this.hud.accent(w.accent);
    this.hud.discoveries(this.focus);
    this.hud.place(w.name, this._subtitle(w));
    this._actions();
    app.audio.mood(w.mood);
    app.game.arrived(this.focus, 'orbit');
    if (title) app.ui.title(w.name, render(pick(w.tagline)));
    app.game.log(
      `${this.focus === 'sun' ? 'Holding at a safe distance from the Sun.' : `In orbit around ${w.name === 'Moon' || w.name === 'Sun' ? 'the ' : ''}${w.name}.`}`,
      'Navigation'
    );
  }

  _subtitle(w) {
    if (w.id === 'sun') return 'Our star';
    const p = w.parent && data.worlds[w.parent].name;
    return p ? `Moon of ${p}` : w.kind === 'dwarf' ? 'Dwarf planet' : 'Planet';
  }

  _points() {
    const id = this.focus;
    this.points = data.byWorld[id]
      .filter((c) => c.find?.in === 'orbit')
      .map((card) => ({
        card,
        find: card.find,
        done: hasCard(card.id),
        seen: !card.find.hidden || hasCard(card.id),
        pos: V()
      }));
  }

  _actions() {
    const { app } = this,
      w = data.worlds[this.focus],
      box = clear(this.hud.actions);
    if (this.mode === 'transit') {
      box.append(
        h(
          'button.btn',
          { type: 'button', onclick: () => this._skipTrip() },
          h('span.key', { hidden: app.input.isTouch }, 'X'),
          'Skip the trip'
        )
      );
      return;
    }
    if (this.mode === 'free') {
      box.append(
        h('p.hint', app.input.isTouch ? 'Left pad steers and sets speed.' : 'W and S set speed. A and D or drag to steer.'),
        h(
          'button.btn',
          { type: 'button', onclick: () => this._freeOff() },
          h('span.key', { hidden: app.input.isTouch }, 'G'),
          'Autopilot'
        )
      );
      return;
    }
    const go =
      w.mode === 'fly'
        ? [
            h(
              'button.btn.primary',
              { type: 'button', onclick: () => this._land(w.sites[0]) },
              icon('down'),
              'Fly into the clouds'
            )
          ]
        : (w.sites || []).map((s, i) =>
            h(
              'button.btn',
              { type: 'button', class: i ? '' : 'primary', onclick: () => this._land(s) },
              i ? null : icon('down'),
              w.mode === 'hover' ? `Visit ${s.name}` : `Land at ${s.name}`
            )
          );
    if (this.focus === 'sun')
      go.push(
        h(
          'button.btn',
          {
            type: 'button',
            onclick: (e) => {
              this.filter = this.filter ? 0 : 1;
              e.currentTarget.lastChild.textContent = this.filter ? 'See white light' : 'See ultraviolet';
              app.audio.play('click');
            }
          },
          icon('eye'),
          h('span', this.filter ? 'See white light' : 'See ultraviolet')
        )
      );
    const lens = LOOKS[this.focus].alt;
    if (lens)
      go.unshift(
        h(
          'button.btn',
          { type: 'button', 'aria-pressed': String(!!this.lens), onclick: (e) => this._lens(lens, e.currentTarget) },
          icon('eye'),
          h('span', this.lens ? lens.off : lens.on)
        )
      );
    box.append(
      h(
        'div.set',
        null,
        data.quizzes[this.focus]
          ? h('button.btn', { type: 'button', onclick: () => app.game.openQuiz(this.focus) }, icon('quiz'), 'Quiz')
          : null,
        h(
          'button.btn',
          { type: 'button', title: 'Look for hidden points (F)', onclick: () => this._pulse() },
          icon('pulse'),
          'Survey'
        ),
        h(
          'button.btn',
          { type: 'button', title: 'Fly the ship yourself (G)', onclick: () => this._freeOn() },
          icon('ship'),
          'Free flight'
        ),
        h('button.btn', { type: 'button', onclick: () => app.game.openMap() }, icon('map'), 'Map')
      ),
      h('div.set', null, go)
    );
  }

  /** Look through clouds or haze with radar or infrared. */
  _lens(look, button) {
    const e = this.drawn.get(this.focus);
    if (!e) return;
    this.lens = !this.lens;
    this.app.audio.play('scan');
    button.setAttribute('aria-pressed', String(this.lens));
    button.lastChild.textContent = this.lens ? look.off : look.on;
    if (this.lens)
      e.planet
        .loadAlt()
        .then(() => {
          if (!this.gone && this.lens) this.app.game.say(look.note, { who: 'Science' });
        })
        .catch((err) => {
          console.error(err);
          this.lens = false;
          this._actions();
          this.app.ui.toast('That map could not be loaded.');
        });
  }

  // --- input ----------------------------------------------------------------------------------

  _press(a) {
    if (this.app.director.switching) return;
    if (a === 'autopilot') {
      if (this.mode === 'orbit') this._freeOn();
      else if (this.mode === 'free') this._freeOff();
      return;
    }
    if (a === 'skip' && this.mode === 'transit') {
      this._skipTrip();
      return;
    }
    if (a === 'interact') {
      if (this.mode === 'free' && this.nearby) {
        this._enterOrbit(this.nearby);
        return;
      }
      if (this.mode === 'orbit' && this.hot) this._examine(this.hot);
    }
    if (a === 'pulse' && this.mode === 'orbit') this._pulse();
  }

  /** Radar sweep of the whole visible world: shows every hidden discovery. */
  _pulse() {
    if (this.pulse > 0 || this.mode !== 'orbit') return;
    this.pulse = 2.4;
    this._pulsed = true;
    this.app.audio.play('pulse');
    const found = this.points.filter((p) => !p.seen);
    setTimeout(() => {
      if (this.gone || this.mode !== 'orbit') return;
      for (const p of found) {
        p.seen = true;
        p.born = this.t;
      }
      if (found.length) this.app.audio.play('ping');
      const n = found.length,
        far = found.filter((p) => p.face <= 0.06).length,
        where = !far
          ? ''
          : far < n
            ? `, ${far === 1 ? 'one' : far} on the far side`
            : n > 1
              ? ', all on the far side'
              : ', on the far side';
      this.app.ui.toast(n ? `${n === 1 ? 'One hidden point' : `${n} hidden points`} found${where}.` : 'No hidden points here.');
    }, 900);
  }

  _examine(p) {
    if (this.examining > 0) return;
    this.examining = 1.15;
    this.target = p;
    p.seen = true;
    preload(p.card);
    const { gYaw, gPitch } = this._angles(p);
    this.gYaw = this.yaw + Math.atan2(Math.sin(gYaw - this.yaw), Math.cos(gYaw - this.yaw));
    this.gPitch = clamp(gPitch, -1.3, 1.3);
    this.gDist = clamp(this.gDist, this.minDist * 1.25, 2.6 * this._fit());
    this.app.audio.play('scan');
    this.app.ui.prompt(null);
    if (p.find.lens && !this.lens && LOOKS[this.focus].alt) {
      const e = this.drawn.get(this.focus);
      this.lens = true;
      e?.planet.loadAlt().then(
        () => this._actions(),
        () => {
          this.lens = false;
        }
      );
    }
  }

  /** Camera angles that put a point in the middle of the view. */
  _angles(p) {
    const b = this.sys[this.focus],
      d = _a.copy(p.pos).sub(b.pos).normalize().applyQuaternion(_q.copy(b.axis).invert());
    return { gYaw: Math.atan2(-d.z, d.x), gPitch: Math.asin(clamp(d.y, -1, 1)) + (p.find.ring ? 0.35 : 0) };
  }

  _land(site) {
    if (this.leaving || this.app.director.switching) return;
    this.leaving = 0.001;
    this.app.audio.play('open');
    this.app.ui.hideTitle();
    const e = this.drawn.get(this.focus);
    if (e) {
      const b = this.sys[this.focus],
        up = this._bodyPoint(e, Planet.direction(site.lat, site.lon), 1, V()).sub(b.pos).normalize(),
        sun = V().copy(b.pos).negate().normalize(),
        off = up.angleTo(sun),
        most = 1.05;
      // Where it is night at the site right now, dive over the sunlit side: the landing itself waits for daylight.
      if (off > most) {
        const s = Math.sin(off);
        if (s < 0.01) up.copy(sun);
        else up.multiplyScalar(Math.sin(most) / s).addScaledVector(sun, Math.sin(off - most) / s);
      }
      this.target = { pos: up.multiplyScalar(b.radius).add(b.pos), find: {} };
      const a = this._angles(this.target);
      this.gYaw = this.yaw + Math.atan2(Math.sin(a.gYaw - this.yaw), Math.cos(a.gYaw - this.yaw));
      this.gPitch = a.gPitch;
    }
    this.gDist = 1.12;
    this.hud.show(false);
    const land = () => {
      if (this.gone) return;
      if (this.app.game.held)
        setTimeout(land, 250); // paused on the way down
      else this.app.game.land(this.focus, site.id);
    };
    setTimeout(land, reducedMotion() ? 200 : 1300);
  }

  // --- travel ---------------------------------------------------------------------------------

  travel(id) {
    if (!data.worlds[id] || this.mode === 'transit' || this.leaving) return false;
    if (id === this.focus && this.mode === 'orbit') return false;
    // In free flight the trip starts wherever the ship is, so the nearest world stands in for the last one.
    const { app } = this,
      loose = this.mode === 'free',
      A = loose ? this._closest().id : this.focus,
      B = id,
      km = loose ? this._gap(B) : realDistance(A, B),
      ra = data.worlds[A].parent || A,
      rb = data.worlds[B].parent || B;
    this.touch?.dispose();
    this.touch = null;
    this.nearby = null;
    this.mode = 'transit';
    this.lens = false;
    this.examining = 0;
    app.ui.prompt(null);
    app.ui.hideTitle();
    app.ui.hush();
    this.hot = null;
    const p0 = this.farCam.position.clone(),
      q0 = this.farCam.quaternion.clone(),
      p1 = V(),
      q1 = new THREE.Quaternion(),
      from = this.sys[A],
      to = this.sys[B];
    this._aimAt(B);
    this._pose(B, this.yaw, this.pitch, this.dist, p1, q1);
    const L = p0.distanceTo(p1),
      dir = p1.clone().sub(p0).normalize(),
      out = p0.clone().sub(from.pos).normalize(),
      inn = p1.clone().sub(to.pos).normalize();
    const c1 = p0.clone().addScaledVector(out.multiplyScalar(0.7).add(dir).normalize(), Math.min(L * 0.32, from.radius * 40)),
      c2 = p1.clone().addScaledVector(inn.multiplyScalar(0.8).sub(dir).normalize(), Math.min(L * 0.32, to.radius * 40));
    // Give the Sun a wide berth: arc above the plane of the planets when the straight line runs too close.
    const seg = p1.clone().sub(p0),
      u = clamp(-p0.dot(seg) / seg.lengthSq(), 0, 1),
      miss = p0.clone().addScaledVector(seg, u).length();
    if (ra !== rb && B !== 'sun' && A !== 'sun' && miss < 300) {
      const k = (300 - miss) * 1.4;
      c1.y += k;
      c2.y += k;
    }
    const tr = {
      A,
      B,
      t: 0,
      T: ra === rb ? 7.5 : 12.5,
      k: 0.5 * Math.log(Math.max(4, L)) + 1.0,
      p0,
      c1,
      c2,
      p1,
      q0,
      q1,
      L,
      ready: false,
      last: p0.clone(),
      quiet: reducedMotion(),
      km
    };
    this.tr = tr;
    const wb = data.worlds[B];
    this.hud.discoveries(null);
    this.hud.place(`To ${wb.name}`, `${fmt.km(km)} away today`, '');
    this.hud.accent(wb.accent);
    this._actions();
    this.points = [];
    app.audio.mood('transit');
    app.audio.play('warp');
    app.game.log(`Course set for ${wb.name}. Distance today ${fmt.km(km)}.`, 'Navigation');
    const line = trip(A, B, km, loose);
    if (line && tr.quiet) app.game.say(line, { who: 'Navigation' });
    else if (line)
      setTimeout(() => {
        if (this.tr === tr && !tr.skip && !this.gone) app.game.say(line, { who: 'Navigation' });
      }, 1500);
    this._system(rb, B)
      .catch((err) => {
        console.error(err);
        tr.failed = true;
      })
      .then(() => {
        tr.ready = true;
      });
    if (tr.quiet) this._cutTrip(0.6);
    return true;
  }

  _skipTrip() {
    if (this.tr && !this.tr.skip) this._cutTrip(0.35);
  }

  /** Go straight to the end of the trip behind a fade, once the world ahead has loaded. */
  async _cutTrip(seconds) {
    const tr = this.tr,
      { director } = this.app;
    tr.skip = true;
    await director.fadeTo(1, seconds);
    const t0 = performance.now();
    while (!tr.ready && !this.gone && performance.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 100));
    if (this.gone) return;
    if (this.tr === tr) {
      if (!tr.quiet) this.app.ui.hush(); // what was being said was about the way there
      this._finishTrip();
    }
    director.fadeTo(0, 0.6);
  }

  _finishTrip() {
    const tr = this.tr;
    if (!tr) return;
    this.tr = null;
    const root = data.worlds[tr.B].parent || tr.B;
    this._drop(root === 'sun' ? '' : root);
    this.boost = 0;
    this._pose(tr.B, this.yaw, this.pitch, this.dist, this.farCam.position, this.farCam.quaternion);
    this.app.audio.engine(0);
    this._arrive(true);
    this._st = 0;
    if (tr.failed) this.app.game.loadFailed(null, () => this._again(root, tr.B));
  }

  _transit(dt) {
    const tr = this.tr;
    if (!tr || tr.quiet) return;
    tr.t += (dt / tr.T) * (tr.ready ? 1 : clamp((0.6 - tr.t) * 4, 0.02, 1));
    const t = Math.min(1, tr.t),
      k = tr.k;
    const s = (Math.tanh(k * (2 * t - 1)) / Math.tanh(k) + 1) / 2,
      i = 1 - s,
      pos = this.farCam.position;
    pos
      .set(0, 0, 0)
      .addScaledVector(tr.p0, i * i * i)
      .addScaledVector(tr.c1, 3 * i * i * s)
      .addScaledVector(tr.c2, 3 * i * s * s)
      .addScaledVector(tr.p1, s * s * s);
    for (const id of new Set([tr.A, tr.B, data.worlds[tr.A].parent, data.worlds[tr.B].parent, 'sun'])) {
      if (!id) continue;
      const b = this.sys[id],
        d = _a.copy(pos).sub(b.pos),
        l = d.length(),
        m = b.radius * (id === 'sun' ? 3 : LOOKS[id].ring ? 1.6 : 1.3);
      if (l < m) pos.copy(b.pos).addScaledVector(d, m / l);
    }
    const v = _b.copy(pos).sub(tr.last);
    if (v.lengthSq() > 1e-12) {
      const nv = v.normalize();
      if (!tr.dir) tr.dir = nv.clone();
      else tr.dir.lerp(nv, ease(5, dt)).normalize();
    }
    tr.last.copy(pos);
    // Look back at the world being left, then towards the one ahead.
    const upA = _a.copy(Y).applyQuaternion(this.sys[tr.A].axis).clone(),
      upB = _c.copy(Y).applyQuaternion(this.sys[tr.B].axis).clone(),
      up = upA.lerp(upB, ss(0.45, 0.95, t));
    if (up.lengthSq() < 0.05) up.copy(Y);
    up.normalize();
    const ahead = lookQ(pos, this.sys[tr.B].pos, up);
    this.farCam.quaternion
      .copy(tr.q0)
      .slerp(ahead, ss(0.02, 0.26, t))
      .slerp(tr.q1, ss(0.86, 1, t));
    this.cruise = ss(0.0, 0.2, t) * (1 - ss(0.84, 1.0, t));
    this.speedK = 1 - Math.pow(Math.abs(2 * t - 1), 3);
    if (t > 0.8 && !tr.brake) {
      tr.brake = true;
      this.app.audio.play('arrive');
    }
    if (t >= 1) this._finishTrip();
  }

  // --- free flight ----------------------------------------------------------------------------

  _freeOn() {
    if (this.mode !== 'orbit' || this.leaving) return;
    this.mode = 'free';
    this.streaming = null;
    this.thr = 0;
    this.vel = 0;
    this.app.audio.play('open');
    this.hot = null;
    this.app.ui.hideTitle();
    this.fq = this.farCam.quaternion.clone();
    this.hud.discoveries(null);
    this.hud.place('Free flight', 'You have control');
    this._actions();
    if (this.app.input.isTouch) this.touch = new TouchControls(this.app, [{ action: 'interact', icon: 'eye', label: 'Orbit' }]);
    this.app.game.log('Manual control. Autopilot off.', 'Navigation');
    // Turn away from the planet to open space first.
    const b = this.sys[this.focus];
    lookQ(
      this.farCam.position,
      _c.copy(b.pos).addScaledVector(_b.copy(this.farCam.position).sub(b.pos).cross(Y).normalize(), b.radius * 3.2),
      Y,
      (this.fGoal = new THREE.Quaternion())
    );
    this.fTurn = 1.6;
  }
  _freeOff() {
    this._enterOrbit(this.nearby || this._closest().id);
  }
  _enterOrbit(id) {
    if (this.mode === 'free') this.travel(id);
  }

  _closest() {
    let best = null,
      d = 1e9;
    for (const id of data.order) {
      const b = this.sys[id],
        q = this.farCam.position.distanceTo(b.pos) - b.radius;
      if (q < d) {
        d = q;
        best = id;
      }
    }
    return { id: best, d };
  }

  _free(dt) {
    const { input, ui } = this.app,
      cam = this.farCam;
    if (this.fTurn > 0) {
      this.fTurn -= dt;
      this.fq.slerp(this.fGoal, ease(2.4, dt));
    }
    const yaw = -(input.look.x * 0.75 + input.steer * dt * 0.95),
      pit = -input.look.y * 0.75;
    if (yaw || pit) this.fTurn = 0;
    this.fq.multiply(_q.setFromAxisAngle(Y, yaw)).multiply(_q.setFromAxisAngle(_c.set(1, 0, 0), pit));
    // Keep the ecliptic roughly level so that nobody loses their bearings.
    const right = _a.set(1, 0, 0).applyQuaternion(this.fq),
      roll = Math.asin(clamp(right.y, -1, 1));
    this.fq.multiply(_q.setFromAxisAngle(_c.set(0, 0, 1), -roll * ease(1.6, dt)));
    this.fq.normalize();
    this.thr = clamp(this.thr + input.move.y * dt * 0.55 - (input.held('down') ? dt * 1.2 : 0), 0, 1);
    const { id, d } = this._closest(),
      boost = input.held('run') || input.held('jump') ? 2.2 : 1;
    const want = this.thr * Math.min(420, Math.max(0.12, d * 0.62)) * boost;
    this.vel += (want - this.vel) * ease(want < this.vel ? 6 : 1.8, dt);
    const fwd = _b.set(0, 0, -1).applyQuaternion(this.fq);
    cam.position.addScaledVector(fwd, this.vel * dt);
    cam.quaternion.copy(this.fq);
    if (cam.position.length() > 11000) cam.position.setLength(11000);
    for (const k of data.order) {
      const b = this.sys[k],
        v = _a.copy(cam.position).sub(b.pos),
        l = v.length(),
        m = b.radius * (k === 'sun' ? 3.3 : 1.35);
      if (l < m) cam.position.copy(b.pos).addScaledVector(v, m / l);
    }
    const b = this.sys[id];
    this.nearby = d < b.radius * 9 ? id : null;
    ui.prompt(this.nearby ? `Enter orbit: ${data.worlds[id].name}` : null, 'interact', 'E');
    // Stream in the system ahead, let go of the one left behind.
    const root = data.worlds[id].parent || id;
    if (d < 420 && root !== 'sun' && root !== this.streaming) {
      this.streaming = root;
      this._system(root, root)
        .then(() => {
          if (!this.gone && this.mode === 'free' && this.streaming === root) this._drop(root);
        })
        .catch((e) => {
          console.error(e);
          setTimeout(() => {
            if (this.streaming === root) this.streaming = null; // try again if the ship is still near
          }, 6000);
        });
    }
    this.cruise = 1;
    this.speedK = clamp(this.vel / 260, 0, 1) * 0.8 + this.thr * 0.2;
  }

  // --- orbit ----------------------------------------------------------------------------------

  _orbit(dt) {
    const { input } = this.app,
      near = clamp((this.dist - 1) / 2.2, 0.16, 1.2),
      k = near * 1.05;
    let dx = -input.look.x * k * 1.25 + input.steer * dt * 0.9 * near,
      dy = input.look.y * k * 1.25 + input.move.y * dt * 0.8 * near;
    const z = input.zoom + (input.held('down') ? dt * 9 : 0) - (input.held('jump') ? dt * 9 : 0);
    if (this.leaving) {
      dx = 0;
      dy = 0;
    }
    if (dx || dy) {
      this.gYaw += dx;
      this.gPitch = clamp(this.gPitch + dy, -1.42, 1.42);
      this._dragged = (this._dragged || 0) + Math.abs(dx) + Math.abs(dy);
    }
    if (z && !this.leaving) this.gDist = clamp(1 + (this.gDist - 1) * Math.exp(z * 0.075), this.minDist, this.maxDist);
    const idle = performance.now() - input.lastActive > 9000 && !this.examining && !this.leaving && !reducedMotion();
    if (idle) this.gYaw += dt * 0.012;
    const e = ease(this.leaving ? 1.9 : this.examining ? 4 : 7, dt),
      y0 = this.yaw;
    this.yaw += (this.gYaw - this.yaw) * e;
    this.pitch += (this.gPitch - this.pitch) * e;
    this.dist += (this.gDist - this.dist) * (this.leaving ? ease(2.1, dt) : e);
    this.vYaw += ((this.yaw - y0) / Math.max(dt, 1e-3) - this.vYaw) * ease(4, dt);
    this._pose(this.focus, this.yaw, this.pitch, this.dist, this.farCam.position, this.farCam.quaternion);
    this.cruise = 0;
    this.speedK = 0;
    if (this.examining > 0) {
      this.examining -= dt;
      if (this.examining <= 0) {
        this.examining = 0;
        const p = this.target;
        if (p?.card) this.app.game.collect(p.card.id);
      }
    }
  }

  /** World position of a point fixed to a body's turning surface. */
  _bodyPoint(e, dir, r, out) {
    return out.copy(dir).multiplyScalar(r).applyMatrix4(e.planet.mesh.matrixWorld);
  }

  update(dt) {
    const { director } = this.app;
    this.t += dt;
    this._place(dt);
    if (this.leaving) this.leaving += dt;
    if (this.mode === 'transit') this._transit(dt);
    else if (this.mode === 'free') this._free(dt);
    else this._orbit(dt);
    const cam = this.farCam,
      wide = director.aspect,
      still = reducedMotion();
    this.boost += ((this.speedK || 0) - this.boost) * ease(2.5, dt);
    const fov = (wide < 1 ? 52 : 38) + (still ? 0 : this.boost * 13);
    cam.fov = fov;
    cam.aspect = wide;
    const px = director.height / 2 / Math.tan((fov * RAD) / 2),
      near = this._closest();
    cam.near = clamp(near.d * 0.25, 0.004, 4);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // --- worlds ---
    for (const [id, e] of this.drawn) {
      if (!e.parent) {
        const day = data.worlds[id].facts.day;
        e.planet.spin.rotation.y += dt * RAD * 0.22 * Math.sign(day) * Math.min(2, 24 / Math.abs(day));
      }
      const sd = (e.sd ||= V()).copy(e.body.pos).negate().normalize();
      e.planet.update(cam.position, sd, this.t);
      if (e.parent) {
        const p = this.drawn.get(e.parent);
        if (p) {
          const dir = _a.copy(p.body.pos).sub(e.body.pos).normalize(),
            lit = 0.5 - 0.5 * dir.dot(sd);
          e.planet.setShine(dir, 0.02 * lit * Math.min(1, (p.body.radius / e.body.orbitR) ** 2 * 60), LOOKS[e.parent].avg);
        }
      }
      // Faint light needs a dark sky: auroras fade while most of the visible face is in daylight.
      if (e.glow)
        e.glow.update(
          e.planet,
          this.t,
          px,
          id === 'io' || id === 'enceladus'
            ? 1
            : 0.12 + 0.88 * ss(0.35, -0.35, _a.copy(cam.position).sub(e.body.pos).normalize().dot(sd))
        );
      if (e.planet.look.alt) {
        const a = e.planet.u.uAlt,
          on = this.lens && id === this.focus && e.planet.u.tAlt.value ? 1 : 0;
        a.value = Math.abs(on - a.value) < 0.004 ? on : a.value + (on - a.value) * ease(4, dt);
      }
    }
    this.sun.mode = this.sun.mode + ((this.filter && this.focus === 'sun' ? 1 : 0) - this.sun.mode) * ease(5, dt);
    const sd = cam.position.length(),
      sr = this.sys.sun.radius,
      close = ss(26, 5, sd / sr);
    this.sun.u.uGain.value = lerp(34, lerp(0.62, 0.85, this.sun.mode), close);
    this.sun.u.uWarm.value = close;
    this.sun.update(cam.position, this.t);
    this.dots.update(
      director.pipeline.scale,
      director.height / 2 / Math.tan((fov * RAD) / 2),
      this.mode === 'free' ? 0.16 : this.mode === 'transit' ? 0.09 * this.cruise : this.dist > 7 ? 0.08 : 0
    );
    const dark = this.cruise || 0;
    this.stars.set(lerp(lerp(0.52, 0.8, dark), 0.1, close), lerp(lerp(0.24, 0.46, dark), 0.02, close));
    this.stars.update(director.pipeline.scale, this.t);
    this._ship(dt, cam, close);
    const u = director.pipeline.u,
      dir = _a.copy(cam.position).negate().normalize(),
      blocked = this._occluded(cam.position, dir);
    director.pipeline.setSun(
      cam,
      dir,
      Math.atan(sr / sd),
      (1 - close) * 0.62 * (1 - blocked),
      9,
      (this._sunCol ||= new THREE.Color(1, 0.955, 0.9))
    );
    u.uExposure.value += (lerp(EXPOSE[this.focus] || 0.92, 0.92, close) - u.uExposure.value) * ease(3, dt);
    u.uVignette.value = 0.5;
    u.uBloom.value = lerp(0.055, 0.1, close);
    this._read(dt);
    this.tutor.update(dt);
    if (this.pulse > 0) this.pulse -= dt;
  }

  _place() {
    for (const p of this.points || []) {
      const e = this.drawn.get(this.focus),
        f = p.find;
      if (this.focus === 'sun') {
        p.pos.copy(Planet.direction(f.at[0], f.at[1])).multiplyScalar(this.sys.sun.radius * (f.alt || 1));
        continue;
      }
      if (!e) continue;
      e.planet.object.updateWorldMatrix(true, true);
      if (f.ring)
        p.pos
          .set(Math.cos((f.lon || 0) * RAD) * f.ring, 0, -Math.sin((f.lon || 0) * RAD) * f.ring)
          .applyMatrix4(e.planet.object.matrixWorld);
      else this._bodyPoint(e, Planet.direction(f.at[0], f.at[1], _c), f.alt || 1, p.pos);
    }
  }

  /** How much of the Sun is hidden behind a drawn world, 0 to 1. */
  _occluded(from, dir) {
    let k = 0;
    for (const [, e] of this.drawn) {
      const c = _b.copy(e.body.pos).sub(from),
        along = c.dot(dir);
      if (along <= 0) continue;
      const d = c.addScaledVector(dir, -along).length() / e.body.radius;
      k = Math.max(k, 1 - ss(0.985, 1.02, d));
    }
    return k;
  }

  _ship(dt, cam, close) {
    const { director } = this.app,
      wide = director.aspect,
      k = this.cruise || 0,
      s = this.ship;
    const orb = wide < 1 ? _a.set(3.5, -19, -92) : _a.set(clamp(wide * 9.6, 12, 21), -5.2, -58);
    const cru = wide < 1 ? _b.set(4.2, -9.5, -50) : _b.set(clamp(wide * 5.2, 6.5, 10.5), -6.2, -33);
    const off = orb.lerp(cru, k);
    if (this.leaving) off.multiplyScalar(1 + this.leaving * 0.6).add(_c.set(0, -this.leaving * 9, 0));
    this.off ||= off.clone();
    this.off.lerp(off, this.t < 0.2 ? 1 : ease(3, dt));
    const nc = this.cam;
    nc.fov = cam.fov;
    nc.aspect = cam.aspect;
    nc.quaternion.copy(cam.quaternion);
    nc.position.copy(this.off).negate().applyQuaternion(cam.quaternion);
    nc.updateProjectionMatrix();
    nc.updateMatrixWorld();
    // Nose along the direction of travel, solar wings square to the Sun.
    const right = _a.set(1, 0, 0).applyQuaternion(cam.quaternion),
      up = _b.set(0, 1, 0).applyQuaternion(cam.quaternion),
      nose = (this.nose ||= V());
    if (this.mode === 'transit' && this.tr?.dir && k > 0.02)
      nose
        .copy(right)
        .lerp(this.tr.dir, ss(0, 0.6, k))
        .normalize();
    else if (this.mode === 'free') nose.set(0, 0, -1).applyQuaternion(this.fq);
    else
      nose
        .copy(right)
        .multiplyScalar(this.vYaw < -0.05 ? -1 : 1)
        .addScaledVector(up, 0.34 + clamp((this.gPitch - this.pitch) * 3, -0.7, 0.7))
        .normalize();
    const sunD = _c.copy(cam.position).negate().normalize(),
      x = V().crossVectors(nose, sunD);
    if (x.lengthSq() < 0.01) x.copy(up);
    x.normalize();
    const zz = V().crossVectors(x, nose);
    const q = _q.setFromRotationMatrix(_m.makeBasis(x, nose, zz));
    if (this.t < 0.2) s.object.quaternion.copy(q);
    else s.object.quaternion.slerp(q, ease(this.mode === 'free' ? 3.2 : 1.5, dt));
    s.aimWings(Math.atan2(sunD.dot(zz), sunD.dot(nose)));
    const lit = 1 - this._occluded(cam.position, sunD);
    this.light.position.copy(sunD).multiplyScalar(30);
    this.light.intensity = lerp(3.5, 5.0, close) * lit;
    this.light.color.setRGB(1, 0.965, 0.92);
    const id = this._closest().id,
      b = this.sys[id],
      pd = V().copy(b.pos).sub(cam.position),
      l = pd.length();
    pd.normalize();
    const ph = clamp(0.5 - 0.5 * pd.dot(sunD), 0, 1) * Math.min(1, (b.radius / l) ** 2 * 5),
      av = id === 'sun' ? [1, 0.8, 0.5] : LOOKS[id].avg;
    this.shine.position.copy(pd).multiplyScalar(30);
    this.shine.color.setRGB(...av);
    this.shine.intensity = ph * 2.4;
    this.near.environmentIntensity = 0.12 + ph * 1.5;
    this.near.environmentRotation.setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(_c.set(0, -1, 0), pd));
    // Engine and dust.
    const th =
      this.mode === 'transit'
        ? ss(0.03, 0.12, this.tr ? this.tr.t : 1) * (1 - ss(0.8, 0.86, this.tr ? this.tr.t : 1))
        : this.mode === 'free'
          ? this.thr
          : this.leaving
            ? 0.6
            : 0;
    this.thK = (this.thK || 0) + (th - (this.thK || 0)) * ease(4, dt);
    this.plume.set({ throttle: this.thK, length: 11 + this.thK * 7 });
    this.plume.update(nc, this.t);
    this.app.audio.engine(this.thK * 0.42, { distance: 60, vacuum: 0.85, inside: true });
    this.app.audio.thruster(this.mode === 'orbit' ? clamp(Math.abs(this.vYaw) * 0.6 - 0.05, 0, 0.35) : 0);
    this.streaks.update(
      dt,
      this.tr?.dir || nose,
      90 + this.boost * 2600,
      reducedMotion() ? 0 : this.boost * 0.5 * (1 - close),
      nc.position
    );
  }

  // --- read-outs ------------------------------------------------------------------------------

  _project(p, out) {
    const v = _c.copy(p).project(this.farCam);
    out.x = (v.x * 0.5 + 0.5) * this.app.director.width;
    out.y = (0.5 - v.y * 0.5) * this.app.director.height;
    out.front = v.z < 1;
    return out;
  }

  _read(dt) {
    const { hud, app } = this,
      cam = this.farCam,
      w = data.worlds[this.focus],
      W = app.director.width,
      H = app.director.height,
      P = (this._p ||= {});
    let hot = null,
      best = 78;
    if (this.mode === 'orbit' && !this.leaving) {
      const b = this.sys[this.focus];
      for (const p of this.points) {
        const n = _a.copy(p.pos).sub(b.pos).normalize(),
          c = _b.copy(cam.position).sub(p.pos).normalize(),
          face = (p.face = p.find.ring || p.find.alt >= 1.3 ? this._clear(p.pos, b) : n.dot(c));
        this._project(p.pos, P);
        const dc = Math.hypot(P.x - W / 2, P.y - H / 2);
        if (!p.seen && face > 0.25 && dc < Math.min(W, H) * 0.13) {
          p.seen = true;
          app.audio.play('ping');
        }
        const vis = p.seen && P.front && face > 0.06 && P.x > 0 && P.x < W && P.y > 0 && P.y < H;
        hud.mark(p.card.id, {
          x: P.x,
          y: P.y,
          label: p.find.name || p.card.title,
          note: p.done ? 'Collected' : '',
          kind: p.done ? 'done' : this.t - (p.born ?? -9) < 5 || (this.target === p && this.examining) ? 'ping' : '',
          visible: vis,
          near: ss(0.06, 0.22, face),
          onpick: () => this._examine(p)
        });
        if (vis && dc < best) {
          best = dc;
          hot = p;
        }
      }
      for (const [id, e] of this.drawn)
        if (
          id !== this.focus &&
          (e.parent === this.focus || data.worlds[this.focus].parent === id || data.worlds[this.focus].parent === e.parent)
        ) {
          this._project(e.body.pos, P);
          const c = _a.copy(e.body.pos).sub(cam.position),
            hid = this._hidden(c);
          hud.mark(id, {
            x: P.x,
            y: P.y,
            label: data.worlds[id].name,
            note: '',
            kind: 'world',
            visible: P.front && !hid && P.x > 0 && P.x < W && P.y > 60 && P.y < H - 40,
            near: 0.9,
            onpick: () => this.travel(id)
          });
        }
    } else if (this.mode === 'free') {
      const seen = (this._byGap ||= data.order.map((id) => ({ id, gap: 0 })));
      for (const o of seen) o.gap = this._gap(o.id);
      seen.sort((a, b) => a.gap - b.gap);
      for (const { id, gap } of seen) {
        const e = this.sys[id];
        if (e.parent && !this.drawn.has(id)) continue;
        this._project(e.pos, P);
        hud.mark(id, {
          x: P.x,
          y: P.y,
          label: data.worlds[id].name,
          note: fmt.km(gap),
          kind: 'world',
          visible:
            P.front &&
            P.x > 0 &&
            P.x < W &&
            P.y > 70 &&
            P.y < H - 60 &&
            !(e.parent && gap > 4e7) &&
            !this._hidden(_a.copy(e.pos).sub(cam.position)),
          near: 1
        });
      }
    } else if (this.mode === 'transit' && this.tr && this.cruise > 0.5) {
      this._project(this.sys[this.tr.B].pos, P);
      if (P.front)
        hud.mark('dest', {
          x: P.x,
          y: P.y,
          label: data.worlds[this.tr.B].name,
          note: fmt.km(this.tr.km * (1 - this._along())),
          kind: 'world',
          visible: true,
          near: ss(0.5, 0.8, this.cruise)
        });
    }
    hud.sweep();
    this.hot = hot;
    if (this.mode === 'orbit' && !this.leaving) {
      hud.aim(this.examining ? 'on' : hot ? 'on hot' : 'on');
      if (!this.examining)
        app.ui.prompt(
          hot && !app.input.isTouch && !app.ui.titled
            ? `${hot.done ? 'Read' : 'Examine'}: ${hot.find.name || hot.card.title}`
            : null,
          'interact',
          'E'
        );
    } else hud.aim('');
    this._st = (this._st || 0) - dt;
    if (this._st > 0) return;
    this._st = 0.2;
    this._numbers(hud, w);
  }

  /** 1 when nothing stands between the camera and a point high above its world, 0 when the world itself does. */
  _clear(pos, b) {
    const ray = _a.copy(pos).sub(this.farCam.position),
      l = ray.length(),
      v = _b.copy(b.pos).sub(this.farCam.position),
      along = v.dot(ray.divideScalar(l));
    return along >= l ? 1 : ss(0.93, 1.01, v.addScaledVector(ray, -along).length() / b.radius);
  }
  _hidden(c) {
    const l = c.length(),
      d = c.clone().divideScalar(l);
    for (const [, e] of this.drawn) {
      const v = _b.copy(e.body.pos).sub(this.farCam.position),
        a = v.dot(d);
      if (a > 0 && a < l - e.body.radius * 2 && v.addScaledVector(d, -a).length() < e.body.radius * 0.99) return true;
    }
    return false;
  }
  _along() {
    const tr = this.tr;
    return tr ? clamp((Math.tanh(tr.k * (2 * Math.min(1, tr.t) - 1)) / Math.tanh(tr.k) + 1) / 2, 0, 1) : 1;
  }
  /** True distance from the ship to a world in free flight: undo the square-root squeeze. */
  _gap(id) {
    const real = (v) => {
      const d = v.length();
      return _b
        .copy(v)
        .multiplyScalar((d / (D0 * D0)) * AU)
        .clone();
    };
    const b = this.sys[id],
      e = this.drawn.get(id);
    if (e) {
      const near = (this.farCam.position.distanceTo(b.pos) / b.radius) * data.worlds[id].facts.radius;
      if (near < 4e6) return near;
    }
    return real(this.farCam.position).distanceTo(real(b.pos));
  }

  _numbers(hud, w) {
    const f = w.facts,
      R = f.radius,
      r = this.dist * R,
      tr = this.tr;
    if (this.mode === 'transit' && tr) {
      const kmh = tr.km / tr.T;
      hud.gauge('o2', 'Oxygen', '100%', 1);
      hud.gauge('a', 'To go', fmt.km(tr.km * (1 - this._along())));
      hud.gauge('b', 'Signal to Earth', signalDelay(realDistance(tr.t < 0.5 ? tr.A : tr.B, 'earth')));
      hud.gauge('c', 'Sunlight', this._sunlight(this.sys[tr.t < 0.5 ? tr.A : tr.B].au));
      hud.telemetry(() => [
        'Transit',
        ['Leg', tr.A === tr.B ? `Back to ${data.worlds[tr.B].name}` : `${data.worlds[tr.A].name} to ${data.worlds[tr.B].name}`],
        ['Distance today', fmt.km(tr.km)],
        ['Light travel time', signalDelay(tr.km)],
        ['Average speed', `${Math.round((kmh / C) * 10) / 10} × light`],
        [`At ${fmt.speed(17000)} (Voyager 1)`, this._years(tr.km / 17)],
        'Destination',
        ['Escape speed', fmt.speed(data.worlds[tr.B].facts.escape * 1000)],
        ['Surface gravity', fmt.accel(data.worlds[tr.B].facts.gravity)]
      ]);
      return;
    }
    if (this.mode === 'free') {
      const n = this._closest();
      hud.gauge('o2', 'Oxygen', '100%', 1);
      hud.gauge('a', 'Throttle', `${Math.round(this.thr * 100)}%`, this.thr);
      hud.gauge('b', 'Nearest', data.worlds[n.id].name);
      hud.gauge('c', 'Distance', fmt.km(this._gap(n.id)));
      const au = (this.farCam.position.length() / D0) ** 2;
      hud.telemetry(() => [
        'Position',
        ['From the Sun', `${au.toFixed(2)} AU`],
        ['Sunlight', this._sunlight(au)],
        ['Height above ecliptic', `${((this.farCam.position.y / D0) * Math.sqrt(au)).toFixed(3)} AU`],
        ['Light time to Sun', signalDelay(au * AU)],
        ['Drawn speed', `${this.vel.toFixed(1)} Earth radii/s`]
      ]);
      return;
    }
    const mu = (f.gravity / 1000) * R * R,
      v = Math.sqrt(mu / r),
      T = (2 * Math.PI * r) / v,
      alt = r - R,
      far = realDistance(this.focus, 'earth');
    const e = this.drawn.get(this.focus);
    let cs = '';
    if (e && !this.leaving) {
      const c = V().copy(this.farCam.position).applyMatrix4(_m.copy(e.planet.mesh.matrixWorld).invert()).normalize();
      this.sub = { lat: Math.asin(c.y) / RAD, lon: Math.atan2(-c.z, c.x) / RAD };
      cs = coords(this.sub.lat, this.sub.lon);
    }
    hud.coords(cs);
    hud.gauge('o2', 'Oxygen', '100%', 1);
    hud.gauge('a', this.focus === 'sun' ? 'Distance' : 'Altitude', fmt.km(alt));
    hud.gauge('b', 'Signal to Earth', this.focus === 'earth' ? 'Direct' : signalDelay(far));
    hud.gauge('c', 'Sunlight', this.focus === 'sun' ? 'Extreme' : this._sunlight(this.sys[this.focus].au));
    hud.telemetry(() => [
      'Orbit',
      ['Altitude', fmt.km(alt)],
      ['Circular speed', fmt.speed(v * 1000)],
      ['Period', fmt.duration(T)],
      ['Escape from here', fmt.speed(v * Math.SQRT2 * 1000)],
      ['Delta-v to leave', fmt.speed(v * (Math.SQRT2 - 1) * 1000)],
      w.name,
      ['Radius', fmt.km(R)],
      ['Gravity', fmt.accel(f.gravity)],
      ['Escape speed', fmt.speed(f.escape * 1000)],
      ['Mean density', fmt.density(f.density * 1000)],
      ...(f.year ? [['Year', `${f.year.toLocaleString('en-GB')} days`]] : f.period ? [['Orbits in', `${f.period} days`]] : []),
      ...(this.sys[this.focus].au
        ? [
            ['From the Sun today', `${this.sys[this.focus].au.toFixed(3)} AU`],
            ['Light time to Earth', signalDelay(far)]
          ]
        : [])
    ]);
  }
  /** Strength of sunlight compared with that at Earth, from the distance to the Sun. */
  _sunlight(au) {
    if (!au) return 'Extreme';
    const p = 100 / au / au;
    return p > 150 ? `${figures(p / 100, 2)} × Earth` : `${figures(p, 2)}%`;
  }
  _years(s) {
    const d = s / 86400;
    return d < 90
      ? `${Math.max(1, Math.round(d))} days`
      : d < 700
        ? `${Math.round(d / 30.4)} months`
        : `${(d / 365.25).toFixed(1)} years`;
  }

  resize(w, h) {
    this.farCam.aspect = this.cam.aspect = w / h;
    if (this.mode === 'orbit' && this.focus) this.gDist = clamp(this.gDist, this.minDist, this.maxDist);
  }

  layers() {
    return [
      { scene: this.far, camera: this.farCam },
      { scene: this.near, camera: this.cam, clearDepth: true, soft: true }
    ];
  }

  exit() {
    this.gone = true;
    this.running = false;
    this.unbind.forEach((f) => f());
    this.touch?.dispose();
    this.hud?.dispose();
    this.tutor?.dispose();
    const r = this.app.director.renderer;
    r.shadowMap.enabled = false;
    for (const [, e] of this.drawn) this._scrap(e);
    this.drawn.clear();
    this.stars.dispose();
    this.sun.dispose();
    this.dots.dispose();
    this.streaks.dispose();
    this.plume.dispose();
    this.ship.dispose();
    this.env.dispose();
    this.light.shadow.dispose?.();
    this.app.audio.engine(0);
    this.app.audio.thruster(0);
    this.app.director.pipeline.setSun(null, null, 0, 0);
  }
}
