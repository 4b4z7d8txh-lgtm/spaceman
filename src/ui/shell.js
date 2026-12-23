// The on-screen frame every scene shares: loader, captions, prompts, arrival titles, toasts and dialogs.
import { h, icon, focusables, clear } from './dom.js';
import { speech } from '../audio/speech.js';
import { settings } from '../app/settings.js';
import { bus } from '../app/events.js';

export class Shell {
  constructor(root) {
    this.root = root;
    this.stack = [];
    this.captionQueue = [];
    this.layer = h('div.layer');
    this.capText = h('p');
    this.captions = h('div.captions', { role: 'status', 'aria-live': 'polite' }, this.capText);
    this.thirdTitle = h('strong');
    this.thirdSub = h('p');
    this.thirdEl = h('div.third', { role: 'status' }, this.thirdTitle, h('i'), this.thirdSub);
    this.toasts = h('div.toasts', { role: 'status', 'aria-live': 'polite' });
    this.promptKey = h('span.key', { 'aria-hidden': 'true' });
    this.promptText = h('span');
    this.promptBtn = h(
      'button.btn',
      { type: 'button', onclick: () => this.input?.trigger(this.promptAction) },
      this.promptKey,
      this.promptText
    );
    this.promptEl = h('div.prompt', { hidden: true }, this.promptBtn);
    this.loadTitle = h('h2');
    this.loadNote = h('p');
    this.loadBar = h('i');
    this.loadMeter = h(
      'div.bar',
      { role: 'progressbar', 'aria-label': 'Loading', 'aria-valuemin': '0', 'aria-valuemax': '100' },
      this.loadBar
    );
    this.loader = h('div.loader', { hidden: true }, this.loadTitle, this.loadNote, this.loadMeter);
    this.dialogs = h('div.dialogs');
    root.append(this.layer, this.thirdEl, this.captions, this.promptEl, this.toasts, this.loader, this.dialogs);
    // A line takes another height when the phone is turned or the text size changes while it is up.
    new ResizeObserver(() => this.capText.classList.contains('on') && this._room(true)).observe(this.capText);
    addEventListener('keydown', (e) => this._trap(e));
  }

  /** Everything the scenes draw under dialogs (HUD, touch controls) is hidden from assistive tech while one is open. */
  _syncInert() {
    const open = this.stack.length > 0;
    for (const el of [this.layer, this.promptEl]) el.inert = open;
    document.body.classList.toggle('has-dialog', open);
    if (this.input) {
      this.input.enabled = !open;
      if (open) {
        this.input.clear();
        this.input.unlock();
      }
    }
  }

  // --- loader ---
  showLoader(title, note = '') {
    this.loadTitle.textContent = title;
    this.loadNote.textContent = note;
    this.setProgress(0);
    this.loader.hidden = false;
    requestAnimationFrame(() => this.loader.classList.add('on'));
  }
  setProgress(p) {
    this.loadBar.style.transform = `scaleX(${Math.max(0.02, Math.min(1, p))})`;
    this.loadMeter.setAttribute('aria-valuenow', Math.round(p * 100));
  }
  hideLoader() {
    this.loader.classList.remove('on');
    setTimeout(() => {
      if (!this.loader.classList.contains('on')) this.loader.hidden = true;
    }, 400);
  }

