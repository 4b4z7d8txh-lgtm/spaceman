// A slow generative score. Every mood is a root note, a set of chords and a few taste settings;
// voices overlap so the music never loops exactly.
const CH = {
  // semitones above the root, low to high
  hope: [
    [0, 7, 14, 16, 23],
    [-4, 8, 12, 15, 19],
    [-7, 5, 12, 16, 21],
    [-5, 7, 11, 14, 21]
  ],
  wonder: [
    [0, 7, 11, 16, 18],
    [2, 9, 14, 18, 21],
    [-3, 9, 12, 16, 19],
    [-5, 7, 11, 14, 18]
  ],
  still: [
    [0, 7, 14, 19],
    [0, 5, 12, 19],
    [-2, 7, 12, 17],
    [-5, 7, 14, 17]
  ],
  cold: [
    [0, 7, 15, 22],
    [-4, 8, 15, 19],
    [-2, 5, 14, 22],
    [-7, 5, 12, 20]
  ],
  dark: [
    [0, 6, 12, 15],
    [-2, 5, 13, 17],
    [-4, 8, 11, 18],
    [0, 7, 13, 20]
  ],
  heavy: [
    [0, 7, 12, 15],
    [-4, 3, 12, 15],
    [-2, 5, 10, 17],
    [-5, 2, 7, 14]
  ],
  warm: [
    [0, 7, 10, 14, 17],
    [5, 9, 12, 16, 19],
    [-2, 5, 10, 14, 17],
    [3, 7, 10, 14, 19]
  ],
  tense: [
    [0, 7, 12, 14],
    [0, 8, 12, 15],
    [0, 5, 12, 17],
    [0, 7, 10, 15]
  ]
};

export const MOODS = {
  title: { root: 98, ch: 'hope', len: 15, bright: 850, bell: 0.25, sub: 0.5 },
  launch: { root: 73.4, ch: 'tense', len: 9, bright: 620, bell: 0, sub: 1, beat: 1 },
  orbit: { root: 98, ch: 'wonder', len: 14, bright: 1250, bell: 0.55, sub: 0.6 },
  transit: { root: 82.4, ch: 'hope', len: 12, bright: 1100, bell: 0.4, sub: 0.8 },
  landing: { root: 73.4, ch: 'tense', len: 10, bright: 720, bell: 0.05, sub: 0.9, beat: 0.6 },
  sun: { root: 65.4, ch: 'heavy', len: 13, bright: 1500, bell: 0.1, sub: 1 },
  mercury: { root: 82.4, ch: 'still', len: 14, bright: 1400, bell: 0.2, sub: 0.6 },
  venus: { root: 61.7, ch: 'dark', len: 14, bright: 460, bell: 0.05, sub: 1 },
  earth: { root: 98, ch: 'hope', len: 13, bright: 1300, bell: 0.45, sub: 0.4 },
  moon: { root: 87.3, ch: 'still', len: 17, bright: 900, bell: 0.35, sub: 0.4 },
  mars: { root: 73.4, ch: 'warm', len: 15, bright: 760, bell: 0.2, sub: 0.7 },
  phobos: { root: 77.8, ch: 'dark', len: 16, bright: 700, bell: 0.2, sub: 0.6 },
  jupiter: { root: 55, ch: 'heavy', len: 15, bright: 820, bell: 0.1, sub: 1 },
  io: { root: 61.7, ch: 'dark', len: 12, bright: 680, bell: 0.05, sub: 1 },
  europa: { root: 92.5, ch: 'cold', len: 16, bright: 1500, bell: 0.55, sub: 0.4 },
  ice: { root: 87.3, ch: 'cold', len: 17, bright: 1250, bell: 0.4, sub: 0.5 },
  saturn: { root: 65.4, ch: 'wonder', len: 16, bright: 1200, bell: 0.5, sub: 0.8 },
  titan: { root: 69.3, ch: 'warm', len: 17, bright: 540, bell: 0.15, sub: 0.8 },
  enceladus: { root: 98, ch: 'wonder', len: 15, bright: 1700, bell: 0.7, sub: 0.3 },
  uranus: { root: 77.8, ch: 'cold', len: 17, bright: 1350, bell: 0.35, sub: 0.6 },
  neptune: { root: 58.3, ch: 'cold', len: 15, bright: 1000, bell: 0.25, sub: 0.9 },
  pluto: { root: 82.4, ch: 'still', len: 19, bright: 780, bell: 0.45, sub: 0.4 }
};

export class Score {
  constructor(engine) {
    this.e = engine;
    this.c = engine.ctx;
    this.mood = null;
    this.next = 0;
    this.i = 0;
    this.group = null;
    this.timer = setInterval(() => this._tick(), 400);
  }

