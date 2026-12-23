// Shown once, when the last card in the album has been found.
import { h } from './dom.js';
import { panel } from './shell.js';
import { data } from '../app/data.js';
import { save } from '../app/store.js';
import { pick } from '../app/level.js';
import { formatNumber } from '../app/units.js';

const LINES = {
  explorer:
    'You found every card. You have flown to every planet, walked on many moons and dived into the clouds of giants. Real explorers know only a little more than you do now. Many big questions are still open. Maybe you will answer one.',
  scientist:
    'The album is complete. What it holds is a snapshot of a field that keeps moving: the notes marked as theory are open questions, and missions now in flight will rewrite some of these cards. That work needs new people.'
};

export function showFinale(app) {
  const { ui, audio, game } = app;
  let entry;
  const hours = save.met / 3600,
    landings = Object.values(save.visited).reduce((n, v) => n + (v.surface || 0), 0);
  const row = (k, v) => h('div', null, h('dt', k), h('dd', v));
  const body = h(
    'div.scroll',
    null,
    h('p.lead', pick(LINES)),
    h(
      'dl.facts.apart',
      null,
      row('Cards', String(data.total)),
      row('Worlds', String(data.order.length)),
      row('Landings and cloud flights', String(landings)),
      row(
        'Mission time',
        hours < 1 ? `${Math.max(1, Math.round(save.met / 60))} minutes` : `${formatNumber(hours, hours < 10 ? 1 : 0)} hours`
      )
    ),
    h(
      'div.row',
      null,
      h('button.btn.primary', { type: 'button', onclick: () => entry.close() }, 'Keep exploring'),
      h(
        'button.btn',
        {
          type: 'button',
          onclick: () => {
            entry.close();
            game.openAlbum();
          }
        },
        'Open the album'
      )
    )
  );
  audio.play('done');
  entry = ui.open(panel('The album is full', body, { cls: 'narrow', onclose: () => entry.close() }), {
    label: 'The album is full',
    focus: '.btn.primary',
    onClose: () => audio.play('close')
  });
}
