// One input model for keyboard, mouse, touch and gamepad.
import { Emitter } from './events.js';
import { settings } from './settings.js';

const KEYS = {
  KeyW: 'fwd',
  ArrowUp: 'fwd',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'turnLeft',
  KeyD: 'right',
  ArrowRight: 'turnRight',
  Space: 'jump',
  ShiftLeft: 'run',
  ShiftRight: 'run',
  KeyC: 'down',
  KeyE: 'interact',
  Enter: 'interact',
  KeyF: 'pulse',
  KeyV: 'view',
  KeyM: 'map',
  KeyB: 'album',
  KeyL: 'log',
  KeyT: 'telemetry',
  KeyN: 'mute',
  KeyP: 'pause',
  Escape: 'pause',
  KeyG: 'autopilot',
  KeyH: 'home',
  KeyI: 'info',
  KeyX: 'skip'
};

// Keys count by where they are, so that W, A, S and D stay together on every keyboard. A key without a job answers to
// the letter printed on it: a French keyboard has M, W and A elsewhere.
const LETTERS = Object.fromEntries(
  Object.entries(KEYS)
    .filter(([code]) => code.startsWith('Key'))
    .map(([code, action]) => [code.slice(3).toLowerCase(), action])
);
const actionOf = (e) => KEYS[e.code] ?? LETTERS[e.key?.toLowerCase()];

export class Input extends Emitter {
  constructor(surface) {
    super();
    this.surface = surface;
    this.keys = new Set();
    this.touchHeld = new Set();
    this.pad = { move: { x: 0, y: 0 }, held: new Set() };
    this.stick = { x: 0, y: 0 };
    this.move = { x: 0, y: 0 };
    this.turn = 0; // the left and right arrow keys: turning for players without a mouse
    this.steer = 0; // sideways wish of anything that flies, from either set of keys
    this.look = { x: 0, y: 0 };
    this._look = { x: 0, y: 0 };
    this.zoom = 0;
    this._zoom = 0;
    this.enabled = true; // gameplay controls; menus switch this off
    this.wantLock = false; // scenes that use mouse-look set this
    this.locked = false;
    this.lockFailed = false; // the mouse cannot be captured, so dragging turns the view
    this._misses = 0;
    this.isTouch =
      matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && !matchMedia('(pointer: fine)').matches);
    this.lastActive = performance.now();
    this._drag = null;
    this._pointers = new Map();
    this._pinch = 0;

