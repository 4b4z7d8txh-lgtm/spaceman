// Controls, credits, the scale note and problem messages.
import { h } from './dom.js';
import { panel } from './shell.js';
import { data } from '../app/data.js';
import { pick } from '../app/level.js';
import { render } from '../app/units.js';
import { url } from '../app/assets.js';
import { canPin } from '../app/screen.js';

const K = (...k) => k.map((x) => h('span.key', x));

const DESK = [
  [
    'On the ground',
    [
      [K('W', 'A', 'S', 'D'), 'Walk'],
      [['Mouse'], 'Look around'],
      [K('←', '→'), 'Turn without a mouse'],
      [K('Space'), 'Jump. Hold it in the air to hover'],
      [K('C'), 'Come down while hovering'],
      [K('Shift'), 'Run'],
      [K('E'), 'Examine or collect'],
      [K('F'), 'Survey pulse: shows hidden discoveries nearby'],
      [K('V'), 'Swap between visor and outside view'],
      [K('H'), 'Go back to the ship']
    ]
  ],
  [
    'In space',
    [
      [['Drag'], 'Turn the view'],
      [['Scroll'], 'Move closer or further'],
      [K('E'), 'Examine the point in the centre'],
      [K('F'), 'Survey pulse: shows hidden points'],
      [K('G'), 'Free flight on or off'],
      [K('W', 'A', 'S', 'D'), 'Speed and steering in free flight']
    ]
  ],
  [
    'In the clouds',
    [
      [K('W', 'S'), 'Climb and dive'],
      [K('A', 'D'), 'Turn'],
      [K('Shift'), 'Fly faster'],
      [K('F'), 'Survey pulse: shows hidden discoveries nearby'],
      [K('I'), 'Why there is no landing'],
      [K('H'), 'Climb back to orbit']
    ]
  ],
  [
    'Everywhere',
    [
      [K('M'), 'Map'],
      [K('B'), 'Card album'],
      [K('L'), 'Mission log'],
      [K('T'), 'Telemetry'],
      [K('N'), 'Sound on or off'],
      [K('X'), 'Skip a sequence'],
      [K('Esc'), 'Pause or go back']
    ]
  ]
];
const TOUCH = [
  [
    'On the ground',
    [
      [['Left pad'], 'Walk. Push to the edge to run'],
      [['Drag right side'], 'Look around'],
      [['Jump'], 'Jump. Hold it in the air to hover'],
      [['Survey'], 'Shows hidden discoveries nearby'],
      [['View'], 'Swap between visor and outside view'],
      [['Examine'], 'Collect a card when you stand next to something']
    ]
  ],
  [
    'In space',
    [
      [['Drag'], 'Turn the view'],
      [['Pinch'], 'Move closer or further'],
      [['Tap a marker'], 'Examine it'],
      [['Survey'], 'Shows hidden points']
    ]
  ],
  [
    'In the clouds',
    [
      [['Left pad'], 'Push up to climb, down to dive, sideways to turn'],
      [['Boost'], 'Fly faster'],
      [['Survey'], 'Shows hidden discoveries nearby']
    ]
  ],
  ['Everywhere', [[['Top right'], 'Map, album and pause menu']]]
];

export function showHelp(app) {
  let entry;
  const { isTouch, lockFailed } = app.input,
    set = isTouch ? TOUCH : DESK;
  const body = h(
    'div.scroll',
    { tabindex: '0' },
    set.map(([name, rows]) =>
      h(
        'section.keys',
        null,
        h('h3', name),
        h(
          'dl',
          rows.map(([k, t]) => h('div', null, h('dt', lockFailed && k[0] === 'Mouse' ? 'Mouse drag' : k), h('dd', t)))
        )
      )
    ),
    h(
      'section.keys',
      null,
      h('h3', 'Finding cards'),
      h(
        'p',
        'Every world hides fact cards. Some places show on your compass from the start. Others appear only when you send out a survey pulse or come close to them. Quizzes give two more cards for each world.'
      )
    ),
    h(
      'p.note',
      'A gamepad also works for walking and flying: sticks to move and look, A to jump, X to examine, Y for a survey pulse, Start to pause.'
    ),
    isTouch && canPin()
      ? h(
          'p.note',
          'To play without the browser bars, open the Share menu of your browser and choose Add to Home Screen. The game saves its progress separately there.'
        )
      : null
  );
  entry = app.ui.open(panel('Controls and help', body, { cls: 'mid', onclose: () => entry.close() }), {
    label: 'Controls and help'
  });
}

