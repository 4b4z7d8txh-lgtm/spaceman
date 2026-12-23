// Opening screen, drawn over the live launch pad.
import { h, iconButton, icon } from './dom.js';
import { settings, setSetting } from '../app/settings.js';
import { save, persist } from '../app/store.js';
import { data, collected } from '../app/data.js';
import { bus } from '../app/events.js';
import { canFill, onFill, toggleFill } from '../app/screen.js';
import { available } from '../app/offline.js';

const LEVELS = [
  ['explorer', 'Explorer', 'Simple words and short sentences.'],
  ['scientist', 'Scientist', 'Full detail, with figures and proper terms.'],
  ['auto', 'Auto', 'Starts simple and adapts to what you read.']
];

export async function showTitle(app, game) {
  const { ui, director, audio } = app;
  game.titleUp = true;
  const back = save.launched,
    last = data.worlds[save.last] ? save.last : 'earth';
  const got = collected();
  const status = h('p.wait', { role: 'status' }, 'Preparing the launch pad');
  const go = h(
    'button.btn.primary.go',
    { type: 'button', disabled: true },
    back ? `Continue at ${data.worlds[last].name}` : 'Begin the countdown'
  );
  const again = back ? h('button.btn', { type: 'button', disabled: true }, 'Launch again') : null;
  const levels = h(
    'fieldset.levels',
    null,
    h('legend', 'How would you like to read?'),
    LEVELS.map(([id, name, text]) =>
      h(
        'label',
        null,
        h('input', {
          type: 'radio',
          name: 'level',
          value: id,
          checked: settings.level === id,
          onchange: () => {
            setSetting('level', id);
            audio.play('click');
          }
        }),
        h('span', h('b', name), h('span', text))
      )
    )
  );
  const mute = iconButton(settings.muted ? 'mute' : 'sound', 'Sound', () => setSetting('muted', !settings.muted));
  const off = bus.on('setting:muted', (m) => {
    mute.replaceChildren(icon(m ? 'mute' : 'sound'));
    mute.setAttribute('aria-pressed', String(m));
  });
  const fill = canFill() ? iconButton('full', 'Full screen', toggleFill) : null;
  const unfill =
    fill &&
    onFill((on) => {
      fill.replaceChildren(icon(on ? 'unfull' : 'full'));
      fill.title = on ? 'Leave full screen' : 'Full screen';
      fill.setAttribute('aria-label', fill.title);
    });
  const el = h(
    'main.title',
    null,
    h(
      'div.title-tools',
      null,
      mute,
      iconButton('settings', 'Settings', () => game.openSettings()),
      fill,
      available ? iconButton('save', 'Install and play offline', () => game.openSettings('Offline')) : null,
      iconButton('info', 'Credits and sources', () => game.openCredits())
    ),
    h(
      'div.title-body',
      null,
      h('h1', 'Spaceman'),
      h('p.lede', 'Leave the coast at dusk. Fly to every planet. Walk on ground mapped by real missions.'),
      levels,
      h(
        'div.row',
        null,
        go,
        again,
        back && got
          ? h('button.btn', { type: 'button', onclick: () => game.openAlbum() }, icon('album'), `${got} of ${data.total} cards`)
          : null
      ),
      status
    )
  );
  ui.layer.querySelector('.title')?.remove();
  ui.layer.append(el);
  requestAnimationFrame(() => el.classList.add('on'));

  const leave = () => {
    off();
    unfill?.();
    el.classList.remove('on');
    game.titleUp = false;
    save.firstRunDone = true;
    persist();
    setTimeout(() => el.remove(), 700);
  };
  go.addEventListener(
    'click',
    () => {
      audio.unlock();
      audio.play('open');
      leave();
      if (back) game.toOrbit(last, { from: 'resume' });
      else director.scene?.begin?.();
      app.canvas.focus({ preventScroll: true });
    },
    { once: true }
  );
  again?.addEventListener(
    'click',
    () => {
      audio.unlock();
      audio.play('open');
      leave();
      director.scene?.begin?.();
      app.canvas.focus({ preventScroll: true });
    },
    { once: true }
  );

  const ready = () => {
    audio.mood('title');
    status.textContent = director.quality.software
      ? 'This browser draws without the graphics chip, so movement will be slow. Turn on graphics acceleration in its settings.'
      : back
        ? 'The rocket is on the pad if you want to fly it again.'
        : 'The rocket is fuelled and ready.';
    go.disabled = false;
    if (again) again.disabled = false;
    if (document.activeElement === document.body) go.focus({ preventScroll: true });
  };
  // When the launch pad fails the player gets a message with a retry button, and the title waits for that.
  if (await director.go('launch', {}, { quick: true })) ready();
  else bus.once('scene', ready);
}