    addEventListener('keydown', (e) => this._key(e, true));
    addEventListener('keyup', (e) => this._key(e, false));
    addEventListener('blur', () => {
      this.keys.clear();
      this.touchHeld.clear();
    });
    surface.addEventListener('pointerdown', (e) => this._down(e));
    addEventListener('pointermove', (e) => this._move(e));
    addEventListener('pointerup', (e) => this._up(e));
    addEventListener('pointercancel', (e) => this._up(e));
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    surface.addEventListener(
      'wheel',
      (e) => {
        this._zoom += Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 60);
        e.preventDefault();
      },
      { passive: false }
    );
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === surface;
      if (this.locked) {
        this._misses = 0;
        this._caught = true;
        this._drags(false);
      }
      if (was && !this.locked && !this._releasing) this.emit('lockLost');
      this._releasing = false;
      this.emit('lock', this.locked);
    });
    document.addEventListener('pointerlockerror', () => this._missed());
  }

  _typing(e) {
    const t = e.target;
    return (
      t &&
      ((t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox' && t.type !== 'radio') ||
        t.tagName === 'TEXTAREA' ||
        t.tagName === 'SELECT')
    );
  }

  _key(e, down) {
    const action = actionOf(e);
    if (!down) {
      // Always let go, whatever else is held. Macs do not report keys that are released while Command is down.
      if (e.key === 'Meta') this.keys.clear();
      if (this.keys.delete(action)) this.emit('release', action);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!action || e.defaultPrevented || (this._typing(e) && e.code !== 'Escape')) return;
    this.lastActive = performance.now();
    // While a dialog is open the browser's own focus and scrolling keys must keep working.
    if (!this.enabled && action !== 'pause') return;
    if (e.code === 'Escape') e.preventDefault(); // or the browser would take it for the Back gesture as well
    const onControl = e.target?.closest?.('button, a, [role="button"], input, select');
    if (onControl && (e.code === 'Enter' || e.code === 'Space')) return;
    if (this.enabled && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(action);
    this.emit('press', action);
  }

  _down(e) {
    this.lastActive = performance.now();
    if (!this.enabled) return;
    this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
    if (e.pointerType === 'mouse' && this.wantLock && !this.locked) this.lock(true);
    if (this._drag === null) this._drag = e.pointerId;
    try {
      this.surface.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone */
    }
  }

  _move(e) {
    if (this.locked) {
      this._look.x += e.movementX;
      this._look.y += e.movementY;
      return;
    }
    const p = this._pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (this._pointers.size >= 2) {
      const [a, b] = [...this._pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this._pinch) this._zoom += (this._pinch - d) / 40;
      this._pinch = d;
      return;
    }
    if (this._drag === e.pointerId) {
      const k = e.pointerType === 'touch' ? 2.0 : 1.5;
      this._look.x += dx * k;
      this._look.y += dy * k;
    }
  }

  _up(e) {
    const p = this._pointers.get(e.pointerId);
    if (p && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 6 && performance.now() - p.t < 350)
      this.emit('tap', { x: e.clientX, y: e.clientY });
    this._pointers.delete(e.pointerId);
    if (this._drag === e.pointerId) this._drag = null;
    if (this._pointers.size < 2) this._pinch = 0;
  }

  /** asked: the player has just clicked on the view for it. */
  lock(asked = false) {
    if (this.isTouch || this._misses >= 3) return;
    this._asked = asked;
    try {
      const r = this.surface.requestPointerLock();
      r?.catch?.(() => this._missed());
    } catch {
      this._missed();
    }
  }

  /**
   * A page inside a frame may never be given the mouse. Browsers also refuse it for a moment after Escape, so a mouse
   * that was captured before is asked for again. After three refusals in a row the game stops asking.
   */
  _missed() {
    const n = performance.now();
    if (n - (this._missAt ?? -400) < 400) return; // the same refusal, reported twice
    this._missAt = n;
    this._misses++;
    if (this._misses >= 3 || (this._asked && !this._caught)) this._drags(true);
  }
  _drags(on) {
    this.lockFailed = on;
    this.surface.classList.toggle('grab', on);
  }

  unlock() {
    if (document.pointerLockElement) {
      this._releasing = true;
      document.exitPointerLock();
    }
  }

  /** Buttons on the touch overlay call these. */
  hold(action, on) {
    this.lastActive = performance.now();
    if (on) {
      if (!this.touchHeld.has(action)) {
        this.touchHeld.add(action);
        if (this.enabled) this.emit('press', action);
      }
    } else {
      this.touchHeld.delete(action);
      this.emit('release', action);
    }
  }

  trigger(action) {
    this.emit('press', action);
    this.emit('release', action);
  }

  held(action) {
    return this.enabled && (this.keys.has(action) || this.touchHeld.has(action) || this.pad.held.has(action));
  }

  /** Called once per frame by the director before the scene updates. */
  poll(dt = 1 / 60) {
    this._gamepad(dt * 60);
    const on = (a) => (this.keys.has(a) ? 1 : 0);
    let x = on('right') - on('left') + this.stick.x + this.pad.move.x;
    let y = on('fwd') - on('back') + this.stick.y + this.pad.move.y;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    this.turn = on('turnRight') - on('turnLeft');
    if (!this.enabled) {
      x = 0;
      y = 0;
      this.turn = 0;
      this._look.x = 0;
      this._look.y = 0;
      this._zoom = 0;
    }
    this.move.x = x;
    this.move.y = y;
    this.steer = Math.max(-1, Math.min(1, x + this.turn));
    const s = 0.0022 * settings.sensitivity;
    this.look.x = this._look.x * s;
    this.look.y = this._look.y * s * (settings.invertY ? -1 : 1);
    this.zoom = this._zoom;
    this._look.x = 0;
    this._look.y = 0;
    this._zoom = 0;
    if (x || y || this.turn || this.look.x || this.look.y) this.lastActive = performance.now();
  }

  clear() {
    this.keys.clear();
    this.touchHeld.clear();
    this.stick.x = 0;
    this.stick.y = 0;
  }

  _gamepad(k) {
    let pads = [],
      gp = null;
    try {
      if (!this.noPads) pads = navigator.getGamepads?.() || [];
    } catch {
      this.noPads = true; // a page inside a frame may not be allowed to read gamepads
    }
    for (const p of pads)
      if (p && p.connected && p.mapping === 'standard') {
        gp = p;
        break;
      }
    if (!gp) {
      if (this.pad.active) {
        this.pad.move.x = 0;
        this.pad.move.y = 0;
        this.pad.held.clear();
        this.pad.active = false;
      }
      return;
    }
    this.pad.active = true;
    const dz = (v) => (Math.abs(v) < 0.14 ? 0 : v);
    this.pad.move.x = dz(gp.axes[0]);
    this.pad.move.y = -dz(gp.axes[1]);
    this._look.x += dz(gp.axes[2]) * 11 * k;
    this._look.y += dz(gp.axes[3]) * 9 * k;
    const map = { 0: 'jump', 1: 'down', 2: 'interact', 3: 'pulse', 4: 'view', 5: 'run', 7: 'run', 8: 'map', 9: 'pause' };
    for (const [i, a] of Object.entries(map)) {
      const b = gp.buttons[i]?.pressed;
      if (b && !this.pad.held.has(a)) {
        this.pad.held.add(a);
        if (this.enabled || a === 'pause') this.emit('press', a);
      }
      if (!b && this.pad.held.has(a)) {
        this.pad.held.delete(a);
        this.emit('release', a);
      }
    }
  }
}
