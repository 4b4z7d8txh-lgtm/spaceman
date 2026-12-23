// Owns the renderer, the frame loop and the active scene.
import * as THREE from 'three';
import { Pipeline } from '../render/pipeline.js';
import { Quality } from './quality.js';
import { configureTextures, Progress, nextFrame } from './assets.js';
import { bus } from './events.js';
import { reducedMotion } from './settings.js';
import { save } from './store.js';
import { checkSky, skyFailed, skyBusy } from './sky.js';
import LaunchScene from '../scenes/launch.js';
import SpaceScene from '../scenes/space.js';
import SurfaceScene from '../scenes/surface.js';
import CloudScene from '../scenes/clouds.js';

const SCENES = { launch: LaunchScene, space: SpaceScene, surface: SurfaceScene, clouds: CloudScene };

const STALLED = 60, // seconds without progress before a place is given up
  COMPILE = 15, // seconds to wait for the driver to say that its shaders are ready
  TRIES = 3; // how often a place is built again after the graphics were reset

const wait = (seconds) => new Promise((r) => setTimeout(r, seconds * 1000));

export class Director {
  constructor(app) {
    this.app = app;
    const canvas = app.canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance'
    });
    this.renderer.info.autoReset = false;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = false;
    this.quality = new Quality(this.renderer.getContext(), app.input.isTouch);
    this.pipeline = new Pipeline(this.renderer);
    this.time = 0;
    this.last = 0;
    this.scene = null;
    this.name = null;
    checkSky(app.input.isTouch);
    this.losses = 0; // how often the graphics were reset
    this.fade = 1;
    this.fadeGoal = 1;
    this.fadeRate = 1.6;
    this.fadeColor = [0, 0, 0];
    this.applyQuality();
    addEventListener('resize', () => this.resize());
    bus.on('setting:quality', () => {
      this.quality.reset();
      this.applyQuality();
    });
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.losses++;
      // Phones also take the graphics away from a page in the background. That says nothing about the clouds.
      const sky = (this.loadingScene || this.scene)?.sea;
      if (sky && !document.hidden) skyFailed(app.input.isTouch);
      this._lostFor = setTimeout(() => this.app.onGraphicsLost?.(), 5000);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      clearTimeout(this._lostFor);
      this.lost = false;
      this.app.onGraphicsBack?.();
      bus.emit('restored');
      // While a place is being built, go() itself starts again.
      if (this.name && !this.switching) this.go(this.name, this.params);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) skyBusy(false);
      this.last = 0;
    });
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  get tier() {
    return this.quality.tier;
  }

  applyQuality() {
    const t = this.tier;
    configureTextures({
      size: Math.min(t.tex, this.renderer.capabilities.maxTextureSize),
      aniso: Math.min(t.aniso, this.renderer.capabilities.getMaxAnisotropy())
    });
    this.pipeline.setQuality({ samples: Math.min(t.samples, this.quality.samples), levels: t.levels, soft: t.soft });
    this.resize();
  }

  resize() {
    const w = innerWidth,
      hgt = innerHeight;
    if (!w || !hgt) return;
    this.pipeline.resize(w, hgt, this.quality.pixelRatio);
    this.width = w;
    this.height = hgt;
    this.aspect = w / hgt;
    this.scene?.resize?.(w, hgt);
    this.dirty = true;
  }

  fadeTo(v, seconds = 0.6) {
    this.fadeGoal = v;
    this.fadeRate = 1 / Math.max(0.01, seconds);
    this._fadeDone?.();
    this._fadeDone = null;
    return this.fade === v
      ? Promise.resolve()
      : new Promise((r) => {
          this._fadeDone = r;
        });
  }

  /**
   * Switch scene: fade to black, build the next one behind a progress line, fade up.
   * title and note are shown meanwhile.
   */
  async go(name, params = {}, { title = '', note = '', quick = false } = {}) {
    if (this.switching) return false;
    this.switching = true;
    const { ui } = this.app;
    try {
      if (this.scene) await this.fadeTo(1, quick ? 0.3 : 0.7);
      ui.hush();
      ui.prompt(null);
      ui.hideTitle();
      this.scene?.exit();
      this.scene = null;
      this.app.audio.sceneChange();
      if (title) ui.showLoader(title, note);
      let scene;
      for (let tries = 1; !scene; tries++) {
        const { losses } = this;
        try {
          scene = await this._build(name, params);
        } catch (err) {
          this._discard();
          // Phones reset the graphics when memory runs short. Whatever was on the chip is gone, so start afresh.
          if (losses === this.losses || tries >= TRIES) throw err;
          console.warn('The graphics were reset. Building the place again.');
          while (this.lost) await wait(0.2);
          if (this.quality.relieve()) this.applyQuality();
        }
      }
      this.scene = scene;
      this.loadingScene = null;
      this.name = name;
      this.params = params;
      this.pipeline.u.uVisor.value = 0;
      this.pipeline.u.uFrost.value = 0;
      this.pipeline.u.uTint.value.setRGB(1, 1, 1);
      scene.enter?.();
      ui.hideLoader();
      this.quality.hold = 2.5;
      this.switching = false;
      this.fadeTo(0, reducedMotion() ? 0.3 : 1.2);
      bus.emit('scene', { name, params });
      return true;
    } catch (err) {
      console.error(err);
      if (this.scene !== this.loadingScene) this._discard();
      this.switching = false;
      ui.hideLoader();
      this.app.onLoadError?.(err, () => this.go(name, params, { title, note }));
      return false;
    }
  }

  /** Make a scene ready to be drawn. Fails, rather than waits for ever, if it stalls or the graphics are reset. */
  async _build(name, params) {
    const { ui } = this.app,
      { losses } = this;
    let idle = 0,
      timer = 0;
    const progress = new Progress((p) => {
      idle = 0;
      ui.setProgress(p * 0.92);
    });
    const watch = new Promise((_, fail) => {
      timer = setInterval(() => {
        if (losses !== this.losses) fail(new Error('The graphics were reset'));
        else if (!document.hidden && (idle += 0.25) > STALLED) fail(new Error(`${name} stalled`));
      }, 250);
    });
    const work = async () => {
      if (this.lost) throw new Error('The graphics are off');
      const scene = new SCENES[name](this.app, params);
      this.loadingScene = scene;
      await scene.load(progress);
      await progress.all();
      if (losses !== this.losses) throw new Error('The graphics were reset');
      scene.resize?.(this.width, this.height);
      // Compile every material before the first visible frame, off the main thread where the driver allows it. Some drivers
      // never report back. The first frame then waits for them instead.
      const all = [...scene.layers(), ...(scene.tools?.() || [])].map((l) => this.renderer.compileAsync(l.scene, l.camera));
      await Promise.race([Promise.all(all), wait(COMPILE)]);
      ui.setProgress(1);
      await nextFrame();
      return scene;
    };
    try {
      return await Promise.race([work(), watch]);
    } finally {
      clearInterval(timer);
    }
  }

  /** Free whatever a half-built scene had already made. */
  _discard() {
    try {
      this.loadingScene?.exit();
    } catch {
      /* it had not got far enough to clean up */
    }
    this.loadingScene = null;
  }

  frame(now) {
    requestAnimationFrame(this.frame);
    if (this.lost || document.hidden) return;
    const raw = this.last ? (now - this.last) / 1000 : 1 / 60;
    this.last = now;
    const dt = Math.min(raw, 0.05);
    const { input, ui, audio } = this.app;
    input.poll(dt);
    if (this.fade !== this.fadeGoal) {
      const s = Math.sign(this.fadeGoal - this.fade);
      this.fade = Math.max(0, Math.min(1, this.fade + s * dt * this.fadeRate));
      if (s > 0 ? this.fade >= this.fadeGoal : this.fade <= this.fadeGoal) {
        this.fade = this.fadeGoal;
        this._fadeDone?.();
        this._fadeDone = null;
      }
      this.dirty = true;
    }
    const scene = this.scene;
    if (!scene) return;
    const paused = ui.blocking;
    if (!paused) {
      this.time += dt;
      save.met += dt;
      scene.update(dt, this.time);
      audio.update(dt);
      this.dirty = true;
    }
    if (this.dirty) {
      const f = this.pipeline.u.uFade.value;
      const e = this.fade * this.fade * (3 - 2 * this.fade);
      f.set(this.fadeColor[0], this.fadeColor[1], this.fadeColor[2], e);
      this.renderer.info.reset();
      this.pipeline.render(scene.layers(), this.time);
      this.dirty = false;
    }
    if (paused || this.switching) return;
    const change = this.quality.sample(raw);
    if (change === 'tier') this.applyQuality();
    else if (change) this.resize();
  }
}
