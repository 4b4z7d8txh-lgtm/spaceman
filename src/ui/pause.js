// Pause menu.
import { h, icon } from './dom.js';
import { data } from '../app/data.js';
import { save } from '../app/store.js';
import { pick } from '../app/level.js';
import { render } from '../app/units.js';

export function showPause(app) {
  const { ui, game, director, audio } = app;
  const scene = director.name,
    w = data.worlds[game.where],
    n = Object.keys(save.cards).length;
  let entry;
  const item = (ic, label, fn, note) =>
    h('li', null, h('button', { type: 'button', onclick: fn }, icon(ic), h('span', label), note ? h('small', note) : null));
  const leave = (fn) => () => {
    entry.close();
    fn();
  };
  const list = h(
    'ul.menu',
    null,
    item('play', 'Resume', () => entry.close()),
    scene !== 'launch' ? item('map', 'Solar system map', () => game.openMap()) : null,
    item('album', 'Card album', () => game.openAlbum(), `${n} of ${data.total}`),
    w && scene !== 'launch' && data.quizzes[game.where]
      ? item('quiz', `${w.name} quiz`, () => game.openQuiz(game.where))
      : null,
    item('log', 'Mission Control log', () => game.openLog()),
    item('settings', 'Settings', () => game.openSettings()),
    item('help', 'Controls and help', () => game.openHelp()),
    item('info', 'Credits and sources', () => game.openCredits()),
    scene === 'surface' || scene === 'clouds'
      ? item(
          'up',
          'Return to orbit',
          leave(() => game.toOrbit(game.where, { from: 'surface' }))
        )
      : null,
    scene === 'launch'
      ? item(
          'next',
          'Skip launch',
          leave(() => director.scene?.skip?.())
        )
      : null,
    item(
      'home',
      'Title screen',
      leave(() => game.toTitle())
    )
  );
  const el = h('div.pause', null, h('h2', 'Paused'), w && scene !== 'launch' ? h('p', render(pick(w.tagline))) : null, list);
  entry = ui.open(el, {
    label: 'Paused',
    cls: 'side',
    onClose: () => {
      audio.play('close');
      if (director.scene?.wantLock && !app.input.isTouch) app.input.lock();
    }
  });
}
