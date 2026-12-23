// Pause menu.
import { h, icon } from './dom.js';
import { data, collected } from '../app/data.js';
import { pick } from '../app/level.js';
import { render } from '../app/units.js';
import { canFill, onFill, toggleFill } from '../app/screen.js';

/** leaving: opened by the Back gesture, so that the next one leaves the game. */
export function showPause(app, { leaving = false } = {}) {
  const { ui, game, director, audio } = app;
  const scene = director.name,
    w = data.worlds[game.where],
    n = collected();
  let entry;
  const item = (ic, label, fn, note) =>
    h('li', null, h('button', { type: 'button', onclick: fn }, icon(ic), h('span', label), note ? h('small', note) : null));
  const leave = (fn) => () => {
    entry.close();
    fn();
  };
  const fill = canFill() ? item('full', 'Full screen', toggleFill) : null;
  const unfill =
    fill &&
    onFill((on) => {
      fill.querySelector('span').textContent = on ? 'Leave full screen' : 'Full screen';
      fill.querySelector('svg').replaceWith(icon(on ? 'unfull' : 'full'));
    });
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
    fill,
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
  const line = leaving
    ? 'Go back once more to leave the game. Your progress is saved.'
    : w && scene !== 'launch'
      ? render(pick(w.tagline))
      : '';
  const el = h('div.pause', null, h('h2', 'Paused'), line ? h('p', line) : null, list);
  entry = ui.open(el, {
    label: 'Paused',
    cls: 'side',
    back: !leaving,
    onClose: () => {
      unfill?.();
      audio.play('close');
      if (director.scene?.wantLock && !app.input.isTouch) app.input.lock();
    }
  });
}
