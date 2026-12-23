// Instruments projected on the visor or the cockpit glass. One layout serves space, clouds and the ground.
import { h, iconButton, clear } from './dom.js';
import { bus } from '../app/events.js';
import { save } from '../app/store.js';
import { settings, zoom } from '../app/settings.js';
import { collected } from '../app/data.js';

const BEARINGS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** Read-outs hover around zero, where rounding would show -0. */
const tidy = (t) => t.replace(/^-(?=0(?:\.0+)?(?:\D|$))/, '').replace(/^-/, '−');

export class Hud {
  constructor(app, { mode = 'surface', compass = false } = {}) {
    this.app = app;
    this.game = app.game;
    this.markers = new Map();
    this.gauges = new Map();
    this.offs = [];
    this.world = h('h1');
    this.sub = h('p');
    this.coord = h('p.coord.num');
    this.found = h('p.found');
    this.gaugeBox = h('dl.gauges');
    this.logBox = h('ol.minilog', { 'aria-hidden': 'true' });
    this.teleBody = h('div.groups');
    this.tele = h(
      'aside.tele',
      { hidden: !settings.telemetry, 'aria-label': 'Telemetry', tabindex: '0' }, // on small screens it scrolls
      h('h2', 'Telemetry'),
      this.teleBody
    );
    this.markBox = h('div.marks');
    this.reticle = h('div.reticle', { 'aria-hidden': 'true' });
    this.count = h('span.count.num');
    this.tools = h(
      'nav.tools',
      { 'aria-label': 'Game menu' },
      iconButton('map', 'Map (M)', () => this.game.openMap()),
      h(
        'span.with-count',
        null,
        iconButton('album', 'Card album (B)', () => this.game.openAlbum()),
        this.count
      ),
      iconButton('log', 'Mission log (L)', () => this.game.openLog()),
      iconButton('pause', 'Pause (Esc)', () => this.game.openPause())
    );
    if (compass) {
      this.compass = h('canvas.compass', { 'aria-hidden': 'true' });
      this.cx = this.compass.getContext('2d');
    }
    this.actions = h('div.actions');
    this.suit = h('section.suit', { 'aria-label': 'Instruments' }, this.gaugeBox, this.logBox);
    this.head = h('header.place', null, this.world, this.sub, this.coord, this.found);
    this.left = [this.suit];
    this.el = h(
      `div.hud.${mode}`,
      null,
      this.markBox,
      this.reticle,
      this.head,
      this.compass,
      this.tools,
      this.tele,
      this.suit,
      this.actions
    );
    app.ui.layer.append(this.el);
    this.offs.push(
      bus.on('setting:telemetry', (v) => {
        this.tele.hidden = !v;
      }),
      bus.on('card', () => this._counts()),
      bus.on('logged', () => this._log()),
      bus.on('reset', () => this._counts()),
      bus.on('thumbs', () => this._arrange())
    );
    this._counts();
    this._log();
    // Read-outs, captions and lessons share the window. Their places follow from what is on screen.
    this.watch = new ResizeObserver(() => this._arrange());
    for (const el of [this.el, this.head, this.suit, this.logBox, this.actions, this.tele]) this.watch.observe(el);
    requestAnimationFrame(() => {
      if (this._on !== false) this.el.classList.add('on');
    });
  }

  place(world, sub = '', coord = '') {
    this.world.textContent = world;
    this._s = sub;
    this.sub.textContent = sub;
    if (coord !== this._c) {
      this._c = coord;
      this.coord.textContent = coord;
    }
    this._arrange();
  }
  subtitle(t) {
    if (t !== this._s) {
      this._s = t;
      this.sub.textContent = t;
      this._arrange();
    }
  }
  coords(t) {
    if (t !== this._c) {
      this._c = t;
      this.coord.textContent = t;
    }
  }

  /** Discoveries on this world. */
  discoveries(id) {
    this.discId = id;
    this._counts();
  }
  _counts() {
    this.count.textContent = collected() || '';
    if (!this.discId) {
      this.found.hidden = true;
      return;
    }
    const { got, all } = this.game.found(this.discId);
    this.found.hidden = !all;
    clear(this.found).append(
      h('span', `${got} of ${all} cards`),
      h(
        'span.ticks',
        { 'aria-hidden': 'true' },
        Array.from({ length: all }, (_, i) => h(i < got ? 'i.on' : 'i'))
      )
    );
  }
  _log() {
    clear(this.logBox).append(...save.log.slice(-2).map((l) => h('li', l.text)));
  }