const CREDITS = [
  [
    'Planet and moon maps',
    [
      [
        'Moon: Clementine and Lunar Reconnaissance Orbiter photographs, Kaguya heights',
        'NASA, Arizona State University, USGS, JAXA.'
      ],
      ['Mars: Viking photographs and MOLA heights', 'NASA, USGS, NASA Ames.'],
      ['Mercury: MESSENGER. Venus: Magellan radar', 'NASA, Johns Hopkins APL, JPL, USGS.'],
      ['Jupiter: Cassini', 'NASA, JPL, Space Science Institute.'],
      ['Io, Europa, Ganymede, Callisto: Galileo and Voyager', 'NASA, JPL, USGS.'],
      ['Enceladus and Titan: Cassini. Triton: Voyager 2', 'NASA, JPL, Space Science Institute, USGS.'],
      ['Pluto and Charon: New Horizons', 'NASA, Johns Hopkins APL, Southwest Research Institute, USGS.'],
      ['Phobos: Viking and Mars Express. Deimos: Viking', 'NASA, ESA, DLR, FU Berlin, USGS, Philip Stooke.'],
      ['Earth: Blue Marble and Black Marble', 'NASA Earth Observatory. Files from the three-globe project, MIT licence.'],
      ['Earth clouds', 'Tom Patterson, shadedrelief.com. Public domain.']
    ]
  ],
  [
    'Landing sites',
    [
      [
        'Taurus-Littrow, Apollo 17',
        'Terrain model by Haase and others, from Lunar Reconnaissance Orbiter photographs. NASA, Arizona State University.'
      ],
      ['Tranquility Base, Apollo 11, and the wider Moon', 'Lunar Reconnaissance Orbiter and Kaguya heights. NASA, USGS, JAXA.'],
      ['Jezero crater, Mars', 'Terrain models made for Perseverance. NASA, JPL-Caltech, USGS.'],
      ['Every other landing site', 'Computer-made for Spaceman, guided by mission data.']
    ]
  ],
  [
    'Sky',
    [
      ['Star positions, brightness and colour', 'Hipparcos catalogue, from d3-celestial, BSD 3-clause licence.'],
      [
        'Milky Way',
        'Rebuilt from the Tycho-2 sky map of the NASA Goddard Scientific Visualization Studio. Files from CesiumJS.'
      ]
    ]
  ],
  [
    'Made for this game',
    [
      [
        'Maps of Saturn, Uranus, Neptune, Titania and Miranda, the haze of Titan, all clouds, smoke and ground detail, the rocket, the ship and the spacesuit',
        'Computer-made for Spaceman, guided by mission photographs.'
      ],
      ['Pictures on the cards', 'Photographed inside the game.'],
      ['All music and sound', 'Generated live in your browser.']
    ]
  ],
  [
    'Software and fonts',
    [
      ['Three.js', 'MIT licence.'],
      ['Archivo, Atkinson Hyperlegible Next, B612, OpenDyslexic', 'SIL Open Font Licence 1.1.']
    ]
  ]
];

export function showCredits(app) {
  let entry;
  // The full texts are long, so they are fetched only when somebody asks for them.
  const texts = h('pre', { tabindex: '0' }, 'Loading');
  const licences = h('details.licences', null, h('summary', 'Full licence texts'), texts);
  licences.addEventListener(
    'toggle',
    async () => {
      try {
        const reply = await fetch(url('licences.txt'));
        if (!reply.ok) throw new Error(String(reply.status));
        texts.textContent = await reply.text();
      } catch {
        texts.textContent = 'The texts could not be loaded. They are in the file licences.txt next to the game.';
      }
    },
    { once: true }
  );
  const body = h(
    'div.scroll',
    { tabindex: '0' },
    h('p', 'Spaceman is a learning game. It is not made or endorsed by NASA, ESA or any other space agency.'),
    CREDITS.map(([name, rows]) =>
      h(
        'section.credits',
        null,
        h('h3', name),
        h(
          'ul',
          rows.map(([a, b]) => h('li', null, h('b', a), h('span', b)))
        )
      )
    ),
    licences
  );
  entry = app.ui.open(panel('Credits and sources', body, { cls: 'mid', onclose: () => entry.close() }), {
    label: 'Credits and sources'
  });
}

export function showScale(app) {
  let entry;
  const n = data.notes.scale;
  const body = h(
    'div.scroll',
    { tabindex: '0' },
    h('p.lead', render(pick(n))),
    h(
      'table.scale',
      null,
      h('caption', 'What is real and what is squeezed'),
      h(
        'tbody',
        n.rows.map(([a, b]) => h('tr', null, h('th', { scope: 'row' }, a), h('td', render(pick(b)))))
      )
    )
  );
  entry = app.ui.open(panel('How big is it really?', body, { cls: 'mid', onclose: () => entry.close() }), {
    label: 'About the scale'
  });
}

export function showProblem(app, title, text, retry, { label = 'Try again', title: toTitle = true } = {}) {
  let entry;
  const el = h(
    'section.panel.narrow',
    null,
    h('header', h('h2', title)),
    h(
      'div.scroll',
      null,
      h('p', text),
      h(
        'div.row',
        null,
        h(
          'button.btn.primary',
          {
            type: 'button',
            onclick: () => {
              entry.close();
              retry?.();
            }
          },
          label
        ),
        toTitle
          ? h(
              'button.btn',
              {
                type: 'button',
                onclick: () => {
                  entry.close();
                  app.game.toTitle();
                }
              },
              'Title screen'
            )
          : null
      )
    )
  );
  entry = app.ui.open(el, { label: title, sticky: true });
  return entry;
}
