import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { cards } from './setup.js';
const { sentences } = await import('../src/audio/speech.js'),
  { render } = await import('../src/app/units.js');

test('read-aloud pauses between sentences, not inside numbers', () => {
  assert.deepEqual(sentences('It is 5.4 billion km away. Is it far? "Yes!" No end'), [
    'It is 5.4 billion km away.',
    'Is it far?',
    '"Yes!"',
    'No end'
  ]);
  assert.deepEqual(sentences('One'), ['One']);
});

test('nothing in the card texts gets lost on the way to the voice', () => {
  for (const c of cards)
    for (const level of ['explorer', 'scientist']) {
      const text = render(c[level], 'speech');
      assert.equal(sentences(text).join(' ').replace(/\s+/g, ' '), text.trim().replace(/\s+/g, ' '), c.id);
    }
});
