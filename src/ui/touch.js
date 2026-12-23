// On-screen stick and buttons for touch devices.
import { h, icon } from './dom.js';
import { bus } from '../app/events.js';

export class TouchControls {
  /** buttons: [{ action, icon, label, big }] */
  constructor(app, buttons, { stick = true } = {}) {
    this.input = app.input;
    const input = app.input;
    this.knob = h('i');
    this.base = h('div.stick', { 'aria-hidden': 'true' }, this.knob);
    this.pad = h('div.stickzone', null, this.base);
    this.btns = h(
      'div.tbuttons',
      null,
      buttons.map((b) => {
        const el = h(
          'button.tbtn',
          { type: 'button', 'aria-label': b.label, class: b.big ? 'big' : '' },
          icon(b.icon),
          h('span', b.label)
        );
        const on = (e) => {
            e.preventDefault();
            try {
              el.setPointerCapture(e.pointerId);
            } catch {
              /* already released */
            }
            el.classList.add('down');
            input.hold(b.action, true);
          },
          off = () => {
            el.classList.remove('down');
            input.hold(b.action, false);
          };
        el.addEventListener('pointerdown', on);
        el.addEventListener('pointerup', off);
        el.addEventListener('pointercancel', off);
        el.addEventListener('lostpointercapture', off);
        el.addEventListener('contextmenu', (e) => e.preventDefault());
        return el;
      })
    );
    this.el = h('div.touch', null, stick ? this.pad : null, this.btns);
    app.ui.layer.append(this.el);
    this.root = app.ui.root;
    this.root.classList.add('touching');
    bus.emit('thumbs');
    if (stick) this._stick();
  }

  _stick() {
    let id = null,
      ox = 0,
      oy = 0;
    const R = 52,
      set = (x, y) => {
        const l = Math.hypot(x, y),
          k = l > R ? R / l : 1;
        this.knob.style.transform = `translate(${x * k}px, ${y * k}px)`;
        const n = Math.min(1, l / R),
          dead = n < 0.12 ? 0 : (n - 0.12) / 0.88;
        this.input.stick.x = l ? (x / l) * dead : 0;
        this.input.stick.y = l ? (-y / l) * dead : 0;
        const run = n > 0.97;
        if (run !== this.run) {
          this.run = run;
          this.input.hold('run', run);
        }
      };
    this.pad.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      id = e.pointerId;
      const r = this.pad.getBoundingClientRect();
      ox = Math.max(R + 8, Math.min(r.width - R - 8, e.clientX - r.left));
      oy = Math.max(R + 8, Math.min(r.height - R - 8, e.clientY - r.top));
      this.base.style.left = `${ox}px`;
      this.base.style.top = `${oy}px`;
      this.base.classList.add('on');
      try {
        this.pad.setPointerCapture(id);
      } catch {
        /* released */
      }
      this.rect = r;
      set(0, 0);
      e.preventDefault();
    });
    this.pad.addEventListener('pointermove', (e) => {
      if (e.pointerId === id) set(e.clientX - this.rect.left - ox, e.clientY - this.rect.top - oy);
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      this.base.classList.remove('on');
      this.base.style.left = '';
      this.base.style.top = '';
      set(0, 0);
    };
    this.pad.addEventListener('pointerup', end);
    this.pad.addEventListener('pointercancel', end);
  }

  dispose() {
    this.input.stick.x = 0;
    this.input.stick.y = 0;
    this.input.hold('run', false);
    this.el.remove();
    if (!this.root.querySelector('.touch')) this.root.classList.remove('touching');
    bus.emit('thumbs');
  }
}