  // --- captions ---
  /** Show a line of dialogue. Lines queue, and wait for an arrival title to leave, unless `now` is set. */
  say(text, { who = 'Mission Control', hold = 0, now = false, log = true } = {}) {
    if (!text) return;
    if (now) {
      this.captionQueue.length = 0;
      clearTimeout(this._capTimer);
      this._capTimer = 0;
      this.hideTitle();
    }
    if (this.captionQueue.length > 3) this.captionQueue.shift();
    this.captionQueue.push({
      text,
      who,
      hold: hold || Math.max(2.8, 1.2 + text.split(/\s+/).length * 0.34 * (settings.textSize > 1.1 ? 1.15 : 1))
    });
    if (log) bus.emit('log', { text, who });
    if (!this._capTimer) this._nextCaption();
  }
  _nextCaption() {
    clearTimeout(this._capTimer);
    this._capTimer = 0;
    const c = this._titled ? null : this.captionQueue.shift();
    if (!c) {
      this.capText.classList.remove('on');
      this._room(false);
      return;
    }
    clear(this.capText).append(...(c.who ? [h('b', c.who)] : []), c.text);
    this.capText.classList.add('on');
    this._room(true);
    if (settings.autoRead) speech.speak(c.text, { id: 'caption', soft: true });
    this._capTimer = setTimeout(() => {
      this._capTimer = 0;
      this.capText.classList.remove('on');
      if (this.captionQueue.length) this._capTimer = setTimeout(() => this._nextCaption(), 220);
      else this._room(false);
      this._showTitle?.(260);
    }, c.hold * 1000);
  }
  hush() {
    this.captionQueue.length = 0;
    clearTimeout(this._capTimer);
    this._capTimer = 0;
    this.capText.classList.remove('on');
    this._room(false);
    this._showTitle?.(260);
  }
  /** Lessons sit above the caption, however many lines it has. They come down again once it has faded. */
  _room(on) {
    clearTimeout(this._roomTimer);
    const set = (px) => this.root.style.setProperty('--cap', `${px}px`);
    if (on) set(this._small ? 0 : this.capText.offsetHeight + 12);
    else this._roomTimer = setTimeout(set, 260, 0);
  }

  /** The screen of a phone has no room for a line and a lesson at once. */
  get _small() {
    const tight = document.documentElement.classList.contains('tight');
    return innerWidth < innerHeight ? innerHeight < 800 || tight : innerHeight < 420;
  }
  /** A line is up, and a lesson of this height does not fit between it and the name of the place. */
  crowded(height) {
    if (!this.capText.classList.contains('on')) return false;
    const head = parseFloat(this.root.style.getPropertyValue('--head')) || 0;
    return this._small || this.captions.getBoundingClientRect().top - 12 - height() < head;
  }

  // --- arrival title ---
  /** True from the moment a title is asked for until it has faded away. */
  get titled() {
    return !!this._titled || performance.now() < this._fading;
  }
  /** Name a place in large letters. A line that is still being read may finish first. */
  title(main, sub, hold = 6.5) {
    clearTimeout(this._thirdTimer);
    this._titled = true;
    this.thirdEl.classList.remove('on');
    this._showTitle = (wait) => {
      this._showTitle = null;
      this._thirdTimer = setTimeout(() => {
        this.thirdTitle.textContent = main;
        this.thirdSub.textContent = sub || '';
        this.thirdEl.classList.add('on');
        this.root.classList.add('titled');
        this._thirdTimer = setTimeout(() => this.hideTitle(), hold * 1000);
      }, wait);
    };
    if (!this.capText.classList.contains('on')) this._showTitle(60);
  }
  hideTitle() {
    clearTimeout(this._thirdTimer);
    this._showTitle = null;
    this.thirdEl.classList.remove('on');
    this.root.classList.remove('titled');
    if (!this._titled) return;
    this._titled = false;
    this._fading = performance.now() + 600;
    if (!this._capTimer && this.captionQueue.length) this._capTimer = setTimeout(() => this._nextCaption(), 850);
  }

