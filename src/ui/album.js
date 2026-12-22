// Collection album: every card by world, with progress, filters and search.
import { h, icon, clear } from './dom.js';
import { panel } from './shell.js';
import { data } from '../app/data.js';
import { hasCard, save } from '../app/store.js';
import { render } from '../app/units.js';
import { pick } from '../app/level.js';
import { imageOf, RARITY, showCard } from './card.js';

export function showAlbum(app, { world = null } = {}) {
  const { ui, audio, game } = app;
  let entry;
  const st = { world: world || 'all', cat: 'all', rarity: 'all', have: 'all', q: '' };
  const total = data.total,
    got = Object.keys(save.cards).filter((id) => data.cards[id]).length;
  const grid = h('div.albumgrid'),
    status = h('p.sr', { role: 'status' });
  const select = (label, key, opts) =>
    h(
      'label.sel',
      null,
      h('span', label),
      h(
        'select',
        {
          onchange: (e) => {
            st[key] = e.target.value;
            draw();
          }
        },
        opts.map(([v, t]) => h('option', { value: v, selected: st[key] === v }, t))
      )
    );
  const search = h('input', {
    type: 'search',
    placeholder: 'Search cards',
    'aria-label': 'Search cards',
    autocomplete: 'off',
    spellcheck: 'false',
    oninput: (e) => {
      st.q = e.target.value.trim().toLowerCase();
      draw();
    },
    onkeydown: (e) => {
      if (e.key === 'Escape' && search.value) {
        e.preventDefault();
        search.value = '';
        st.q = '';
        draw();
      }
    }
  });
  const count = (id) => game.found(id);
  const rail = h(
    'ul.worlds',
    null,
    ['all', ...data.order].map((id) => {
      const c = id === 'all' ? { got, all: total } : count(id);
      return h(
        'li',
        null,
        h(
          'button',
          {
            type: 'button',
            'aria-pressed': String(st.world === id),
            dataset: { id },
            class: id !== 'all' && data.worlds[id].parent ? 'moon' : '',
            onclick: () => {
              st.world = id;
              draw();
              grid.parentElement.scrollTop = 0;
              audio.play('click');
            }
          },
          h('span', id === 'all' ? 'All worlds' : data.worlds[id].name),
          h('small.num', `${c.got}/${c.all}`)
        )
      );
    })
  );
  const worldSel = select('World', 'world', [['all', 'All worlds'], ...data.order.map((id) => [id, data.worlds[id].name])]);
  worldSel.classList.add('worldsel');

  const cell = (card, list) => {
    const have = hasCard(card.id),
      w = data.worlds[card.world];
    const b = h(
      'button.mini',
      {
        type: 'button',
        class: `${card.rarity} ${have ? 'have' : 'locked'}`,
        style: { '--accent': w.accent },
        'aria-label': have
          ? `${card.title}, ${RARITY[card.rarity]}`
          : `Locked card, ${w.name}, ${RARITY[card.rarity]}. ${render(card.hint)}`
      },
      h(
        'span.pic',
        null,
        h('img', { src: imageOf(card), alt: '', loading: 'lazy', decoding: 'async', draggable: false }),
        have ? null : icon('lock')
      ),
      h(
        'span.t',
        null,
        h('b', have ? card.title : 'Not found yet'),
        h('small', have ? card.category : render(card.hint)),
        h('em', RARITY[card.rarity])
      )
    );
    b.addEventListener('click', () => {
      if (have) {
        b.classList.add('turn');
        setTimeout(() => b.classList.remove('turn'), 500);
        showCard(app, card, { list });
      } else {
        b.classList.remove('nope');
        void b.offsetWidth;
        b.classList.add('nope');
        status.textContent = `Locked. ${render(card.hint)}`;
      }
    });
    return b;
  };
  const draw = () => {
    rail.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === st.world)));
    worldSel.querySelector('select').value = st.world;
    const hit = (c) =>
      (st.world === 'all' || c.world === st.world) &&
      (st.cat === 'all' || c.category === st.cat) &&
      (st.rarity === 'all' || c.rarity === st.rarity) &&
      (st.have === 'all' || (st.have === 'yes') === hasCard(c.id)) &&
      (!st.q ||
        (hasCard(c.id)
          ? `${c.title} ${c.category} ${data.worlds[c.world].name} ${c.explorer} ${c.scientist}`
          : `${data.worlds[c.world].name} ${c.category} ${c.hint}`
        )
          .toLowerCase()
          .includes(st.q));
    clear(grid);
    let n = 0;
    const groups = data.order.map((id) => [id, data.byWorld[id].filter(hit)]).filter(([, l]) => l.length);
    const list = groups.flatMap(([, l]) => l).filter((c) => hasCard(c.id));
    for (const [id, cards] of groups) {
      const c = count(id);
      n += cards.length;
      grid.append(
        h(
          'section',
          { style: { '--accent': data.worlds[id].accent } },
          h(
            'header',
            null,
            h('h3', data.worlds[id].name),
            h('span.num', `${c.got} of ${c.all}`),
            h('span.meter', { 'aria-hidden': 'true' }, h('i', { style: { transform: `scaleX(${c.got / c.all})` } }))
          ),
          h(
            'div.cells',
            cards.map((k) => cell(k, list))
          )
        )
      );
    }
    if (!n)
      grid.append(
        h(
          'div.empty',
          null,
          h('p', 'No cards match.'),
          h(
            'button.btn',
            {
              type: 'button',
              onclick: () => {
                Object.assign(st, { world: 'all', cat: 'all', rarity: 'all', have: 'all', q: '' });
                search.value = '';
                filters.querySelectorAll('select').forEach((s) => {
                  s.value = 'all';
                });
                draw();
              }
            },
            'Clear filters'
          )
        )
      );
    status.textContent = `${n} cards shown`;
  };
  const filters = h(
    'div.filters',
    null,
    h('label.search', null, icon('search'), search),
    worldSel,
    select('Topic', 'cat', [['all', 'All topics'], ...data.categories.map((c) => [c, c])]),
    select('Rarity', 'rarity', [['all', 'All rarities'], ...Object.entries(RARITY)]),
    select('Show', 'have', [
      ['all', 'Everything'],
      ['yes', 'Collected'],
      ['no', 'Still to find']
    ])
  );
  const body = h(
    'div.album',
    null,
    h('div.rail', null, rail),
    h('div.main', null, filters, h('div.scroll', { tabindex: '-1' }, grid, status))
  );
  const tools = h(
    'div.overall',
    null,
    h('span.num', `${got} of ${total}`),
    h(
      'span.meter',
      {
        role: 'progressbar',
        'aria-label': 'Cards collected',
        'aria-valuemin': '0',
        'aria-valuemax': String(total),
        'aria-valuenow': String(got)
      },
      h('i', { style: { transform: `scaleX(${got / total})` } })
    )
  );
  entry = ui.open(panel('Card album', body, { cls: 'full', tools, onclose: () => entry.close() }), {
    label: 'Card album',
    focus: '.search input',
    onClose: () => audio.play('close')
  });
  draw();
  void pick;
}