  /** gauge('o2', 'Oxygen', '98%', 0.98) creates the read-out on first use. warn turns it amber. */
  gauge(id, label, value, bar = null, warn = false) {
    let g = this.gauges.get(id);
    if (!g) {
      g = { v: h('dd.num'), bar: bar != null ? h('i') : null, l: h('dt', label) };
      g.row = h('div', null, g.l, g.v, g.bar ? h('dd.meter', { 'aria-hidden': 'true' }, g.bar) : null);
      this.gaugeBox.append(g.row);
      this.gauges.set(id, g);
    }
    if (g.t !== value) {
      g.t = value;
      g.v.textContent = value;
    }
    if (g.lt !== label) {
      g.lt = label;
      g.l.textContent = label;
    }
    if (g.bar) {
      const b = Math.round(bar * 100);
      if (b !== g.b) {
        g.b = b;
        g.bar.style.transform = `scaleX(${bar.toFixed(3)})`;
      }
    }
    if (g.w !== warn) {
      g.w = warn;
      g.row.classList.toggle('warn', warn);
    }
  }

  /** rows: [label, value] or a plain string for a heading. Refreshed at most four times a second. */
  telemetry(make) {
    if (this.tele.hidden) return;
    const now = performance.now();
    if (now - (this._tt || 0) < 250) return;
    this._tt = now;
    const rows = make(),
      shape = rows.map((r) => (typeof r === 'string' ? r : '.')).join();
    if (this._shape !== shape) {
      this._shape = shape;
      clear(this.teleBody);
      let list = null;
      this._rows = rows.map((r) => {
        if (typeof r === 'string') {
          list = h('dl');
          this.teleBody.append(h('section', null, h('h3', r), list));
          return null;
        }
        const c = { k: h('dt'), v: h('dd.num') };
        list.append(h('div', null, c.k, c.v));
        return c;
      });
    }
    rows.forEach((r, i) => {
      const c = this._rows[i];
      if (!c) return;
      const v = tidy(r[1]);
      if (c.k.textContent !== r[0]) c.k.textContent = r[0];
      if (c.v.textContent !== v) c.v.textContent = v;
    });
  }