  toast(text, hold = 4) {
    const t = h('div.toast', text);
    this.toasts.append(t);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 320);
    }, hold * 1000);
  }

  // --- interaction prompt ---
  prompt(text, action = 'interact', key = 'E') {
    if (!text) {
      this.promptEl.classList.remove('on');
      this.promptEl.hidden = true;
      this._prompt = null;
      return;
    }
    const id = text + action;
    if (this._prompt === id) return;
    this._prompt = id;
    this.promptAction = action;
    this.promptText.textContent = text;
    this.promptKey.textContent = key;
    this.promptKey.hidden = !key || !!this.input?.isTouch;
    this.promptEl.hidden = false;
    requestAnimationFrame(() => this.promptEl.classList.add('on'));
  }

  // --- dialogs ---
  /**
   * Open a dialog. `content` is an element. Returns a handle with close().
   * Focus moves in, Tab is trapped, Escape and Android's Back close unless `sticky`, and focus returns on close.
   * With `back: false` the Back gesture leaves the page from here.
   */
  open(content, { label, onClose, sticky = false, scrim = true, cls = '', pause = true, back = true, focus } = {}) {
    const box = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': label, class: cls }, content);
    const shade = scrim ? h('div.scrim') : null;
    const entry = { box, shade, sticky, onClose, pause, back: document.activeElement };
    if (shade) this.dialogs.append(shade);
    this.dialogs.append(box);
    const below = this.stack[this.stack.length - 1];
    if (below) below.box.inert = true;
    this.stack.push(entry);
    this._syncInert();
    if (!sticky) {
      box.addEventListener('pointerdown', (e) => {
        if (e.target === box) this.close(entry);
      });
      if (back) entry.watch = this.onBack(() => this.close(entry));
    }
    requestAnimationFrame(() => {
      box.classList.add('on');
      shade?.classList.add('on');
      ((focus && box.querySelector(focus)) || box.querySelector('[autofocus]') || focusables(box)[0] || box).focus({
        preventScroll: true
      });
    });
    bus.emit('dialog', this.stack.length);
    entry.close = () => this.close(entry);
    return entry;
  }

  close(entry = this.stack[this.stack.length - 1]) {
    const i = this.stack.indexOf(entry);
    if (i < 0) return;
    this.stack.splice(i, 1);
    entry.watch?.destroy();
    entry.box.classList.remove('on');
    entry.shade?.classList.remove('on');
    entry.box.inert = true;
    setTimeout(() => {
      entry.box.remove();
      entry.shade?.remove();
    }, 240);
    const below = this.stack[this.stack.length - 1];
    if (below) below.box.inert = false;
    this._syncInert();
    const back = entry.back?.isConnected && !entry.back.closest('[inert]') ? entry.back : document.getElementById('view');
    back?.focus?.({ preventScroll: true });
    entry.onClose?.();
    bus.emit('dialog', this.stack.length);
  }

  closeAll() {
    while (this.stack.length) this.close();
  }

  /** Answers the next Back gesture on Android. Returns null where there is none, or no way to hear of it. */
  onBack(fn) {
    if (!this.input?.isTouch || !window.CloseWatcher) return null;
    const watcher = new CloseWatcher();
    watcher.onclose = fn;
    return watcher;
  }

  get blocking() {
    return this.stack.some((s) => s.pause);
  }

  /** Escape or the pause key: closes the top dialog. Returns true when something was closed. */
  back() {
    const top = this.stack[this.stack.length - 1];
    if (!top) return false;
    if (!top.sticky) this.close(top);
    return true;
  }

  _trap(e) {
    const top = this.stack[this.stack.length - 1];
    if (!top || e.key !== 'Tab') return;
    const f = focusables(top.box);
    if (!f.length) {
      e.preventDefault();
      return;
    }
    const first = f[0],
      last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !top.box.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !top.box.contains(document.activeElement))) {
      e.preventDefault();
      first.focus();
    }
  }
}

/** Standard dialog panel with a title and a close button. */
export function panel(title, body, { cls = 'narrow', onclose, tools } = {}) {
  return h(
    'section.panel',
    { class: cls },
    h(
      'header',
      h('h2', title),
      tools,
      h('button.iconbtn', { type: 'button', 'aria-label': 'Close', title: 'Close (Esc)', onclick: onclose }, icon('close'))
    ),
    body
  );
}
