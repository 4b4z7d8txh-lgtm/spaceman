// Quality presets. In Auto the preset comes from the graphics chip, the resolution follows the measured frame rate, and a
// machine that is still too slow at the smallest picture gets a lighter preset.
import { settings } from './settings.js';

const TIERS = {
  low: {
    name: 'low',
    dpr: 1,
    min: 0.5,
    samples: 2,
    levels: 5,
    soft: 0.34,
    tex: 2048,
    aniso: 2,
    grid: 96,
    rocks: 0.4,
    smoke: 0.5,
    steps: 0.6,
    shadow: 1024,
    segments: 96
  },
  medium: {
    name: 'medium',
    dpr: 1.25,
    min: 0.6,
    samples: 4,
    levels: 6,
    soft: 0.4,
    tex: 4096,
    aniso: 4,
    grid: 144,
    rocks: 0.7,
    smoke: 0.75,
    steps: 0.8,
    shadow: 2048,
    segments: 160
  },
  high: {
    name: 'high',
    dpr: 1.5,
    min: 0.65,
    samples: 4,
    levels: 6,
    soft: 0.5,
    tex: 4096,
    aniso: 8,
    grid: 192,
    rocks: 1,
    smoke: 1,
    steps: 1,
    shadow: 2048,
    segments: 192
  },
  ultra: {
    name: 'ultra',
    dpr: 2,
    min: 0.8,
    samples: 8,
    levels: 7,
    soft: 0.6,
    tex: 4096,
    aniso: 16,
    grid: 256,
    rocks: 1.4,
    smoke: 1.3,
    steps: 1.3,
    shadow: 4096,
    segments: 256
  }
};

const LIGHTER = { ultra: 'high', high: 'medium', medium: 'low' };

/** The preset to start from, judged by the name of the graphics chip. */
export function detectTier(name, isTouch) {
  if (isSoftware(name)) return 'low';
  if (isTouch) return /apple gpu|apple m\d|adreno.*(7[3-9]\d|8\d\d)|xclipse|immortalis/i.test(name) ? 'medium' : 'low';
  if (/nvidia|geforce|quadro|rtx|gtx|radeon (rx|pro)|apple m\d|\barc\b/i.test(name)) return 'high';
  return 'medium';
}

/** True when the browser draws with the processor because it may not, or cannot, use a graphics chip. */
export const isSoftware = (name) => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);

function chipName(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  } catch {
    return ''; // the browser hides it
  }
}

/** Most samples per pixel in a picture with a wide range of brightness. Some phones allow fewer there than elsewhere. */
export function mostSamples(gl) {
  const most = (format) => Math.max(0, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) || []));
  return Math.min(most(gl.RGBA16F), most(gl.DEPTH_COMPONENT24));
}

export class Quality {
  constructor(gl, isTouch) {
    const name = chipName(gl);
    this.samples = mostSamples(gl);
    this.software = isSoftware(name);
    this.auto = detectTier(name, isTouch);
    this.slow = 0;
    this.reset();
  }

  get tier() {
    return TIERS[settings.quality === 'auto' ? this.auto : settings.quality] || TIERS.medium;
  }

  /** Most device pixels per CSS pixel that a preset draws on this screen. */
  _full(t = this.tier) {
    return Math.min(t.dpr, Math.max(1, globalThis.devicePixelRatio || 1));
  }

  /** Device pixels per CSS pixel to render at. */
  get pixelRatio() {
    return this._full() * (settings.quality === 'auto' ? this.scale : 1);
  }

  reset() {
    this.scale = 1;
    this.ceiling = 1; // sharper than this has been too slow
    this.patience = 24; // good spells to wait before trying that again
    this.rest = 45; // seconds to leave things alone when fewer pixels do not help
    this.tried = 0;
    this.good = 0;
    this.steps = 0; // steps down in a row
    this.floor = 0;
    this._window();
    this.hold = 2;
  }

  _window() {
    this.acc = 0;
    this.n = 0;
  }

  _set(scale, hold = 0.35) {
    this.scale = scale;
    this.hold = hold;
    this.good = 0;
    return 'size';
  }

  /** Feed one frame interval in seconds. Says what should change: 'size', 'tier' (a lighter preset took over) or ''. */
  sample(dt) {
    if (settings.quality !== 'auto') return '';
    // One long gap is a hidden tab or a hitch. Several in a row mean a very slow machine.
    if (dt > 0.4 && ++this.slow < 4) return '';
    if (dt <= 0.4) this.slow = 0;
    if (this.hold > 0) {
      this.hold -= dt;
      this._window();
      return '';
    }
    this.acc += dt;
    this.n++;
    if (this.acc < 0.8) return '';
    const ms = (this.ms = (this.acc / this.n) * 1000),
      before = this.tried;
    this._window();
    this.tried = 0;
    if (before && ms > 17.9) {
      // The step up was one too many. Go back, and wait longer before the next try.
      this.ceiling = before;
      this.patience = Math.min(400, this.patience * 2);
      return this._set(before);
    }
    if (ms > 18.4) return this._down(ms);
    this.steps = 0;
    this.floor = 0;
    if (ms > 17.6 || this.scale >= 1) this.good = 0;
    else if (++this.good >= 5 && (this.scale * 1.07 <= this.ceiling || this.good >= this.patience)) {
      if (this.good >= this.patience) this.ceiling = 1;
      this.tried = this.scale;
      return this._set(Math.min(1, this.scale * 1.07));
    }
    return '';
  }

  _down(ms) {
    const { min } = this.tier;
    this.good = 0;
    if (!this.steps) {
      this.from = this.scale;
      this.fromMs = ms;
    } else if (this.steps > (this.scale > min ? 2 : 1) && ms > this.fromMs * 0.9) {
      // Fewer pixels made no difference: the time goes elsewhere, or the screen is a slow one. Give the sharpness back.
      this.steps = 0;
      const rest = this.rest;
      this.rest = Math.min(600, rest * 2);
      this._set(this.from, rest);
      return (ms > 34 && this._lighter()) || 'size';
    }
    if (this.scale <= min) return ms > 22 && ++this.floor >= 4 ? this._lighter() : '';
    this.steps++;
    this.ceiling = Math.max(min, this.scale * 0.97);
    return this._set(Math.max(min, this.scale * Math.max(0.78, Math.min(0.94, Math.sqrt(16 / ms)))));
  }

  /** The graphics gave up while drawing: ask less of them. Says whether there was a lighter preset. */
  relieve() {
    if (settings.quality !== 'auto' || !LIGHTER[this.auto]) return false;
    this.auto = LIGHTER[this.auto];
    this.reset();
    return true;
  }

  /** Still slow at the smallest picture: move to the next lighter preset, at about the same sharpness. */
  _lighter() {
    const next = LIGHTER[this.auto];
    this.floor = 0;
    if (!next) return '';
    const ratio = this.pixelRatio;
    this.auto = next;
    this.scale = Math.min(1, Math.max(TIERS[next].min, ratio / this._full(TIERS[next])));
    this.ceiling = 1;
    this.steps = 0;
    this.hold = 1;
    return 'tier';
  }
}
