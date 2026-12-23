// All sound is synthesised in the browser: score, rocket, wind, breathing, footsteps and interface tones.
// Nothing plays until the player's first click or key press, as browsers require.
import { settings } from '../app/settings.js';
import { bus } from '../app/events.js';
import { Score } from './score.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function noiseBuffer(ctx, seconds, kind) {
  const n = Math.floor(ctx.sampleRate * seconds),
    buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let last = 0,
      b0 = 0,
      b1 = 0,
      b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.4;
      } else if (kind === 'pink') {
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16;
      } else if (kind === 'crackle') {
        // Sparse, sharp pressure spikes: the tearing sound of a large engine.
        d[i] = Math.random() < 0.0016 ? (Math.random() * 0.8 + 0.2) * (Math.random() < 0.8 ? 1 : -1) : d[i - 1] * 0.82 || 0;
      } else d[i] = w;
    }
    // Cross-fade the ends so the loop is seamless.
    const f = Math.min(4096, n >> 2);
    for (let i = 0; i < f; i++) {
      const a = i / f;
      d[i] = d[i] * a + d[n - f + i] * (1 - a);
    }
  }
  return buf;
}

function impulse(ctx, seconds, decay) {
  const n = Math.floor(ctx.sampleRate * seconds),
    buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n,
        w = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * Math.min(1, i / 900);
      const k = 0.62 - 0.52 * t;
      lp += (w - lp) * k;
      d[i] = lp;
    }
  }
  return buf;
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.want = {};
    this.t = 0;
    this.failed = false;
    const wake = () => this.unlock();
    for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, wake, { passive: true });
    bus.on('setting', ({ key }) => {
      if (/^vol|muted/.test(key)) this.levels();
    });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {});
      else this.ctx.resume().catch(() => {});
    });
  }

  unlock() {
    if (this.failed) return;
    if (this.ctx) {
      // 'suspended', or 'interrupted' on Apple devices after a phone call.
      if (!/running|closed/.test(this.ctx.state) && !document.hidden) this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      this.failed = true;
      return;
    }
    try {
      this.ctx = new AC({ latencyHint: 'interactive' });
    } catch {
      this.failed = true;
      return;
    }
    this.ctx.resume?.().catch(() => {});
    this._build();
    // Replay whatever the scene asked for before sound was allowed.
    const w = this.want;
    if (w.mood) this.score.play(w.mood);
    if (w.wind) this.wind(...w.wind);
    if (w.engine) this.engine(...w.engine);
    if (w.breath != null) this.breath(w.breath);
  }

  _build() {
    const c = this.ctx,
      g = (v, to) => {
        const n = c.createGain();
        n.gain.value = v;
        if (to) n.connect(to);
        return n;
      };
    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = -9;
    this.limiter.knee.value = 8;
    this.limiter.ratio.value = 9;
    this.limiter.attack.value = 0.004;
    this.limiter.release.value = 0.22;
    this.limiter.connect(c.destination);
    this.master = g(0, this.limiter);
    this.music = g(0, this.master);
    this.fx = g(0, this.master);
    this.amb = g(0, this.master);
    this.reverb = c.createConvolver();
    this.reverb.buffer = impulse(c, 4.2, 2.6);
    this.wetMusic = g(0.85);
    this.wetMusic.connect(this.reverb);
    this.wetFx = g(0.3);
    this.wetFx.connect(this.reverb);
    this.reverbOut = g(0.9, this.music);
    this.reverb.connect(this.reverbOut);
    this.noise = {
      white: noiseBuffer(c, 3, 'white'),
      pink: noiseBuffer(c, 5, 'pink'),
      brown: noiseBuffer(c, 7, 'brown'),
      crackle: noiseBuffer(c, 4, 'crackle')
    };
    const loop = (kind, rate = 1) => {
      const s = c.createBufferSource();
      s.buffer = this.noise[kind];
      s.loop = true;
      s.playbackRate.value = rate;
      s.start(0, Math.random() * 2);
      return s;
    };
    const filt = (type, f, q = 0.7) => {
      const n = c.createBiquadFilter();
      n.type = type;
      n.frequency.value = f;
      n.Q.value = q;
      return n;
    };

    // Engines: a low roar, a crackling mid layer and a sub tone.
    this.roar = { g: g(0, this.fx), lp: filt('lowpass', 180, 0.4) };
    loop('brown').connect(this.roar.lp);
    this.roar.lp.connect(this.roar.g);
    this.crack = { g: g(0, this.fx), bp: filt('bandpass', 900, 0.45) };
    loop('crackle').connect(this.crack.bp);
    this.crack.bp.connect(this.crack.g);
    this.hissE = { g: g(0, this.fx), bp: filt('highpass', 1600, 0.3) };
    loop('pink').connect(this.hissE.bp);
    this.hissE.bp.connect(this.hissE.g);
    this.sub = { g: g(0, this.fx), o: c.createOscillator() };
    this.sub.o.type = 'sine';
    this.sub.o.frequency.value = 37;
    const wob = c.createGain();
    wob.gain.value = 9;
    loop('brown', 0.35).connect(wob);
    wob.connect(this.sub.o.frequency);
    this.sub.o.connect(this.sub.g);
    this.sub.o.start();

    // Wind: two moving bands of noise.
    this.w1 = { g: g(0, this.amb), f: filt('bandpass', 320, 0.8) };
    loop('pink', 0.8).connect(this.w1.f);
    this.w1.f.connect(this.w1.g);
    this.w2 = { g: g(0, this.amb), f: filt('bandpass', 900, 2.6) };
    loop('pink', 1.1).connect(this.w2.f);
    this.w2.f.connect(this.w2.g);
    this.w3 = { g: g(0, this.amb), f: filt('lowpass', 120, 0.5) };
    loop('brown', 0.7).connect(this.w3.f);
    this.w3.f.connect(this.w3.g);

    // Breathing in the helmet.
    this.br = { g: g(0, this.amb), f: filt('bandpass', 700, 0.9), hp: filt('highpass', 240, 0.5) };
    loop('pink').connect(this.br.f);
    this.br.f.connect(this.br.hp);
    this.br.hp.connect(this.br.g);
    // Thrusters.
    this.th = { g: g(0, this.fx), f: filt('bandpass', 1300, 0.6) };
    loop('white').connect(this.th.f);
    this.th.f.connect(this.th.g);
    // Suit fan and pumps: a very quiet hum while on a surface.
    this.hum = { g: g(0, this.amb) };
    for (const [f, a] of [
      [118, 0.5],
      [177, 0.22],
      [236, 0.12]
    ]) {
      const o = c.createOscillator();
      o.frequency.value = f;
      const k = g(a, this.hum.g);
      o.connect(k);
      o.start();
    }

    this.score = new Score(this);
    this.levels();
  }

  levels() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      s = settings,
      set = (n, v) => n.gain.setTargetAtTime(v, t, 0.08);
    set(this.master, s.muted ? 0 : s.volMaster * 0.95);
    set(this.music, s.volMusic * 0.75 * (this.ducked ? 0.35 : 1));
    set(this.fx, s.volEffects);
    set(this.amb, s.volEffects * 0.9);
  }

  /** Lower the score while text is read aloud. */
  duck(on) {
    if (this.ducked === on) return;
    this.ducked = on;
    this.levels();
  }

  _to(param, v, tau = 0.12) {
    param.setTargetAtTime(v, this.ctx.currentTime, tau);
  }

  mood(name) {
    this.want.mood = name;
    if (this.ctx) this.score.play(name);
  }

  /** level 0..1. distance in metres softens and delays the high end; in vacuum only the hull carries sound. */
  engine(level = 0, { distance = 0, vacuum = 0, inside = false } = {}) {
    this.want.engine = [level, { distance, vacuum, inside }];
    if (!this.ctx) return;
    const near = 1 / (1 + distance / 420),
      air = inside ? 0.5 : 1 - vacuum,
      l = clamp(level, 0, 1);
    this._to(this.roar.g.gain, l * (0.25 + 0.95 * near) * (0.28 + 0.72 * air) * 1.5, 0.15);
    this._to(this.roar.lp.frequency, 90 + 520 * near * air * (0.3 + 0.7 * l), 0.2);
    this._to(this.crack.g.gain, l * l * near * air * (inside ? 0.12 : 1.1), 0.1);
    this._to(this.crack.bp.frequency, 500 + 1300 * near, 0.3);
    this._to(this.hissE.g.gain, l * near * near * air * 0.1, 0.12);
    this._to(this.sub.g.gain, l * (0.1 + 0.32 * near), 0.2);
  }

  wind(level = 0, kind = 'soft') {
    this.want.wind = [level, kind];
    this.windLevel = level;
    this.windKind = kind;
    if (!this.ctx || level > 0) return;
    for (const w of [this.w1, this.w2, this.w3]) this._to(w.g.gain, 0, 0.6);
  }

  /** Breathing loudness 0..1 also sets its pace. null stops it. */
  breath(level) {
    this.want.breath = level;
    this.breathLevel = level;
    if (!this.ctx) return;
    this._to(this.hum.g.gain, level == null ? 0 : 0.012, 0.8);
    if (level == null) {
      this.br.g.gain.cancelScheduledValues(this.ctx.currentTime);
      this._to(this.br.g.gain, 0, 0.3);
      this._nextBreath = 0;
    }
  }

  thruster(level) {
    if (this.ctx && level !== this._th) {
      this._th = level;
      this._to(this.th.g.gain, level * 0.16, 0.05);
      this._to(this.th.f.frequency, 900 + level * 900, 0.1);
    }
  }

  sceneChange() {
    this.engine(0);
    this.wind(0);
    this.breath(null);
    this.thruster(0);
  }

  update(dt) {
    this.t += dt;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.windLevel > 0 && now > (this._windT || 0)) {
      this._windT = now + 0.18;
      const l = this.windLevel,
        k = this.windKind,
        g = 0.55 + 0.45 * Math.sin(this.t * 0.37) * Math.sin(this.t * 0.23 + 1) + 0.25 * Math.sin(this.t * 1.1);
      const P = {
        soft: [320, 900, 0.8, 0.22, 0.3],
        sea: [240, 520, 0.7, 0.1, 0.8],
        thin: [520, 1500, 0.45, 0.34, 0.12],
        dense: [130, 300, 1.0, 0.12, 1.5],
        storm: [220, 700, 1.2, 0.34, 1.8],
        leaves: [600, 2200, 0.5, 0.2, 0.25]
      }[k] || [320, 900, 0.8, 0.2, 0.3];
      const swell = k === 'sea' ? 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(this.t * 0.62), 2) : 1;
      this._to(this.w1.f.frequency, P[0] * (0.75 + 0.5 * g), 0.5);
      this._to(this.w2.f.frequency, P[1] * (0.7 + 0.6 * g), 0.5);
      this._to(this.w1.g.gain, l * P[2] * (0.35 + 0.65 * g) * swell, 0.4);
      this._to(this.w2.g.gain, l * P[3] * Math.max(0, g) ** 2, 0.4);
      this._to(this.w3.g.gain, l * P[4] * (0.6 + 0.4 * g) * swell, 0.5);
    }
    if (this.breathLevel != null && now > (this._nextBreath || 0)) {
      const e = clamp(this.breathLevel, 0, 1),
        len = 4.4 - e * 2.3,
        inh = len * 0.38,
        p = this.br.g.gain,
        f = this.br.f.frequency,
        a = 0.03 + e * 0.36;
      const t = now + 0.05;
      p.cancelScheduledValues(t);
      p.setTargetAtTime(a, t, inh * 0.32);
      p.setTargetAtTime(0.0001, t + inh * 0.82, 0.1);
      f.setTargetAtTime(1150 + e * 250, t, 0.2);
      const x = t + inh + 0.22;
      p.setTargetAtTime(a * 1.15, x, 0.16);
      p.setTargetAtTime(0.0001, x + 0.42, len * 0.16);
      f.setTargetAtTime(560 + e * 160, x - 0.05, 0.12);
      this._nextBreath = now + len + Math.random() * 0.5;
    }
  }

  // --- one-shots ----------------------------------------------------------------------------

  _tone(
    freq,
    { at = 0, dur = 0.2, gain = 0.1, type = 'sine', to = this.fx, wet = 0, attack = 0.005, glide = 0, pan = 0 } = {}
  ) {
    const c = this.ctx,
      t = c.currentTime + at,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * glide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = g;
    if (pan && c.createStereoPanner) {
      out = c.createStereoPanner();
      out.pan.value = pan;
      g.connect(out);
    }
    o.connect(g);
    out.connect(to);
    if (wet) {
      const w = c.createGain();
      w.gain.value = wet;
      out.connect(w);
      w.connect(this.reverb);
    }
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  _burst({
    at = 0,
    dur = 0.12,
    gain = 0.2,
    kind = 'white',
    type = 'bandpass',
    freq = 800,
    q = 0.8,
    to = this.fx,
    glide = 0,
    attack = 0.004,
    wet = 0
  } = {}) {
    const c = this.ctx,
      t = c.currentTime + at,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise[kind];
    s.loop = true;
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.Q.value = q;
    if (glide) f.frequency.exponentialRampToValueAtTime(freq * glide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(to);
    if (wet) {
      const w = c.createGain();
      w.gain.value = wet;
      g.connect(w);
      w.connect(this.reverb);
    }
    s.start(t, Math.random() * 2);
    s.stop(t + dur + 0.05);
  }

  /** Footfall. In a vacuum only the suit carries it, so it is dull and close. */
  step(kind = 'dust', strength = 1, vacuum = true) {
    if (!this.ctx) return;
    const P = {
      dust: [300, 0.16, 'brown'],
      sand: [620, 0.17, 'pink'],
      rock: [900, 0.07, 'pink'],
      ice: [1700, 0.1, 'white'],
      frost: [1100, 0.15, 'pink'],
      grass: [1500, 0.13, 'pink'],
      salt: [1500, 0.1, 'white'],
      water: [700, 0.24, 'pink']
    }[kind] || [400, 0.14, 'pink'];
    const v = 0.8 + Math.random() * 0.4,
      m = vacuum ? 0.45 : 1;
    this._burst({ dur: P[1] * v, gain: 0.2 * strength, kind: P[2], type: 'bandpass', freq: P[0] * m * v, q: 0.7 });
    this._burst({ dur: 0.09, gain: 0.32 * strength, kind: 'brown', type: 'lowpass', freq: 150, q: 0.5 });
  }

  play(name, o = {}) {
    if (!this.ctx || this.ctx.state === 'closed') return;
    const T = (f, p) => this._tone(f, p),
      B = (p) => this._burst(p);
    switch (name) {
      case 'click':
        T(1350, { dur: 0.045, gain: 0.045 });
        break;
      case 'open':
        B({ dur: 0.22, gain: 0.05, freq: 700, glide: 2.4, q: 0.6 });
        T(520, { dur: 0.16, gain: 0.03, wet: 0.2 });
        break;
      case 'close':
        B({ dur: 0.16, gain: 0.04, freq: 1500, glide: 0.45, q: 0.6 });
        break;
      case 'flip':
        B({ dur: 0.18, gain: 0.07, freq: 2200, glide: 0.5, q: 0.5 });
        break;
      case 'radio':
        T(2525, { dur: 0.09, gain: 0.02 });
        break;
      case 'count':
        T(784, { dur: 0.13, gain: 0.07, wet: 0.15 });
        break;
      case 'countLow':
        T(1046, { dur: 0.2, gain: 0.09, wet: 0.2 });
        break;
      case 'ignite':
        B({ dur: 1.4, gain: 0.5, kind: 'brown', type: 'lowpass', freq: 90, glide: 5, attack: 0.08 });
        break;
      case 'separate':
        B({ dur: 0.7, gain: 0.8, kind: 'brown', type: 'lowpass', freq: 260, glide: 0.4 });
        T(52, { dur: 0.6, gain: 0.5, glide: 0.6 });
        B({ at: 0.05, dur: 0.9, gain: 0.08, freq: 3200, glide: 0.4, q: 0.4 });
        T(311, { at: 0.02, dur: 1.4, gain: 0.03, type: 'triangle', wet: 0.4 });
        break;
      case 'touchdown':
        B({ dur: 0.8, gain: 0.9, kind: 'brown', type: 'lowpass', freq: 200, glide: 0.35 });
        T(46, { dur: 0.7, gain: 0.5, glide: 0.7 });
        B({ at: 0.12, dur: 0.5, gain: 0.08, freq: 1500, q: 0.4 });
        break;
      case 'latch':
        B({ dur: 0.06, gain: 0.3, freq: 1900, q: 2 });
        T(180, { dur: 0.12, gain: 0.12, type: 'triangle' });
        B({ at: 0.16, dur: 0.05, gain: 0.22, freq: 1300, q: 2 });
        break;
      case 'pulse':
        T(320, { dur: 1.3, gain: 0.12, glide: 2.6, wet: 0.5, attack: 0.02 });
        T(640, { at: 0.03, dur: 1.0, gain: 0.05, glide: 2.6, wet: 0.5 });
        break;
      case 'ping':
        T(1320, { dur: 0.5, gain: 0.05 * (o.gain ?? 1), wet: 0.5, pan: o.pan || 0 });
        T(1980, { dur: 0.3, gain: 0.02 * (o.gain ?? 1), wet: 0.5, pan: o.pan || 0 });
        break;
      case 'scan':
        for (let i = 0; i < 5; i++) T(700 + i * 130, { at: i * 0.07, dur: 0.06, gain: 0.03 });
        break;
      case 'card': {
        const S = { common: [0, 7, 12], rare: [0, 7, 12, 16], legendary: [0, 7, 12, 16, 19, 24] }[o.rarity] || [0, 7, 12];
        S.forEach((n, i) => {
          T(392 * 2 ** (n / 12), { at: i * 0.11, dur: 1.9, gain: 0.075, wet: 0.7, pan: (i % 2 ? 1 : -1) * 0.25 });
          T(784 * 2 ** (n / 12), { at: i * 0.11, dur: 0.9, gain: 0.022, wet: 0.7 });
        });
        break;
      }
      case 'right':
        T(659, { dur: 0.35, gain: 0.07, wet: 0.35 });
        T(988, { at: 0.09, dur: 0.6, gain: 0.07, wet: 0.35 });
        break;
      case 'wrong':
        T(247, { dur: 0.4, gain: 0.07, wet: 0.25, type: 'triangle' });
        T(233, { at: 0.12, dur: 0.5, gain: 0.05, wet: 0.25, type: 'triangle' });
        break;
      case 'done':
        [0, 4, 7, 12, 16].forEach((n, i) => T(330 * 2 ** (n / 12), { at: i * 0.13, dur: 2.2, gain: 0.07, wet: 0.7 }));
        break;
      case 'warp':
        B({ dur: 3.2, gain: 0.3, kind: 'pink', freq: 160, glide: 9, q: 0.7, attack: 1.2, wet: 0.4 });
        T(55, { dur: 3.0, gain: 0.25, glide: 2.2, attack: 0.9 });
        break;
      case 'arrive':
        B({ dur: 2.4, gain: 0.26, kind: 'pink', freq: 1300, glide: 0.12, q: 0.7, attack: 0.03, wet: 0.4 });
        T(110, { dur: 2.2, gain: 0.2, glide: 0.5 });
        break;
      case 'thunder': {
        const d = o.delay || 0;
        B({ at: d, dur: 3.6, gain: 0.7, kind: 'brown', type: 'lowpass', freq: 420, glide: 0.18, attack: 0.05, wet: 0.5 });
        B({ at: d + 0.3, dur: 2.6, gain: 0.4, kind: 'brown', type: 'lowpass', freq: 200, glide: 0.3, wet: 0.5 });
        break;
      }
      case 'crack':
        B({ dur: 0.5, gain: 0.35, kind: 'crackle', freq: 700, q: 0.4 });
        T(70, { dur: 0.8, gain: 0.2, glide: 0.6 });
        break;
      case 'hop':
        B({ dur: 0.16, gain: 0.24, kind: 'pink', freq: 420, glide: 1.8, q: 0.6 });
        break;
      case 'lamp':
        T(880, { dur: 0.05, gain: 0.03 });
        B({ dur: 0.03, gain: 0.05, freq: 2400, q: 2 });
        break;
      case 'splash':
        B({ dur: 0.5, gain: 0.12, freq: 900, glide: 0.4, q: 0.5 });
        break;
    }
  }
}
