// Settings: reading, display, sound, controls and progress.
import { h, clear } from './dom.js';
import { panel } from './shell.js';
import { choice, toggle, slider } from './controls.js';
import { resetProgress } from '../app/store.js';
import { speech } from '../audio/speech.js';
import { data, collected } from '../app/data.js';
import { available } from '../app/offline.js';
import { offlinePage } from './offline.js';

const SAMPLE = 'On Mars you would weigh about a third of what you weigh on Earth.';

/** first: name of the page to open on. */
export function showSettings(app, first = 'Reading') {
  const { ui, audio } = app;
  let entry,
    leave = null; // ends the updates of the Offline page
  const sections = {
    Reading: () => [
      choice(
        'Reading level',
        'level',
        [
          ['auto', 'Auto'],
          ['explorer', 'Explorer'],
          ['scientist', 'Scientist']
        ],
        'Every card can also be switched on its own.'
      ),
      choice('Text size', 'textSize', [
        [0.9, 'Small'],
        [1, 'Normal'],
        [1.2, 'Large'],
        [1.45, 'Largest']
      ]),
      choice('Letter shapes', 'font', [
        ['standard', 'Standard'],
        ['dyslexia', 'Dyslexia-friendly']
      ]),
      h('p.sample', SAMPLE),
      choice('Units', 'units', [
        ['metric', 'Metric'],
        ['imperial', 'Imperial']
      ]),
      speech.available
        ? [
            toggle('Read captions aloud', 'autoRead', 'Cards always have their own read-aloud button.'),
            slider('Voice speed', 'voiceRate', { min: 0.6, max: 1.4, step: 0.1, format: (v) => `${v.toFixed(1)}×` }),
            h('button.btn', { type: 'button', onclick: () => speech.toggle(SAMPLE, 'sample') }, 'Hear a sample')
          ]
        : h('p.note', 'This browser has no built-in voice, so read-aloud is unavailable.')
    ],
    Display: () => [
      choice(
        'Picture quality',
        'quality',
        [
          ['auto', 'Auto'],
          ['low', 'Low'],
          ['medium', 'Medium'],
          ['high', 'High'],
          ['ultra', 'Ultra']
        ],
        'Auto picks a level for this device and adjusts to keep movement smooth. A new level applies fully at the next destination.'
      ),
      choice(
        'Reduce motion',
        'reduceMotion',
        [
          ['system', 'Follow device'],
          ['on', 'On'],
          ['off', 'Off']
        ],
        'Turns off camera shake, fast travel streaks and card flips.'
      ),
      toggle('Advanced telemetry', 'telemetry', 'Orbit figures, delta-v and exact measurements.'),
      toggle('Show hints', 'hints')
    ],
    Sound: () => [
      toggle('Mute everything', 'muted'),
      slider('Overall volume', 'volMaster'),
      slider('Music', 'volMusic'),
      slider('Effects', 'volEffects'),
      slider('Voice', 'volVoice')
    ],
    Controls: () => [
      choice('View on the ground', 'view', [
        ['third', 'Behind the astronaut'],
        ['first', 'Through the visor']
      ]),
      slider('Look speed', 'sensitivity', { min: 0.3, max: 2.5, step: 0.1, format: (v) => `${v.toFixed(1)}×` }),
      toggle('Invert up and down', 'invertY'),
      toggle('Landing assist', 'descentAssist', 'Slows the ship for you near the ground.'),
      h('button.btn', { type: 'button', onclick: () => app.game.openHelp() }, 'See all controls')
    ],
    Progress: () => {
      const n = collected(),
        confirm = h('div.confirm', { hidden: true });
      const ask = h(
        'button.btn',
        {
          type: 'button',
          onclick: () => {
            confirm.hidden = false;
            confirm.querySelector('button').focus();
          }
        },
        'Erase progress'
      );
      confirm.append(
        h('p', `This removes all ${n} cards, quiz scores and the mission log from this device. It cannot be undone.`),
        h(
          'div.row',
          null,
          h(
            'button.btn',
            {
              type: 'button',
              onclick: () => {
                confirm.hidden = true;
                ask.focus();
              }
            },
            'Keep my progress'
          ),
          h(
            'button.btn.danger',
            {
              type: 'button',
              onclick: () => {
                resetProgress();
                entry.close();
                ui.closeAll();
                ui.toast('Progress erased.');
                app.game.toTitle();
              }
            },
            'Erase it'
          )
        )
      );
      return [
        h('p', `${n} of ${data.total} cards collected.`),
        h('p.note', 'Progress is saved in this browser only. Nothing is sent anywhere.'),
        ask,
        confirm
      ];
    }
  };
  if (available)
    sections.Offline = () => {
      const { parts, off } = offlinePage(app);
      leave = off;
      return parts;
    };
  const names = Object.keys(sections),
    body = h('div.scroll.fields', { role: 'tabpanel', tabindex: '-1' });
  const tabs = names.map((name, i) =>
    h(
      'button',
      { type: 'button', role: 'tab', id: `set-${i}`, 'aria-selected': 'false', tabindex: '-1', onclick: () => select(i) },
      name
    )
  );
  const select = (i, focus = false) => {
    tabs.forEach((t, k) => {
      t.setAttribute('aria-selected', String(k === i));
      t.tabIndex = k === i ? 0 : -1;
    });
    leave?.();
    leave = null;
    body.setAttribute('aria-labelledby', `set-${i}`);
    clear(body).append(...[sections[names[i]]()].flat(3).filter(Boolean));
    body.scrollTop = 0;
    if (focus) tabs[i].focus();
    cur = i;
  };
  let cur = 0;
  const list = h(
    'div.tabs',
    {
      role: 'tablist',
      'aria-label': 'Settings',
      onkeydown: (e) => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (d) {
          e.preventDefault();
          select((cur + d + names.length) % names.length, true);
        }
      }
    },
    tabs
  );
  select(Math.max(0, names.indexOf(first)));
  entry = ui.open(
    panel('Settings', h('div.settings', null, list, body), {
      cls: 'mid',
      onclose: () => {
        audio.play('close');
        entry.close();
      }
    }),
    {
      label: 'Settings',
      onClose: () => {
        speech.stop();
        leave?.();
      },
      focus: '[role=tab][aria-selected=true]'
    }
  );
}
