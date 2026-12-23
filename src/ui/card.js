// A fact card with two sides: picture and title on the front, reading and sources on the back.
import { h, icon, iconButton, clear } from './dom.js';
import { data } from '../app/data.js';
import { cardLevel, chooseCardLevel, pick } from '../app/level.js';
import { render } from '../app/units.js';
import { fileUrl } from '../app/assets.js';
import { speech } from '../audio/speech.js';
import { bus } from '../app/events.js';

export const RARITY = { common: 'Common', rare: 'Rare', legendary: 'Legendary' };
export const imageOf = (card) => fileUrl(card.image || `cards/${card.id}.webp`);

/** Fetch a card's picture before the card is shown. */
export function preload(card) {
  const img = new Image();
  img.decoding = 'async';
  img.src = imageOf(card);
}

/** Build the two-sided card element. */
function cardElement(card, { audio, flipped = false } = {}) {
  const w = data.worlds[card.world];
  let level = cardLevel(card.id);
  const text = h('p.body'),
    wow = h('p.wow'),
    theory = card.theory ? h('p.theory') : null,
    name = `lv-${card.id}`;
  const levels = h(
    'fieldset.lv',
    null,
    h('legend.sr', 'Reading level'),
    [
      ['explorer', 'Explorer'],
      ['scientist', 'Scientist']
    ].map(([id, label]) =>
      h(
        'label',
        null,
        h('input', {
          type: 'radio',
          name,
          value: id,
          checked: level === id,
          onchange: () => {
            level = id;
            chooseCardLevel(card.id, id);
            draw();
            audio?.play('click');
            if (speech.id === card.id) speak();
          }
        }),
        h('span', label)
      )
    )
  );
  const say = h(
    'button.iconbtn',
    {
      type: 'button',
      'aria-label': 'Read aloud',
      title: 'Read aloud',
      onclick: () => {
        if (speech.id === card.id) speech.stop();
        else speak();
      }
    },
    icon('read')
  );
  const speak = () =>
    speech.speak(
      `${card.title}. ${render(pick(card, level), 'speech')} ${card.theory ? `Theory. ${render(pick(card.theory, level), 'speech')} ` : ''}${render(card.wow[0], 'speech')} ${render(card.wow[1], 'speech')}.`,
      { id: card.id }
    );
  const draw = () => {
    text.textContent = render(pick(card, level), level === 'explorer' ? 'long' : 'short');
    clear(wow).append(h('b', render(card.wow[0])), h('span', render(card.wow[1])));
    if (theory) clear(theory).append(h('b', 'Theory'), ` ${render(pick(card.theory, level))}`);
  };
  draw();
  const front = h(
    'div.face.front',
    null,
    h('img', { src: imageOf(card), alt: card.alt || '', decoding: 'async', draggable: false }),
    h('div.cap', null, h('span.meta', `${w.name}. ${card.category}`), h('h3', card.title), h('span.rar', RARITY[card.rarity]))
  );
  const back = h(
    'div.face.back',
    null,
    h(
      'div.side',
      null,
      h('header', null, h('span.meta', `${w.name}. ${card.category}`), h('h3', card.title)),
      h('div.bar', null, levels, speech.available ? say : null)
    ),
    h(
      'div.read',
      { tabindex: '0' },
      text,
      theory,
      wow,
      h('p.src', `Source: ${card.source}`),
      h('p.src', card.credit || 'Picture: made in Spaceman from mission maps.')
    )
  );
  const el = h(
    'article.card',
    { class: `${card.rarity}${flipped ? ' flipped' : ''}`, 'aria-label': card.title, style: { '--accent': w.accent } },
    h('div.inner', null, front, back)
  );
  const set = (f) => {
    el.classList.toggle('flipped', f);
    front.inert = f;
    back.inert = !f;
    el.dispatchEvent(new CustomEvent('flip', { detail: f }));
  };
  set(flipped);
  front.addEventListener('click', () => {
    if (el.dataset.live) {
      audio?.play('flip');
      set(true);
    }
  });
  const speaking = (on) => {
    say.classList.toggle('on', on);
    say.setAttribute('aria-pressed', String(on));
  };
  const off = [
    speech.on('start', (id) => speaking(id === card.id)),
    speech.on('end', () => speaking(false)),
    bus.on('setting:units', draw)
  ];
  return {
    el,
    flip: (f = !el.classList.contains('flipped')) => {
      audio?.play('flip');
      set(f);
    },
    get flipped() {
      return el.classList.contains('flipped');
    },
    dispose: () => off.forEach((f) => f())
  };
}

/** Show one card in a dialog. fresh cards announce themselves and turn over after a moment. */
export function showCard(app, card, { fresh = false, list = null } = {}) {
  const { ui, audio } = app;
  let entry,
    i = list ? list.indexOf(card) : -1,
    view = null,
    timer = 0;
  const stage = h('div.cardstage'),
    head = h('p.newcard', fresh ? 'New card' : ''),
    count = h('span.num');
  const flip = h(
    'button.btn.turn',
    {
      type: 'button',
      onclick: () => {
        clearTimeout(timer);
        view.flip();
      }
    },
    icon('flip'),
    h('span', 'Turn over')
  );
  const step = (d) => {
    i = (i + d + list.length) % list.length;
    mount(list[i], view.flipped);
  };
  const mount = (c, flipped) => {
    speech.stop();
    view?.dispose();
    view = cardElement(c, { audio, flipped });
    view.el.dataset.live = '1';
    view.el.addEventListener('flip', (e) => {
      flip.lastChild.textContent = e.detail ? 'See picture' : 'Read it';
    });
    clear(stage).append(view.el);
    flip.lastChild.textContent = flipped ? 'See picture' : 'Read it';
    if (list) count.textContent = `${i + 1} of ${list.length}`;
  };
  const nav = list && list.length > 1;
  const body = h(
    'div.cardbox',
    {
      onkeydown: (e) => {
        if (!nav || e.target.type === 'radio') return;
        if (e.key === 'ArrowRight') step(1);
        else if (e.key === 'ArrowLeft') step(-1);
      }
    },
    head,
    stage,
    h(
      'div.cardtools',
      null,
      nav ? iconButton('back', 'Previous card', () => step(-1)) : null,
      flip,
      nav ? count : null,
      nav ? iconButton('next', 'Next card', () => step(1)) : null,
      h('button.btn.primary', { type: 'button', onclick: () => entry.close() }, fresh ? 'Keep exploring' : 'Done')
    )
  );
  mount(card, !fresh);
  entry = ui.open(body, {
    label: card.title,
    cls: 'cards',
    focus: fresh ? '.cardtools .btn.primary' : '.cardtools .turn',
    onClose: () => {
      clearTimeout(timer);
      speech.stop();
      view.dispose();
      audio.play('close');
    }
  });
  if (fresh)
    timer = setTimeout(() => {
      if (!view.flipped) view.flip(true);
    }, 1900);
  return entry;
}
