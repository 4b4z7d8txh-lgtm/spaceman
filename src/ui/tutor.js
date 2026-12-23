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
      if (this.cur) this._hide();
      return;
    }
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    // One thing at a time: lessons wait for the arrival title to clear, and on small phones for the radio too.
    if (this.app.ui.titled || this.app.ui.crowded) {
      if (this.cur) {
        this._hide();
        this.cur = null;
      }
      this.wait = 0.8;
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
    if (this.text.textContent !== this._words()) this._show();
    this.ok.hidden = this.app.input.locked; // a captured mouse cannot press it; doing the thing is enough
    this.t += dt;
    if (this.cur.when && !this.cur.when() && !this.cur.done?.()) {
      this._hide();
      this.cur = null;
      this.wait = 0.6;
      return;
    }
    if (this.cur.done?.() && this.t > (this.cur.least ?? 1.6)) this._finish();
  }

  _words() {
    const { isTouch, lockFailed } = this.app.input,
      s = this.cur;
    return (isTouch ? s.touch : lockFailed && s.drag) || s.text;
  }
  _show() {
    const s = this.cur,
      t = this._words();
    this.text.textContent = t;
    this.ic.replaceChildren(icon(s.icon || 'info'));
    this.el.hidden = false;
    requestAnimationFrame(() => this.el.classList.add('on'));
    if (settings.autoRead) speech.speak(t, { id: 'tutor', soft: true });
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