  play(name) {
    const m = MOODS[name] || MOODS.orbit;
    if (this.name === name) return;
    this.name = name;
    this.mood = m;
    const t = this.c.currentTime,
      old = this.group;
    if (old) {
      old.gain.cancelScheduledValues(t);
      old.gain.setTargetAtTime(0, t, 1.6);
      setTimeout(() => old.disconnect(), 12000);
    }
    this.group = this.c.createGain();
    this.group.gain.value = 1;
    this.group.connect(this.e.music);
    this.group.connect(this.e.wetMusic);
    this.next = t + (old ? 1.2 : 0.2);
    this.i = Math.floor(Math.random() * 4);
    this.beatAt = this.next;
  }

  _tick() {
    const c = this.c,
      m = this.mood;
    if (!m || c.state !== 'running') return;
    while (this.next < c.currentTime + 1.2) {
      this._chord(Math.max(this.next, c.currentTime + 0.05), m);
      this.next += m.len * (0.92 + Math.random() * 0.16);
    }
    if (m.beat)
      while (this.beatAt < c.currentTime + 1) {
        this._pulse(Math.max(this.beatAt, c.currentTime + 0.02), m);
        this.beatAt += 0.88;
      }
  }

  _chord(t, m) {
    const c = this.c,
      set = CH[m.ch],
      ch = set[this.i++ % set.length],
      len = m.len * 1.45;
    ch.forEach((n, k) => {
      const f = m.root * 2 ** (n / 12) * (k > 1 ? 1 : 1),
        g = c.createGain(),
        lp = c.createBiquadFilter(),
        pan = c.createStereoPanner ? c.createStereoPanner() : null;
      lp.type = 'lowpass';
      lp.Q.value = 0.5;
      lp.frequency.setValueAtTime(m.bright * 0.35, t);
      lp.frequency.linearRampToValueAtTime(m.bright * (0.8 + Math.random() * 0.5), t + len * 0.45);
      lp.frequency.linearRampToValueAtTime(m.bright * 0.3, t + len);
      const a = (k === 0 ? 0.075 : 0.045) * (0.8 + Math.random() * 0.4),
        st = t + k * 0.35 * Math.random();
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(a, st + len * 0.34);
      g.gain.linearRampToValueAtTime(a * 0.8, st + len * 0.6);
      g.gain.linearRampToValueAtTime(0.0001, st + len);
      for (const [d, type, v] of [
        [-4 - Math.random() * 3, 'sawtooth', 0.42],
        [4 + Math.random() * 3, 'sawtooth', 0.42],
        [0, 'triangle', 0.9]
      ]) {
        const o = c.createOscillator(),
          og = c.createGain();
        o.type = type;
        o.frequency.value = f;
        o.detune.value = d;
        og.gain.value = v;
        o.connect(og);
        og.connect(lp);
        o.start(st);
        o.stop(st + len + 0.1);
      }
      lp.connect(g);
      if (pan) {
        pan.pan.value = (k / (ch.length - 1) - 0.5) * 1.1;
        g.connect(pan);
        pan.connect(this.group);
      } else g.connect(this.group);
    });
    if (m.sub) {
      const o = c.createOscillator(),
        g = c.createGain();
      o.frequency.value = (m.root * 2 ** (ch[0] / 12)) / 2;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16 * m.sub, t + len * 0.3);
      g.gain.linearRampToValueAtTime(0.0001, t + len * 0.95);
      o.connect(g);
      g.connect(this.group);
      o.start(t);
      o.stop(t + len);
    }
    // Distant bells on chord tones.
    const bells = Math.floor(m.bell * 7 * Math.random() + m.bell);
    for (let i = 0; i < bells; i++) {
      const n = ch[1 + Math.floor(Math.random() * (ch.length - 1))] + 24,
        f = m.root * 2 ** (n / 12),
        at = t + len * (0.12 + Math.random() * 0.6);
      for (const [mul, v, d] of [
        [1, 0.032, 3.8],
        [2.01, 0.011, 2.2],
        [3.02, 0.005, 1.1]
      ]) {
        const o = c.createOscillator(),
          g = c.createGain();
        o.frequency.value = f * mul;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(v, at + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, at + d);
        o.connect(g);
        g.connect(this.group);
        o.start(at);
        o.stop(at + d + 0.05);
      }
    }
  }

  _pulse(t, m) {
    const c = this.c,
      o = c.createOscillator(),
      g = c.createGain();
    o.frequency.setValueAtTime(m.root * 0.75, t);
    o.frequency.exponentialRampToValueAtTime(m.root * 0.5, t + 0.2);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.13 * m.beat, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g);
    g.connect(this.group);
    o.start(t);
    o.stop(t + 0.55);
  }
}
