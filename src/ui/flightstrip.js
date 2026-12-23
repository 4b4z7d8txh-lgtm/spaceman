// Ascent read-out: clock, altitude, speed and the flight phases as a progress line.
import { h } from './dom.js';
import { fmt } from '../app/units.js';

const STEPS = [
  [-99, 'On the pad'],
  [0, 'First stage'],
  [54.4, 'Second stage'],
  [95.6, 'Orbit']
];

export class FlightStrip {
  constructor(app, { onskip }) {
    this.clock = h('div.num.clock', { role: 'timer', 'aria-label': 'Mission clock' }, 'T−00:11'); // not read out every second
    this.alt = h('dd.num');
    this.speed = h('dd.num');
    this.steps = STEPS.map(([, name]) => h('li', name));
    this.el = h(
      'section.strip',
      { 'aria-label': 'Launch' },
      this.clock,
      h('dl', h('div', h('dt', 'Altitude'), this.alt), h('div', h('dt', 'Speed'), this.speed)),
      h('ol', { 'aria-label': 'Flight phase' }, this.steps),
      h(
        'button.btn.quiet',
        { type: 'button', onclick: onskip },
        'Skip launch',
        app.input.isTouch ? null : h('span.key', { 'aria-hidden': 'true' }, 'X')
      )
    );
  }

  set({ T, met, alt, speed }) {
    const s = Math.floor(T < 0 ? -T + 0.999 : met),
      txt = `T${T < 0 ? '−' : '+'}${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    if (txt !== this._t) {
      this._t = txt;
      this.clock.textContent = txt;
    }
    const a = fmt.length(Math.max(0, alt)),
      v = fmt.speed(speed);
    if (a !== this._a) {
      this._a = a;
      this.alt.textContent = a;
    }
    if (v !== this._v) {
      this._v = v;
      this.speed.textContent = v;
    }
    let k = 0;
    STEPS.forEach(([t], i) => {
      if (T >= t) k = i;
    });
    if (k !== this._k) {
      this._k = k;
      this.steps.forEach((el, i) => {
        el.className = i < k ? 'done' : i === k ? 'on' : '';
        if (i === k) el.setAttribute('aria-current', 'step');
        else el.removeAttribute('aria-current');
      });
    }
  }

  dispose() {
    this.el.remove();
  }
}
