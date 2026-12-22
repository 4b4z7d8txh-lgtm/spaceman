// Controls, credits, the scale note and problem messages.
import { h } from './dom.js';
import { panel } from './shell.js';
import { data } from '../app/data.js';
import { pick, defaultLevel } from '../app/level.js';
import { render } from '../app/units.js';

const K = (...k) => k.map((x) => h('span.key', x));

const DESK = [
  [
    'On the ground',
    [
      [K('W', 'A', 'S', 'D'), 'Walk'],
      [['Mouse'], 'Look around'],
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
      [K('W', 'A', 'S', 'D'), 'Steer in free flight and in clouds']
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
  ['Everywhere', [[['Top right'], 'Map, album and pause menu']]]
];

export function showHelp(app) {
  let entry;
  const set = app.input.isTouch ? TOUCH : DESK;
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
          rows.map(([k, t]) => h('div', null, h('dt', k), h('dd', t)))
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
    h('p.note', 'A gamepad also works: sticks to move and look, A to jump, X to examine, Y for a survey pulse.')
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
        'Moon: Clementine and Lunar Reconnaissance Orbiter mosaics, Kaguya laser altimetry',
        'NASA, USGS Astrogeology, JAXA. Public domain.'
      ],
      ['Mars: Viking colour mosaic and MOLA altimetry', 'NASA, USGS, NASA Ames. Public domain.'],
      ['Mercury: MESSENGER. Venus: Magellan radar', 'NASA, Johns Hopkins APL, JPL, USGS. Public domain.'],
      ['Jupiter: Cassini cylindrical map', 'NASA, JPL, Space Science Institute. Public domain.'],
      ['Io, Europa, Ganymede, Callisto: Galileo and Voyager', 'NASA, JPL, USGS. Public domain.'],
      ['Enceladus and Titan: Cassini. Triton: Voyager 2', 'NASA, JPL, Space Science Institute, USGS. Public domain.'],
      ['Pluto and Charon: New Horizons', 'NASA, Johns Hopkins APL, Southwest Research Institute, USGS. Public domain.'],
      ['Phobos: Viking and Mars Express. Deimos: Viking', 'NASA, ESA, DLR, USGS, Philip Stooke.'],
      [
        'Earth: Blue Marble and Black Marble',
        'NASA Earth Observatory. Public domain. Files from the three-globe project, MIT licence.'
      ],
      ['Earth clouds', 'Tom Patterson, shadedrelief.com. Public domain.']
    ]
  ],
  [
    'Landing sites',
    [
      ['Taurus-Littrow, Apollo 17: terrain model and photo mosaic', 'NASA, LROC, Arizona State University; Haase and others.'],
      ['Jezero crater, Mars: terrain models for Perseverance', 'NASA, JPL-Caltech, USGS Astrogeology. Public domain.']
    ]
  ],
  [
    'Sky',
    [
      ['Star positions, brightness and colour', 'Hipparcos catalogue, from d3-celestial, BSD 3-clause licence.'],
      [
        'Milky Way',
        'Rebuilt from the Tycho-2 sky map, NASA Goddard Scientific Visualization Studio, from CesiumJS, Apache 2.0 licence.'
      ]
    ]
  ],
  [
    'Made for this game',
    [
      [
        'Saturn, Uranus, Neptune, Titan haze, Titania and Miranda maps, all smoke, clouds, ground detail, rockets, ship and spacesuit',
        'Computer-made for Spaceman, guided by mission photographs.'
      ],
      ['All music and sound', 'Generated live in your browser.']
    ]
  ],
  [
    'Software and fonts',
    [
      ['Three.js', 'MIT licence.'],
      ['Archivo, Atkinson Hyperlegible Next, B612, B612 Mono, OpenDyslexic', 'SIL Open Font Licence 1.1.']
    ]
  ]
];

export function showCredits(app) {
  let entry;
  const body = h(
    'div.scroll',
    { tabindex: '0' },
    h('p', 'Spaceman is a learning game. It is not made or endorsed by NASA, ESA or any space agency.'),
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
    )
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
  void defaultLevel;
}

export function showProblem(app, title, text, retry) {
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
          'Try again'
        ),
        h(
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
      )
    )
  );
  entry = app.ui.open(el, { label: title, sticky: true });
}