  /** A label pinned to a point in the scene. x and y in CSS pixels. onpick makes it a button. */
  mark(id, { x, y, label, note = '', kind = '', visible = true, onpick, near = 1 }) {
    let m = this.markers.get(id);
    if (!m) {
      m = { name: h('b'), note: h('span') };
      m.el = h(
        onpick ? 'button.mark' : 'div.mark',
        { type: onpick ? 'button' : null, onclick: onpick || null },
        h('i'),
        h('span.txt', null, m.name, m.note)
      );
      this.markBox.append(m.el);
      this.markers.set(id, m);
    }
    if (m.vis !== visible) {
      m.vis = visible;
      m.el.hidden = !visible;
    }
    m.seen = true;
    if (!visible) return;
    m.x = x;
    m.y = y;
    m.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    const op = Math.max(0, Math.min(1, near)).toFixed(2);
    if (op !== m.op) {
      m.op = op;
      m.el.style.opacity = op;
    }
    const side = x > innerWidth * 0.72;
    if (side !== m.side) {
      m.side = side;
      m.el.classList.toggle('left', side);
    }
    if (m.lab !== label) {
      m.lab = label;
      m.name.textContent = label;
    }
    if (m.nt !== note) {
      m.nt = note;
      m.note.textContent = note;
    }
    if (m.kd !== kind) {
      m.el.classList.remove(...(m.kd ? [m.kd] : []));
      if (kind) m.el.classList.add(kind);
      m.kd = kind;
    }
  }
  /** Call after updating all markers: removes those not refreshed this frame and hides labels that would collide. Earlier marks win. */
  sweep() {
    const taken = (this._taken ||= []),
      now = performance.now();
    taken.length = 0;
    // Labels also keep clear of the instruments. Their outlines are measured once a second.
    if (now - (this._zt || 0) > 1000) {
      this._zt = now;
      this._zones = [
        this.head,
        this.tools,
        this.compass,
        this.gaugeBox,
        this.tele,
        this.actions,
        this.app.ui.layer.querySelector('.tbuttons')
      ]
        .filter((e) => e && !e.hidden)
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width && r.height)
        .map((r) => [r.left - 4, r.right + 4, r.top - 4, r.bottom + 4]);
    }
    taken.push(...(this._zones || []));
    for (const [id, m] of this.markers) {
      if (!m.seen) {
        m.el.remove();
        this.markers.delete(id);
        continue;
      }
      m.seen = false;
      if (!m.vis) continue;
      const under = (this._zones || []).some((t) => m.x > t[0] && m.x < t[1] && m.y > t[2] && m.y < t[3]);
      if (under !== m.under) {
        m.under = under;
        m.el.classList.toggle('under', under);
      }
      const w = (26 + Math.max(m.name.textContent.length * 9.2, m.note.textContent.length * 7.4)) * zoom,
        x0 = m.side ? m.x - w : m.x - 8,
        x1 = m.side ? m.x + 8 : m.x + w,
        y0 = m.y - 18 * zoom,
        y1 = m.y + 18 * zoom;
      const clash = taken.some((t) => x0 < t[1] && x1 > t[0] && y0 < t[3] && y1 > t[2]);
      if (clash !== m.mute) {
        m.mute = clash;
        m.el.classList.toggle('mute', clash);
      }
      if (!clash) taken.push([x0, x1, y0, y1]);
    }
  }

  aim(state) {
    if (state !== this._aim) {
      this._aim = state;
      this.reticle.className = `reticle ${state}`;
    }
  }

  /** heading in degrees from north. pins: [{ bearing, dist, label, kind }] */
  drawCompass(heading, pins) {
    const c = this.compass;
    if (!c) return;
    // Drawn in units of a normal window, and enlarged together with everything else.
    const w = c.clientWidth / zoom,
      dpr = Math.min(2, devicePixelRatio || 1) * zoom;
    if (!w) return;
    const H = 46,
      wide = Math.round(w * dpr),
      tall = Math.round(H * dpr);
    if (c.width !== wide || c.height !== tall) {
      c.width = wide;
      c.height = tall;
    }
    const g = this.cx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, H);
    const span = 130,
      px = w / span,
      mid = w / 2;
    const fade = (x) => Math.max(0, 1 - Math.pow(Math.abs(x - mid) / (w * 0.5), 3));
    const accent = getComputedStyle(this.el).getPropertyValue('--accent').trim() || '#9dbbd8';
    g.textAlign = 'center';
    g.shadowColor = 'rgba(0,0,0,.7)';
    g.shadowBlur = 4;
    for (let d = 0; d < 360; d += 15) {
      let r = ((d - heading + 540) % 360) - 180;
      if (Math.abs(r) > span / 2) continue;
      const x = mid + r * px,
        big = d % 45 === 0;
      g.globalAlpha = fade(x) * (big ? 0.95 : 0.45);
      g.fillStyle = '#ece8e1';
      if (big) {
        g.font = `${d % 90 ? 12 : 14}px B612, sans-serif`;
        g.fillText(BEARINGS[d / 45], x, 13);
      }
      g.fillRect(x - 0.5, 18, 1, big ? 7 : 4);
    }
    const texts = (this._texts ||= []);
    texts.length = 0;
    for (const p of pins) {
      let r = ((p.bearing - heading + 540) % 360) - 180;
      const out = Math.abs(r) > span / 2 - 4;
      if (out && !p.always) continue;
      r = Math.max(-span / 2 + 4, Math.min(span / 2 - 4, r));
      const x = mid + r * px;
      g.globalAlpha = p.done ? 0.5 : 1;
      g.fillStyle = p.done ? '#b9b4ab' : accent;
      g.beginPath();
      g.moveTo(x, 20);
      g.lineTo(x + 4.5, 25.5);
      g.lineTo(x, 31);
      g.lineTo(x - 4.5, 25.5);
      g.closePath();
      if (p.done) {
        g.strokeStyle = '#b9b4ab';
        g.lineWidth = 1.2;
        g.stroke();
      } else g.fill();
      if (Math.abs(r) < 24) texts.push([Math.abs(r), x, p.dist, g.globalAlpha]);
    }
    // Distances for the pins nearest the middle, as long as they do not run into each other.
    texts.sort((a, b) => a[0] - b[0]);
    g.font = '11.5px B612, sans-serif';
    g.fillStyle = '#ece8e1';
    texts.forEach((t, i) => {
      t.w = g.measureText(t[2]).width / 2 + 5;
      if (texts.slice(0, i).some((o) => o.ok && Math.abs(o[1] - t[1]) < o.w + t.w)) return;
      t.ok = true;
      g.globalAlpha = t[3];
      g.fillText(t[2], t[1], 43);
    });
    g.globalAlpha = 1;
    g.fillStyle = '#ece8e1';
    g.fillRect(mid - 0.75, 17, 1.5, 9);
  }

  /** Keep captions clear of another read-out in the lower left corner. */
  mind(el) {
    this.left.push(el);
    this.watch.observe(el);
  }

  _arrange() {
    this._ar ||= requestAnimationFrame(() => {
      this._ar = 0;
      if (this.el.isConnected) this._layout();
    });
  }
  _layout() {
    const { style } = this.app.ui.root,
      set = (name, px) => {
        if (px == null) style.removeProperty(name);
        else style.setProperty(name, `${Math.round(px)}px`);
      },
      rem = parseFloat(getComputedStyle(document.documentElement).fontSize),
      edge = this.world.getBoundingClientRect().left || 14,
      box = (e) => {
        const b = e.getBoundingClientRect();
        return b.width && b.height ? b : null;
      };
    set('--head', this.head.getBoundingClientRect().bottom);
    if (this.compass) this._fitCompass(edge, set);
    this._fitTelemetry(set, box);
    this._fitSuit(edge, set, box);
    this._fitLog(rem);
    this._fitCaptions(rem, edge, set, box);
  }

  /** On a phone the cloud flight has buttons beside the read-outs, which then make do with the space that is left. */
  _fitSuit(edge, set, box) {
    const suit = innerWidth <= 760 ? box(this.suit) : null;
    let to = Infinity;
    if (suit)
      for (const e of this.actions.querySelectorAll('.btn')) {
        const b = box(e);
        if (b && b.left > innerWidth * 0.3 && b.bottom > suit.top && b.top < suit.bottom) to = Math.min(to, b.left);
      }
    set('--suit-w', to < Infinity ? to - 8 - edge : null);
  }

  /** Large text in a low window: the log goes, so that the instruments stay clear of the name above them. */
  _fitLog(rem) {
    const height = (e) => e.getBoundingClientRect().height,
      log = height(this.logBox),
      top = this.suit.getBoundingClientRect().bottom - height(this.gaugeBox) - 0.8 * rem - log;
    this.logBox.classList.toggle('off', log > 0 && top < this.head.getBoundingClientRect().bottom + 0.4 * rem);
  }

  /** The telemetry panel ends above the buttons that stand below it. */
  _fitTelemetry(set, box) {
    const tele = this.tele.hidden ? null : box(this.tele);
    let low = Infinity;
    if (tele)
      for (const e of this.actions.querySelectorAll('.btn, .hint')) {
        const b = box(e);
        if (b && b.top > tele.top + 60 && b.right > tele.left && b.left < tele.right) low = Math.min(low, b.top);
      }
    set('--tele-h', low < Infinity ? low - tele.top - 12 : null);
  }

  /** The compass sits in the middle of the window unless a long name or the menu needs the room. */
  _fitCompass(edge, set) {
    const c = this.compass.getBoundingClientRect(),
      range = document.createRange();
    let from = 0;
    for (const e of [this.world, this.sub, this.found.firstChild]) {
      if (!e) continue;
      range.selectNodeContents(e);
      const b = range.getBoundingClientRect();
      if (b.width && b.top < c.bottom && b.bottom > c.top) from = Math.max(from, b.right + 16);
    }
    if (innerWidth <= 760 && innerHeight > innerWidth) {
      const most = Math.min(320, innerWidth * 0.62);
      set('--compass-w', Math.max(120, Math.min(most, innerWidth - edge - from)));
      set('--compass-x', null);
      return;
    }
    const to = this.tools.getBoundingClientRect().left - 14,
      most = Math.min(440 * zoom, innerWidth * 0.38),
      mid = innerWidth / 2,
      half = Math.min(mid - from, to - mid),
      centred = half * 2 >= 250,
      width = Math.max(120, Math.min(most, centred ? half * 2 : to - from));
    set('--compass-w', width);
    set('--compass-x', centred ? mid : Math.min(to - width / 2, Math.max(from + width / 2, mid)));
  }

  /**
   * Captions, lessons and prompts go along the bottom of the window: in the middle when nothing is there, otherwise
   * in the gap between the instruments and the buttons, otherwise above the buttons. With thumb controls on the glass
   * the style sheet keeps the middle free.
   */
  _fitCaptions(rem, edge, set, box) {
    const { classList } = this.app.ui.root;
    if (classList.contains('touching')) {
      for (const name of ['--mid', '--room', '--low', '--over']) set(name, null);
      classList.remove('above');
      return;
    }
    const W = innerWidth,
      H = innerHeight,
      keys = [...this.actions.querySelectorAll('.btn, .hint')].map(box).filter(Boolean),
      left = this.left.map(box).filter(Boolean),
      tele = this.tele.hidden ? null : box(this.tele);
    /** Free width between y0 and y1. */
    const gap = (y0, y1, panel) => {
      let from = edge,
        to = W - edge;
      for (const b of left) if (b.bottom > y0 && b.top < y1) from = Math.max(from, b.right + 14);
      for (const b of keys) if (b.bottom > y0 && b.top < y1) to = Math.min(to, b.left - 14);
      if (panel && panel.left > W * 0.45 && panel.bottom > y0 && panel.top < y1) to = Math.min(to, panel.left - 14);
      return [from, to];
    };
    const top = Math.min(...keys.map((b) => b.top)),
      // On a phone held sideways a narrow column will do.
      least = (document.documentElement.classList.contains('short') ? 10 : 15) * rem;
    let from, to, foot;
    // If too little is left beside the telemetry panel, a line covers part of it for a moment.
    for (const panel of [tele, null]) {
      [from, to] = gap(H - 10 * rem, H, panel);
      foot = null;
      if (to - from < 21 * rem && top > H * 0.35 && top < H) {
        const up = gap(top - 12 - 6 * rem, top - 12, panel);
        if (up[1] - up[0] > to - from) {
          [from, to] = up;
          foot = H - top + 12;
        }
      }
      if (to - from >= least) break;
    }
    // Without any column: the whole width, above the buttons.
    if (to - from < least) {
      [from, to] = [edge, W - edge];
      if (top > H * 0.35 && top < H) foot = H - top + 12;
    }
    const full = Math.min(44 * rem, W - 2 * edge),
      centred = (W - full) / 2 >= from && (W + full) / 2 <= to;
    // Arrival titles stand above the buttons where the two would meet.
    const meet = edge + Math.min(40 * rem, W * 0.86) > Math.min(...keys.map((b) => b.left)) - 14;
    set('--over', meet && top < H ? H - top + 14 : null);
    set('--mid', centred ? null : (from + to) / 2);
    set('--room', centred ? null : to - from);
    set('--low', foot);
    classList.toggle('above', foot != null);
  }

  accent(color) {
    this.el.style.setProperty('--accent', color);
    this.app.ui.root.style.setProperty('--accent', color);
  }
  show(on) {
    this._on = on;
    this.el.classList.toggle('on', on);
  }
  /** Only the place name and the menu, for shots where the instruments would be in the way. */
  quiet(on) {
    this.el.classList.toggle('quiet', on);
  }
  dispose() {
    this.offs.forEach((f) => f());
    this.watch.disconnect();
    cancelAnimationFrame(this._ar);
    const { style, classList } = this.app.ui.root;
    for (const name of ['--low', '--mid', '--room', '--over', '--head', '--tele-h', '--suit-w', '--compass-w', '--compass-x'])
      style.removeProperty(name);
    classList.remove('above');
    this.el.remove();
  }
}
