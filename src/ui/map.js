// Star map: every destination in order from the Sun, drawn to one size rule, with today's real positions.
import { h, icon, clear } from './dom.js';
import { panel } from './shell.js';
import { data, moonsOf } from '../app/data.js';
import { save, persist } from '../app/store.js';
import { bus } from '../app/events.js';
import { pick } from '../app/level.js';
import { fmt, render } from '../app/units.js';
import { url } from '../app/assets.js';
import { helio, realDistance, drawRadius } from '../worlds/orbits.js';
import { factRows } from './words.js';

const UNIT = 21; // pixels per Earth radius after the square-root rule
const DISC = { saturn: 0.404, uranus: 0.47, pluto: 0.82, titan: 0.86 }; // part of each picture filled by the globe itself
const disc = (id) => DISC[id] || 0.88;

export function showMap(app, { select } = {}) {
  const { ui, audio, game, director } = app;
  let entry;
  // In free flight the ship is not at any world, so the map marks the nearest one.
  const ship = director.name === 'space' && director.scene?.mode === 'free' ? director.scene : null,
    here = ship ? ship._closest().id : game.where || 'earth',
    mark = ship ? 'Nearest to you' : 'You are here',
    away = (id) => (ship ? ship._gap(id) : realDistance(here, id));
  let sel = select && data.worlds[select] ? select : here;
  save.tutorial['map.open'] = 1;
  persist();
  const buttons = new Map();
  const world = (id) => {
    const w = data.worlds[id],
      { got, all } = game.found(id),
      px = Math.max(w.parent ? 15 : 17, drawRadius(id) * UNIT * 2),
      size = px / disc(id);
    const b = h(
      'button.world',
      {
        type: 'button',
        class: w.parent ? 'moon' : '',
        dataset: { id },
        'aria-pressed': 'false',
        'aria-label': `${w.name}${w.parent ? `, moon of ${data.worlds[w.parent].name}` : ''}${id === here ? `, ${mark.toLowerCase()}` : ''}`,
        style: { '--accent': w.accent },
        onclick: () => choose(id, true)
      },
      h(
        'span.globe',
        { style: { '--s': `${px.toFixed(0)}px`, '--d': `${size.toFixed(0)}px` } },
        h('img', {
          src: url(`worlds/${id}.webp`),
          alt: '',
          width: Math.round(size),
          height: Math.round(size),
          draggable: false,
          decoding: 'async'
        })
      ),
      h('span.name', w.name),
      h('span.got', { 'aria-hidden': 'true' }, id === here ? mark : got ? `${got}/${all}` : '')
    );
    buttons.set(id, b);
    return b;
  };
  const sun = h(
    'button.sunlimb',
    {
      type: 'button',
      dataset: { id: 'sun' },
      'aria-pressed': 'false',
      'aria-label': `Sun${here === 'sun' ? `, ${mark.toLowerCase()}` : ''}`,
      onclick: () => choose('sun', true)
    },
    h('span.name', 'Sun'),
    h('span.got', here === 'sun' ? mark : '')
  );
  buttons.set('sun', sun);
  const strip = h(
    'div.systems',
    { tabindex: '-1' },
    sun,
    data.order
      .filter((id) => id !== 'sun' && !data.worlds[id].parent)
      .map((id) => h('div.system', null, world(id), h('div.moons', null, moonsOf(id).map(world))))
  );
  const name = h('h3'),
    line = h('p.line'),
    rows = h('dl.facts'),
    go = h('button.btn.primary.set', { type: 'button', onclick: () => depart() }),
    land = h('div.sites'),
    chart = h('canvas', { width: 440, height: 440, role: 'img' }),
    chartNote = h('p');
  const info = h(
    'section.dest',
    { 'aria-live': 'polite' },
    h('div.what', null, name, line, h('div.row', null, go, land)),
    rows,
    h('figure', null, chart, h('figcaption', null, chartNote))
  );

  const depart = () => {
    const id = sel;
    audio.play('open');
    entry.close();
    if (id === here && director.name !== 'space') game.toOrbit(id, { from: 'surface' });
    else if (id !== here || ship) game.travel(id);
  };
  const choose = (id, click) => {
    sel = id;
    const w = data.worlds[id];
    if (click) audio.play('click');
    for (const [k, b] of buttons) b.setAttribute('aria-pressed', String(k === id));
    info.style.setProperty('--accent', w.accent);
    name.textContent = w.name;
    line.textContent = render(pick(w.tagline));
    const same = id === here && !ship,
      km = away(id);
    go.disabled = same && director.name === 'space';
    clear(go).append(
      icon(same ? 'up' : 'rocket'),
      same ? (director.name === 'space' ? 'You are here' : 'Return to orbit') : 'Set course'
    );
    clear(land).append(director.name === 'space' && same && w.sites ? h('span.hint', 'Close the map to land here.') : '');
    clear(rows).append(
      ...[
        ...(same ? [] : [['Distance from you', fmt.km(km)]]),
        ...factRows(w),
        ...(game.found(id).all ? [['Cards found', `${game.found(id).got} of ${game.found(id).all}`]] : [])
      ].map(([k, v]) => h('div', null, h('dt', k), h('dd', v)))
    );
    draw();
    buttons
      .get(id)
      .scrollIntoView({
        block: 'nearest',
        inline: 'center',
        behavior: document.documentElement.dataset.motion === 'reduced' ? 'auto' : 'smooth'
      });
  };

  const draw = () => {
    const g = chart.getContext('2d'),
      S = 440,
      c = S / 2,
      R = S / 2 - 14,
      now = new Date(),
      k = R / Math.sqrt(41);
    g.clearRect(0, 0, S, S);
    const at = {};
    g.lineWidth = 1.2;
    g.strokeStyle = 'rgba(236,232,225,.17)';
    for (const id of data.order) {
      const w = data.worlds[id];
      if (w.parent || id === 'sun') continue;
      const N = 90,
        year = w.facts.year * 864e5;
      g.beginPath();
      for (let i = 0; i <= N; i++) {
        const p = helio(id, new Date(+now + (i / N) * year)),
          q = k / Math.sqrt(p.r);
        g.lineTo(c + p.x * q, c - p.y * q);
      }
      g.stroke();
      const p = helio(id, now),
        q = k / Math.sqrt(p.r);
      at[id] = [c + p.x * q, c - p.y * q];
    }
    at.sun = [c, c];
    const A = at[data.worlds[here].parent || here],
      root = data.worlds[sel].parent || sel,
      B = at[root];
    if (A !== B) {
      g.strokeStyle = data.worlds[sel].accent;
      g.lineWidth = 2.4;
      g.setLineDash([7, 7]);
      g.beginPath();
      g.moveTo(...A);
      g.lineTo(...B);
      g.stroke();
      g.setLineDash([]);
    }
    g.fillStyle = '#ffd99a';
    g.beginPath();
    g.arc(c, c, 6.5, 0, 7);
    g.fill();
    for (const [id, p] of Object.entries(at)) {
      if (id === 'sun') continue;
      g.fillStyle = data.worlds[id].accent;
      g.beginPath();
      g.arc(p[0], p[1], id === root ? 7.5 : 4.2, 0, 7);
      g.fill();
      if (id === (data.worlds[here].parent || here)) {
        g.strokeStyle = '#ece8e1';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(p[0], p[1], 12, 0, 7);
        g.stroke();
      }
    }
    chart.setAttribute(
      'aria-label',
      `The solar system from above. You are ${ship ? 'near' : 'at'} ${data.worlds[here].name}. ${sel === here && !ship ? '' : `${data.worlds[sel].name} is ${fmt.km(away(sel))} away.`}`
    );
    chartNote.textContent = 'Seen from above, today';
  };

  const body = h(
    'div.map',
    {
      onkeydown: (e) => {
        if (e.target.closest('.dest') || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
        const o = data.order,
          d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1,
          n = o[(o.indexOf(sel) + d + o.length) % o.length];
        e.preventDefault();
        choose(n, true);
        buttons.get(n).focus({ preventScroll: true });
      }
    },
    strip,
    info
  );
  const off = bus.on('setting:units', () => choose(sel));
  entry = ui.open(
    panel('Where to?', body, {
      cls: 'full star',
      onclose: () => entry.close(),
      tools: h(
        'button.btn.quiet',
        { type: 'button', onclick: () => game.openScale() },
        icon('info'),
        h('span', 'Is this to scale?')
      )
    }),
    {
      label: 'Solar system map',
      onClose: () => {
        off();
        audio.play('close');
      }
    }
  );
  choose(sel);
  requestAnimationFrame(() => requestAnimationFrame(() => buttons.get(sel).focus({ preventScroll: true })));
}
