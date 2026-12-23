// Owns the renderer, the frame loop and the active scene.
import * as THREE from 'three';
import { Pipeline } from '../render/pipeline.js';
import { Quality } from './quality.js';
import { configureTextures, Progress, nextFrame } from './assets.js';
import { bus } from './events.js';
import { reducedMotion } from './settings.js';
import { save } from './store.js';

// Scenes are split out of the main bundle and fetched when first needed.
const SCENES = {
  launch: () => import('../scenes/launch.js'),
  space: () => import('../scenes/space.js'),
  surface: () => import('../scenes/surface.js'),
  clouds: () => import('../scenes/clouds.js')
};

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
      this._lostFor = setTimeout(() => this.app.onGraphicsLost?.(), 5000);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      clearTimeout(this._lostFor);
      this.lost = false;
      this.app.onGraphicsBack?.();
      bus.emit('restored');
      if (this.name) this.go(this.name, this.params);
    });
    document.addEventListener('visibilitychange', () => {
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
    this.pipeline.setQuality({
      samples: Math.min(t.samples, this.renderer.capabilities.maxSamples),
      levels: t.levels,
      soft: t.soft
    });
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
   * Switch scene: fade to black, load behind a progress line, fade up.
   * title and note are shown while loading.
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
      const progress = new Progress((p) => ui.setProgress(p * 0.92));
      this.loadingScene = null;
      const mod = await SCENES[name]();
      const scene = new mod.default(this.app, params);
      this.loadingScene = scene;
      await scene.load(progress);
      await progress.all();
      scene.resize?.(this.width, this.height);
      scene.warm?.();
      // Compile every material before the first visible frame, off the main thread where the driver allows it.
      for (const l of scene.layers()) if (this.renderer.compileAsync) await this.renderer.compileAsync(l.scene, l.camera);
      ui.setProgress(1);
      await nextFrame();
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
      // Free whatever the half-loaded scene had already made.
      try {
        if (this.scene !== this.loadingScene) this.loadingScene?.exit();
      } catch {
        /* it had not got far enough to clean up */
      }
      this.switching = false;
      ui.hideLoader();
      this.app.onLoadError?.(err, () => this.go(name, params, { title, note }));
      return false;
    }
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
