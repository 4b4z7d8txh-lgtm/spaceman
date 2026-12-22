// Quality tiers. In Auto the tier comes from the graphics chip and the resolution follows the measured frame rate.
import { settings } from './settings.js';

export const TIERS = {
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

export function detectTier(gl, isTouch) {
  let name = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  } catch {
    /* the browser hides it */
  }
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
  if (isTouch) return /apple gpu|apple m\d|adreno.*(7[3-9]\d|8\d\d)|xclipse|immortalis/i.test(name) ? 'medium' : 'low';
  if (/nvidia|geforce|quadro|rtx|gtx|radeon (rx|pro)|apple m\d|\barc\b/i.test(name)) return 'high';
  return 'medium';
}

export class Quality {
  constructor(gl, isTouch) {
    this.auto = detectTier(gl, isTouch);
    this.scale = 1;
    this.ceiling = 1;
    this.acc = 0;
    this.n = 0;
    this.good = 0;
    this.hold = 2;
    this.stuck = 0;
    this.stepMs = 0;
  }

  get tier() {
    return TIERS[settings.quality === 'auto' ? this.auto : settings.quality] || TIERS.medium;
  }

  /** Device pixels per CSS pixel to render at. */
  get pixelRatio() {
    const t = this.tier;
    return Math.min(t.dpr, Math.max(1, window.devicePixelRatio || 1)) * (settings.quality === 'auto' ? this.scale : 1);
  }

  reset() {
    this.scale = 1;
    this.ceiling = 1;
    this.acc = 0;
    this.n = 0;
    this.good = 0;
    this.hold = 2;
  }

  /** Feed one frame interval in seconds. Returns true when the resolution should change. */
  sample(dt) {
    if (settings.quality !== 'auto' || dt > 0.4) return false;
    if (this.hold > 0) {
      this.hold -= dt;
      this.acc = 0;
      this.n = 0;
      return false;
    }
    this.acc += dt;
    this.n++;
    if (this.acc < 0.8) return false;
    const ms = (this.acc / this.n) * 1000;
    this.acc = 0;
    this.n = 0;
    this.ms = ms;
    const min = this.tier.min;
    if (ms > 19.5 && this.scale > min) {
      // If the last step down made no difference the bottleneck is not the pixel count: stop chasing it.
      if (this.stepMs && this.stepMs - ms < 0.6 && ms < 34) {
        if (++this.stuck > 1) {
          this.hold = 12;
          this.stuck = 0;
          this.stepMs = 0;
          return false;
        }
      } else this.stuck = 0;
      this.stepMs = ms;
      this.ceiling = Math.max(min, this.scale * 0.97);
      this.scale = Math.max(min, this.scale * Math.max(0.78, Math.min(0.94, Math.sqrt(16 / ms))));
      this.good = 0;
      this.hold = 0.35;
      return true;
    }
    this.stepMs = 0;
    if (ms < 17.6 && this.scale < 1) {
      if (++this.good >= 5 && (this.scale * 1.07 <= this.ceiling || this.good >= 24)) {
        if (this.good >= 24) this.ceiling = 1;
        this.scale = Math.min(1, this.scale * 1.07);
        this.good = 0;
        this.hold = 0.35;
        return true;
      }
    } else this.good = 0;
    return false;
  }
}
