// "Why can't we land?": a cutaway of a giant planet with every layer explained at both reading levels.
import { h, iconButton } from './dom.js';
import { panel } from './shell.js';
import { data } from '../app/data.js';
import { pick } from '../app/level.js';
import { render } from '../app/units.js';
import { bus } from '../app/events.js';
import { speech } from '../audio/speech.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, ...kids) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  e.append(...kids);
  return e;
};

/** A quarter of the planet seen from the side, every layer drawn to scale. */
function cutaway(world) {
  const R = 300,
    list = world.inside,
    box = svg('svg', {
      viewBox: `0 0 ${R + 8} ${R + 8}`,
      class: 'cutaway',
      role: 'img',
      'aria-label': `The layers inside ${world.name}, drawn to scale`
    }),
    defs = svg('defs', {});
  box.append(defs);
  list.forEach((l, i) => {
    const r = l.to * R,
      inner = (list[i + 1]?.to || 0) / l.to,
      id = `in-${i}`;
    defs.append(
      svg(
        'radialGradient',
        { id, gradientUnits: 'userSpaceOnUse', cx: 0, cy: R + 4, r },
        svg('stop', { offset: inner, 'stop-color': l.color[1] }),
        svg('stop', { offset: 1, 'stop-color': l.color[0] })
      )
    );
    box.append(
      svg('path', {
        d: `M0 ${R + 4} L0 ${R + 4 - r} A${r} ${r} 0 0 1 ${r} ${R + 4} Z`,
        fill: `url(#${id})`,
        stroke: 'rgba(0,0,0,.35)',
        'stroke-width': 1
      })
    );
  });
  list.forEach((l, i) => {
    const mid = ((l.to + (list[i + 1]?.to || 0)) / 2) * R,
      a = Math.PI * 0.25;
    const x = Math.sin(a) * mid,
      y = R + 4 - Math.cos(a) * mid;
    box.append(
      svg('circle', { cx: x, cy: y, r: 13, fill: 'rgba(9,11,14,.78)' }),
      Object.assign(
        svg('text', {
          x,
          y: y + 5,
          'text-anchor': 'middle',
          fill: '#f2eee5',
          'font-size': 15,
          'font-family': 'var(--instrument)'
        }),
        { textContent: String(i + 1) }
      )
    );
  });
  return box;
}

export function showInside(app, id) {
  const world = data.worlds[id];
  if (!world?.inside) return null;
  const why = h('p.lead'),
    layers = h('ol.layers'),
    text = () => {
      const t = render(pick(world.why));
      why.textContent = t;
      layers.replaceChildren(
        ...world.inside.map((l) => h('li', null, h('b', render(pick(l.name))), h('span', render(pick(l.note)))))
      );
    };
  text();
  const off = bus.on('setting:level', text);
  const body = h('div.inside', null, h('div.inside-art', null, cutaway(world)), h('div.inside-text', null, why, layers));
  const read = iconButton('read', 'Read aloud', () => {
    if (speech.id === 'inside') speech.stop();
    else
      speech.speak(
        `${render(pick(world.why), 'speech')} ${world.inside.map((l) => `${render(pick(l.name), 'speech')}. ${render(pick(l.note), 'speech')}`).join(' ')}`,
        { id: 'inside' }
      );
  });
  const entry = app.ui.open(
    panel(`Why is there no landing on ${world.name}?`, body, { cls: 'wide', tools: read, onclose: () => entry.close() }),
    {
      label: `Inside ${world.name}`,
      cls: 'centre',
      onClose: () => {
        off();
        if (speech.id === 'inside') speech.stop();
      }
    }
  );
  return entry;
}
