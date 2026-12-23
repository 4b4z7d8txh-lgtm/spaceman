// Short, contextual lessons. Each step shows once, waits for the player to do it, and is remembered.
import { h, icon } from './dom.js';
import { settings } from '../app/settings.js';
import { save, persist } from '../app/store.js';
import { speech } from '../audio/speech.js';

export class Tutor {
  /** steps: [{ id, text, touch, drag, icon, when(), done(), least }]. drag: for a mouse that cannot be captured. */
  constructor(app, steps) {
    this.app = app;
    this.steps = steps.filter((s) => !save.tutorial[s.id]);
    this.text = h('p');
    this.ic = h('span.ic');
    this.el = h(
      'div.tutor',
      { role: 'status', hidden: true },
      this.ic,
      this.text,
      (this.ok = h('button.btn.quiet', { type: 'button', onclick: () => this._finish() }, 'Got it'))
    );
    app.ui.layer.append(this.el);
    this.t = 0;
    this.wait = 1.2;
  }

  update(dt) {
    if (!settings.hints || !this.steps.length) {
      this._drop(0);
      return;
    }
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    // One thing at a time: lessons wait for the arrival title to clear, and for the radio where there is no room for both.
    if (this.app.ui.titled || this.app.ui.crowded(this._height)) {
      this._drop(0.8);
      return;
    }
    if (!this.cur) {
      const s = this.steps.find((k) => !k.when || k.when());
      if (!s) return;
      // Nobody needs a lesson in something they have already found out alone.
      if (s.done?.()) this._learnt(s);
      else {
        this.cur = s;
        this.t = 0;
        this._show();
      }
      return;
    }
    if (this.text.textContent !== this._words()) {
      this._show();
      return;
    }
    this.ok.hidden = this.app.input.locked; // a captured mouse cannot press it; doing the thing is enough
    this.t += dt;
    if (this.cur.when && !this.cur.when() && !this.cur.done?.()) {
      this._drop(0.6);
      return;
    }
    if (this.cur.done?.() && this.t > (this.cur.least ?? 1.6)) this._finish();
  }

  _words() {
    const { isTouch, lockFailed } = this.app.input,
      s = this.cur;
    return (isTouch ? s.touch : lockFailed && s.drag) || s.text;
  }
  /** Known exactly while a lesson is up. Before that the last one has to do. */
  _height = () => {
    if (!this.el.hidden) this._last = this.el.offsetHeight;
    return this._last || 0;
  };
  _show() {
    const s = this.cur,
      t = this._words();
    this.text.textContent = t;
    this.ic.replaceChildren(icon(s.icon || 'info'));
    this.el.hidden = false;
    if (this.app.ui.crowded(this._height)) {
      this._drop(0.8);
      return;
    }
    requestAnimationFrame(() => {
      if (this.cur === s) this.el.classList.add('on');
    });
    if (settings.autoRead) speech.speak(t, { id: 'tutor', soft: true });
  }
  /** Take a lesson away without counting it as learnt. It comes back when its time comes again. */
  _drop(wait) {
    if (this.cur) this._hide();
    this.cur = null;
    this.wait = wait;
  }
  _hide() {
    this.el.classList.remove('on');
    clearTimeout(this._h);
    this._h = setTimeout(() => {
      if (!this.el.classList.contains('on')) this.el.hidden = true;
    }, 260);
  }
  _learnt(s) {
    save.tutorial[s.id] = 1;
    persist();
    this.steps = this.steps.filter((k) => k !== s);
  }
  _finish() {
    if (!this.cur) return;
    this._learnt(this.cur);
    this.cur = null;
    this.wait = 1.1;
    this._hide();
    this.app.audio.play('click');
  }
  dispose() {
    clearTimeout(this._h);
    this.el.remove();
  }
}
