import test from 'node:test';
import assert from 'node:assert/strict';
import { content } from './setup.js';
localStorage.setItem('spaceman.save.v1', '{broken');
const { save, collectCard, hasCard, recordQuiz, resetProgress, persist } = await import('../src/app/store.js'),
  { settings } = await import('../src/app/settings.js'),
  { defaultLevel, chooseCardLevel, cardLevel, pick } = await import('../src/app/level.js'),
  { bus } = await import('../src/app/events.js');

test('a damaged save falls back to a fresh one', () => {
  assert.deepEqual(save.cards, {});
  assert.equal(save.firstRunDone, false);
});

test('cards are collected once and written to storage', () => {
  let heard = 0;
  const off = bus.on('card', () => heard++);
  assert.equal(collectCard('moon-eagle'), true);
  assert.equal(collectCard('moon-eagle'), false);
  assert.ok(hasCard('moon-eagle'));
  assert.equal(heard, 1);
  off();
  persist(true);
  assert.ok(JSON.parse(localStorage.getItem('spaceman.save.v1')).cards['moon-eagle']);
});

test('quiz results keep the best score', () => {
  recordQuiz('mars', 'explorer', 3, 5);
  recordQuiz('mars', 'explorer', 1, 5);
  assert.equal(save.quiz.mars.explorer.score, 3);
  recordQuiz('mars', 'explorer', 5, 5);
  assert.equal(save.quiz.mars.explorer.score, 5);
});

test('Auto starts at Explorer and moves up when the reader chooses Scientist', () => {
  settings.level = 'auto';
  assert.equal(defaultLevel(), 'explorer');
  for (const c of ['a', 'b', 'c']) chooseCardLevel(c, 'scientist');
  assert.equal(defaultLevel(), 'scientist');
  assert.equal(cardLevel('a'), 'scientist');
  chooseCardLevel('a', 'explorer');
  assert.equal(cardLevel('a'), 'explorer', 'the last choice for a card is remembered');
  settings.level = 'explorer';
  assert.equal(defaultLevel(), 'explorer', 'a fixed setting wins over Auto');
  settings.level = 'auto';
});

test('pick returns the matching side, with Explorer as the fallback', () => {
  assert.equal(pick({ explorer: 'e', scientist: 's' }, 'scientist'), 's');
  assert.equal(pick({ explorer: 'e' }, 'scientist'), 'e');
  assert.equal(pick('same'), 'same');
  assert.equal(pick(null), '');
});

test('starting again clears cards but not settings', () => {
  settings.textSize = 1.2;
  resetProgress();
  assert.equal(hasCard('moon-eagle'), false);
  assert.deepEqual(save.quiz, {});
  assert.equal(settings.textSize, 1.2);
});

test('the save holds no personal fields', () => {
  assert.ok(!/name|email|age\b|birth/i.test(Object.keys(save).join(' ')));
  assert.ok(content.order.length === 23);
});
