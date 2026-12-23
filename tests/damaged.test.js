// A damaged or hand-edited save must never stop the game from starting.
import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

localStorage.setItem(
  'spaceman.save.v1',
  JSON.stringify({
    launched: true,
    met: 'soon',
    last: 7,
    visited: { mars: 1, moon: { orbit: 2, surface: 1 } },
    cards: { 'mars-olympus': { at: 5 }, broken: null },
    quiz: { mars: 'all', io: { explorer: { score: 3, total: 4 } } },
    log: ['text', { t: 3, text: 'Fine', who: 'Commander' }, { text: 'No time' }, { t: 4 }, null],
    unknown: 1
  })
);
localStorage.setItem(
  'spaceman.settings.v1',
  JSON.stringify({ textSize: 'huge', level: 'wizard', volMusic: 900, muted: true, units: 'imperial', extra: 1 })
);

const { save, markVisited, recordQuiz } = await import('../src/app/store.js'),
  { settings, DEFAULTS } = await import('../src/app/settings.js');

test('good parts of a damaged save are kept, the rest is left out', () => {
  assert.equal(save.launched, true);
  assert.equal(save.met, 0);
  assert.equal(save.last, null);
  assert.deepEqual(save.visited, { moon: { orbit: 2, surface: 1 } });
  assert.deepEqual(Object.keys(save.cards), ['mars-olympus']);
  assert.deepEqual(save.quiz, { io: { explorer: { score: 3, total: 4 } } });
  assert.equal(save.log.length, 1);
  assert.equal('unknown' in save, false);
});

test('the game can go on from it', () => {
  assert.equal(markVisited('mars', 'orbit'), true);
  assert.equal(markVisited('moon', 'orbit'), false);
  recordQuiz('mars', 'explorer', 2, 4);
  assert.equal(save.quiz.mars.explorer.score, 2);
});

test('settings that make no sense fall back to the defaults', () => {
  assert.equal(settings.textSize, DEFAULTS.textSize);
  assert.equal(settings.level, DEFAULTS.level);
  assert.equal(settings.volMusic, DEFAULTS.volMusic);
  assert.equal(settings.muted, true);
  assert.equal(settings.units, 'imperial');
  assert.equal('extra' in settings, false);
});
